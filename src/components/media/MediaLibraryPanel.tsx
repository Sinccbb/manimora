import React, { useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Film,
  FunctionSquare,
  Image as ImageIcon,
  Layers,
  Music,
  Play,
  Plus,
  Square,
  Type,
  Upload,
  Volume2,
} from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import { MANIM_PRESETS } from '../../utils/manimPresets';
import { triggerManimRenderNow } from '../../utils/manimRenderTrigger';
import { formatDurationShort } from '../../utils/time';
import { TRANSITION_PRESETS, type TransitionPreset } from '../../utils/transitions';

type MediaTab = 'manim' | 'media' | 'stock' | 'audio' | 'transitions' | 'text';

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
  const tabStripRef = useRef<HTMLDivElement>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const assets = useProjectStore((s) => s.project.assets);
  const addAssets = useProjectStore((s) => s.addAssets);
  const addClipFromAsset = useProjectStore((s) => s.addClipFromAsset);
  const addManimClipFromPreset = useProjectStore((s) => s.addManimClipFromPreset);
  const addTextClip = useProjectStore((s) => s.addTextClip);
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
    triggerManimRenderNow(clipId, 'draft');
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
              Click any card to add &amp; auto-render a transparent math animation:
            </div>
            {MANIM_PRESETS.map((preset) => (
              <button
                key={preset.id}
                onClick={() => handleAddPreset(preset.id)}
                className={`w-full text-left p-3 rounded-xl ${preset.accentGradient} border transition-colors group`}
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
          <div className="space-y-2">
            <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-zinc-200">Basic Title</p>
                <p className="text-[11px] text-zinc-500">
                  Clean centered text overlay
                </p>
              </div>
              <button
                onClick={() => addTextClip('Sample Title')}
                className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-teal-500 hover:text-zinc-950 text-xs text-zinc-200 transition-colors"
              >
                + Add
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
