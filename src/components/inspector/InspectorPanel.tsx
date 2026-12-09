import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Code2,
  Diamond,
  Loader2,
  Play,
  Plus,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import type {
  AnimatableProperty,
  EasingType,
  EquationHighlightMode,
  EquationStep,
  ManimParamValue,
} from '../../types/project';
import {
  fixManimCodeWithAI,
  generateManimFromPrompt,
  loadAIConfig,
  saveAIConfig,
} from '../../utils/aiManim';
import { hasKeyframeNear } from '../../utils/keyframes';
import {
  generateCodeFromPreset,
  getStepTiming,
  MANIM_PRESETS,
} from '../../utils/manimPresets';
import {
  scheduleManimAutoRender,
  triggerManimRenderNow,
  triggerTransitionMorphRender,
} from '../../utils/manimRenderTrigger';

type InspectorTab = 'easy' | 'code' | 'text' | 'transform' | 'audio';

export const InspectorPanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<InspectorTab>('easy');
  const [renderProgress, setRenderProgress] = useState<{
    percent: number;
    message: string;
  } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [showAISettings, setShowAISettings] = useState(false);
  const [aiCfg, setAiCfg] = useState(() => loadAIConfig());
  const [aiStatus, setAiStatus] = useState<{
    kind: 'saved' | 'none' | 'error';
    text: string;
  }>({ kind: 'none', text: 'No API Key (Offline Mode)' });
  const [aiNotice, setAiNotice] = useState<{
    kind: 'error' | 'warn';
    text: string;
  } | null>(null);
  const [easingChoice, setEasingChoice] = useState<EasingType>('ease-in-out');

  useEffect(() => {
    window.manimora
      ?.aiLoadConfig()
      .then((saved) => {
        const local = loadAIConfig();
        const merged = {
          apiKey: saved.apiKey || local.apiKey,
          model: saved.model || local.model || 'gemini-4-hydrogen',
        };
        setAiCfg(merged);
        saveAIConfig(merged);
        if (saved.maskedKey) {
          setAiStatus({
            kind: 'saved',
            text: `Key Saved (${saved.maskedKey}) — Ready`,
          });
        } else {
          setAiStatus({ kind: 'none', text: 'No API Key (Offline Mode)' });
        }
      })
      .catch(() => {});
  }, []);

  const selectedClipId = useProjectStore((s) => s.selectedClipId);
  const selectedTransitionId = useProjectStore((s) => s.selectedTransitionId);
  const playheadTime = useProjectStore((s) => s.playheadTime);
  const clip = useProjectStore((s) =>
    s.selectedClipId ? s.project.clips[s.selectedClipId] : undefined
  );
  const selectedTransition = useProjectStore((s) =>
    s.selectedTransitionId
      ? s.project.transitions?.[s.selectedTransitionId]
      : undefined
  );

  const updateClipTransform = useProjectStore((s) => s.updateClipTransform);
  const centerClipOnCanvas = useProjectStore((s) => s.centerClipOnCanvas);
  const resetClipTransform = useProjectStore((s) => s.resetClipTransform);
  const copiedStyle = useProjectStore((s) => s.copiedStyle);
  const copyClipStyle = useProjectStore((s) => s.copyClipStyle);
  const pasteClipStyle = useProjectStore((s) => s.pasteClipStyle);
  const applyClipAnimationPreset = useProjectStore(
    (s) => s.applyClipAnimationPreset
  );
  const updateClipAudio = useProjectStore((s) => s.updateClipAudio);
  const updateClipTextOverlay = useProjectStore((s) => s.updateClipTextOverlay);
  const updateManimConfig = useProjectStore((s) => s.updateManimConfig);
  const toggleKeyframe = useProjectStore((s) => s.toggleKeyframe);
  const updateTransition = useProjectStore((s) => s.updateTransition);
  const deleteTransition = useProjectStore((s) => s.deleteTransition);

  // Switch default tab based on clip kind
  useEffect(() => {
    if (!clip) return;
    if (clip.kind === 'manim') {
      if (clip.manim?.mode === 'code') {
        setActiveTab('code');
      } else {
        setActiveTab((prev) =>
          prev === 'transform' || prev === 'audio' || prev === 'text'
            ? 'easy'
            : prev
        );
      }
    } else if (clip.kind === 'text') {
      setActiveTab('text');
    } else if (clip.kind === 'audio') {
      setActiveTab('audio');
    } else {
      setActiveTab('transform');
    }
  }, [clip?.id, clip?.kind]);

  // Listen to Manim progress events for selected clip
  useEffect(() => {
    setRenderProgress(null);
    if (!window.manimora) return;
    return window.manimora.onManimProgress((ev) => {
      if (ev.clipId === selectedClipId) {
        setRenderProgress((prev) => ({
          percent: ev.percent <= 5 ? ev.percent : Math.max(prev?.percent ?? 0, ev.percent),
          message: ev.message,
        }));
        if (ev.percent >= 100) {
          setTimeout(() => setRenderProgress(null), 800);
        }
      }
    });
  }, [selectedClipId]);

  if (selectedTransition && selectedTransitionId) {
    const isManimMorph = selectedTransition.kind.startsWith('manim_');
    const handleRenderMorph = async () => {
      await triggerTransitionMorphRender(selectedTransitionId, 'draft');
    };

    return (
      <aside className="h-full bg-zinc-900/90 border-l border-zinc-800 flex flex-col min-w-0">
        <div className="px-3 py-2.5 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-1.5 min-w-0">
            <ArrowLeftRight className="w-3.5 h-3.5 text-purple-400 shrink-0" />
            <span className="text-xs font-medium text-zinc-200 truncate">
              {selectedTransition.name}
            </span>
          </div>
          <button
            onClick={() => deleteTransition(selectedTransitionId)}
            title="Delete Transition"
            className="p-1 rounded hover:bg-zinc-800 text-rose-400"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-3 space-y-4 text-xs">
          <div className="text-[11px] text-zinc-400">
            Placement:{' '}
            <span className="text-zinc-200 uppercase">
              {selectedTransition.placement}
            </span>
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-zinc-400">
              <span>Duration</span>
              <span className="font-mono text-zinc-200">
                {selectedTransition.duration.toFixed(2)}s
              </span>
            </div>
            <input
              type="range"
              min={0.2}
              max={5.0}
              step={0.05}
              value={selectedTransition.duration}
              onChange={(e) => {
                const nextDur = Number(e.target.value);
                const center =
                  selectedTransition.startTime + selectedTransition.duration / 2;
                const nextStart =
                  selectedTransition.placement === 'between'
                    ? Math.max(0, center - nextDur / 2)
                    : selectedTransition.startTime;
                updateTransition(selectedTransitionId, {
                  duration: nextDur,
                  startTime: nextStart,
                });
              }}
              className="w-full accent-purple-500"
            />
          </label>

          {selectedTransition.placement === 'between' && (
            <div className="p-2.5 rounded-lg bg-teal-500/10 border border-teal-500/30 text-[11px] text-teal-200 space-y-2">
              <p className="leading-relaxed">
                <strong>Clips Glued Together:</strong> Both connected clips move and ripple as one unit on the timeline. Delete this transition anytime to separate them again.
              </p>
              <button
                type="button"
                onClick={() => deleteTransition(selectedTransitionId)}
                className="w-full py-1.5 px-2.5 rounded bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-[11px] font-medium"
              >
                Unglue &amp; Remove Transition
              </button>
            </div>
          )}

          {isManimMorph && (
            <div className="space-y-2 pt-2 border-t border-zinc-800">
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Smart Math Morph automatically reads both clips&apos; formulas, titles, colors, and positions and morphs them seamlessly.
              </p>
              <button
                onClick={handleRenderMorph}
                disabled={selectedTransition.morphStatus === 'rendering'}
                className="w-full py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {selectedTransition.morphStatus === 'rendering'
                  ? 'Rendering Morph...'
                  : selectedTransition.morphStatus === 'ready'
                    ? 'Re-Render Math Morph'
                    : 'Render Math Morph Preview'}
              </button>
            </div>
          )}
        </div>
      </aside>
    );
  }

  if (!clip || !selectedClipId) {
    return (
      <aside className="h-full bg-zinc-900/90 border-l border-zinc-800 flex flex-col">
        <div className="px-3 py-2.5 border-b border-zinc-800 text-xs font-medium text-zinc-300">
          Inspector
        </div>
        <div className="flex-1 flex items-center justify-center p-6 text-center text-xs text-zinc-500">
          Select a clip on the timeline or preview monitor to edit its settings.
        </div>
      </aside>
    );
  }

  const localTime = Math.max(0, playheadTime - clip.startTime);
  const presetDef = clip.manim?.presetId
    ? MANIM_PRESETS.find((p) => p.id === clip.manim?.presetId)
    : undefined;

  const handleEasyFieldChange = (
    key: string,
    value: ManimParamValue
  ) => {
    if (!clip.manim) return;
    const nextParams = { ...(clip.manim.params ?? {}), [key]: value };

    if (clip.manim.presetId === 'ai_magic' || clip.manim.mode === 'ai') {
      updateManimConfig(selectedClipId, {
        params: nextParams,
        prompt: String(value),
      });
      return;
    }

    const nextCode = clip.manim.presetId
      ? generateCodeFromPreset(clip.manim.presetId, nextParams)
      : clip.manim.code;

    updateManimConfig(selectedClipId, {
      params: nextParams,
      code: nextCode,
    });
    if (
      key === 'inDuration' ||
      key === 'holdDuration' ||
      key === 'outDuration'
    ) {
      const total =
        Math.max(0, Number(nextParams.inDuration ?? 0.8)) +
        Math.max(0, Number(nextParams.holdDuration ?? 1.5)) +
        Math.max(0, Number(nextParams.outDuration ?? 0.6));
      useProjectStore
        .getState()
        .setClipDuration(selectedClipId, Math.max(0.5, total));
    }
    scheduleManimAutoRender(selectedClipId, 1200);
  };

  const handleCodeChange = (newCode: string) => {
    updateManimConfig(selectedClipId, { code: newCode });
    scheduleManimAutoRender(selectedClipId, 1200);
  };

  const handleAIGenerate = async () => {
    if (!clip.manim) return;
    const prompt = String(
      clip.manim.prompt ?? clip.manim.params?.prompt ?? ''
    ).trim();
    if (!prompt) return;
    setAiBusy(true);
    setAiNotice(null);
    try {
      const res = await generateManimFromPrompt(prompt);
      if (res.error) {
        setAiNotice({ kind: 'error', text: res.error });
        setAiStatus({ kind: 'error', text: `API Error: ${res.error}` });
        return;
      }
      if (res.usedOfflineFallback) {
        setAiNotice({
          kind: 'warn',
          text: 'Running in Offline Mode (no Gemini API key saved). Save your Gemini API key below for full AI generation.',
        });
      }
      updateManimConfig(selectedClipId, { code: res.code, mode: 'ai' });
      await triggerManimRenderNow(selectedClipId, 'draft');
    } finally {
      setAiBusy(false);
    }
  };

  const handleFixWithAI = async () => {
    if (!clip.manim || !clip.manim.lastError) return;
    setAiBusy(true);
    setAiNotice(null);
    try {
      const res = await fixManimCodeWithAI(
        clip.manim.code,
        clip.manim.lastError
      );
      if (res.error) {
        setAiNotice({ kind: 'error', text: res.error });
        setAiStatus({ kind: 'error', text: `API Error: ${res.error}` });
        return;
      }
      updateManimConfig(selectedClipId, { code: res.code });
      await triggerManimRenderNow(selectedClipId, 'draft');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSaveAISettings = async () => {
    const trimmed = {
      apiKey: aiCfg.apiKey.trim(),
      model: (aiCfg.model || 'gemini-4-hydrogen').trim(),
    };
    setAiCfg(trimmed);
    saveAIConfig(trimmed);
    setAiNotice(null);
    if (window.manimora?.aiSaveConfig) {
      const saved = await window.manimora.aiSaveConfig(trimmed);
      if (saved.maskedKey) {
        setAiStatus({
          kind: 'saved',
          text: `Key Saved (${saved.maskedKey}) — Ready`,
        });
      } else {
        setAiStatus({ kind: 'none', text: 'No API Key (Offline Mode)' });
      }
    }
  };

  const handleTestAIKey = async () => {
    setAiBusy(true);
    setAiNotice(null);
    try {
      await handleSaveAISettings();
      if (!window.manimora?.aiTestKey) return;
      const res = await window.manimora.aiTestKey({
        apiKey: aiCfg.apiKey.trim(),
        model: (aiCfg.model || 'gemini-4-hydrogen').trim(),
      });
      if (res.ok) {
        setAiStatus({
          kind: 'saved',
          text: `Key Saved (${res.maskedKey || 'Env'}) — ${res.message}`,
        });
      } else {
        setAiStatus({ kind: 'error', text: `API Error: ${res.message}` });
        setAiNotice({ kind: 'error', text: res.message });
      }
    } finally {
      setAiBusy(false);
    }
  };

  const renderKeyframeButton = (prop: AnimatableProperty) => {
    const active = Boolean(hasKeyframeNear(clip.keyframes[prop], localTime));
    return (
      <button
        type="button"
        onClick={() => toggleKeyframe(selectedClipId, prop, easingChoice)}
        title={
          active
            ? 'Remove keyframe at playhead'
            : `Add ${easingChoice} keyframe at playhead`
        }
        className={`p-1 rounded transition-colors ${
          active
            ? 'text-amber-400 bg-amber-500/15'
            : 'text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800'
        }`}
      >
        <Diamond className={`w-3 h-3 ${active ? 'fill-amber-400' : ''}`} />
      </button>
    );
  };

  return (
    <aside className="h-full bg-zinc-900/90 border-l border-zinc-800 flex flex-col min-w-0">
      <div className="px-3 py-2 border-b border-zinc-800 shrink-0 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-zinc-200 truncate">
            {clip.name}
          </p>
          <p className="text-[11px] text-zinc-500">
            {clip.kind.toUpperCase()} • {clip.duration.toFixed(2)}s
          </p>
        </div>
        {clip.kind === 'manim' && clip.manim && (
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full border shrink-0 ${
              clip.manim.renderStatus === 'rendering'
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : clip.manim.renderStatus === 'ready'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : clip.manim.renderStatus === 'error'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                    : 'border-zinc-700 bg-zinc-800 text-zinc-400'
            }`}
          >
            {clip.manim.renderStatus}
          </span>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-zinc-800 px-2 pt-1.5 gap-1 shrink-0 overflow-x-auto">
        {clip.kind === 'manim' && (
          <>
            <button
              onClick={() => setActiveTab('easy')}
              className={`px-2 py-1.5 text-xs rounded-t flex items-center gap-1 shrink-0 ${
                activeTab === 'easy'
                  ? 'bg-zinc-950 text-teal-400 border-t border-x border-zinc-800'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Easy Form
            </button>
            <button
              onClick={() => setActiveTab('code')}
              className={`px-2 py-1.5 text-xs rounded-t flex items-center gap-1 shrink-0 ${
                activeTab === 'code'
                  ? 'bg-zinc-950 text-teal-400 border-t border-x border-zinc-800'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              Code
            </button>
          </>
        )}
        {clip.kind === 'text' && (
          <button
            onClick={() => setActiveTab('text')}
            className={`px-2 py-1.5 text-xs rounded-t flex items-center gap-1 shrink-0 ${
              activeTab === 'text'
                ? 'bg-zinc-950 text-teal-400 border-t border-x border-zinc-800'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            Text
          </button>
        )}
        <button
          onClick={() => setActiveTab('transform')}
          className={`px-2 py-1.5 text-xs rounded-t flex items-center gap-1 shrink-0 ${
            activeTab === 'transform'
              ? 'bg-zinc-950 text-teal-400 border-t border-x border-zinc-800'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          Transform
        </button>
        <button
          onClick={() => setActiveTab('audio')}
          className={`px-2 py-1.5 text-xs rounded-t flex items-center gap-1 shrink-0 ${
            activeTab === 'audio'
              ? 'bg-zinc-950 text-teal-400 border-t border-x border-zinc-800'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Volume2 className="w-3.5 h-3.5" />
          Audio
        </button>
      </div>

      {/* Render Progress Bar */}
      {clip.kind === 'manim' && clip.manim?.renderStatus === 'rendering' && (
        <div className="px-3 py-2 bg-zinc-900 border-b border-zinc-800 space-y-1 shrink-0">
          <div className="flex items-center justify-between text-[11px] text-teal-300">
            <span className="flex items-center gap-1.5">
              <Loader2 className="w-3 h-3 animate-spin" />
              {renderProgress?.message || 'Rendering Manim preview...'}
            </span>
            <span>{renderProgress?.percent ?? 15}%</span>
          </div>
          <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-teal-500 transition-all duration-200"
              style={{ width: `${renderProgress?.percent ?? 15}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 bg-zinc-950/60 space-y-4">
        {/* EASY FORM TAB */}
        {activeTab === 'easy' && clip.kind === 'manim' && clip.manim && (
          <div className="space-y-3 text-xs">
            {/* Dynamic Equation Steps Editor for Step-by-Step Equation Morph */}
            {clip.manim.presetId === 'equation_morph' && (() => {
              const rawSteps = clip.manim?.params?.steps;
              const steps: EquationStep[] = Array.isArray(rawSteps) && rawSteps.length > 0
                ? rawSteps
                : [{ id: 'step_1', latex: String(clip.manim?.params?.step1 || 'x^2 + 2x = 8'), highlight: 'none', color: '#2dd4bf' }];

              const commitSteps = (nextSteps: EquationStep[]) => {
                handleEasyFieldChange('steps', nextSteps);
                const total = nextSteps.reduce(
                  (acc, st, i) => acc + getStepTiming(st, i === nextSteps.length - 1).total,
                  0
                );
                useProjectStore
                  .getState()
                  .setClipDuration(selectedClipId, Math.max(0.5, total));
              };

              return (
                <div className="space-y-2 pb-2 border-b border-zinc-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-zinc-300">
                      Equations ({steps.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        commitSteps([
                          ...steps,
                          {
                            id: `step_${Date.now().toString(36)}`,
                            latex: steps[steps.length - 1]?.latex || 'x = 2',
                            highlight: 'none',
                            color: '#2dd4bf',
                            inDuration: 0.8,
                            holdDuration: 1.2,
                            outDuration: 0.5,
                            speed: 1,
                          },
                        ])
                      }
                      className="px-2 py-1 rounded bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/40 text-teal-300 text-[11px] font-medium flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      Add Equation
                    </button>
                  </div>

                  <div className="space-y-2">
                    {steps.map((st, idx) => (
                      <div
                        key={st.id}
                        className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-mono text-zinc-400">
                            Step {idx + 1}
                          </span>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => {
                                const copy = [...steps];
                                [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                                commitSteps(copy);
                              }}
                              title="Move Up"
                              className="p-0.5 text-zinc-400 hover:text-zinc-100 disabled:opacity-25"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === steps.length - 1}
                              onClick={() => {
                                const copy = [...steps];
                                [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
                                commitSteps(copy);
                              }}
                              title="Move Down"
                              className="p-0.5 text-zinc-400 hover:text-zinc-100 disabled:opacity-25"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={steps.length <= 1}
                              onClick={() =>
                                commitSteps(steps.filter((_, i) => i !== idx))
                              }
                              title="Remove Equation"
                              className="p-0.5 text-zinc-400 hover:text-rose-400 disabled:opacity-25"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <input
                          type="text"
                          value={st.latex}
                          placeholder="e.g. x^2 + 2x = 8"
                          onChange={(e) => {
                            const copy = [...steps];
                            copy[idx] = { ...st, latex: e.target.value };
                            commitSteps(copy);
                          }}
                          className="w-full bg-zinc-950 border border-zinc-800 focus:border-teal-500 outline-none rounded px-2 py-1 text-xs font-mono text-zinc-100"
                        />

                        <div className="flex items-center gap-1.5">
                          <select
                            value={st.highlight}
                            onChange={(e) => {
                              const copy = [...steps];
                              copy[idx] = {
                                ...st,
                                highlight: e.target.value as EquationHighlightMode,
                              };
                              commitSteps(copy);
                            }}
                            className="flex-1 bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-[11px] text-zinc-300"
                          >
                            <option value="none">Highlight: None</option>
                            <option value="color">Text Color Only</option>
                            <option value="pulse">Color + Pulse (No Box)</option>
                            <option value="box">Box Only</option>
                            <option value="glow">Glowing Box</option>
                          </select>

                          {st.highlight !== 'none' && (
                            <input
                              type="color"
                              value={st.color || '#2dd4bf'}
                              title="Step Highlight Color"
                              onChange={(e) => {
                                const copy = [...steps];
                                copy[idx] = { ...st, color: e.target.value };
                                commitSteps(copy);
                              }}
                              className="w-7 h-6 bg-transparent border border-zinc-700 rounded cursor-pointer shrink-0"
                            />
                          )}
                        </div>

                        {/* Horizontal In/Morph | Hold | (Out on last step) | Speed */}
                        {(() => {
                          const isLastStep = idx === steps.length - 1;
                          const allTrans = Object.values(
                            useProjectStore.getState().project.transitions ?? {}
                          );
                          const inLockedByTransition =
                            idx === 0 &&
                            allTrans.some(
                              (tr) =>
                                tr.placement === 'between' &&
                                tr.rightClipId === selectedClipId
                            );
                          const outLockedByTransition =
                            isLastStep &&
                            allTrans.some(
                              (tr) =>
                                tr.placement === 'between' &&
                                tr.leftClipId === selectedClipId
                            );
                          return (
                            <div
                              className={`grid gap-1 pt-0.5 ${
                                isLastStep ? 'grid-cols-4' : 'grid-cols-3'
                              }`}
                            >
                              <label
                                title={
                                  inLockedByTransition
                                    ? 'Locked to 0s by glued transition — remove transition to unlock'
                                    : undefined
                                }
                                className={`flex items-center gap-1 border rounded px-1.5 py-0.5 text-[10px] ${
                                  inLockedByTransition
                                    ? 'bg-zinc-950/50 border-teal-500/30 text-teal-300/80 opacity-75'
                                    : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                                }`}
                              >
                                <span>{idx === 0 ? (inLockedByTransition ? 'Glued' : 'In') : 'Morph'}</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={30}
                                  step={0.1}
                                  disabled={inLockedByTransition}
                                  value={Number((st.inDuration ?? 0.8).toFixed(2))}
                                  onChange={(e) => {
                                    const copy = [...steps];
                                    const parsed = Number(e.target.value);
                                    copy[idx] = {
                                      ...st,
                                      inDuration: Math.max(0, Number.isFinite(parsed) ? parsed : 0),
                                    };
                                    commitSteps(copy);
                                  }}
                                  className="w-full min-w-0 bg-transparent text-zinc-100 font-mono outline-none text-right disabled:cursor-not-allowed"
                                />
                              </label>
                              <label className="flex items-center gap-1 bg-zinc-950 border border-zinc-800 rounded px-1.5 py-0.5 text-[10px] text-zinc-400">
                                <span>Hold</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={60}
                                  step={0.1}
                                  value={Number((st.holdDuration ?? 1.2).toFixed(2))}
                                  onChange={(e) => {
                                    const copy = [...steps];
                                    const parsed = Number(e.target.value);
                                    copy[idx] = {
                                      ...st,
                                      holdDuration: Math.max(0, Number.isFinite(parsed) ? parsed : 0),
                                    };
                                    commitSteps(copy);
                                  }}
                                  className="w-full min-w-0 bg-transparent text-zinc-100 font-mono outline-none text-right"
                                />
                              </label>
                              {isLastStep && (
                                <label
                                  title={
                                    outLockedByTransition
                                      ? 'Locked to 0s by glued transition — remove transition to unlock'
                                      : undefined
                                  }
                                  className={`flex items-center gap-1 border rounded px-1.5 py-0.5 text-[10px] ${
                                    outLockedByTransition
                                      ? 'bg-zinc-950/50 border-teal-500/30 text-teal-300/80 opacity-75'
                                      : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                                  }`}
                                >
                                  <span>{outLockedByTransition ? 'Glued' : 'Out'}</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={30}
                                    step={0.1}
                                    disabled={outLockedByTransition}
                                    value={Number((st.outDuration ?? 0.5).toFixed(2))}
                                    onChange={(e) => {
                                      const copy = [...steps];
                                      const parsed = Number(e.target.value);
                                      copy[idx] = {
                                        ...st,
                                        outDuration: Math.max(0, Number.isFinite(parsed) ? parsed : 0),
                                      };
                                      commitSteps(copy);
                                    }}
                                    className="w-full min-w-0 bg-transparent text-zinc-100 font-mono outline-none text-right disabled:cursor-not-allowed"
                                  />
                                </label>
                              )}
                              <label className="flex items-center gap-1 bg-zinc-950 border border-zinc-800 rounded px-1.5 py-0.5 text-[10px] text-zinc-400">
                                <span>Spd</span>
                                <input
                                  type="number"
                                  min={0.25}
                                  max={4}
                                  step={0.25}
                                  value={Number((st.speed ?? 1).toFixed(2))}
                                  onChange={(e) => {
                                    const copy = [...steps];
                                    copy[idx] = {
                                      ...st,
                                      speed: Math.max(0.25, Number(e.target.value) || 1),
                                    };
                                    commitSteps(copy);
                                  }}
                                  className="w-full min-w-0 bg-transparent text-zinc-100 font-mono outline-none text-right"
                                />
                              </label>
                            </div>
                          );
                        })()}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {presetDef ? (
              <>
                {presetDef.fields.map((field) => {
                  if (
                    field.key === 'inDuration' ||
                    field.key === 'holdDuration' ||
                    field.key === 'outDuration'
                  ) {
                    return null;
                  }
                  if (clip.manim?.presetId === 'shape_object') {
                    const sk = String(clip.manim.params?.shapeKind || 'circle');
                    if (field.key === 'radius' && sk !== 'circle') return null;
                    if ((field.key === 'width' || field.key === 'height') && sk !== 'rectangle') return null;
                    if ((field.key === 'outerRadius' || field.key === 'innerRadius') && sk !== 'star') return null;
                    if (field.key === 'length' && sk !== 'arrow') return null;
                    if (
                      field.key === 'sideLength' &&
                      !['square', 'triangle', 'diamond', 'pentagon', 'hexagon'].includes(sk)
                    ) {
                      return null;
                    }
                  }
                  if (
                    clip.manim?.presetId === 'formula_callout' &&
                    field.key === 'boxColor' &&
                    String(clip.manim?.params?.style ?? 'none') === 'none'
                  ) {
                    return null;
                  }

                const val =
                  clip.manim?.params?.[field.key] ??
                  presetDef.defaultParams[field.key] ??
                  '';

                if (field.type === 'boolean') {
                  return (
                    <label
                      key={field.key}
                      className="flex items-center gap-2 text-zinc-200 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) =>
                          handleEasyFieldChange(field.key, e.target.checked)
                        }
                        className="accent-teal-500"
                      />
                      {field.label}
                    </label>
                  );
                }

                if (field.type === 'select') {
                  return (
                    <label key={field.key} className="block space-y-1">
                      <span className="text-zinc-400">{field.label}</span>
                      <select
                        value={String(val)}
                        onChange={(e) =>
                          handleEasyFieldChange(field.key, e.target.value)
                        }
                        className="w-full bg-zinc-900 border border-zinc-800 rounded px-2.5 py-1.5 text-zinc-200"
                      >
                        {field.options?.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                }

                if (field.type === 'color') {
                  return (
                    <label
                      key={field.key}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-zinc-400">{field.label}</span>
                      <input
                        type="color"
                        value={String(val || '#2dd4bf')}
                        onChange={(e) =>
                          handleEasyFieldChange(field.key, e.target.value)
                        }
                        className="w-10 h-7 bg-transparent border border-zinc-700 rounded cursor-pointer"
                      />
                    </label>
                  );
                }

                return (
                  <label key={field.key} className="block space-y-1">
                    <span className="text-zinc-400">{field.label}</span>
                    <input
                      type={field.type === 'number' ? 'number' : 'text'}
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      placeholder={field.placeholder}
                      value={String(val)}
                      onChange={(e) =>
                        handleEasyFieldChange(
                          field.key,
                          field.type === 'number'
                            ? Number(e.target.value)
                            : e.target.value
                        )
                      }
                      className="w-full bg-zinc-900 border border-zinc-800 focus:border-teal-500 outline-none rounded px-2.5 py-1.5 text-zinc-100"
                    />
                  </label>
                );
              })}

                {/* Compact Horizontal Timing Bar: In | Hold | Out */}
                {presetDef.fields.some((f) => f.key === 'inDuration') && (() => {
                  const allTrans = Object.values(
                    useProjectStore.getState().project.transitions ?? {}
                  );
                  const isInGlued =
                    presetDef.id !== 'dynamic_variable' &&
                    allTrans.some(
                      (tr) => tr.placement === 'between' && tr.rightClipId === selectedClipId
                    );
                  const isOutGlued = allTrans.some(
                    (tr) => tr.placement === 'between' && tr.leftClipId === selectedClipId
                  );
                  return (
                  <div className="pt-1 border-t border-zinc-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-zinc-400">Timing (seconds)</span>
                      {(isInGlued || isOutGlued) && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-teal-500/15 border border-teal-500/35 text-teal-300 font-medium">
                          Glued by Transition (0s)
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['inDuration', 'holdDuration', 'outDuration'] as const).map(
                        (tKey) => {
                          const lockedByGlue =
                            (tKey === 'inDuration' && isInGlued) ||
                            (tKey === 'outDuration' && isOutGlued);
                          const label =
                            tKey === 'inDuration'
                              ? isInGlued
                                ? 'Glued'
                                : 'In'
                              : tKey === 'holdDuration'
                                ? 'Hold'
                                : isOutGlued
                                  ? 'Glued'
                                  : 'Out';
                          const defVal =
                            tKey === 'inDuration'
                              ? 0.8
                              : tKey === 'holdDuration'
                                ? 1.5
                                : 0.6;
                          const curVal = Number(
                            clip.manim?.params?.[tKey] ??
                              presetDef.defaultParams[tKey] ??
                              defVal
                          );
                          return (
                            <label
                              key={tKey}
                              title={
                                lockedByGlue
                                  ? 'Controlled by glued transition — remove transition to unlock'
                                  : undefined
                              }
                              className={`flex items-center gap-1 border rounded px-2 py-1 text-[11px] ${
                                lockedByGlue
                                  ? 'bg-zinc-950/60 border-teal-500/35 text-teal-300/80 opacity-75'
                                  : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                              }`}
                            >
                              <span>{label}</span>
                              <input
                                type="number"
                                min={0}
                                max={60}
                                step={0.1}
                                disabled={lockedByGlue}
                                value={Number(curVal.toFixed(2))}
                                onChange={(e) => {
                                  const parsed = Number(e.target.value);
                                  handleEasyFieldChange(
                                    tKey,
                                    Math.max(0, Number.isFinite(parsed) ? parsed : 0)
                                  );
                                }}
                                className="w-full min-w-0 bg-transparent text-zinc-100 font-mono outline-none text-right disabled:cursor-not-allowed"
                              />
                            </label>
                          );
                        }
                      )}
                    </div>
                  </div>
                  );
                })()}
              </>
            ) : (
              <p className="text-zinc-400">
                Custom script clip. Switch to the Code tab to edit Python directly.
              </p>
            )}

            {(clip.manim.presetId === 'ai_magic' || clip.manim.mode === 'ai') && (
              <div className="space-y-2 pt-1">
                {aiNotice && (
                  <div
                    className={`p-2 rounded-lg border text-[11px] leading-snug ${
                      aiNotice.kind === 'error'
                        ? 'bg-rose-500/10 border-rose-500/40 text-rose-200'
                        : 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                    }`}
                  >
                    {aiNotice.text}
                  </div>
                )}

                <button
                  onClick={handleAIGenerate}
                  disabled={aiBusy}
                  className="w-full py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  {aiBusy ? 'Generating...' : 'Generate & Render Animation'}
                </button>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAISettings(!showAISettings)}
                    className="text-[11px] text-zinc-400 hover:text-zinc-200 underline"
                  >
                    {showAISettings ? 'Hide AI API Settings' : 'Gemini API Settings'}
                  </button>
                  <span
                    className={`text-[10px] truncate max-w-[170px] ${
                      aiStatus.kind === 'saved'
                        ? 'text-emerald-400'
                        : aiStatus.kind === 'error'
                          ? 'text-rose-400'
                          : 'text-amber-400'
                    }`}
                    title={aiStatus.text}
                  >
                    ● {aiStatus.text}
                  </span>
                </div>

                {showAISettings && (
                  <div className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 space-y-2">
                    <label className="block space-y-1">
                      <span className="text-[10px] text-zinc-400">
                        Gemini API Key (or set GEMINI_API_KEY env var)
                      </span>
                      <input
                        type="password"
                        placeholder="AIza..."
                        value={aiCfg.apiKey}
                        onChange={(e) =>
                          setAiCfg({ ...aiCfg, apiKey: e.target.value })
                        }
                        className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-[11px]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] text-zinc-400">
                        Gemini Model ID
                      </span>
                      <input
                        type="text"
                        placeholder="gemini-4-hydrogen"
                        value={aiCfg.model}
                        onChange={(e) =>
                          setAiCfg({ ...aiCfg, model: e.target.value })
                        }
                        className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-[11px]"
                      />
                    </label>
                    <div className="flex gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={handleSaveAISettings}
                        className="flex-1 py-1 px-2 rounded bg-teal-500 hover:bg-teal-400 text-zinc-950 text-[11px] font-semibold"
                      >
                        Save API Settings
                      </button>
                      <button
                        type="button"
                        disabled={aiBusy}
                        onClick={handleTestAIKey}
                        className="py-1 px-2.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-medium disabled:opacity-50"
                      >
                        Test Key
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="pt-2 flex gap-2">
              <button
                onClick={() => triggerManimRenderNow(selectedClipId, 'draft')}
                className="flex-1 py-1.5 px-2.5 rounded bg-teal-500 hover:bg-teal-400 text-zinc-950 font-semibold flex items-center justify-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Update Preview
              </button>
              <button
                onClick={() => triggerManimRenderNow(selectedClipId, 'high')}
                className="py-1.5 px-2.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium"
              >
                Render HQ
              </button>
            </div>
          </div>
        )}

        {/* CODE TAB */}
        {activeTab === 'code' && clip.kind === 'manim' && clip.manim && (
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-zinc-400">
                Auto-renders 1.2s after typing
              </span>
              <div className="flex gap-1.5">
                <button
                  onClick={() => triggerManimRenderNow(selectedClipId, 'draft')}
                  className="px-2.5 py-1 rounded bg-teal-500 hover:bg-teal-400 text-zinc-950 font-semibold"
                >
                  Update Preview
                </button>
                <button
                  onClick={() => triggerManimRenderNow(selectedClipId, 'high')}
                  className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                >
                  HQ
                </button>
              </div>
            </div>

            {clip.manim.lastError && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/40 text-rose-200 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <p className="text-[11px] leading-snug">
                    {clip.manim.lastError}
                  </p>
                </div>
                <button
                  onClick={handleFixWithAI}
                  disabled={aiBusy}
                  className="px-2.5 py-1 rounded bg-rose-500 hover:bg-rose-400 text-zinc-950 text-[11px] font-semibold flex items-center gap-1"
                >
                  <Wand2 className="w-3 h-3" />
                  {aiBusy ? 'Fixing...' : 'Fix with AI'}
                </button>
              </div>
            )}

            <div className="relative rounded-lg border border-zinc-800 bg-zinc-900 overflow-hidden flex font-mono text-[11px]">
              <div className="py-2 px-1.5 bg-zinc-950 text-zinc-600 select-none text-right border-r border-zinc-800">
                {clip.manim.code.split('\n').map((_, idx) => {
                  const lineNum = idx + 1;
                  const isErr = clip.manim?.errorLine === lineNum;
                  return (
                    <div
                      key={lineNum}
                      className={`leading-5 px-1 ${
                        isErr ? 'bg-rose-500/30 text-rose-300 font-bold' : ''
                      }`}
                    >
                      {lineNum}
                    </div>
                  );
                })}
              </div>
              <textarea
                value={clip.manim.code}
                onChange={(e) => handleCodeChange(e.target.value)}
                spellCheck={false}
                rows={16}
                className="flex-1 bg-transparent p-2 text-teal-200 outline-none resize-y leading-5 whitespace-pre overflow-x-auto"
              />
            </div>
          </div>
        )}

        {/* TEXT TAB */}
        {activeTab === 'text' && clip.kind === 'text' && (() => {
          const tx = clip.textOverlay ?? {
            text: clip.name,
            fontSize: 56,
            color: '#ffffff',
            fontFamily: 'sans-serif',
            fontWeight: 'bold' as const,
            textAlign: 'center' as const,
            bgEnabled: false,
            bgColor: '#000000',
            bgOpacity: 0.65,
            outlineEnabled: true,
          };

          return (
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-zinc-400">Text Content</span>
                <textarea
                  rows={3}
                  value={tx.text}
                  onChange={(e) =>
                    updateClipTextOverlay(selectedClipId, { text: e.target.value })
                  }
                  placeholder="Type your title or caption..."
                  className="w-full bg-zinc-900 border border-zinc-800 focus:border-teal-500 outline-none rounded p-2 text-zinc-100 resize-y"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-zinc-400">Font Family</span>
                  <select
                    value={tx.fontFamily || 'sans-serif'}
                    onChange={(e) =>
                      updateClipTextOverlay(selectedClipId, {
                        fontFamily: e.target.value,
                      })
                    }
                    className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-zinc-200"
                  >
                    <option value="sans-serif">Sans-Serif</option>
                    <option value="serif">Serif</option>
                    <option value="monospace">Monospace</option>
                    <option value="Arial, sans-serif">Arial</option>
                    <option value="Georgia, serif">Georgia</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-zinc-400">Font Size</span>
                  <input
                    type="number"
                    min={12}
                    max={220}
                    value={tx.fontSize}
                    onChange={(e) =>
                      updateClipTextOverlay(selectedClipId, {
                        fontSize: Math.max(12, Number(e.target.value) || 48),
                      })
                    }
                    className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-zinc-200"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-zinc-400">Weight</span>
                  <select
                    value={tx.fontWeight || 'bold'}
                    onChange={(e) =>
                      updateClipTextOverlay(selectedClipId, {
                        fontWeight: e.target.value as 'normal' | 'bold',
                      })
                    }
                    className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-zinc-200"
                  >
                    <option value="normal">Normal</option>
                    <option value="bold">Bold</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-zinc-400">Alignment</span>
                  <select
                    value={tx.textAlign || 'center'}
                    onChange={(e) =>
                      updateClipTextOverlay(selectedClipId, {
                        textAlign: e.target.value as 'left' | 'center' | 'right',
                      })
                    }
                    className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-zinc-200"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </label>
              </div>

              <label className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">Text Color</span>
                <input
                  type="color"
                  value={tx.color || '#ffffff'}
                  onChange={(e) =>
                    updateClipTextOverlay(selectedClipId, { color: e.target.value })
                  }
                  className="w-10 h-7 bg-transparent border border-zinc-700 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(tx.outlineEnabled ?? true)}
                  onChange={(e) =>
                    updateClipTextOverlay(selectedClipId, {
                      outlineEnabled: e.target.checked,
                    })
                  }
                  className="accent-teal-500"
                />
                Text Outline / Shadow
              </label>

              <div className="pt-1 border-t border-zinc-800 space-y-2">
                <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(tx.bgEnabled)}
                    onChange={(e) =>
                      updateClipTextOverlay(selectedClipId, {
                        bgEnabled: e.target.checked,
                      })
                    }
                    className="accent-teal-500"
                  />
                  Background Pill / Box
                </label>

                {tx.bgEnabled && (
                  <div className="space-y-2 pl-2 border-l border-zinc-800">
                    <label className="flex items-center justify-between gap-2">
                      <span className="text-zinc-400">Box Color</span>
                      <input
                        type="color"
                        value={tx.bgColor || '#000000'}
                        onChange={(e) =>
                          updateClipTextOverlay(selectedClipId, {
                            bgColor: e.target.value,
                          })
                        }
                        className="w-10 h-7 bg-transparent border border-zinc-700 rounded cursor-pointer"
                      />
                    </label>
                    <label className="block space-y-1">
                      <div className="flex justify-between text-zinc-400">
                        <span>Box Opacity</span>
                        <span>{Math.round((tx.bgOpacity ?? 0.65) * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={tx.bgOpacity ?? 0.65}
                        onChange={(e) =>
                          updateClipTextOverlay(selectedClipId, {
                            bgOpacity: Number(e.target.value),
                          })
                        }
                        className="w-full accent-teal-500"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* TRANSFORM TAB */}
        {activeTab === 'transform' && (
          <div className="space-y-3 text-xs">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => centerClipOnCanvas(selectedClipId)}
                title="Center visual content on canvas (Ctrl+Home)"
                className="flex-1 py-1.5 px-2 rounded bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/40 text-teal-300 text-[11px] font-medium"
              >
                Center Object
              </button>
              <button
                type="button"
                onClick={() => resetClipTransform(selectedClipId)}
                className="py-1.5 px-2.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px]"
              >
                Reset
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => copyClipStyle(selectedClipId)}
                className="flex-1 py-1 px-2 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-[11px]"
              >
                Copy Style
              </button>
              <button
                type="button"
                disabled={!copiedStyle}
                onClick={() => pasteClipStyle(selectedClipId)}
                className="flex-1 py-1 px-2 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-[11px] disabled:opacity-40"
              >
                Paste Style
              </button>
            </div>

            {/* 1-Click Animation Presets (Pop In, Fade, Slide Up, Pulse) */}
            <div className="space-y-1 pt-1 border-t border-zinc-800">
              <span className="text-[10px] text-zinc-400">Quick Motion Presets</span>
              <div className="grid grid-cols-5 gap-1">
                {(
                  [
                    { id: 'fade', label: 'Fade' },
                    { id: 'pop', label: 'Pop' },
                    { id: 'slide_up', label: 'Slide' },
                    { id: 'pulse', label: 'Pulse' },
                    { id: 'clear', label: 'Clear' },
                  ] as const
                ).map((ap) => (
                  <button
                    key={ap.id}
                    type="button"
                    onClick={() => applyClipAnimationPreset(selectedClipId, ap.id)}
                    className={`py-1 px-1 rounded text-[10px] font-medium border transition-colors ${
                      ap.id === 'clear'
                        ? 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-rose-300'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-200 hover:border-teal-500/60 hover:text-teal-200'
                    }`}
                  >
                    {ap.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between bg-zinc-900 border border-zinc-800 rounded px-2.5 py-1.5">
              <span className="text-zinc-400 text-[11px]">Keyframe Easing</span>
              <select
                value={easingChoice}
                onChange={(e) => setEasingChoice(e.target.value as EasingType)}
                className="bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 text-[11px] text-zinc-200"
              >
                <option value="linear">Linear</option>
                <option value="ease-in">Ease In</option>
                <option value="ease-out">Ease Out</option>
                <option value="ease-in-out">Ease In-Out</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Position X</span>
                  {renderKeyframeButton('x')}
                </div>
                <input
                  type="number"
                  value={Math.round(clip.transform.x)}
                  onChange={(e) =>
                    updateClipTransform(selectedClipId, {
                      x: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-zinc-200"
                />
              </label>
              <label className="space-y-1">
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Position Y</span>
                  {renderKeyframeButton('y')}
                </div>
                <input
                  type="number"
                  value={Math.round(clip.transform.y)}
                  onChange={(e) =>
                    updateClipTransform(selectedClipId, {
                      y: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-zinc-200"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Scale X</span>
                  {renderKeyframeButton('scaleX')}
                </div>
                <input
                  type="number"
                  step="0.05"
                  value={Number(clip.transform.scaleX.toFixed(2))}
                  onChange={(e) =>
                    updateClipTransform(selectedClipId, {
                      scaleX: Number(e.target.value) || 1,
                    })
                  }
                  className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-zinc-200"
                />
              </label>
              <label className="space-y-1">
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Scale Y</span>
                  {renderKeyframeButton('scaleY')}
                </div>
                <input
                  type="number"
                  step="0.05"
                  value={Number(clip.transform.scaleY.toFixed(2))}
                  onChange={(e) =>
                    updateClipTransform(selectedClipId, {
                      scaleY: Number(e.target.value) || 1,
                    })
                  }
                  className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-zinc-200"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between items-center text-zinc-400">
                <span>Rotation ({clip.transform.rotation}°)</span>
                {renderKeyframeButton('rotation')}
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                value={clip.transform.rotation}
                onChange={(e) =>
                  updateClipTransform(selectedClipId, {
                    rotation: Number(e.target.value),
                  })
                }
                className="w-full accent-teal-500"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between items-center text-zinc-400">
                <span>Opacity ({Math.round(clip.transform.opacity * 100)}%)</span>
                {renderKeyframeButton('opacity')}
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={clip.transform.opacity}
                onChange={(e) =>
                  updateClipTransform(selectedClipId, {
                    opacity: Number(e.target.value),
                  })
                }
                className="w-full accent-teal-500"
              />
            </label>
          </div>
        )}

        {/* AUDIO TAB */}
        {activeTab === 'audio' && (
          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <div className="flex justify-between items-center text-zinc-400">
                <span>Volume ({Math.round(clip.audio.volume * 100)}%)</span>
                {renderKeyframeButton('volume')}
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={clip.audio.volume}
                onChange={(e) =>
                  updateClipAudio(selectedClipId, {
                    volume: Number(e.target.value),
                  })
                }
                className="w-full accent-teal-500"
              />
            </label>

            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={clip.audio.muted}
                onChange={(e) =>
                  updateClipAudio(selectedClipId, { muted: e.target.checked })
                }
                className="accent-teal-500"
              />
              Mute Clip Audio
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-zinc-400">Fade In (s)</span>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={clip.audio.fadeIn}
                  onChange={(e) =>
                    updateClipAudio(selectedClipId, {
                      fadeIn: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-zinc-200"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Fade Out (s)</span>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={clip.audio.fadeOut}
                  onChange={(e) =>
                    updateClipAudio(selectedClipId, {
                      fadeOut: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-zinc-200"
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
