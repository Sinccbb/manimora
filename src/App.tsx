import React, { useEffect, useState } from 'react';
import { TopBar } from './components/layout/TopBar';
import { StartScreen } from './components/layout/StartScreen';
import { MediaLibraryPanel } from './components/media/MediaLibraryPanel';
import { PreviewMonitorPanel } from './components/preview/PreviewMonitorPanel';
import { InspectorPanel } from './components/inspector/InspectorPanel';
import { TimelinePanel } from './components/timeline/TimelinePanel';
import { useProjectStore } from './store/projectStore';
import type { ProjectData } from './types/project';
import { validateProjectData } from './utils/projectIO';

export const App: React.FC = () => {
  const [showStartScreen, setShowStartScreen] = useState(true);
  const [timelineHeight, setTimelineHeight] = useState(290);
  const [leftWidth, setLeftWidth] = useState(310);
  const [rightWidth, setRightWidth] = useState(330);
  const [verticalPreviewWidth, setVerticalPreviewWidth] = useState(440);
  const [recoveryCandidate, setRecoveryCandidate] = useState<{
    data: ProjectData;
    updatedAt?: number;
  } | null>(null);

  const setCapabilities = useProjectStore((s) => s.setCapabilities);
  const loadProject = useProjectStore((s) => s.loadProject);
  const layoutMode = useProjectStore((s) => s.layoutMode);
  const width = useProjectStore((s) => s.project.settings.width);
  const height = useProjectStore((s) => s.project.settings.height);

  const isVerticalLayout =
    layoutMode === 'vertical-right' ||
    (layoutMode === 'auto' && height > width);

  useEffect(() => {
    window.manimora?.probeEnvironment().then(setCapabilities).catch(() => {});
    window.manimora
      ?.loadAutosave()
      .then((res) => {
        if (res.exists && res.data && validateProjectData(res.data)) {
          if (Object.keys(res.data.clips || {}).length > 0) {
            setRecoveryCandidate({ data: res.data, updatedAt: res.updatedAt });
          }
        }
      })
      .catch(() => {});
  }, [setCapabilities]);

  // Periodic background Auto-Save every 30s when there are unsaved changes
  useEffect(() => {
    const id = setInterval(() => {
      const st = useProjectStore.getState();
      if (st.dirty && Object.keys(st.project.clips).length > 0) {
        window.manimora?.autosaveProject(st.project).catch(() => {});
      }
    }, 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput) return;

      const state = useProjectStore.getState();

      if (e.code === 'Space') {
        e.preventDefault();
        state.setIsPlaying(!state.isPlaying);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (state.selectedTransitionId) {
          state.deleteTransition();
        } else if (e.shiftKey) {
          state.rippleDeleteClip();
        } else {
          state.deleteClip();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        state.cutClip();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        state.copyClip();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        state.pasteClip();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        state.duplicateClip();
      } else if (e.altKey && e.key === '[' && state.selectedClipId) {
        e.preventDefault();
        state.trimClipEdgeToPlayhead(state.selectedClipId, 'start');
      } else if (e.altKey && e.key === ']' && state.selectedClipId) {
        e.preventDefault();
        state.trimClipEdgeToPlayhead(state.selectedClipId, 'end');
      } else if (e.key.toLowerCase() === 'e' && !e.ctrlKey && !e.metaKey) {
        state.toggleClipDisabled();
      } else if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey) {
        state.setSnapEnabled(!state.snapEnabled);
      } else if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        state.addOrToggleMarkerAtPlayhead();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Home') {
        e.preventDefault();
        state.centerClipOnCanvas();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) state.redo();
        else state.undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        state.redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        state.splitClipAtPlayhead();
      } else if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        state.splitClipAtPlayhead();
      } else if (e.key === 'ArrowLeft' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const fps = state.project.settings.fps || 30;
        const step = e.shiftKey ? 1.0 : 1 / fps;
        state.setIsPlaying(false);
        state.setPlayheadTime(Math.max(0, state.playheadTime - step));
      } else if (e.key === 'ArrowRight' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const fps = state.project.settings.fps || 30;
        const step = e.shiftKey ? 1.0 : 1 / fps;
        state.setIsPlaying(false);
        state.setPlayheadTime(
          Math.min(state.project.settings.duration, state.playheadTime + step)
        );
      } else if (e.key === 'Home' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        state.setIsPlaying(false);
        state.setPlayheadTime(0);
      } else if (e.key === 'End' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        state.setIsPlaying(false);
        const clips = Object.values(state.project.clips);
        const end = clips.reduce((max, c) => Math.max(max, c.startTime + c.duration), 0);
        state.setPlayheadTime(end);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        window.manimora
          ?.saveProjectDialog(state.project, state.filePath, e.shiftKey)
          .then((res) => {
            if (!res.canceled && res.filePath) {
              state.markSaved(res.filePath);
            }
          });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        window.manimora?.openProjectDialog().then((res) => {
          if (!res.canceled && res.data && validateProjectData(res.data)) {
            state.loadProject(res.data, res.filePath ?? null);
          }
        });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        if (!state.dirty || window.confirm('Start a new project? Unsaved changes will be lost.')) {
          state.newProject();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const startResize = (
    axis: 'x-left' | 'x-right' | 'x-vpreview' | 'y-timeline',
    e: React.MouseEvent
  ) => {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const initLeft = leftWidth;
    const initRight = rightWidth;
    const initVPreview = verticalPreviewWidth;
    const initTimeline = timelineHeight;

    const onMove = (ev: MouseEvent) => {
      if (axis === 'x-left') {
        setLeftWidth(Math.min(540, Math.max(240, initLeft + (ev.clientX - startX))));
      } else if (axis === 'x-right') {
        setRightWidth(Math.min(520, Math.max(260, initRight - (ev.clientX - startX))));
      } else if (axis === 'x-vpreview') {
        setVerticalPreviewWidth(
          Math.min(700, Math.max(320, initVPreview - (ev.clientX - startX)))
        );
      } else {
        setTimelineHeight(
          Math.min(540, Math.max(190, initTimeline - (ev.clientY - startY)))
        );
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  if (showStartScreen) {
    return (
      <StartScreen
        recoveryCandidate={recoveryCandidate}
        onDismissRecovery={() => setRecoveryCandidate(null)}
        onEnterEditor={() => setShowStartScreen(false)}
      />
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-zinc-950 text-zinc-100 overflow-hidden">
      <TopBar onGoHome={() => setShowStartScreen(true)} />

      {recoveryCandidate && (
        <div className="px-3 py-1.5 bg-amber-500/15 border-b border-amber-500/40 flex items-center justify-between text-xs text-amber-200 shrink-0">
          <span>
            Unsaved auto-saved session found
            {recoveryCandidate.updatedAt
              ? ` (${new Date(recoveryCandidate.updatedAt).toLocaleTimeString()})`
              : ''}
            . Restore your previous work?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                loadProject(recoveryCandidate.data, null);
                setRecoveryCandidate(null);
              }}
              className="px-2.5 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold"
            >
              Restore Session
            </button>
            <button
              type="button"
              onClick={() => {
                window.manimora?.clearAutosave().catch(() => {});
                setRecoveryCandidate(null);
              }}
              className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {isVerticalLayout ? (
        /* Filmora Vertical Docking Mode: Left/Center (Media + Inspector + Timeline) | Right Full-Height Preview */
        <div className="flex-1 flex min-h-0">
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            <div className="flex-1 flex min-h-0">
              <div style={{ width: `${leftWidth}px` }} className="shrink-0 min-h-0">
                <MediaLibraryPanel />
              </div>
              <div
                onMouseDown={(e) => startResize('x-left', e)}
                className="w-1 bg-zinc-900 hover:bg-teal-500/60 cursor-col-resize shrink-0 transition-colors"
              />
              <div className="flex-1 min-w-0 min-h-0">
                <InspectorPanel />
              </div>
            </div>

            <div
              onMouseDown={(e) => startResize('y-timeline', e)}
              className="h-1 bg-zinc-900 hover:bg-teal-500/60 cursor-row-resize shrink-0 transition-colors"
            />

            <div style={{ height: `${timelineHeight}px` }} className="shrink-0 min-h-0">
              <TimelinePanel />
            </div>
          </div>

          <div
            onMouseDown={(e) => startResize('x-vpreview', e)}
            className="w-1 bg-zinc-900 hover:bg-teal-500/60 cursor-col-resize shrink-0 transition-colors"
          />

          <div
            style={{ width: `${verticalPreviewWidth}px` }}
            className="shrink-0 min-h-0 border-l border-zinc-800"
          >
            <PreviewMonitorPanel />
          </div>
        </div>
      ) : (
        /* Standard Widescreen Mode: Top (Media | Preview | Inspector) / Bottom (Timeline) */
        <>
          <div className="flex-1 flex min-h-0">
            <div style={{ width: `${leftWidth}px` }} className="shrink-0 min-h-0">
              <MediaLibraryPanel />
            </div>
            <div
              onMouseDown={(e) => startResize('x-left', e)}
              className="w-1 bg-zinc-900 hover:bg-teal-500/60 cursor-col-resize shrink-0 transition-colors"
            />

            <div className="flex-1 min-w-0 min-h-0">
              <PreviewMonitorPanel />
            </div>

            <div
              onMouseDown={(e) => startResize('x-right', e)}
              className="w-1 bg-zinc-900 hover:bg-teal-500/60 cursor-col-resize shrink-0 transition-colors"
            />
            <div style={{ width: `${rightWidth}px` }} className="shrink-0 min-h-0">
              <InspectorPanel />
            </div>
          </div>

          <div
            onMouseDown={(e) => startResize('y-timeline', e)}
            className="h-1 bg-zinc-900 hover:bg-teal-500/60 cursor-row-resize shrink-0 transition-colors"
          />

          <div style={{ height: `${timelineHeight}px` }} className="shrink-0 min-h-0">
            <TimelinePanel />
          </div>
        </>
      )}
    </div>
  );
};

export default App;
