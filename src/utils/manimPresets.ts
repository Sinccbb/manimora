import { tokenizeLatexForManim } from './manimMorph';

export type PresetFieldType = 'text' | 'number' | 'color' | 'select' | 'boolean';

export interface PresetField {
  key: string;
  label: string;
  type: PresetFieldType;
  placeholder?: string;
  options?: Array<{ label: string; value: string }>;
  min?: number;
  max?: number;
  step?: number;
}

export interface ManimPresetDefinition {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  accentGradient: string;
  defaultParams: Record<string, string | number | boolean>;
  fields: PresetField[];
}

export const MANIM_PRESETS: ManimPresetDefinition[] = [
  {
    id: 'equation_morph',
    title: 'Step-by-Step Equation Morph',
    subtitle: 'Solve an equation line by line with smooth morphing',
    badge: 'Algebra',
    accentGradient: 'from-teal-500/20 to-cyan-500/10 border-teal-500/40',
    defaultParams: {
      step1: 'x^2 + 2x = 8',
      step2: 'x^2 + 2x - 8 = 0',
      step3: '(x + 4)(x - 2) = 0',
      highlightColor: '#2dd4bf',
      speed: 1,
    },
    fields: [
      { key: 'step1', label: 'Step 1 Equation (LaTeX)', type: 'text', placeholder: 'x^2 + 2x = 8' },
      { key: 'step2', label: 'Step 2 Equation (LaTeX)', type: 'text', placeholder: 'x^2 + 2x - 8 = 0' },
      { key: 'step3', label: 'Step 3 Equation (LaTeX)', type: 'text', placeholder: '(x + 4)(x - 2) = 0' },
      { key: 'highlightColor', label: 'Highlight Color', type: 'color' },
      { key: 'speed', label: 'Animation Speed', type: 'number', min: 0.5, max: 3, step: 0.25 },
    ],
  },
  {
    id: 'function_plot',
    title: 'Function & Curve Plotter',
    subtitle: 'Plot y = f(x) on axes with animated curve drawing',
    badge: 'Calculus',
    accentGradient: 'from-sky-500/20 to-blue-500/10 border-sky-500/40',
    defaultParams: {
      expression: 'x**2',
      label: 'y = x^2',
      xMin: -3,
      xMax: 3,
      lineColor: '#38bdf8',
      showTangent: false,
    },
    fields: [
      { key: 'expression', label: 'Python Math Expression (in x)', type: 'text', placeholder: 'x**2 or np.sin(x)' },
      { key: 'label', label: 'Equation Label', type: 'text', placeholder: 'y = x^2' },
      { key: 'xMin', label: 'X Min', type: 'number', min: -10, max: 0, step: 1 },
      { key: 'xMax', label: 'X Max', type: 'number', min: 1, max: 10, step: 1 },
      { key: 'lineColor', label: 'Curve Color', type: 'color' },
      { key: 'showTangent', label: 'Show Moving Dot', type: 'boolean' },
    ],
  },
  {
    id: 'bar_chart',
    title: 'Animated Bar / Pie Chart',
    subtitle: 'Compare numbers visually with animated bars or slices',
    badge: 'Data',
    accentGradient: 'from-amber-500/20 to-orange-500/10 border-amber-500/40',
    defaultParams: {
      title: 'Monthly Growth',
      labels: 'Jan, Feb, Mar, Apr',
      values: '20, 45, 35, 70',
      chartType: 'bar',
      accentColor: '#fbbf24',
    },
    fields: [
      { key: 'title', label: 'Chart Title', type: 'text' },
      { key: 'labels', label: 'Labels (comma-separated)', type: 'text' },
      { key: 'values', label: 'Values (comma-separated)', type: 'text' },
      {
        key: 'chartType',
        label: 'Chart Style',
        type: 'select',
        options: [
          { label: 'Bar Chart', value: 'bar' },
          { label: 'Pie Chart', value: 'pie' },
        ],
      },
      { key: 'accentColor', label: 'Accent Color', type: 'color' },
    ],
  },
  {
    id: 'formula_callout',
    title: 'Title & Formula Callout',
    subtitle: 'Glowing highlight box around a key formula or theorem',
    badge: 'Callout',
    accentGradient: 'from-violet-500/20 to-purple-500/10 border-violet-500/40',
    defaultParams: {
      title: 'Pythagorean Theorem',
      formula: 'a^2 + b^2 = c^2',
      boxColor: '#a78bfa',
      style: 'glow',
    },
    fields: [
      { key: 'title', label: 'Title Text', type: 'text' },
      { key: 'formula', label: 'Formula (LaTeX)', type: 'text' },
      { key: 'boxColor', label: 'Box Color', type: 'color' },
      {
        key: 'style',
        label: 'Highlight Style',
        type: 'select',
        options: [
          { label: 'Glowing Box', value: 'glow' },
          { label: 'Underline', value: 'underline' },
        ],
      },
    ],
  },
  {
    id: 'ai_magic',
    title: 'Custom AI Magic',
    subtitle: 'Describe any math animation in plain English or Indonesian',
    badge: 'AI',
    accentGradient: 'from-emerald-500/20 to-teal-500/10 border-emerald-500/40',
    defaultParams: {
      prompt: 'Animate x^2 + 2x = 8 solving for x step by step',
    },
    fields: [
      {
        key: 'prompt',
        label: 'Describe Your Animation',
        type: 'text',
        placeholder: 'e.g., Animate x^2 + 2x = 8 solving for x step by step',
      },
    ],
  },
];

/** Python string literal. JSON string syntax is valid Python and handles `\`, `"` and newlines. */
function pyLit(val: unknown): string {
  return JSON.stringify(String(val ?? ''));
}

/** Comma-separated MathTex arguments built from safe LaTeX tokens. */
function texArgs(latex: string): string {
  return tokenizeLatexForManim(latex).map(pyLit).join(', ');
}

/** Only allow hex colors / Manim color names to reach the script. */
function safeColor(val: unknown, fallback: string): string {
  const s = String(val ?? '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fallback;
}

export const CREATOR_HEADER = `from manim import *
import os

# ManiMora creator defaults
SKALA_UNIVERSAL = 1.2


def add_optional_bg(scene, path="bgg.jpg", opacity=0.25):
    """Adds bgg.jpg behind everything if it exists. Never crashes the render."""
    try:
        if os.path.exists(path):
            bg = ImageMobject(path)
            bg.scale_to_fit_height(config.frame_height)
            bg.set_opacity(opacity)
            scene.add(bg)
    except Exception:
        pass
`;

export function generateCodeFromPreset(
  presetId: string,
  params: Record<string, string | number | boolean>
): string {
  if (presetId === 'equation_morph') {
    const raw1 = String(params.step1 || 'x^2 + 2x = 8');
    const raw2 = String(params.step2 || 'x^2 + 2x - 8 = 0');
    const raw3 = String(params.step3 || '(x + 4)(x - 2) = 0');
    const color = safeColor(params.highlightColor, '#2dd4bf');
    const speed = Math.max(0.25, Number(params.speed) || 1);
    const rt = (1.0 / speed).toFixed(2);

    return `${CREATOR_HEADER}

class ManiMoraScene(Scene):
    def construct(self):
        add_optional_bg(self)
        eq1 = MathTex(${texArgs(raw1)}, font_size=56, color=WHITE).scale(SKALA_UNIVERSAL)
        eq2 = MathTex(${texArgs(raw2)}, font_size=56, color=WHITE).scale(SKALA_UNIVERSAL)
        eq3 = MathTex(${texArgs(raw3)}, font_size=56, color="${color}").scale(SKALA_UNIVERSAL)

        self.play(Write(eq1), run_time=${rt})
        self.wait(0.6)
        self.play(TransformMatchingTex(eq1, eq2), run_time=${rt})
        self.wait(0.6)
        self.play(TransformMatchingTex(eq2, eq3), run_time=${rt})
        self.play(Indicate(eq3, color="${color}"), run_time=0.8)
        self.wait(0.8)
`;
  }

  if (presetId === 'function_plot') {
    const expr = String(params.expression || 'x**2').trim() || 'x**2';
    const label = String(params.label || 'y = x^2');
    const xMin = Number(params.xMin ?? -3);
    const xMax = Number(params.xMax ?? 3);
    const color = safeColor(params.lineColor, '#38bdf8');
    const showDot = Boolean(params.showTangent);

    return `${CREATOR_HEADER}import numpy as np


class ManiMoraScene(Scene):
    def construct(self):
        add_optional_bg(self)
        axes = Axes(
            x_range=[${xMin}, ${xMax}, 1],
            y_range=[-2, 10, 2],
            x_length=6.5,
            y_length=4.5,
            tips=False,
        ).set_color(GREY_B).scale(SKALA_UNIVERSAL)
        graph = axes.plot(lambda x: ${expr}, color="${color}", stroke_width=5)
        eq_label = MathTex(${pyLit(label)}, color="${color}").scale(SKALA_UNIVERSAL).next_to(axes, UP, buff=0.2)

        self.play(Create(axes), run_time=0.9)
        self.play(Create(graph), Write(eq_label), run_time=1.4)
${
  showDot
    ? `        dot = Dot(color=YELLOW).move_to(axes.i2gp(${xMin}, graph))
        self.play(FadeIn(dot))
        self.play(MoveAlongPath(dot, graph), run_time=1.6)`
    : `        self.wait(1.0)`
}
        self.wait(0.6)
`;
  }

  if (presetId === 'bar_chart') {
    const title = String(params.title || 'Monthly Growth');
    const rawLabels = String(params.labels || 'Jan, Feb, Mar, Apr')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const rawValues = String(params.values || '20, 45, 35, 70')
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n));

    const count = Math.max(1, Math.min(rawLabels.length || 4, rawValues.length || 4));
    const labels = (rawLabels.length ? rawLabels : ['A', 'B', 'C', 'D']).slice(0, count);
    const values = (rawValues.length ? rawValues : [20, 45, 35, 70]).slice(0, count);
    const maxVal = Math.max(10, ...values) * 1.2;
    const color = safeColor(params.accentColor, '#fbbf24');

    if (params.chartType === 'pie') {
      const total = values.reduce((a, b) => a + Math.max(0, b), 0) || 1;
      const angles = values.map((v) => ((Math.max(0, v) / total) * 360).toFixed(2));
      return `${CREATOR_HEADER}

class ManiMoraScene(Scene):
    def construct(self):
        add_optional_bg(self)
        title = Text(${pyLit(title)}, font_size=40, color=WHITE).scale(SKALA_UNIVERSAL).to_edge(UP)
        palette = ["${color}", TEAL, BLUE, PURPLE, PINK, GREEN]
        angles = [${angles.join(', ')}]
        sectors = VGroup()
        start = 0
        for i, ang in enumerate(angles):
            sec = Sector(radius=2.0 * SKALA_UNIVERSAL, start_angle=start * DEGREES, angle=ang * DEGREES, color=palette[i % len(palette)], fill_opacity=0.85)
            sectors.add(sec)
            start += ang

        self.play(Write(title))
        self.play(LaggedStart(*[Create(s) for s in sectors], lag_ratio=0.15), run_time=1.8)
        self.wait(1.2)
`;
    }

    return `${CREATOR_HEADER}

class ManiMoraScene(Scene):
    def construct(self):
        add_optional_bg(self)
        title = Text(${pyLit(title)}, font_size=38, color=WHITE).scale(SKALA_UNIVERSAL).to_edge(UP)
        chart = BarChart(
            values=[${values.join(', ')}],
            bar_names=[${labels.map(pyLit).join(', ')}],
            y_range=[0, ${Math.ceil(maxVal)}, ${Math.max(1, Math.ceil(maxVal / 5))}],
            y_length=4.5,
            x_length=6.5,
            bar_colors=["${color}", TEAL, BLUE, PURPLE],
        ).scale(SKALA_UNIVERSAL * 0.85).shift(DOWN * 0.3)

        self.play(Write(title), run_time=0.6)
        self.play(Create(chart), run_time=1.6)
        self.wait(1.2)
`;
  }

  if (presetId === 'formula_callout') {
    const title = String(params.title || 'Pythagorean Theorem');
    const formula = String(params.formula || 'a^2 + b^2 = c^2');
    const color = safeColor(params.boxColor, '#a78bfa');
    const style = params.style === 'underline' ? 'underline' : 'glow';

    return `${CREATOR_HEADER}

class ManiMoraScene(Scene):
    def construct(self):
        add_optional_bg(self)
        title = Text(${pyLit(title)}, font_size=38, color=WHITE).scale(SKALA_UNIVERSAL).shift(UP * 1.3)
        formula = MathTex(${texArgs(formula)}, font_size=64, color=WHITE).scale(SKALA_UNIVERSAL).shift(DOWN * 0.2)
        ${
          style === 'underline'
            ? `accent = Underline(formula, color="${color}", stroke_width=6)`
            : `accent = SurroundingRectangle(formula, color="${color}", buff=0.35, corner_radius=0.15, stroke_width=5)`
        }

        self.play(FadeIn(title, shift=DOWN * 0.2), Write(formula), run_time=1.1)
        self.play(Create(accent), run_time=0.8)
        self.play(Indicate(formula, color="${color}"), run_time=0.8)
        self.wait(1.0)
`;
  }

  return `${CREATOR_HEADER}

class ManiMoraScene(Scene):
    def construct(self):
        add_optional_bg(self)
        eq = MathTex("E", "=", "mc^2", font_size=72, color=TEAL).scale(SKALA_UNIVERSAL)
        self.play(Write(eq))
        self.wait(1.5)
`;
}
