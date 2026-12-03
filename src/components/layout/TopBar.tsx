import React, { useState } from 'react';
import {
  Columns2,
  Download,
  FilePlus2,
  FolderOpen,
  LayoutPanelLeft,
  Redo2,
  Save,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import { validateProjectData } from '../../utils/projectIO';
import { ExportModal } from '../export/ExportModal';

const ASPECT_PRESETS = [
  { label: '9:16 TikTok', width: 1080, height: 1920 },
  { label: '3:4 Edu (1440×1920)', width: 1440, height: 1920 },
  { label: '3:4 (1080×1440)', width: 1080, height: 1440 },
  { label: '16:9 YouTube', width: 1920, height: 1080 },
];

export const TopBar: React.FC = () => {
  const [showExport, setShowExport] = useState(false);

  const project = useProjectStore((s) => s.project);
  const filePath = useProjectStore((s) => s.filePath);
  const dirty = useProjectStore((s) => s.dirty);
  const pastCount = useProjectStore((s) => s.past.length);
  const futureCount = useProjectStore((s) => s.future.length);
  const capabilities = useProjectStore((s) => s.capabilities);
  const layoutMode = useProjectStore((s) => s.layoutMode);

  const newProject = useProjectStore((s) => s.newProject);
  const loadProject = useProjectStore((s) => s.loadProject);
  const markSaved = useProjectStore((s) => s.markSaved);
  const setAspectRatio = useProjectStore((s) => s.setAspectRatio);
  const setLayoutMode = useProjectStore((s) => s.setLayoutMode);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);

  const isVerticalRatio = project.settings.height > project.settings.width;
  const effectiveVerticalLayout =
    layoutMode === 'vertical-right' ||
    (layoutMode === 'auto' && isVerticalRatio);

  const toggleLayout = () => {
    setLayoutMode(effectiveVerticalLayout ? 'standard' : 'vertical-right');
  };

  const handleSave = async () => {
    if (!window.manimora) return;
    const res = await window.manimora.saveProjectDialog(project, filePath);
    if (!res.canceled && res.filePath) {
      markSaved(res.filePath);
    } else if (res.error) {
      alert(`Save failed: ${res.error}`);
    }
  };

  const handleOpen = async () => {
    if (!window.manimora) return;
    const res = await window.manimora.openProjectDialog();
    if (!res.canceled && res.data) {
      if (validateProjectData(res.data)) {
        loadProject(res.data, res.filePath ?? null);
      } else {
        alert('Invalid ManiMora project file.');
      }
    } else if (res.error) {
      alert(`Open failed: ${res.error}`);
    }
  };

  return (
    <>
      <header className="h-11 bg-zinc-900 border-b border-zinc-800 px-3 flex items-center justify-between select-none shrink-0 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-6 h-6 rounded-md bg-gradient-to-br from-teal-400 to-cyan-600 flex items-center justify-center shadow-sm">
              <Sparkles className="w-3.5 h-3.5 text-zinc-950" />
            </div>
            <span className="font-semibold text-sm tracking-tight text-zinc-100">
              ManiMora
            </span>
          </div>

          <div className="h-4 w-px bg-zinc-800" />

          <div className="flex items-center gap-0.5">
            <button
              onClick={newProject}
              title="New Project"
              className="px-2 py-1 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800 rounded flex items-center gap-1 transition-colors"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              New
            </button>
            <button
              onClick={handleOpen}
              title="Open Project (.manimora.json)"
              className="px-2 py-1 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800 rounded flex items-center gap-1 transition-colors"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Open
            </button>
            <button
              onClick={handleSave}
              title="Save Project (Ctrl+S)"
              className="px-2 py-1 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800 rounded flex items-center gap-1 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              Save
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

          <span className="text-xs text-zinc-400 truncate max-w-[140px] hidden 2xl:inline">
            {project.settings.name}
            {dirty ? ' *' : ''}
          </span>
        </div>

        {/* 1-Click Aspect Ratio Switcher + Dockable Layout Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-0.5 bg-zinc-950 p-0.5 rounded-lg border border-zinc-800">
            {ASPECT_PRESETS.map((ap) => {
              const active =
                project.settings.width === ap.width &&
                project.settings.height === ap.height;
              return (
                <button
                  key={ap.label}
                  onClick={() => setAspectRatio(ap.width, ap.height)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-teal-500 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {ap.label}
                </button>
              );
            })}
          </div>

          <button
            onClick={toggleLayout}
            title="Toggle Vertical Right Preview vs Standard Layout"
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 transition-colors ${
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
            Layout: {effectiveVerticalLayout ? 'Vertical Split' : 'Standard'}
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {capabilities && (
            <div className="hidden xl:flex items-center gap-1.5 text-[11px]">
              <span
                className={`px-2 py-0.5 rounded-full border ${
                  capabilities.ffmpegAvailable
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                }`}
              >
                FFmpeg {capabilities.ffmpegAvailable ? 'OK' : 'Missing'}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full border ${
                  capabilities.manimAvailable
                    ? 'border-teal-500/30 bg-teal-500/10 text-teal-300'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                }`}
              >
                Manim {capabilities.manimAvailable ? 'OK' : 'Missing'}
              </span>
            </div>
          )}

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
    </>
  );
};
