import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, FolderOpen, Loader2, X } from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import type { ExportPreset } from '../../types/ipc';

interface ExportModalProps {
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({ onClose }) => {
  const project = useProjectStore((s) => s.project);
  const [preset, setPreset] = useState<ExportPreset>('hq_1080p');
  const [transparentOverlay, setTransparentOverlay] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<{ percent: number; message: string } | null>(null);
  const [donePath, setDonePath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!window.manimora) return;
    return window.manimora.onExportProgress((ev) => {
      setProgress(ev);
    });
  }, []);

  const handleStartExport = async () => {
    if (!window.manimora) return;
    setError(null);
    setDonePath(null);

    const pathRes = await window.manimora.chooseExportPathDialog(
      project.settings.name || 'manimora-export',
      transparentOverlay
    );
    if (pathRes.canceled || !pathRes.filePath) return;

    setExporting(true);
    setProgress({ percent: 2, message: 'Preparing export...' });

    try {
      const res = await window.manimora.exportProject({
        project,
        outputPath: pathRes.filePath,
        preset,
        transparentOverlay,
      });
      if (res.canceled) {
        setProgress(null);
      } else if (res.success && res.outputPath) {
        setDonePath(res.outputPath);
      } else {
        setError(res.error || 'Export failed.');
      }
    } finally {
      setExporting(false);
    }
  };

  const handleCancel = async () => {
    if (exporting && window.manimora) {
      await window.manimora.cancelExport();
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            <Download className="w-4 h-4 text-teal-400" />
            {transparentOverlay
              ? 'Export Transparent Overlay (.webm)'
              : 'Export Video (.mp4)'}
          </h3>
          <button
            onClick={handleCancel}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          <div className="space-y-2">
            <label className="text-zinc-400 block">Export Quality Preset</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={exporting}
                onClick={() => setPreset('draft_720p')}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  preset === 'draft_720p'
                    ? 'border-teal-500 bg-teal-500/10 text-zinc-100'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <div className="font-semibold">Fast Draft 720p</div>
                <div className="text-[11px] opacity-75 mt-0.5">Quick review</div>
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => setPreset('hq_1080p')}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  preset === 'hq_1080p'
                    ? 'border-teal-500 bg-teal-500/10 text-zinc-100'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <div className="font-semibold">Social Media 1080p HQ</div>
                <div className="text-[11px] opacity-75 mt-0.5">
                  {project.settings.width}×{project.settings.height}{' '}
                  {transparentOverlay ? 'WebM Alpha' : 'MP4'}
                </div>
              </button>
            </div>
          </div>

          <label
            className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-colors ${
              transparentOverlay
                ? 'border-teal-500/70 bg-teal-500/10 text-zinc-100'
                : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
            } ${exporting ? 'opacity-60 pointer-events-none' : ''}`}
          >
            <input
              type="checkbox"
              checked={transparentOverlay}
              disabled={exporting}
              onChange={(e) => setTransparentOverlay(e.target.checked)}
              className="mt-0.5 accent-teal-500 rounded"
            />
            <div className="space-y-0.5">
              <div className="font-semibold">
                Transparent Overlay Only (manim -t)
              </div>
              <div className="text-[11px] text-zinc-400 leading-relaxed">
                Hanya mengekspor track Overlay (equation Manim, shapes, teks) dengan background transparan (.webm alpha) — track Video latar belakang dilewati.
              </div>
            </div>
          </label>

          {progress && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] text-teal-300">
                <span className="flex items-center gap-1.5">
                  {exporting && <Loader2 className="w-3 h-3 animate-spin" />}
                  {progress.message}
                </span>
                <span>{progress.percent}%</span>
              </div>
              <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-500 transition-all duration-200"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}

          {donePath && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-emerald-200 space-y-2.5">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-semibold">Video exported!</div>
                  <div className="text-[11px] opacity-80 break-all mt-0.5">
                    {donePath}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.manimora?.showInFolder(donePath)}
                className="w-full py-1.5 px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Open Folder (Windows Explorer)
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-200">
              {error}
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-zinc-800 flex justify-end gap-2">
          <button
            onClick={handleCancel}
            className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200"
          >
            {exporting ? 'Cancel Export' : 'Close'}
          </button>
          {!exporting && (
            <button
              onClick={handleStartExport}
              className="px-4 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-xs font-semibold text-zinc-950"
            >
              {transparentOverlay ? 'Export WebM Alpha' : 'Export MP4'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
