import React, { useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  FileText,
  Film,
  FunctionSquare,
  Image as ImageIcon,
  Layers,
  Music,
  Play,
  Plus,
  Shapes,
  Square,
  Trash2,
  Type,
  Upload,
  Volume2,
} from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import { MANIM_PRESETS, SHAPE_CATALOG } from '../../utils/manimPresets';
import { triggerManimRenderNow } from '../../utils/manimRenderTrigger';
import {
  deleteSavedPreset,
  loadSavedPresets,
  parseSrtContent,
  saveClipAsPreset,
  type SavedClipPreset,
} from '../../utils/savedPresets';
import { formatDurationShort } from '../../utils/time';
import { TRANSITION_PRESETS, type TransitionPreset } from '../../utils/transitions';

type MediaTab = 'manim' | 'shapes' | 'media' | 'stock' | 'audio' | 'transitions' | 'text';

function renderShapePreviewSvg(kind: string, color: string) {
  const common = {
    stroke: color,
    fill: color,
    fillOpacity: 0.22,
    strokeWidth: 2.2,
  };
  switch (kind) {
    case 'square':
      return <rect x="7" y="7" width="22" height="22" rx="1.5" {...common} />;
    case 'rectangle':
      return <rect x="4" y="10" width="28" height="16" rx="1.5" {...common} />;
    case 'triangle':
      return <polygon points="18,6 31,29 5,29" {...common} />;
    case 'diamond':
      return <polygon points="18,5 31,18 18,31 5,18" {...common} />;
    case 'pentagon':
      return <polygon points="18,5 30,14 25,29 11,29 6,14" {...common} />;
    case 'hexagon':
      return <polygon points="18,5 29,11.5 29,24.5 18,31 7,24.5 7,11.5" {...common} />;
    case 'star':
      return (
        <polygon
          points="18,4 21.8,13.2 31.6,14 24.1,20.5 26.4,30.2 18,25 9.6,30.2 11.9,20.5 4.4,14 14.2,13.2"
          {...common}
        />
      );
    case 'arrow':
      return (
        <g stroke={color} strokeWidth={2.5} fill={color} strokeLinecap="round" strokeLinejoin="round">
          <line x1="5" y1="18" x2="27" y2="18" />
          <polyline points="22,12 29,18 22,24" fill="none" />
        </g>
      );
    case 'circle':
    default:
      return <circle cx="18" cy="18" r="11" {...common} />;
  }
}

const BUILTIN_AUDIO_ITEMS = [
  {
    id: 'audio_whoosh',
    name: 'Whoosh',
    category: 'Sound Effect' as const,
    filePath: 'audio/whoosh.wav',
    duration: 0.6,
  },
  {
    id: 'audio_ding',
    name: 'Ding',
    category: 'Sound Effect' as const,
    filePath: 'audio/ding.wav',
    duration: 0.8,
  },
  {
    id: 'audio_pop',
    name: 'Pop',
    category: 'Sound Effect' as const,
    filePath: 'audio/pop.wav',
    duration: 0.2,
  },
  {
    id: 'audio_soft_click',
    name: 'Soft Click',
    category: 'Sound Effect' as const,
    filePath: 'audio/soft-click.wav',
    duration: 0.15,
  },
  {
    id: 'audio_calm_ambient',
    name: 'Calm Math Ambient',
    category: 'Music' as const,
    filePath: 'audio/calm-math-ambient.wav',
    duration: 12.0,
  },
  {
    id: 'audio_focus_pulse',
    name: 'Minimal Focus Pulse',
    category: 'Music' as const,
    filePath: 'audio/minimal-focus-pulse.wav',
    duration: 12.0,
  },
];

export const MediaLibraryPanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<MediaTab>('manim');
  const [importing, setImporting] = useState(false);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [savedPresets, setSavedPresets] = useState<SavedClipPreset[]>(() => loadSavedPresets());
  const [srtMessage, setSrtMessage] = useState<string | null>(null);
  const tabStripRef = useRef<HTMLDivElement>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const srtInputRef = useRef<HTMLInputElement | null>(null);

  const assets = useProjectStore((s) => s.project.assets);
  const selectedClip = useProjectStore((s) =>
    s.selectedClipId ? s.project.clips[s.selectedClipId] : undefined
  );
  const addAssets = useProjectStore((s) => s.addAssets);
  const addClipFromAsset = useProjectStore((s) => s.addClipFromAsset);
  const addManimClipFromPreset = useProjectStore((s) => s.addManimClipFromPreset);
  const addTextClip = useProjectStore((s) => s.addTextClip);
  const importSrtSubtitles = useProjectStore((s) => s.importSrtSubtitles);
  const addSavedPresetClip = useProjectStore((s) => s.addSavedPresetClip);
  const addTransition = useProjectStore((s) => s.addTransition);

  const handleQuickApplyTransition = (preset: TransitionPreset) => {
    const state = useProjectStore.getState();
    const { project, playheadTime, selectedClipId } = state;

    // Prefer track of selected clip, otherwise first visual track with >= 2 clips, else >= 1 clip
    const visualTrackIds = project.trackOrder.filter(
      (tid) => project.tracks[tid] && project.tracks[tid].kind !== 'audio' && !project.tracks[tid].locked
    );

    let chosenTrackId: string | null = null;
    if (selectedClipId && project.clips[selectedClipId]) {
      const trk = project.tracks[project.clips[selectedClipId].trackId];
      if (trk && trk.kind !== 'audio' && !trk.locked) chosenTrackId = trk.id;
    }
    if (!chosenTrackId) {
      chosenTrackId =
        visualTrackIds.find((tid) => project.tracks[tid].clipIds.length >= 2) ??
        visualTrackIds.find((tid) => project.tracks[tid].clipIds.length >= 1) ??
        null;
    }
    if (!chosenTrackId) return;

    const trackClips = project.tracks[chosenTrackId].clipIds
      .map((cid) => project.clips[cid])
      .filter(Boolean)
      .sort((a, b) => a.startTime - b.startTime);

    if (trackClips.length >= 2) {
      // Find the seam closest to playheadTime (or right after selectedClipId)
      let bestIdx = 0;
      if (selectedClipId) {
        const sIdx = trackClips.findIndex((c) => c.id === selectedClipId);
        if (sIdx >= 0 && sIdx < trackClips.length - 1) {
          bestIdx = sIdx;
        } else if (sIdx === trackClips.length - 1) {
          bestIdx = sIdx - 1;
        }
      } else {
        let minDist = Number.POSITIVE_INFINITY;
        for (let i = 0; i < trackClips.length - 1; i++) {
          const seam =
            (trackClips[i].startTime +
              trackClips[i].duration +
              trackClips[i + 1].startTime) /
            2;
          const d = Math.abs(playheadTime - seam);
          if (d < minDist) {
            minDist = d;
            bestIdx = i;
          }
        }
      }
      const left = trackClips[bestIdx];
      const right = trackClips[bestIdx + 1];
      const seam = left.startTime + left.duration;
      addTransition({
        trackId: chosenTrackId,
        kind: preset.kind,
        name: preset.name,
        placement: 'between',
        leftClipId: left.id,
        rightClipId: right.id,
        startTime: Math.max(0, seam - preset.defaultDuration / 2),
        duration: preset.defaultDuration,
      });
      return;
    }

    if (trackClips.length === 1) {
      const only = trackClips[0];
      addTransition({
        trackId: chosenTrackId,
        kind: preset.kind,
        name: preset.name,
        placement: 'end',
        leftClipId: only.id,
        startTime: Math.max(
          only.startTime,
          only.startTime + only.duration - preset.defaultDuration
        ),
        duration: preset.defaultDuration,
      });
    }
  };

  const handleImport = async () => {
    if (!window.manimora) return;
    setImporting(true);
    try {
      const res = await window.manimora.openMediaDialog();
      if (!res.canceled && res.assets.length > 0) {
        addAssets(res.assets);
      }
      if (res.errors.length > 0) {
        alert(
          res.errors.map((e) => `${e.filePath}: ${e.message}`).join('\n')
        );
      }
    } finally {
      setImporting(false);
    }
  };

  const handleAddPreset = (presetId: string) => {
    const clipId = addManimClipFromPreset(presetId);
    const st = useProjectStore.getState();
    if (st.renderMode !== 'manual') {
      triggerManimRenderNow(clipId, st.playbackQuality === 'full' ? 'high' : 'draft');
    }
  };

  const handleAddStockBackground = () => {
    const assetId = 'stock_dark_math_grid';
    if (!assets[assetId]) {
      addAssets([
        {
          id: assetId,
          name: 'Dark Math Grid',
          filePath: 'stock/dark-math-grid.jpg',
          kind: 'image',
          duration: 10,
          thumbnailDataUrl: './stock/dark-math-grid.jpg',
        },
      ]);
    }
    addClipFromAsset(assetId, 'track_v1', 0);
  };

  const handleToggleAudioPreview = (item: (typeof BUILTIN_AUDIO_ITEMS)[number]) => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    if (playingAudioId === item.id) {
      setPlayingAudioId(null);
      return;
    }
    const audio = new Audio(`./${item.filePath}`);
    previewAudioRef.current = audio;
    setPlayingAudioId(item.id);
    audio.onended = () => setPlayingAudioId(null);
    audio.play().catch(() => setPlayingAudioId(null));
  };

  const handleAddAudioItem = (item: (typeof BUILTIN_AUDIO_ITEMS)[number]) => {
    if (!assets[item.id]) {
      addAssets([
        {
          id: item.id,
          name: item.name,
          filePath: item.filePath,
          kind: 'audio',
          duration: item.duration,
          hasAudio: true,
        },
      ]);
    }
    addClipFromAsset(item.id, 'track_a1');
  };

  const scrollTabs = (dir: -1 | 1) => {
    tabStripRef.current?.scrollBy({ left: dir * 110, behavior: 'smooth' });
  };

  const assetList = Object.values(assets);

  return (
    <section className="h-full bg-zinc-900/90 border-r border-zinc-800 flex flex-col min-w-0">
      {/* Horizontally Scrollable Tab Bar */}
      <div className="flex items-center border-b border-zinc-800 pt-1.5 px-1 shrink-0 gap-0.5">
        <button
          type="button"
          onClick={() => scrollTabs(-1)}
          className="p-1 text-zinc-500 hover:text-zinc-200 shrink-0"
          title="Scroll tabs left"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <div
          ref={tabStripRef}
          onWheel={(e) => {
            if (e.deltaY !== 0) {
              e.currentTarget.scrollLeft += e.deltaY;
            }
          }}
          className="flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar"
        >
          <button
            onClick={() => setActiveTab('manim')}
            className={`px-2 py-1.5 text-xs font-medium rounded-t transition-colors flex items-center gap-1 shrink-0 ${
              activeTab === 'manim'
                ? 'bg-zinc-950 text-teal-400 border-t border-x border-zinc-800'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <FunctionSquare className="w-3.5 h-3.5" />
            Math Magic
          </button>
          <button
            onClick={() => setActiveTab('shapes')}
            className={`px-2 py-1.5 text-xs font-medium rounded-t transition-colors flex items-center gap-1 shrink-0 ${
              activeTab === 'shapes'
                ? 'bg-zinc-950 text-teal-400 border-t border-x border-zinc-800'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Shapes className="w-3.5 h-3.5" />
            Shapes
          </button>
          <button
            onClick={() => setActiveTab('media')}
            className={`px-2 py-1.5 text-xs font-medium rounded-t transition-colors flex items-center gap-1 shrink-0 ${
              activeTab === 'media'
                ? 'bg-zinc-950 text-teal-400 border-t border-x border-zinc-800'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            My Media
          </button>
          <button
            onClick={() => setActiveTab('stock')}
            className={`px-2 py-1.5 text-xs font-medium rounded-t transition-colors flex items-center gap-1 shrink-0 ${
              activeTab === 'stock'
                ? 'bg-zinc-950 text-teal-400 border-t border-x border-zinc-800'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Stock Media
          </button>
          <button
            onClick={() => setActiveTab('audio')}
            className={`px-2 py-1.5 text-xs font-medium rounded-t transition-colors flex items-center gap-1 shrink-0 ${
              activeTab === 'audio'
                ? 'bg-zinc-950 text-teal-400 border-t border-x border-zinc-800'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            Audio
          </button>
          <button
            onClick={() => setActiveTab('transitions')}
            className={`px-2 py-1.5 text-xs font-medium rounded-t transition-colors flex items-center gap-1 shrink-0 ${
              activeTab === 'transitions'
                ? 'bg-zinc-950 text-teal-400 border-t border-x border-zinc-800'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Transitions
          </button>
          <button
            onClick={() => setActiveTab('text')}
            className={`px-2 py-1.5 text-xs font-medium rounded-t transition-colors flex items-center gap-1 shrink-0 ${
              activeTab === 'text'
                ? 'bg-zinc-950 text-teal-400 border-t border-x border-zinc-800'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            Text
          </button>
        </div>

        <button
          type="button"
          onClick={() => scrollTabs(1)}
          className="p-1 text-zinc-500 hover:text-zinc-200 shrink-0"
          title="Scroll tabs right"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 bg-zinc-950/60">
        {activeTab === 'manim' && (
          <div className="space-y-2.5">
            <div className="text-[11px] text-zinc-400 leading-relaxed">
              Click or <strong className="text-zinc-200">drag &amp; drop</strong> any card onto a timeline track:
            </div>
            {MANIM_PRESETS.filter((p) => p.id !== 'shape_object').map((preset) => (
              <button
                key={preset.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(
                    'application/manimora-preset',
                    JSON.stringify({ presetId: preset.id })
                  );
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => handleAddPreset(preset.id)}
                className={`w-full text-left p-3 rounded-xl ${preset.accentGradient} border transition-colors group cursor-grab active:cursor-grabbing`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-100 truncate">
                    {preset.title}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-teal-500 text-zinc-950 font-semibold shrink-0">
                    {preset.badge}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
                  {preset.subtitle}
                </p>
              </button>
            ))}
          </div>
        )}

        {activeTab === 'shapes' && (
          <div className="space-y-3">
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Click or <strong className="text-zinc-200">drag onto the timeline</strong>. Put two shapes side-by-side and glue them with a <strong className="text-teal-300">Math Morph</strong> transition so one smoothly morphs into the other!
            </p>
            <div className="grid grid-cols-3 gap-2">
              {SHAPE_CATALOG.map((sh) => {
                const paramsOverride = {
                  shapeKind: sh.kind,
                  strokeColor: sh.color,
                  fillColor: sh.color,
                };
                return (
                  <button
                    key={sh.kind}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        'application/manimora-preset',
                        JSON.stringify({
                          presetId: 'shape_object',
                          paramsOverride,
                          customName: sh.name,
                        })
                      );
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => {
                      const clipId = addManimClipFromPreset(
                        'shape_object',
                        undefined,
                        undefined,
                        paramsOverride,
                        sh.name
                      );
                      triggerManimRenderNow(clipId, 'draft');
                    }}
                    className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-teal-500/70 hover:bg-zinc-800/80 flex flex-col items-center gap-1.5 cursor-grab active:cursor-grabbing transition-colors"
                  >
                    <svg viewBox="0 0 36 36" className="w-9 h-9">
                      {renderShapePreviewSvg(sh.kind, sh.color)}
                    </svg>
                    <span className="text-[11px] font-medium text-zinc-200">
                      {sh.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'media' && (
          <div className="space-y-3">
            <button
              onClick={handleImport}
              disabled={importing}
              className="w-full py-2 px-3 rounded-lg border border-dashed border-zinc-700 hover:border-teal-500/60 hover:bg-teal-500/5 text-xs text-zinc-300 flex items-center justify-center gap-2 transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-teal-400" />
              {importing ? 'Importing...' : 'Import Video, Audio, or Images'}
            </button>

            {assetList.length === 0 ? (
              <div className="text-center py-10 text-xs text-zinc-500">
                No media imported yet. Import a background video or screen recording above.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {assetList.map((asset) => (
                  <div
                    key={asset.id}
                    onDoubleClick={() => addClipFromAsset(asset.id)}
                    className="group relative bg-zinc-900 border border-zinc-800 hover:border-teal-500/50 rounded-lg overflow-hidden transition-colors"
                  >
                    <div className="aspect-video bg-zinc-950 flex items-center justify-center relative overflow-hidden">
                      {asset.thumbnailDataUrl ? (
                        <img
                          src={asset.thumbnailDataUrl}
                          alt={asset.name}
                          className="w-full h-full object-cover"
                        />
                      ) : asset.kind === 'audio' ? (
                        <Music className="w-6 h-6 text-amber-400/70" />
                      ) : asset.kind === 'image' ? (
                        <ImageIcon className="w-6 h-6 text-sky-400/70" />
                      ) : (
                        <Film className="w-6 h-6 text-teal-400/70" />
                      )}

                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-zinc-200">
                        {formatDurationShort(asset.duration)}
                      </span>

                      <button
                        onClick={() => addClipFromAsset(asset.id)}
                        title="Add to Timeline"
                        className="opacity-0 group-hover:opacity-100 absolute top-1.5 right-1.5 p-1 rounded bg-teal-500 text-zinc-950 hover:bg-teal-400 transition-opacity shadow"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="p-1.5">
                      <p className="text-[11px] font-medium text-zinc-200 truncate">
                        {asset.name}
                      </p>
                      <p className="text-[10px] text-zinc-500">
                        {asset.width && asset.height
                          ? `${asset.width}x${asset.height}`
                          : asset.kind.toUpperCase()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'stock' && (
          <div className="space-y-3">
            <p className="text-[11px] text-zinc-400">
              Built-in backgrounds ready for layering behind Manim clips:
            </p>
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
              <div className="aspect-video bg-zinc-950 relative">
                <img
                  src="./stock/dark-math-grid.jpg"
                  alt="Dark Math Grid"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-100 truncate">
                    Dark Math Grid (Default Background)
                  </div>
                  <div className="text-[10px] text-zinc-500">
                    10s Image • Inserts onto V1
                  </div>
                </div>
                <button
                  onClick={handleAddStockBackground}
                  className="px-2.5 py-1 rounded bg-teal-500 hover:bg-teal-400 text-zinc-950 text-xs font-semibold shrink-0"
                >
                  + Add to V1
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'audio' && (
          <div className="space-y-4">
            {(['Sound Effect', 'Music'] as const).map((cat) => (
              <div key={cat} className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                  {cat}
                </div>
                <div className="space-y-1.5">
                  {BUILTIN_AUDIO_ITEMS.filter((i) => i.category === cat).map(
                    (item) => {
                      const isPlayingItem = playingAudioId === item.id;
                      return (
                        <div
                          key={item.id}
                          className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <button
                              onClick={() => handleToggleAudioPreview(item)}
                              title={isPlayingItem ? 'Stop' : 'Preview'}
                              className="w-6 h-6 rounded-full bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 flex items-center justify-center text-zinc-200 shrink-0 transition-colors"
                            >
                              {isPlayingItem ? (
                                <Square className="w-2.5 h-2.5 fill-current" />
                              ) : (
                                <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                              )}
                            </button>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-zinc-100 truncate">
                                {item.name}
                              </div>
                              <div className="text-[10px] text-zinc-500">
                                {item.duration.toFixed(1)}s
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={() => handleAddAudioItem(item)}
                            className="px-2 py-1 rounded bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-[11px] font-medium text-zinc-200 transition-colors shrink-0"
                          >
                            + Add
                          </button>
                        </div>
                      );
                    }
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'transitions' && (
          <div className="space-y-4">
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Drag a transition between two clips (or click <strong className="text-zinc-200">+ Glue</strong>) to snap and glue them together seamlessly. Delete the transition anytime to separate them again.
            </p>

            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-purple-300">
                Video &amp; Overlay Transitions
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {TRANSITION_PRESETS.filter((t) => t.category === 'video').map((t) => (
                  <div
                    key={t.kind}
                    draggable
                    onDoubleClick={() => handleQuickApplyTransition(t)}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        'application/manimora-transition',
                        JSON.stringify(t)
                      );
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    title={t.description}
                    className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-purple-500/60 cursor-grab active:cursor-grabbing transition-colors flex items-center justify-between gap-1"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-zinc-100 truncate">
                        {t.name}
                      </div>
                      <div className="text-[10px] text-zinc-500 truncate">
                        {t.defaultDuration.toFixed(1)}s
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleQuickApplyTransition(t);
                      }}
                      title="Glue nearest two clips with this transition"
                      className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-purple-500 hover:text-white text-[10px] text-zinc-300 shrink-0"
                    >
                      + Glue
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                Math Morph Transitions (Manim)
              </div>
              <div className="space-y-1.5">
                {TRANSITION_PRESETS.filter((t) => t.category === 'manim').map((t) => (
                  <div
                    key={t.kind}
                    draggable
                    onDoubleClick={() => handleQuickApplyTransition(t)}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        'application/manimora-transition',
                        JSON.stringify(t)
                      );
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-teal-500/70 cursor-grab active:cursor-grabbing transition-colors flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-zinc-100 truncate">
                          {t.name}
                        </span>
                      </div>
                      <p className="text-[10px] text-zinc-400 mt-0.5 leading-snug">
                        {t.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleQuickApplyTransition(t);
                      }}
                      title="Auto-morph & glue two Manim clips"
                      className="px-2 py-1 rounded bg-teal-500/20 hover:bg-teal-500 hover:text-zinc-950 border border-teal-500/40 text-teal-200 text-[10px] font-semibold shrink-0 transition-colors"
                    >
                      + Glue
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'text' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-400">
                Text & Branding Presets
              </div>
              <div className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-zinc-200">Basic Title</p>
                  <p className="text-[11px] text-zinc-500">Clean centered text overlay</p>
                </div>
                <button
                  onClick={() => addTextClip('Sample Title')}
                  className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-teal-500 hover:text-zinc-950 text-xs text-zinc-200 transition-colors shrink-0"
                >
                  + Add
                </button>
              </div>

              <div className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-zinc-200">TikTok Hook Banner</p>
                  <p className="text-[11px] text-zinc-500">Bold top hook with pill background</p>
                </div>
                <button
                  onClick={() =>
                    addTextClip('Wait for the final step!', {
                      name: 'Hook Banner',
                      yOffsetRatio: -0.32,
                      textOverlay: {
                        fontSize: 48,
                        color: '#fef08a',
                        bgEnabled: true,
                        bgColor: '#0f172a',
                        bgOpacity: 0.85,
                        outlineEnabled: false,
                      },
                    })
                  }
                  className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-teal-500 hover:text-zinc-950 text-xs text-zinc-200 transition-colors shrink-0"
                >
                  + Add
                </button>
              </div>

              <div className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-zinc-200">Subtitle / Caption</p>
                  <p className="text-[11px] text-zinc-500">Bottom-safe caption with dark box</p>
                </div>
                <button
                  onClick={() =>
                    addTextClip('Subtitle text here...', {
                      name: 'Subtitle',
                      yOffsetRatio: 0.34,
                      textOverlay: {
                        fontSize: 40,
                        color: '#ffffff',
                        bgEnabled: true,
                        bgColor: '#000000',
                        bgOpacity: 0.72,
                        outlineEnabled: false,
                      },
                    })
                  }
                  className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-teal-500 hover:text-zinc-950 text-xs text-zinc-200 transition-colors shrink-0"
                >
                  + Add
                </button>
              </div>

              <div className="p-2.5 rounded-lg bg-zinc-900 border border-teal-500/30 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-teal-300">Watermark (@limath.story)</p>
                  <p className="text-[11px] text-zinc-500">1-click subtle creator branding</p>
                </div>
                <button
                  onClick={() =>
                    addTextClip('@limath.story', {
                      name: 'Watermark @limath.story',
                      yOffsetRatio: 0.42,
                      opacity: 0.6,
                      duration: 10,
                      textOverlay: {
                        fontSize: 30,
                        color: '#e4e4e7',
                        bgEnabled: false,
                        outlineEnabled: true,
                      },
                    })
                  }
                  className="px-2.5 py-1 rounded bg-teal-600/80 hover:bg-teal-500 text-xs font-medium text-white transition-colors shrink-0"
                >
                  + Add
                </button>
              </div>
            </div>

            {/* Import .srt Subtitles */}
            <div className="pt-2 border-t border-zinc-800 space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Subtitles (.SRT)
              </div>
              <input
                ref={srtInputRef}
                type="file"
                accept=".srt,.txt"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  const raw = await file.text();
                  const entries = parseSrtContent(raw);
                  if (entries.length === 0) {
                    setSrtMessage('No valid subtitle blocks found in file.');
                    return;
                  }
                  const count = importSrtSubtitles(entries);
                  setSrtMessage(`Imported ${count} subtitle clips to Overlay track.`);
                }}
              />
              <button
                onClick={() => srtInputRef.current?.click()}
                className="w-full py-2 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-200 flex items-center justify-center gap-2 transition-colors"
              >
                <FileText className="w-3.5 h-3.5 text-teal-400" />
                Import .SRT Subtitles
              </button>
              {srtMessage && (
                <p className="text-[11px] text-teal-300 bg-teal-500/10 border border-teal-500/30 rounded px-2 py-1">
                  {srtMessage}
                </p>
              )}
            </div>

            {/* Saved Reusable Presets */}
            <div className="pt-2 border-t border-zinc-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Saved Presets
                </span>
                <button
                  disabled={!selectedClip}
                  onClick={() => {
                    if (!selectedClip) return;
                    setSavedPresets(saveClipAsPreset(selectedClip));
                  }}
                  title={
                    selectedClip
                      ? `Save "${selectedClip.name}" as reusable 1-click preset`
                      : 'Select any clip on timeline first'
                  }
                  className="px-2 py-1 rounded bg-zinc-800 hover:bg-teal-600 disabled:opacity-40 text-[11px] font-medium text-zinc-200 flex items-center gap-1 transition-colors"
                >
                  <Bookmark className="w-3 h-3" />
                  Save Selected
                </button>
              </div>
              {savedPresets.length === 0 ? (
                <p className="text-[11px] text-zinc-500">
                  Select any text, shape, or Manim clip on the timeline and click Save Selected to reuse it in 1 click.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {savedPresets.map((preset) => (
                    <div
                      key={preset.id}
                      className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-zinc-100 truncate">
                          {preset.name}
                        </div>
                        <div className="text-[10px] text-zinc-500 uppercase">
                          {preset.kind} · {preset.duration.toFixed(1)}s
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => {
                            const newId = addSavedPresetClip(preset);
                            if (preset.kind === 'manim') {
                              triggerManimRenderNow(newId);
                            }
                          }}
                          className="px-2 py-1 rounded bg-zinc-800 hover:bg-teal-500 hover:text-zinc-950 text-[11px] font-medium text-zinc-200 transition-colors"
                        >
                          + Add
                        </button>
                        <button
                          onClick={() => setSavedPresets(deleteSavedPreset(preset.id))}
                          title="Delete preset"
                          className="p-1 rounded hover:bg-rose-500/20 text-zinc-500 hover:text-rose-300 transition-colors"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
