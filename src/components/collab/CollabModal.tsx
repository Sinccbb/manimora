import React, { useState } from 'react';
import { Check, Copy, LogOut, Radio, Users, Wifi, X } from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import {
  getSavedCollabNickname,
  joinCollabRoom,
  leaveCollab,
  setSavedCollabNickname,
  startHostingCollab,
} from '../../utils/collabClient';

interface CollabModalProps {
  open: boolean;
  onClose: () => void;
}

export const CollabModal: React.FC<CollabModalProps> = ({ open, onClose }) => {
  const collabStatus = useProjectStore((s) => s.collabStatus);
  const collabRoomCode = useProjectStore((s) => s.collabRoomCode);
  const collabPeers = useProjectStore((s) => s.collabPeers);

  const [nickname, setNickname] = useState(() => getSavedCollabNickname());
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const peerList = Object.values(collabPeers);

  const handleHost = async () => {
    setError(null);
    setBusy(true);
    try {
      await startHostingCollab(nickname);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setError(null);
    setBusy(true);
    try {
      await joinCollabRoom(joinCode, nickname);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = async () => {
    if (!collabRoomCode) return;
    await navigator.clipboard.writeText(collabRoomCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-zinc-900 border border-zinc-700 shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-teal-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Mabar / Live Collab (No Account)
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Nickname */}
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-zinc-400">
              Your Nickname (tampil ke teman)
            </span>
            <input
              type="text"
              value={nickname}
              disabled={collabStatus !== 'offline'}
              onChange={(e) => {
                setNickname(e.target.value);
                setSavedCollabNickname(e.target.value);
              }}
              placeholder="e.g. Creator"
              className="w-full px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-100 disabled:opacity-60 focus:outline-none focus:border-teal-500"
            />
          </label>

          {collabStatus === 'offline' ? (
            <div className="space-y-3">
              {/* Host Room */}
              <div className="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                      <Radio className="w-3.5 h-3.5 text-teal-400" />
                      Host Room
                    </div>
                    <p className="text-[11px] text-zinc-500">
                      Bagikan kode room ke teman untuk edit bareng project ini.
                    </p>
                  </div>
                  <button
                    disabled={busy}
                    onClick={handleHost}
                    className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-xs font-semibold text-white shrink-0 transition-colors"
                  >
                    {busy ? 'Starting...' : 'Host Mabar'}
                  </button>
                </div>
              </div>

              {/* Join Room */}
              <form
                onSubmit={handleJoin}
                className="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-2"
              >
                <div className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                  <Wifi className="w-3.5 h-3.5 text-amber-400" />
                  Join Room
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="Kode Room (MM-...) atau ws://..."
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-xs font-mono text-zinc-100 focus:outline-none focus:border-teal-500"
                  />
                  <button
                    type="submit"
                    disabled={busy || !joinCode.trim()}
                    className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 disabled:opacity-40 text-xs font-semibold text-zinc-100 shrink-0 transition-colors"
                  >
                    Join
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-300">
                    {collabStatus === 'hosting' ? 'Hosting Room' : 'Connected to Room'}
                  </span>
                  <span className="text-[11px] text-teal-200">
                    {peerList.length + 1} online
                  </span>
                </div>
                {collabRoomCode && (
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-800 text-xs font-mono text-teal-200 select-all truncate">
                      {collabRoomCode}
                    </code>
                    <button
                      onClick={handleCopyCode}
                      className="px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 flex items-center gap-1 shrink-0"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-teal-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                )}
              </div>

              {/* Online Peers */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Participants
                </div>
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  <div className="px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center justify-between text-xs">
                    <span className="text-zinc-100 font-medium">{nickname} (You)</span>
                    <span className="text-[10px] text-teal-400 uppercase">
                      {collabStatus === 'hosting' ? 'Host' : 'Peer'}
                    </span>
                  </div>
                  {peerList.map((p) => (
                    <div
                      key={p.peerId}
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: p.color }}
                        />
                        <span className="text-zinc-200">{p.name}</span>
                      </div>
                      <span className="text-[10px] text-zinc-500">
                        {p.selectedClipId ? 'Editing clip' : 'Idle'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                onClick={() => leaveCollab()}
                className="w-full py-2 px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-xs font-semibold text-rose-200 flex items-center justify-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                {collabStatus === 'hosting' ? 'Stop Room' : 'Leave Room'}
              </button>
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-200">
              {error}
            </div>
          )}

          <p className="text-[10px] text-zinc-500 leading-relaxed">
            Data editan JSON disinkronkan secara real-time dan animasi Manim dirender di laptop masing-masing. Untuk mabar beda jaringan/kota, Host bisa arahkan tunnel (<code className="text-zinc-400">wss://...</code>) ke port 4747.
          </p>
        </div>
      </div>
    </div>
  );
};
