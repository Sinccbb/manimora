import React, { useState } from 'react';
import {
  Columns2,
  Download,
  FilePlus2,
  FolderOpen,
  HelpCircle,
  Home,
  LayoutPanelLeft,
  Loader2,
  Redo2,
  Save,
  SaveAll,
  SlidersHorizontal,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import { validateProjectData } from '../../utils/projectIO';
import { CollabModal } from '../collab/CollabModal';
import { ExportModal } from '../export/ExportModal';

const ASPECT_PRESETS = [
  { label: '9:16', title: '9:16 TikTok / Reels (1080×1920)', width: 1080, height: 1920 },
  { label: '3:4 Edu', title: '3:4 Edu (1440×1920)', width: 1440, height: 1920 },
  { label: '3:4', title: '3:4 Portrait (1080×1440)', width: 1080, height: 1440 },
  { label: '16:9', title: '16:9 YouTube (1920×1080)', width: 1920, height: 1080 },
];

interface TopBarProps {
  onGoHome?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onGoHome }) => {
  const [showExport, setShowExport] = useState(false);
  const [showCollab, setShowCollab] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showCustomRatio, setShowCustomRatio] = useState(false);
  const [customW, setCustomW] = useState(1080);
  const [customH, setCustomH] = useState(1080);

  const project = useProjectStore((s) => s.project);
  const filePath = useProjectStore((s) => s.filePath);
  const dirty = useProjectStore((s) => s.dirty);
  const pastCount = useProjectStore((s) => s.past.length);
  const futureCount = useProjectStore((s) => s.future.length);
  const capabilities = useProjectStore((s) => s.capabilities);
  const collabStatus = useProjectStore((s) => s.collabStatus);
  const collabPeerCount = useProjectStore((s) => Object.keys(s.collabPeers).length);
  const layoutMode = useProjectStore((s) => s.layoutMode);

  const newProject = useProjectStore((s) => s.newProject);
  const loadProject = useProjectStore((s) => s.loadProject);
  const markSaved = useProjectStore((s) => s.markSaved);
  const setProjectName = useProjectStore((s) => s.setProjectName);
  const setAspectRatio = useProjectStore((s) => s.setAspectRatio);
  const setLayoutMode = useProjectStore((s) => s.setLayoutMode);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);

  const renderingScenesCount =
    Object.values(project.clips).filter(
      (c) => c.kind === 'manim' && c.manim?.renderStatus === 'rendering'
    ).length +
    Object.values(project.transitions ?? {}).filter(
      (tr) => tr.morphStatus === 'rendering'
    ).length;

  const isVerticalRatio = project.settings.height > project.settings.width;
  const effectiveVerticalLayout =
    layoutMode === 'vertical-right' ||
    (layoutMode === 'auto' && isVerticalRatio);

  const toggleLayout = () => {
    setLayoutMode(effectiveVerticalLayout ? 'standard' : 'vertical-right');
  };

  const handleNew = () => {
    if (dirty && !window.confirm('Start a new project? Unsaved changes will be lost.')) {
      return;
    }
    newProject();
  };

  const handleSave = async (saveAs = false) => {
    if (!window.manimora) return;
    const res = await window.manimora.saveProjectDialog(project, filePath, saveAs);
    if (!res.canceled && res.filePath) {
      markSaved(res.filePath);
    } else if (res.error) {
      alert(`Save failed: ${res.error}`);
    }
  };

  const handleOpen = async () => {
    if (!window.manimora) return;
    if (
      dirty &&
      !window.confirm('Open another project? Unsaved changes in the current project will be lost.')
    ) {
      return;
    }
    const res = await window.manimora.openProjectDialog();
    if (!res.canceled && res.data) {
      if (validateProjectData(res.data)) {
        loadProject(res.data, res.filePath ?? null);
      } else {
        alert('Invalid ManiMora project file (.manimora).');
      }
    } else if (res.error) {
      alert(`Open failed: ${res.error}`);
    }
  };

  return (
    <>
      <header className="min-h-11 bg-zinc-900 border-b border-zinc-800 px-3 py-1 flex flex-wrap items-center justify-between select-none shrink-0 gap-2">
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-2 shrink-0">
            <img
              src="./icon.png"
              alt="Manimora"
              className="w-6 h-6 rounded-md shadow-sm object-contain"
            />
            <span className="font-semibold text-sm tracking-tight text-zinc-100">
              Manimora
            </span>
          </div>

          <div className="h-4 w-px bg-zinc-800" />

          <div className="flex items-center gap-0.5">
            {onGoHome && (
              <button
                onClick={onGoHome}
                title="Back to Start Screen"
                className="p-1.5 text-zinc-300 hover:text-white hover:bg-zinc-800 rounded transition-colors"
              >
                <Home className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={handleNew}
              title="New Project (Ctrl+N)"
              className="px-2 py-1 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800 rounded flex items-center gap-1 transition-colors"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              New
            </button>
            <button
              onClick={handleOpen}
              title="Open ManiMora Project (.manimora) — Ctrl+O"
              className="px-2 py-1 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800 rounded flex items-center gap-1 transition-colors"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Open
            </button>
            <button
              onClick={() => handleSave(false)}
              title={
                filePath
                  ? `Save (${filePath}) — Ctrl+S`
                  : 'Save Project (.manimora) — Ctrl+S'
              }
              className={`px-2 py-1 text-xs rounded flex items-center gap-1 transition-colors ${
                dirty
                  ? 'text-teal-300 bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30'
                  : 'text-zinc-300 hover:text-white hover:bg-zinc-800'
              }`}
            >
              <Save className="w-3.5 h-3.5" />
              Save{dirty ? '*' : ''}
            </button>
            <button
              onClick={() => handleSave(true)}
              title="Save Project As (.manimora) — Ctrl+Shift+S"
              className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded transition-colors"
            >
              <SaveAll className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-4 w-px bg-zinc-800" />

          <div className="flex items-center gap-0.5">
            <button
              onClick={undo}
              disabled={pastCount === 0}
              title="Undo (Ctrl+Z)"
              className="p-1.5 text-zinc-300 hover:text-white hover:bg-zinc-800 disabled:opacity-35 disabled:pointer-events-none rounded transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={redo}
              disabled={futureCount === 0}
              title="Redo (Ctrl+Y)"
              className="p-1.5 text-zinc-300 hover:text-white hover:bg-zinc-800 disabled:opacity-35 disabled:pointer-events-none rounded transition-colors"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <input
            type="text"
            value={project.settings.name}
            onChange={(e) => setProjectName(e.target.value)}
            title="Project Name (saved as .manimora)"
            className="text-xs text-zinc-300 bg-zinc-950/70 border border-zinc-800 focus:border-teal-500 outline-none rounded px-2 py-0.5 w-32 hidden 2xl:inline-block"
          />
        </div>

        {/* 1-Click Aspect Ratio Switcher + Custom + Dockable Layout Toggle */}
        <div className="flex items-center gap-2 shrink-0 relative">
          <div className="flex items-center gap-0.5 bg-zinc-950 p-0.5 rounded-lg border border-zinc-800">
            {ASPECT_PRESETS.map((ap) => {
              const active =
                project.settings.width === ap.width &&
                project.settings.height === ap.height;
              return (
                <button
                  key={ap.label}
                  title={ap.title}
                  onClick={() => {
                    setShowCustomRatio(false);
                    setAspectRatio(ap.width, ap.height);
                  }}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-teal-500 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {ap.label}
                </button>
              );
            })}
            {(() => {
              const isPreset = ASPECT_PRESETS.some(
                (ap) =>
                  project.settings.width === ap.width &&
                  project.settings.height === ap.height
              );
              return (
                <button
                  type="button"
                  onClick={() => {
                    setCustomW(project.settings.width);
                    setCustomH(project.settings.height);
                    setShowCustomRatio(!showCustomRatio);
                  }}
                  title="Custom Aspect Ratio"
                  className={`px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 transition-colors ${
                    !isPreset
                      ? 'bg-teal-500 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  {!isPreset
                    ? `${project.settings.width}×${project.settings.height}`
                    : 'Custom'}
                </button>
              );
            })()}
          </div>

          {showCustomRatio && (
            <div className="absolute top-9 left-0 z-50 p-2.5 rounded-xl bg-zinc-900 border border-zinc-700 shadow-2xl flex items-center gap-1.5 text-xs">
              <input
                type="number"
                min={320}
                max={3840}
                step={10}
                value={customW}
                onChange={(e) => setCustomW(Number(e.target.value) || 1080)}
                className="w-16 bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 text-zinc-100 font-mono text-right outline-none"
              />
              <span className="text-zinc-500">×</span>
              <input
                type="number"
                min={320}
                max={3840}
                step={10}
                value={customH}
                onChange={(e) => setCustomH(Number(e.target.value) || 1080)}
                className="w-16 bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 text-zinc-100 font-mono text-right outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const w = Math.min(3840, Math.max(320, Math.round(customW) || 1080));
                  const h = Math.min(3840, Math.max(320, Math.round(customH) || 1080));
                  setAspectRatio(w, h);
                  setShowCustomRatio(false);
                }}
                className="px-2 py-0.5 rounded bg-teal-500 hover:bg-teal-400 text-zinc-950 font-semibold"
              >
                Apply
              </button>
            </div>
          )}

          <button
            onClick={toggleLayout}
            title="Toggle Vertical Right Preview vs Standard Layout"
            className={`px-2 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
              effectiveVerticalLayout
                ? 'border-teal-500/40 bg-teal-500/15 text-teal-300'
                : 'border-zinc-700 bg-zinc-800/80 text-zinc-300 hover:text-white'
            }`}
          >
            {effectiveVerticalLayout ? (
              <Columns2 className="w-3.5 h-3.5" />
            ) : (
              <LayoutPanelLeft className="w-3.5 h-3.5" />
            )}
            <span className="hidden xl:inline">
              {effectiveVerticalLayout ? 'Vertical' : 'Standard'}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {renderingScenesCount > 0 && (
            <span
              title="Manim background render queue"
              className="px-2 py-0.5 rounded-full bg-teal-500/15 border border-teal-500/40 text-teal-300 text-[11px] font-medium flex items-center gap-1.5"
            >
              <Loader2 className="w-3 h-3 animate-spin" />
              Rendering {renderingScenesCount}...
            </span>
          )}

          {capabilities && (
            <div className="hidden xl:flex items-center gap-1.5 text-[11px]">
              <span className="px-2 py-0.5 rounded bg-zinc-950 border border-zinc-800 text-zinc-300 flex items-center gap-1.5">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    capabilities.ffmpegAvailable ? 'bg-teal-400' : 'bg-rose-500'
                  }`}
                />
                FFmpeg {capabilities.ffmpegAvailable ? 'OK' : 'Missing'}
              </span>
              <span className="px-2 py-0.5 rounded bg-zinc-950 border border-zinc-800 text-zinc-300 flex items-center gap-1.5">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    capabilities.manimAvailable ? 'bg-teal-400' : 'bg-amber-400'
                  }`}
                />
                Manim {capabilities.manimAvailable ? 'OK' : 'Missing'}
              </span>
            </div>
          )}

          <button
            onClick={() => setShowCollab(true)}
            title={
              collabStatus === 'offline'
                ? 'Edit Bareng / Live Collab'
                : `Live Collab (${collabPeerCount + 1} online)`
            }
            className={`relative w-7 h-7 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
              collabStatus !== 'offline'
                ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            {collabStatus !== 'offline' && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-zinc-900" />
            )}
          </button>

          <button
            onClick={() => setShowHelp(true)}
            title="Beginner Guide & Keyboard Shortcuts"
            className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setShowExport(true)}
            className="px-3 py-1 rounded-lg bg-teal-500 hover:bg-teal-400 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow"
          >
            <Download className="w-3.5 h-3.5" />
            Export Video
          </button>
        </div>
      </header>

      {showExport && <ExportModal onClose={() => setShowExport(false)} />}
      <CollabModal open={showCollab} onClose={() => setShowCollab(false)} />

      {showHelp && (
        <div
          onClick={() => setShowHelp(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg w-full rounded-2xl bg-zinc-900 border border-zinc-700 p-5 space-y-4 shadow-2xl text-xs text-zinc-300"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
              <h2 className="text-sm font-semibold text-white">
                ManiMora Quick Guide &amp; Shortcuts
              </h2>
              <button
                onClick={() => setShowHelp(false)}
                className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 leading-relaxed">
              <p>
                <strong className="text-teal-300">1. Math Magic (Zero Coding):</strong>{' '}
                Pick any math template on the left panel. Edit formulas directly in the bar above the Play button or inside Inspector &rarr; Easy Form.
              </p>
              <p>
                <strong className="text-teal-300">2. Timeline Timing Dividers:</strong>{' '}
                Drag the dashed vertical lines inside any Manim clip to adjust <code className="text-zinc-100">In | Hold | Out</code> or equation steps (<code className="text-zinc-100">S1 | S2</code>).
              </p>
              <p>
                <strong className="text-teal-300">3. Glue Transitions:</strong>{' '}
                Open <strong>Transitions</strong> and drag a transition between two clips (or click <strong>+ Glue</strong>). It snaps and glues both clips together so they move as one unit. Delete the transition pill to separate them again.
              </p>
              <p>
                <strong className="text-teal-300">4. Save &amp; Reopen (.manimora):</strong>{' '}
                Press <code className="text-zinc-100">Ctrl+S</code> to save your project as a <code className="text-teal-300">.manimora</code> file and reopen it anytime via <strong>Open</strong> (<code className="text-zinc-100">Ctrl+O</code>).
              </p>
            </div>
            <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-zinc-800 text-[11px]">
              <div><kbd className="px-1.5 py-0.5 bg-zinc-800 rounded text-zinc-100">Space</kbd> Play / Pause</div>
              <div><kbd className="px-1.5 py-0.5 bg-zinc-800 rounded text-zinc-100">M</kbd> Add / Remove Marker</div>
              <div><kbd className="px-1.5 py-0.5 bg-zinc-800 rounded text-zinc-100">Ctrl+B</kbd> Split Clip</div>
              <div><kbd className="px-1.5 py-0.5 bg-zinc-800 rounded text-zinc-100">Del</kbd> Delete Clip / Unglue</div>
              <div><kbd className="px-1.5 py-0.5 bg-zinc-800 rounded text-zinc-100">Ctrl+S</kbd> Save .manimora</div>
              <div><kbd className="px-1.5 py-0.5 bg-zinc-800 rounded text-zinc-100">Ctrl+O</kbd> Open .manimora</div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
