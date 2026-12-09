import React, { useEffect, useState } from 'react';
import {
  Clock,
  FolderOpen,
  Monitor,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import type { RecentProjectEntry } from '../../types/ipc';
import type { ProjectData } from '../../types/project';
import {
  createStarterTemplateProject,
  validateProjectData,
} from '../../utils/projectIO';

interface StartScreenProps {
  recoveryCandidate: { data: ProjectData; updatedAt?: number } | null;
  onDismissRecovery: () => void;
  onEnterEditor: () => void;
}

const RATIO_OPTIONS = [
  { label: '16:9 YouTube', width: 1920, height: 1080, icon: Monitor },
  { label: '9:16 TikTok / Reels', width: 1080, height: 1920, icon: Smartphone },
  { label: '3:4 Edu (1440×1920)', width: 1440, height: 1920, icon: Tablet },
  { label: '3:4 (1080×1440)', width: 1080, height: 1440, icon: Tablet },
];

export const StartScreen: React.FC<StartScreenProps> = ({
  recoveryCandidate,
  onDismissRecovery,
  onEnterEditor,
}) => {
  const [selectedRatioIdx, setSelectedRatioIdx] = useState<number | 'custom'>(2);
  const [customWidth, setCustomWidth] = useState(1080);
  const [customHeight, setCustomHeight] = useState(1080);
  const [recentProjects, setRecentProjects] = useState<RecentProjectEntry[]>([]);

  const newProject = useProjectStore((s) => s.newProject);
  const setAspectRatio = useProjectStore((s) => s.setAspectRatio);
  const loadProject = useProjectStore((s) => s.loadProject);

  useEffect(() => {
    window.manimora
      ?.getRecentProjects()
      .then(setRecentProjects)
      .catch(() => {});
  }, []);

  const activeRatio =
    selectedRatioIdx === 'custom'
      ? {
          label: `Custom (${Math.max(320, Math.round(customWidth))}×${Math.max(320, Math.round(customHeight))})`,
          width: Math.min(3840, Math.max(320, Math.round(customWidth) || 1080)),
          height: Math.min(3840, Math.max(320, Math.round(customHeight) || 1080)),
        }
      : RATIO_OPTIONS[selectedRatioIdx] ?? RATIO_OPTIONS[0];

  const handleCreateNew = () => {
    newProject();
    setAspectRatio(activeRatio.width, activeRatio.height);
    onEnterEditor();
  };

  const handleOpenProject = async () => {
    if (!window.manimora) return;
    const res = await window.manimora.openProjectDialog();
    if (!res.canceled && res.data) {
      if (validateProjectData(res.data)) {
        loadProject(res.data, res.filePath ?? null);
        onEnterEditor();
      } else {
        alert('Invalid ManiMora project file (.manimora).');
      }
    } else if (res.error) {
      alert(`Open failed: ${res.error}`);
    }
  };

  const handleOpenRecent = async (entry: RecentProjectEntry) => {
    if (!window.manimora) return;
    const res = await window.manimora.openProjectByPath(entry.filePath);
    if (!res.canceled && res.data && validateProjectData(res.data)) {
      loadProject(res.data, res.filePath ?? entry.filePath);
      onEnterEditor();
    } else if (res.error) {
      alert(`Could not open ${entry.name}: ${res.error}`);
    }
  };

  const handleRestoreAutosave = () => {
    if (!recoveryCandidate) return;
    loadProject(recoveryCandidate.data, null);
    onDismissRecovery();
    onEnterEditor();
  };

  return (
    <div className="h-screen w-screen bg-zinc-950 text-zinc-100 flex flex-col overflow-hidden select-none">
      {/* Header */}
      <header className="h-14 px-6 border-b border-zinc-800/80 bg-zinc-900/70 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <img
            src="./icon.png"
            alt="Manimora"
            className="w-7 h-7 rounded-lg shadow object-contain"
          />
          <div>
            <span className="font-semibold text-sm tracking-tight text-white">
              Manimora
            </span>
            <span className="ml-2 text-[11px] text-zinc-400">
              by Sinccbb (Limath)
            </span>
          </div>
        </div>
        <span className="text-[11px] text-zinc-500">
          Hybrid Math Animation Studio
        </span>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-6 md:p-10 flex flex-col items-center">
        <div className="w-full max-w-4xl space-y-6">
          {/* Auto-Save Recovery Banner */}
          {recoveryCandidate && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Unsaved auto-saved session found
                  {recoveryCandidate.updatedAt
                    ? ` (${new Date(recoveryCandidate.updatedAt).toLocaleString()})`
                    : ''}
                  .
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRestoreAutosave}
                  className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold"
                >
                  Restore Session
                </button>
                <button
                  type="button"
                  onClick={() => {
                    window.manimora?.clearAutosave().catch(() => {});
                    onDismissRecovery();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* 1. Aspect Ratio Selector */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-zinc-400">Aspect Ratio</div>
            <div className="flex flex-wrap items-center gap-2">
              {RATIO_OPTIONS.map((opt, idx) => {
                const Icon = opt.icon;
                const active = selectedRatioIdx === idx;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setSelectedRatioIdx(idx)}
                    className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-2 transition-colors ${
                      active
                        ? 'bg-teal-500/15 border-teal-400 text-teal-200'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setSelectedRatioIdx('custom')}
                className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-2 transition-colors ${
                  selectedRatioIdx === 'custom'
                    ? 'bg-teal-500/15 border-teal-400 text-teal-200'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Custom</span>
              </button>
            </div>

            {selectedRatioIdx === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400">
                  <span>Width</span>
                  <input
                    type="number"
                    min={320}
                    max={3840}
                    step={10}
                    value={customWidth}
                    onChange={(e) => setCustomWidth(Number(e.target.value) || 1080)}
                    className="w-16 bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 text-zinc-100 font-mono text-right outline-none"
                  />
                  <span>px</span>
                </label>
                <span className="text-zinc-500">×</span>
                <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400">
                  <span>Height</span>
                  <input
                    type="number"
                    min={320}
                    max={3840}
                    step={10}
                    value={customHeight}
                    onChange={(e) => setCustomHeight(Number(e.target.value) || 1080)}
                    className="w-16 bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 text-zinc-100 font-mono text-right outline-none"
                  />
                  <span>px</span>
                </label>
              </div>
            )}
          </div>

          {/* 2 & 3. Create New Project + Load Project */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={handleCreateNew}
              className="md:col-span-2 p-6 rounded-2xl bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-400 hover:to-cyan-400 text-zinc-950 text-left flex flex-col justify-between min-h-[136px] shadow-xl transition-all group"
            >
              <div className="w-9 h-9 rounded-xl bg-zinc-950/15 flex items-center justify-center">
                <Plus className="w-5 h-5" />
              </div>
              <div>
                <div className="text-lg font-bold tracking-tight">
                  Create New Project
                </div>
                <div className="text-xs opacity-80 mt-0.5">
                  Start editing in {activeRatio.label}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleOpenProject}
              className="p-6 rounded-2xl bg-zinc-900 hover:bg-zinc-800/90 border border-zinc-800 hover:border-teal-500/50 text-left flex flex-col justify-between min-h-[136px] transition-all"
            >
              <div className="w-9 h-9 rounded-xl bg-zinc-800 flex items-center justify-center text-teal-400">
                <FolderOpen className="w-5 h-5" />
              </div>
              <div>
                <div className="text-base font-semibold text-zinc-100">
                  Load Project
                </div>
                <div className="text-xs text-zinc-400 mt-0.5">
                  Open saved .manimora file
                </div>
              </div>
            </button>
          </div>

          {/* 4. Recent Projects */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
                <Clock className="w-3.5 h-3.5 text-teal-400" />
                Recent Projects
              </div>
            </div>

            {recentProjects.length === 0 ? (
              <div className="py-12 rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 flex flex-col items-center justify-center text-center gap-2">
                <FolderOpen className="w-6 h-6 text-zinc-600" />
                <div className="text-xs text-zinc-400">
                  No recent projects yet. Create a new project or load a `.manimora` file.
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {recentProjects.map((rp) => (
                  <button
                    key={rp.filePath}
                    type="button"
                    onClick={() => handleOpenRecent(rp)}
                    title={rp.filePath}
                    className="p-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800/90 border border-zinc-800 hover:border-teal-500/60 text-left transition-colors space-y-1"
                  >
                    <div className="text-sm font-semibold text-zinc-100 truncate">
                      {rp.name}
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate">
                      {rp.filePath}
                    </div>
                    <div className="text-[10px] text-zinc-500 pt-1">
                      {new Date(rp.updatedAt).toLocaleString()}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 5. Starter Templates */}
          <div className="space-y-3 pt-2">
            <div className="text-xs font-semibold text-zinc-300">
              Starter Templates
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  const data = createStarterTemplateProject('tiktok_math');
                  loadProject(data, null);
                  onEnterEditor();
                }}
                className="p-4 rounded-xl bg-zinc-900 hover:bg-zinc-800/90 border border-zinc-800 hover:border-teal-500/60 text-left transition-colors space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-100">
                    TikTok Math Hook (9:16)
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 font-medium">
                    Algebra
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400">
                  Background grid + 2-step Equation Morph + Whoosh SFX on A1.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  const data = createStarterTemplateProject('calculus_plot');
                  loadProject(data, null);
                  onEnterEditor();
                }}
                className="p-4 rounded-xl bg-zinc-900 hover:bg-zinc-800/90 border border-zinc-800 hover:border-sky-500/60 text-left transition-colors space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-100">
                    Calculus Curve &amp; Integral (3:4)
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 font-medium">
                    Calculus
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400">
                  Function plotter with shaded integral area and moving tangent line.
                </p>
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
