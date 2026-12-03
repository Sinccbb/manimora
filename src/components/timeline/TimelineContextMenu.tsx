import React, { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';

export interface ContextMenuState {
  x: number;
  y: number;
  clipId: string | null;
  trackId: string | null;
  clickTime: number;
}

interface TimelineContextMenuProps {
  menu: ContextMenuState;
  onClose: () => void;
  onRequestRename: (clipId: string) => void;
  onRequestDuration: (clipId: string) => void;
}

interface MenuItemProps {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  checked?: boolean;
  danger?: boolean;
  onClick: () => void;
}

const MenuItem: React.FC<MenuItemProps> = ({
  label,
  shortcut,
  disabled,
  checked,
  danger,
  onClick,
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-6 transition-colors ${
      disabled
        ? 'text-zinc-600 cursor-not-allowed'
        : danger
          ? 'text-rose-300 hover:bg-rose-500/15'
          : 'text-zinc-200 hover:bg-teal-500/20 hover:text-white'
    }`}
  >
    <span className="flex items-center gap-2">
      <span className="w-3.5 inline-flex items-center justify-center">
        {checked && <Check className="w-3 h-3 text-teal-400" />}
      </span>
      {label}
    </span>
    {shortcut && (
      <span className="text-[10px] font-mono text-zinc-500">{shortcut}</span>
    )}
  </button>
);

export const TimelineContextMenu: React.FC<TimelineContextMenuProps> = ({
  menu,
  onClose,
  onRequestRename,
  onRequestDuration,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  const clip = useProjectStore((s) =>
    menu.clipId ? s.project.clips[menu.clipId] : undefined
  );
  const hasClipboard = useProjectStore((s) => Boolean(s.clipboardClip));
  const snapEnabled = useProjectStore((s) => s.snapEnabled);

  const cutClip = useProjectStore((s) => s.cutClip);
  const copyClip = useProjectStore((s) => s.copyClip);
  const pasteClip = useProjectStore((s) => s.pasteClip);
  const duplicateClip = useProjectStore((s) => s.duplicateClip);
  const deleteClip = useProjectStore((s) => s.deleteClip);
  const rippleDeleteClip = useProjectStore((s) => s.rippleDeleteClip);
  const splitClipAtPlayhead = useProjectStore((s) => s.splitClipAtPlayhead);
  const trimClipEdgeToPlayhead = useProjectStore(
    (s) => s.trimClipEdgeToPlayhead
  );
  const toggleClipDisabled = useProjectStore((s) => s.toggleClipDisabled);
  const setSnapEnabled = useProjectStore((s) => s.setSnapEnabled);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const left = Math.min(menu.x, window.innerWidth - 250);
  const top = Math.min(menu.y, window.innerHeight - (clip ? 370 : 100));

  return (
    <div
      ref={menuRef}
      style={{ left: `${Math.max(8, left)}px`, top: `${Math.max(8, top)}px` }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-50 w-60 py-1.5 rounded-xl bg-zinc-900/95 backdrop-blur-md border border-zinc-700/80 shadow-2xl select-none"
    >
      {clip ? (
        <>
          <MenuItem
            label="Cut"
            shortcut="Ctrl+X"
            onClick={() => {
              cutClip(clip.id);
              onClose();
            }}
          />
          <MenuItem
            label="Copy"
            shortcut="Ctrl+C"
            onClick={() => {
              copyClip(clip.id);
              onClose();
            }}
          />
          <MenuItem
            label="Paste"
            shortcut="Ctrl+V"
            disabled={!hasClipboard}
            onClick={() => {
              pasteClip(menu.clickTime, menu.trackId ?? undefined);
              onClose();
            }}
          />
          <MenuItem
            label="Duplicate"
            shortcut="Ctrl+D"
            onClick={() => {
              duplicateClip(clip.id);
              onClose();
            }}
          />
          <MenuItem
            label="Delete"
            shortcut="Del"
            danger
            onClick={() => {
              deleteClip(clip.id);
              onClose();
            }}
          />
          <MenuItem
            label="Ripple Delete"
            shortcut="Shift+Del"
            danger
            onClick={() => {
              rippleDeleteClip(clip.id);
              onClose();
            }}
          />

          <div className="my-1 border-t border-zinc-800" />

          <MenuItem
            label="Split at Playhead"
            shortcut="Ctrl+B"
            onClick={() => {
              splitClipAtPlayhead(clip.id);
              onClose();
            }}
          />
          <MenuItem
            label="Trim Start to Playhead"
            shortcut="Alt+["
            onClick={() => {
              trimClipEdgeToPlayhead(clip.id, 'start');
              onClose();
            }}
          />
          <MenuItem
            label="Trim End to Playhead"
            shortcut="Alt+]"
            onClick={() => {
              trimClipEdgeToPlayhead(clip.id, 'end');
              onClose();
            }}
          />
          <MenuItem
            label="Duration..."
            onClick={() => {
              onRequestDuration(clip.id);
              onClose();
            }}
          />
          <MenuItem
            label="Rename"
            shortcut="F2"
            onClick={() => {
              onRequestRename(clip.id);
              onClose();
            }}
          />
          <MenuItem
            label={clip.disabled ? 'Enable Clip' : 'Disable Clip'}
            shortcut="E"
            onClick={() => {
              toggleClipDisabled(clip.id);
              onClose();
            }}
          />

          <div className="my-1 border-t border-zinc-800" />

          <MenuItem
            label="Enable Timeline Snapping"
            shortcut="N"
            checked={snapEnabled}
            onClick={() => {
              setSnapEnabled(!snapEnabled);
              onClose();
            }}
          />
        </>
      ) : (
        <>
          <MenuItem
            label="Paste"
            shortcut="Ctrl+V"
            disabled={!hasClipboard}
            onClick={() => {
              pasteClip(menu.clickTime, menu.trackId ?? undefined);
              onClose();
            }}
          />
          <MenuItem
            label="Enable Timeline Snapping"
            shortcut="N"
            checked={snapEnabled}
            onClick={() => {
              setSnapEnabled(!snapEnabled);
              onClose();
            }}
          />
        </>
      )}
    </div>
  );
};
