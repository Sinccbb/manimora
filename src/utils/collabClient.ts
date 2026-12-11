import { useProjectStore } from '../store/projectStore';
import type { ProjectData } from '../types/project';
import { triggerManimRenderNow } from './manimRenderTrigger';

const PEER_COLORS = ['#2dd4bf', '#f472b6', '#facc15', '#38bdf8', '#a78bfa', '#fb923c'];
const NICK_STORAGE_KEY = 'manimora_collab_nick';

const localPeerId = `p_${Math.random().toString(36).slice(2, 8)}`;
const localColor = PEER_COLORS[Math.floor(Math.random() * PEER_COLORS.length)];

let ws: WebSocket | null = null;
let unsubscribeStore: (() => void) | null = null;
let syncTimer: number | null = null;
let presenceTimer: number | null = null;
let heartbeatTimer: number | null = null;
let currentNick =
  (typeof window !== 'undefined' && window.localStorage.getItem(NICK_STORAGE_KEY)) ||
  'Creator';
let expectedPin: string | null = null;
let isHosting = false;

export function getSavedCollabNickname(): string {
  return currentNick;
}

export function setSavedCollabNickname(nick: string): void {
  currentNick = nick.trim() || 'Creator';
  try {
    window.localStorage.setItem(NICK_STORAGE_KEY, currentNick);
  } catch {
    // ignore
  }
}

export function decodeRoomCode(input: string): { wsUrl: string; pin: string | null } {
  const trimmed = input.trim();
  if (trimmed.startsWith('ws://') || trimmed.startsWith('wss://')) {
    return { wsUrl: trimmed, pin: null };
  }
  const upper = trimmed.toUpperCase();
  if (upper.startsWith('MM-')) {
    const parts = upper.split('-');
    // MM-<8 hex IP>-<PIN> or MM-<8 hex IP>-<PORT>-<PIN>
    if (parts.length >= 3 && parts[1].length === 8) {
      const hex = parts[1];
      const octets = [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        parseInt(hex.slice(6, 8), 16),
      ];
      if (octets.every((n) => !Number.isNaN(n) && n >= 0 && n <= 255)) {
        const ip = octets.join('.');
        const port = parts.length === 4 ? parseInt(parts[2], 10) || 4747 : 4747;
        const pin = parts.length === 4 ? parts[3] : parts[2];
        return { wsUrl: `ws://${ip}:${port}`, pin };
      }
    }
  }
  // Fallback host:port
  const cleanHost = trimmed.includes(':') ? trimmed : `${trimmed}:4747`;
  return { wsUrl: `ws://${cleanHost}`, pin: null };
}

function sanitizeProjectForWire(proj: ProjectData): ProjectData {
  const clips: ProjectData['clips'] = {};
  for (const [id, c] of Object.entries(proj.clips)) {
    if (c.kind === 'manim' && c.manim) {
      clips[id] = {
        ...c,
        manim: {
          mode: c.manim.mode,
          presetId: c.manim.presetId,
          params: c.manim.params,
          code: c.manim.code,
          prompt: c.manim.prompt,
          cacheKey: c.manim.cacheKey,
          renderStatus: 'idle',
        },
      };
    } else {
      clips[id] = c;
    }
  }
  const transitions: NonNullable<ProjectData['transitions']> = {};
  for (const [id, tr] of Object.entries(proj.transitions ?? {})) {
    transitions[id] = {
      ...tr,
      renderedMorphPath: undefined,
      morphStatus: tr.kind.startsWith('manim_') ? 'idle' : undefined,
    };
  }
  return { ...proj, clips, transitions };
}

function sendMsg(payload: Record<string, unknown>) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ ...payload, senderId: localPeerId }));
  }
}

function sendPresenceNow() {
  const st = useProjectStore.getState();
  sendMsg({
    type: 'presence',
    peer: {
      peerId: localPeerId,
      name: currentNick,
      color: localColor,
      isHost: isHosting,
      selectedClipId: st.selectedClipId,
      playheadTime: st.playheadTime,
      lastSeenAt: Date.now(),
    },
  });
}

function attachStoreSubscription() {
  if (unsubscribeStore) unsubscribeStore();
  let lastSentPlayhead = -1;
  let lastSentClipId: string | null = null;

  unsubscribeStore = useProjectStore.subscribe((state, prevState) => {
    if (state.collabStatus === 'offline') return;

    if (state.project !== prevState.project && !state.lastChangeFromRemote) {
      if (syncTimer) window.clearTimeout(syncTimer);
      syncTimer = window.setTimeout(() => {
        const latest = useProjectStore.getState();
        if (latest.collabStatus !== 'offline') {
          sendMsg({
            type: 'project_sync',
            project: sanitizeProjectForWire(latest.project),
          });
        }
      }, 120);
    }

    const playheadMoved = Math.abs(state.playheadTime - lastSentPlayhead) > 0.15;
    const clipChanged = state.selectedClipId !== lastSentClipId;
    if (playheadMoved || clipChanged) {
      lastSentPlayhead = state.playheadTime;
      lastSentClipId = state.selectedClipId;
      if (presenceTimer) window.clearTimeout(presenceTimer);
      presenceTimer = window.setTimeout(sendPresenceNow, 120);
    }
  });
}

function connectSocket(
  wsUrl: string,
  hosting: boolean,
  roomCodeLabel: string,
  pin: string | null
): Promise<void> {
  return new Promise((resolve, reject) => {
    leaveCollab(false);
    isHosting = hosting;
    expectedPin = pin;

    const socket = new WebSocket(wsUrl);
    ws = socket;
    let settled = false;

    const timeout = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        socket.close();
        reject(new Error('Connection timed out. Check Room Code & Wi-Fi/Tunnel.'));
      }
    }, 6000);

    socket.onopen = () => {
      window.clearTimeout(timeout);
      settled = true;
      useProjectStore.getState().setCollabSession({
        collabStatus: hosting ? 'hosting' : 'joined',
        collabRoomCode: roomCodeLabel,
        collabPeers: {},
      });
      attachStoreSubscription();
      sendMsg({
        type: 'hello',
        pin: expectedPin,
        peer: {
          peerId: localPeerId,
          name: currentNick,
          color: localColor,
          isHost: hosting,
          selectedClipId: useProjectStore.getState().selectedClipId,
          playheadTime: useProjectStore.getState().playheadTime,
          lastSeenAt: Date.now(),
        },
      });
      if (heartbeatTimer) window.clearInterval(heartbeatTimer);
      heartbeatTimer = window.setInterval(sendPresenceNow, 4000);
      resolve();
    };

    socket.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (!msg || msg.senderId === localPeerId) return;

        if (msg.type === 'hello') {
          if (msg.peer) {
            useProjectStore.getState().upsertCollabPeer(msg.peer);
          }
          if (isHosting) {
            const st = useProjectStore.getState();
            sendMsg({
              type: 'full_sync',
              project: sanitizeProjectForWire(st.project),
            });
            sendPresenceNow();
          }
        } else if (msg.type === 'bye' && msg.peerId) {
          useProjectStore.getState().removeCollabPeer(msg.peerId);
        } else if (msg.type === 'presence' && msg.peer) {
          useProjectStore.getState().upsertCollabPeer(msg.peer);
        } else if (
          (msg.type === 'full_sync' || msg.type === 'project_sync') &&
          msg.project
        ) {
          const toRender = useProjectStore
            .getState()
            .applyRemoteProjectSync(msg.project as ProjectData);
          for (const cid of toRender) {
            triggerManimRenderNow(cid);
          }
        }
      } catch {
        // Ignore malformed packets
      }
    };

    socket.onerror = () => {
      window.clearTimeout(timeout);
      if (!settled) {
        settled = true;
        reject(new Error('Failed to connect to room.'));
      }
    };

    socket.onclose = () => {
      if (ws === socket) {
        useProjectStore.getState().setCollabSession({
          collabStatus: 'offline',
          collabRoomCode: null,
          collabPeers: {},
        });
      }
    };
  });
}

export async function startHostingCollab(nickname: string): Promise<string> {
  setSavedCollabNickname(nickname);
  const info = await window.manimora.startCollabHost();
  await connectSocket(info.localWsUrl, true, info.roomCode, info.pin);
  return info.roomCode;
}

export async function joinCollabRoom(
  codeOrUrl: string,
  nickname: string
): Promise<void> {
  setSavedCollabNickname(nickname);
  const { wsUrl, pin } = decodeRoomCode(codeOrUrl);
  await connectSocket(wsUrl, false, codeOrUrl.trim(), pin);
}

export async function leaveCollab(stopHostServer = true): Promise<void> {
  if (syncTimer) window.clearTimeout(syncTimer);
  if (presenceTimer) window.clearTimeout(presenceTimer);
  if (heartbeatTimer) window.clearInterval(heartbeatTimer);
  syncTimer = null;
  presenceTimer = null;
  heartbeatTimer = null;

  if (unsubscribeStore) {
    unsubscribeStore();
    unsubscribeStore = null;
  }

  if (ws) {
    if (ws.readyState === WebSocket.OPEN) {
      sendMsg({ type: 'bye', peerId: localPeerId });
    }
    const old = ws;
    ws = null;
    old.close();
  }

  if (stopHostServer && isHosting) {
    await window.manimora?.stopCollabHost().catch(() => {});
  }
  isHosting = false;

  useProjectStore.getState().setCollabSession({
    collabStatus: 'offline',
    collabRoomCode: null,
    collabPeers: {},
  });
}
