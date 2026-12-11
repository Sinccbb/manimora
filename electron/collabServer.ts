import crypto from 'node:crypto';
import http from 'node:http';
import type { Duplex } from 'node:stream';
import os from 'node:os';

export interface CollabHostInfo {
  running: boolean;
  roomCode: string;
  wsUrl: string;
  localWsUrl: string;
  port: number;
  pin: string;
  peerCount: number;
}

interface WsClient {
  id: string;
  socket: Duplex;
  buffer: Buffer;
}

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function getLanIPv4(): string {
  const nets = os.networkInterfaces();
  let fallback = '127.0.0.1';
  for (const name of Object.keys(nets)) {
    const addrs = nets[name] ?? [];
    for (const net of addrs) {
      if (net.family === 'IPv4' && !net.internal) {
        if (
          net.address.startsWith('192.168.') ||
          net.address.startsWith('10.') ||
          net.address.startsWith('172.')
        ) {
          return net.address;
        }
        fallback = net.address;
      }
    }
  }
  return fallback;
}

function encodeRoomCode(ip: string, port: number, pin: string): string {
  const parts = ip.split('.').map((n) => Number(n) & 0xff);
  if (parts.length !== 4) return `ws://${ip}:${port}?pin=${pin}`;
  const hexIp = parts.map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  if (port === 4747) {
    return `MM-${hexIp}-${pin}`;
  }
  return `MM-${hexIp}-${port}-${pin}`;
}

function encodeWsTextFrame(text: string): Buffer {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header: Buffer;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81; // FIN + text frame
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function encodeWsPongFrame(payload: Buffer): Buffer {
  const len = Math.min(125, payload.length);
  const header = Buffer.from([0x8a, len]);
  return Buffer.concat([header, payload.subarray(0, len)]);
}

let server: http.Server | null = null;
let clients: Map<string, WsClient> = new Map();
let currentInfo: CollabHostInfo | null = null;

function broadcastRaw(senderId: string | null, text: string) {
  const frame = encodeWsTextFrame(text);
  for (const [id, client] of clients.entries()) {
    if (senderId && id === senderId) continue;
    try {
      client.socket.write(frame);
    } catch {
      clients.delete(id);
    }
  }
}

function processClientBuffer(client: WsClient) {
  while (client.buffer.length >= 2) {
    const b0 = client.buffer[0];
    const b1 = client.buffer[1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let payloadLen = b1 & 0x7f;
    let offset = 2;

    if (payloadLen === 126) {
      if (client.buffer.length < 4) return;
      payloadLen = client.buffer.readUInt16BE(2);
      offset = 4;
    } else if (payloadLen === 127) {
      if (client.buffer.length < 10) return;
      payloadLen = Number(client.buffer.readBigUInt64BE(2));
      offset = 10;
    }

    const maskLen = masked ? 4 : 0;
    if (client.buffer.length < offset + maskLen + payloadLen) return;

    let payload = client.buffer.subarray(
      offset + maskLen,
      offset + maskLen + payloadLen
    );
    if (masked) {
      const maskKey = client.buffer.subarray(offset, offset + 4);
      const unmasked = Buffer.allocUnsafe(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        unmasked[i] = payload[i] ^ maskKey[i % 4];
      }
      payload = unmasked;
    }

    client.buffer = client.buffer.subarray(offset + maskLen + payloadLen);

    if (opcode === 0x8) {
      // Close
      try {
        client.socket.end(Buffer.from([0x88, 0x00]));
      } catch {
        // ignore
      }
      clients.delete(client.id);
      return;
    }
    if (opcode === 0x9) {
      // Ping -> Pong
      try {
        client.socket.write(encodeWsPongFrame(payload));
      } catch {
        // ignore
      }
      continue;
    }
    if (opcode === 0x1 || opcode === 0x0) {
      const text = payload.toString('utf8');
      broadcastRaw(client.id, text);
    }
  }
}

export async function startCollabHost(): Promise<CollabHostInfo> {
  if (server && currentInfo) {
    return { ...currentInfo, peerCount: clients.size };
  }

  const pin = Math.random().toString(36).slice(2, 6).toUpperCase();
  const ip = getLanIPv4();

  const tryListen = (port: number): Promise<number> =>
    new Promise((resolve, reject) => {
      const srv = http.createServer((_req, res) => {
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('ManiMora Collab Relay OK');
      });

      srv.on('upgrade', (req, socket) => {
        const key = req.headers['sec-websocket-key'];
        if (!key || typeof key !== 'string') {
          socket.destroy();
          return;
        }
        const accept = crypto
          .createHash('sha1')
          .update(key + WS_GUID)
          .digest('base64');
        socket.write(
          [
            'HTTP/1.1 101 Switching Protocols',
            'Upgrade: websocket',
            'Connection: Upgrade',
            `Sec-WebSocket-Accept: ${accept}`,
            '\r\n',
          ].join('\r\n')
        );

        const clientId = `peer_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const client: WsClient = { id: clientId, socket, buffer: Buffer.alloc(0) };
        clients.set(clientId, client);

        socket.on('data', (chunk: Buffer) => {
          client.buffer = Buffer.concat([client.buffer, chunk]);
          processClientBuffer(client);
        });
        socket.on('close', () => {
          clients.delete(clientId);
        });
        socket.on('error', () => {
          clients.delete(clientId);
        });
      });

      srv.once('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE' && port < 4760) {
          resolve(tryListen(port + 1));
        } else {
          reject(err);
        }
      });

      srv.listen(port, '0.0.0.0', () => {
        server = srv;
        resolve(port);
      });
    });

  const boundPort = await tryListen(4747);
  const roomCode = encodeRoomCode(ip, boundPort, pin);
  currentInfo = {
    running: true,
    roomCode,
    wsUrl: `ws://${ip}:${boundPort}`,
    localWsUrl: `ws://127.0.0.1:${boundPort}`,
    port: boundPort,
    pin,
    peerCount: clients.size,
  };
  return { ...currentInfo };
}

export async function stopCollabHost(): Promise<void> {
  for (const client of clients.values()) {
    try {
      client.socket.destroy();
    } catch {
      // ignore
    }
  }
  clients.clear();
  if (server) {
    const s = server;
    server = null;
    currentInfo = null;
    await new Promise<void>((resolve) => s.close(() => resolve()));
  }
}

export function getCollabHostInfo(): CollabHostInfo | null {
  if (!server || !currentInfo) return null;
  return { ...currentInfo, peerCount: clients.size };
}
