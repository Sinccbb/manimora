import type { EquationStep, ManimParamValue } from '../types/project';
import { buildManimShapeExpr, tokenizeLatexForManim } from './manimMorph';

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
  defaultParams: Record<string, ManimParamValue>;
  fields: PresetField[];
}

const TIMING_FIELDS: PresetField[] = [
  { key: 'inDuration', label: 'Animasi In (s)', type: 'number', min: 0, max: 30, step: 0.1 },
  { key: 'holdDuration', label: 'Scene Muncul / Hold (s)', type: 'number', min: 0, max: 60, step: 0.2 },
  { key: 'outDuration', label: 'Animasi Out (s)', type: 'number', min: 0, max: 30, step: 0.1 },
];

export const MANIM_PRESETS: ManimPresetDefinition[] = [
  {
    id: 'equation_morph',
    title: 'Step-by-Step Equation Morph',
    subtitle: 'Start with 1 equation and add as many morph steps as you need',
    badge: 'Algebra',
    accentGradient: 'bg-zinc-900 border-zinc-800 hover:border-teal-500/70 hover:bg-zinc-800/80',
    defaultParams: {
      steps: [
        {
          id: 'step_1',
          latex: 'x^2 + 2x = 8',
          highlight: 'none',
          color: '#2dd4bf',
          inDuration: 0.8,
          holdDuration: 1.2,
          outDuration: 0.5,
          speed: 1,
        },
      ],
      baseColor: '#ffffff',
      accentColor: '#2dd4bf',
    },
    fields: [{ key: 'baseColor', label: 'Base Text Color', type: 'color' }],
  },
  {
    id: 'function_plot',
    title: 'Function & Curve Plotter',
    subtitle: 'Plot y = f(x) on axes with animated curve drawing',
    badge: 'Calculus',
    accentGradient: 'bg-zinc-900 border-zinc-800 hover:border-teal-500/70 hover:bg-zinc-800/80',
    defaultParams: {
      expression: 'x**2',
      label: 'y = x^2',
      xMin: -3,
      xMax: 3,
      lineColor: '#38bdf8',
      areaMode: 'none',
      areaMin: 0,
      areaMax: 2,
      showTangent: false,
      inDuration: 1.4,
      holdDuration: 1.6,
      outDuration: 0.6,
    },
    fields: [
      { key: 'expression', label: 'Python Math Expression (in x)', type: 'text', placeholder: 'x**2 or np.sin(x)' },
      { key: 'label', label: 'Equation Label', type: 'text', placeholder: 'y = x^2' },
      { key: 'xMin', label: 'X Min', type: 'number', min: -10, max: 0, step: 1 },
      { key: 'xMax', label: 'X Max', type: 'number', min: 1, max: 10, step: 1 },
      { key: 'lineColor', label: 'Curve Color', type: 'color' },
      {
        key: 'areaMode',
        label: 'Integral Area',
        type: 'select',
        options: [
          { label: 'None', value: 'none' },
          { label: 'Shaded Integral (get_area)', value: 'shaded' },
          { label: 'Riemann Rectangles', value: 'riemann' },
        ],
      },
      { key: 'areaMin', label: 'Integral Start (a)', type: 'number', min: -10, max: 10, step: 0.5 },
      { key: 'areaMax', label: 'Integral End (b)', type: 'number', min: -10, max: 10, step: 0.5 },
      { key: 'showTangent', label: 'Animated Moving Tangent Line', type: 'boolean' },
      ...TIMING_FIELDS,
    ],
  },
  {
    id: 'bar_chart',
    title: 'Animated Bar / Pie Chart',
    subtitle: 'Compare numbers visually with animated bars or slices',
    badge: 'Data',
    accentGradient: 'bg-zinc-900 border-zinc-800 hover:border-teal-500/70 hover:bg-zinc-800/80',
    defaultParams: {
      title: 'Monthly Growth',
      labels: 'Jan, Feb, Mar, Apr',
      values: '20, 45, 35, 70',
      chartType: 'bar',
      accentColor: '#fbbf24',
      inDuration: 1.5,
      holdDuration: 1.5,
      outDuration: 0.6,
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
      ...TIMING_FIELDS,
    ],
  },
  {
    id: 'formula_callout',
    title: 'Title & Formula Callout',
    subtitle: 'Clean title and formula with optional highlight box or underline',
    badge: 'Callout',
    accentGradient: 'bg-zinc-900 border-zinc-800 hover:border-teal-500/70 hover:bg-zinc-800/80',
    defaultParams: {
      title: 'Pythagorean Theorem',
      formula: 'a^2 + b^2 = c^2',
      boxColor: '#a78bfa',
      style: 'none',
      inDuration: 1.0,
      holdDuration: 1.5,
      outDuration: 0.6,
    },
    fields: [
      { key: 'title', label: 'Title Text (optional)', type: 'text', placeholder: 'Leave blank to center formula' },
      { key: 'formula', label: 'Formula (LaTeX)', type: 'text' },
      {
        key: 'style',
        label: 'Highlight Style',
        type: 'select',
        options: [
          { label: 'None (No Highlight)', value: 'none' },
          { label: 'Text Color / Pulse (No Box)', value: 'pulse' },
          { label: 'Underline', value: 'underline' },
          { label: 'Simple Box', value: 'box' },
          { label: 'Glowing Box', value: 'glow' },
        ],
      },
      { key: 'boxColor', label: 'Highlight / Box Color', type: 'color' },
      ...TIMING_FIELDS,
    ],
  },
  {
    id: 'dynamic_variable',
    title: 'Dynamic Independent Variable',
    subtitle: 'Animate a variable sweeping across a range [a, b] while a dependent formula updates live',
    badge: 'Tracker',
    accentGradient: 'bg-zinc-900 border-zinc-800 hover:border-teal-500/70 hover:bg-zinc-800/80',
    defaultParams: {
      indepVar: 'n',
      depVar: 'y',
      expression: '(1 + 1/n)**n',
      headerLatex: 'y = \\left(1 + \\frac{1}{n}\\right)^n',
      rangeMin: 1,
      rangeMax: 100,
      inDuration: 3.0,
      holdDuration: 1.0,
      outDuration: 0.5,
      indepDecimals: 0,
      depDecimals: 4,
      curve: 'smooth',
      displayMode: 'formula_values',
      resultLayout: 'right',
      accentColor: '#2dd4bf',
    },
    fields: [
      { key: 'indepVar', label: 'Independent Variable', type: 'text', placeholder: 'n' },
      { key: 'depVar', label: 'Dependent Variable', type: 'text', placeholder: 'y' },
      { key: 'expression', label: 'Formula Expression (Python math)', type: 'text', placeholder: '(1 + 1/n)**n' },
      { key: 'headerLatex', label: 'Header LaTeX Formula (optional)', type: 'text', placeholder: 'y = \\left(1 + \\frac{1}{n}\\right)^n' },
      { key: 'rangeMin', label: 'Range Start (a)', type: 'number', step: 1 },
      { key: 'rangeMax', label: 'Range End (b)', type: 'number', step: 1 },
      ...TIMING_FIELDS,
      {
        key: 'curve',
        label: 'Sweep Curve',
        type: 'select',
        options: [
          { label: 'Smooth (Ease In-Out)', value: 'smooth' },
          { label: 'Linear', value: 'linear' },
          { label: 'Fast End / Exponential', value: 'rush_into' },
        ],
      },
      { key: 'indepDecimals', label: 'Independent Decimals (0-4)', type: 'number', min: 0, max: 4, step: 1 },
      { key: 'depDecimals', label: 'Dependent Decimals (0-6)', type: 'number', min: 0, max: 6, step: 1 },
      {
        key: 'displayMode',
        label: 'Display Mode',
        type: 'select',
        options: [
          { label: 'Formula + Live Values', value: 'formula_values' },
          { label: 'Live Substitution', value: 'live_sub' },
          { label: 'Direct Number (No Variable Labels)', value: 'inline_number' },
          { label: 'Counter Only (n -> y)', value: 'counter_only' },
        ],
      },
      {
        key: 'resultLayout',
        label: 'Result Placement',
        type: 'select',
        options: [
          { label: 'Side-by-Side (Beside Formula)', value: 'right' },
          { label: 'Stacked (Below Formula)', value: 'down' },
        ],
      },
      { key: 'accentColor', label: 'Accent Color', type: 'color' },
    ],
  },
  {
    id: 'geometry_scene',
    title: 'Geometry Shapes & Proof',
    subtitle: 'Triangles, circles, and rectangles with automatic side/angle labels',
    badge: 'Geometry',
    accentGradient: 'bg-zinc-900 border-zinc-800 hover:border-teal-500/70 hover:bg-zinc-800/80',
    defaultParams: {
      shapeType: 'right_triangle',
      title: '',
      labelA: 'a',
      labelB: 'b',
      labelC: 'c',
      bottomFormula: 'a^2 + b^2 = c^2',
      shapeColor: '#2dd4bf',
      inDuration: 1.2,
      holdDuration: 1.8,
      outDuration: 0.6,
    },
    fields: [
      {
        key: 'shapeType',
        label: 'Geometry Shape',
        type: 'select',
        options: [
          { label: 'Right Triangle (Siku-Siku)', value: 'right_triangle' },
          { label: 'Circle + Radius (Lingkaran)', value: 'circle' },
          { label: 'Rectangle + Diagonal', value: 'rectangle' },
          { label: 'Equilateral Triangle', value: 'equilateral' },
        ],
      },
      { key: 'title', label: 'Title (optional)', type: 'text', placeholder: 'e.g. Teorema Pythagoras' },
      { key: 'labelA', label: 'Side / Radius Label 1', type: 'text', placeholder: 'a or r' },
      { key: 'labelB', label: 'Side Label 2', type: 'text', placeholder: 'b' },
      { key: 'labelC', label: 'Hypotenuse / Label 3', type: 'text', placeholder: 'c' },
      { key: 'bottomFormula', label: 'Bottom Formula (LaTeX)', type: 'text', placeholder: 'a^2 + b^2 = c^2' },
      { key: 'shapeColor', label: 'Shape Color', type: 'color' },
      ...TIMING_FIELDS,
    ],
  },
  {
    id: 'shape_object',
    title: 'Shape Object',
    subtitle: '2D geometric shape that can morph smoothly into other shapes',
    badge: 'Shape',
    accentGradient: 'bg-zinc-900 border-zinc-800 hover:border-teal-500/70 hover:bg-zinc-800/80',
    defaultParams: {
      shapeKind: 'circle',
      strokeColor: '#2dd4bf',
      fillColor: '#2dd4bf',
      fillOpacity: 0.25,
      strokeWidth: 6,
      radius: 1.6,
      sideLength: 2.8,
      width: 3.6,
      height: 2.2,
      outerRadius: 1.6,
      innerRadius: 0.7,
      length: 3.2,
      size: 1.6,
      label: '',
      inDuration: 0.8,
      holdDuration: 1.6,
      outDuration: 0.6,
    },
    fields: [
      {
        key: 'shapeKind',
        label: 'Shape Type',
        type: 'select',
        options: [
          { label: 'Circle', value: 'circle' },
          { label: 'Square', value: 'square' },
          { label: 'Rectangle', value: 'rectangle' },
          { label: 'Triangle', value: 'triangle' },
          { label: 'Diamond', value: 'diamond' },
          { label: 'Pentagon', value: 'pentagon' },
          { label: 'Hexagon', value: 'hexagon' },
          { label: 'Star', value: 'star' },
          { label: 'Arrow', value: 'arrow' },
        ],
      },
      { key: 'radius', label: 'Radius (r)', type: 'number', min: 0.3, max: 4, step: 0.1 },
      { key: 'sideLength', label: 'Side Length (s)', type: 'number', min: 0.4, max: 6, step: 0.1 },
      { key: 'width', label: 'Width (w)', type: 'number', min: 0.5, max: 7, step: 0.1 },
      { key: 'height', label: 'Height (h)', type: 'number', min: 0.5, max: 7, step: 0.1 },
      { key: 'outerRadius', label: 'Outer Radius (R)', type: 'number', min: 0.4, max: 4, step: 0.1 },
      { key: 'innerRadius', label: 'Inner Radius (r)', type: 'number', min: 0.15, max: 3.5, step: 0.05 },
      { key: 'length', label: 'Arrow Length (L)', type: 'number', min: 0.5, max: 7, step: 0.1 },
      { key: 'strokeColor', label: 'Stroke Color', type: 'color' },
      { key: 'fillColor', label: 'Fill Color', type: 'color' },
      { key: 'fillOpacity', label: 'Fill Opacity (0 - 1)', type: 'number', min: 0, max: 1, step: 0.05 },
      { key: 'strokeWidth', label: 'Stroke Width', type: 'number', min: 1, max: 16, step: 1 },
      { key: 'label', label: 'Center Label (optional)', type: 'text', placeholder: 'e.g. A or r' },
      ...TIMING_FIELDS,
    ],
  },
  {
    id: 'number_line',
    title: 'Number Line & Interval',
    subtitle: 'Animate a number line with highlighted intervals, points, and labels',
    badge: 'Algebra',
    accentGradient: 'bg-zinc-900 border-zinc-800 hover:border-teal-500/70 hover:bg-zinc-800/80',
    defaultParams: {
      minVal: -5,
      maxVal: 5,
      step: 1,
      highlightStart: -2,
      highlightEnd: 3,
      showDot: true,
      dotVal: 3,
      labelText: '-2 \\le x \\le 3',
      color: '#38bdf8',
      accentColor: '#facc15',
      inDuration: 1.0,
      holdDuration: 2.0,
      outDuration: 0.6,
    },
    fields: [
      { key: 'minVal', label: 'Min Value', type: 'number', min: -50, max: 50, step: 1 },
      { key: 'maxVal', label: 'Max Value', type: 'number', min: -50, max: 50, step: 1 },
      { key: 'step', label: 'Tick Step', type: 'number', min: 0.5, max: 10, step: 0.5 },
      { key: 'highlightStart', label: 'Interval Start', type: 'number', min: -50, max: 50, step: 0.5 },
      { key: 'highlightEnd', label: 'Interval End', type: 'number', min: -50, max: 50, step: 0.5 },
      { key: 'showDot', label: 'Show Point Marker', type: 'boolean' },
      { key: 'dotVal', label: 'Point Value', type: 'number', min: -50, max: 50, step: 0.5 },
      { key: 'labelText', label: 'Top Formula (LaTeX)', type: 'text', placeholder: '-2 \\le x \\le 3' },
      { key: 'color', label: 'Line Color', type: 'color' },
      { key: 'accentColor', label: 'Highlight Color', type: 'color' },
      ...TIMING_FIELDS,
    ],
  },
  {
    id: 'vector_scene',
    title: 'Vector & Angle Diagram',
    subtitle: '2D vectors on a coordinate plane with angle arc and resultant',
    badge: 'Geometry',
    accentGradient: 'bg-zinc-900 border-zinc-800 hover:border-teal-500/70 hover:bg-zinc-800/80',
    defaultParams: {
      ax: 3,
      ay: 1,
      bx: 1,
      by: 3,
      showResultant: true,
      showAngle: true,
      labelA: '\\vec{a}',
      labelB: '\\vec{b}',
      colorA: '#38bdf8',
      colorB: '#f472b6',
      colorR: '#34d399',
      inDuration: 1.2,
      holdDuration: 2.0,
      outDuration: 0.6,
    },
    fields: [
      { key: 'ax', label: 'Vector A (x)', type: 'number', min: -6, max: 6, step: 0.5 },
      { key: 'ay', label: 'Vector A (y)', type: 'number', min: -4, max: 4, step: 0.5 },
      { key: 'bx', label: 'Vector B (x)', type: 'number', min: -6, max: 6, step: 0.5 },
      { key: 'by', label: 'Vector B (y)', type: 'number', min: -4, max: 4, step: 0.5 },
      { key: 'showResultant', label: 'Show Resultant (a + b)', type: 'boolean' },
      { key: 'showAngle', label: 'Show Angle Arc (θ)', type: 'boolean' },
      { key: 'labelA', label: 'Label A (LaTeX)', type: 'text', placeholder: '\\vec{a}' },
      { key: 'labelB', label: 'Label B (LaTeX)', type: 'text', placeholder: '\\vec{b}' },
      { key: 'colorA', label: 'Vector A Color', type: 'color' },
      { key: 'colorB', label: 'Vector B Color', type: 'color' },
      { key: 'colorR', label: 'Resultant Color', type: 'color' },
      ...TIMING_FIELDS,
    ],
  },
  {
    id: 'blank_scene',
    title: 'Blank Scene',
    subtitle: 'Empty canvas ready for your own Manim Python code',
    badge: 'Code',
    accentGradient: 'bg-zinc-900 border-zinc-800 hover:border-teal-500/70 hover:bg-zinc-800/80',
    defaultParams: {
      inDuration: 0.8,
      holdDuration: 2.0,
      outDuration: 0.6,
    },
    fields: [...TIMING_FIELDS],
  },
  {
    id: 'ai_magic',
    title: 'Custom AI Magic',
    subtitle: 'Describe any math animation in plain English or Indonesian',
    badge: 'AI',
    accentGradient: 'bg-zinc-900 border-zinc-800 hover:border-teal-500/70 hover:bg-zinc-800/80',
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

function normalizeEquationSteps(
  params: Record<string, ManimParamValue>
): EquationStep[] {
  if (Array.isArray(params.steps) && params.steps.length > 0) {
    return params.steps;
  }
  // Backward compatibility for legacy step1/step2/step3 params
  const fallbackColor = safeColor(params.highlightColor, '#2dd4bf');
  const legacy: EquationStep[] = [];
  if (params.step1) {
    legacy.push({ id: 'step_1', latex: String(params.step1), highlight: 'none', color: fallbackColor });
  }
  if (params.step2) {
    legacy.push({ id: 'step_2', latex: String(params.step2), highlight: 'none', color: fallbackColor });
  }
  if (params.step3) {
    legacy.push({ id: 'step_3', latex: String(params.step3), highlight: 'pulse', color: fallbackColor });
  }
  return legacy.length > 0
    ? legacy
    : [{ id: 'step_1', latex: 'x^2 + 2x = 8', highlight: 'none', color: fallbackColor }];
}

function readTiming(params: Record<string, ManimParamValue>) {
  const inDur = Math.max(0, Number(params.inDuration ?? 0.8));
  const holdDur = Math.max(0, Number(params.holdDuration ?? 1.5));
  const outDur = Math.max(0, Number(params.outDuration ?? 0.6));
  return { inDur, holdDur, outDur };
}

function outAnimCode(outDur: number): string {
  if (outDur <= 0.05) return '';
  return `\n        if self.mobjects:\n            self.play(*[FadeOut(m) for m in self.mobjects], run_time=${outDur.toFixed(2)})`;
}

export function getStepTiming(
  step: EquationStep,
  isLast = true
): {
  inDur: number;
  holdDur: number;
  outDur: number;
  speed: number;
  total: number;
} {
  const speed = Math.max(0.25, Number(step.speed ?? 1) || 1);
  const inDur = Math.max(0, Number(step.inDuration ?? 0.8));
  const holdDur = Math.max(0, Number(step.holdDuration ?? 1.0));
  const outDur = isLast ? Math.max(0, Number(step.outDuration ?? 0)) : 0;
  const total = inDur / speed + holdDur + outDur / speed;
  return { inDur, holdDur, outDur, speed, total };
}

export const SHAPE_CATALOG = [
  { kind: 'circle', name: 'Circle', color: '#2dd4bf' },
  { kind: 'square', name: 'Square', color: '#38bdf8' },
  { kind: 'rectangle', name: 'Rectangle', color: '#60a5fa' },
  { kind: 'triangle', name: 'Triangle', color: '#a78bfa' },
  { kind: 'diamond', name: 'Diamond', color: '#f472b6' },
  { kind: 'pentagon', name: 'Pentagon', color: '#fbbf24' },
  { kind: 'hexagon', name: 'Hexagon', color: '#34d399' },
  { kind: 'star', name: 'Star', color: '#facc15' },
  { kind: 'arrow', name: 'Arrow', color: '#fb7185' },
] as const;

export function generateCodeFromPreset(
  presetId: string,
  params: Record<string, ManimParamValue>
): string {
  const { inDur, holdDur, outDur } = readTiming(params);

  if (presetId === 'shape_object') {
    const shapeExpr = buildManimShapeExpr(params);
    const label = String(params.label ?? '').trim();
    const hasLabel = label.length > 0;
    return `${CREATOR_HEADER}

class ManiMoraScene(Scene):
    def construct(self):
        add_optional_bg(self)
        shape = ${shapeExpr}.scale(SKALA_UNIVERSAL)
        ${hasLabel ? `lbl = Text(${pyLit(label)}, font_size=40, color=WHITE).scale(SKALA_UNIVERSAL).move_to(shape.get_center())` : ''}
${
  inDur <= 0.05
    ? `        self.add(shape${hasLabel ? ', lbl' : ''})`
    : `        self.play(Create(shape)${hasLabel ? ', FadeIn(lbl)' : ''}, run_time=${inDur.toFixed(2)})`
}
${holdDur > 0.05 ? `        self.wait(${holdDur.toFixed(2)})` : ''}${outAnimCode(outDur)}
`;
  }

  if (presetId === 'blank_scene') {
    const totalWait = Math.max(0.5, inDur + holdDur + outDur);
    return `${CREATOR_HEADER}

class ManiMoraScene(Scene):
    def construct(self):
        add_optional_bg(self)
        # Blank scene: write your custom Manim animations below.
        # Timing from Easy Form: in=${inDur.toFixed(2)}s, hold=${holdDur.toFixed(2)}s, out=${outDur.toFixed(2)}s
        self.wait(${totalWait.toFixed(2)})
`;
  }

  if (presetId === 'equation_morph') {
    const steps = normalizeEquationSteps(params);
    const baseColor = safeColor(params.baseColor, '#ffffff');
    const accentFallback = safeColor(params.accentColor ?? params.highlightColor, '#2dd4bf');

    const declLines: string[] = [];
    const animLines: string[] = [];

    steps.forEach((step, idx) => {
      const { inDur: sIn, holdDur: sHold, outDur: sOut, speed: sSpeed } = getStepTiming(
        step,
        idx === steps.length - 1
      );
      const stepInRt = Math.max(0.1, sIn / sSpeed).toFixed(2);
      const stepOutRt = Math.max(0.1, sOut / sSpeed).toFixed(2);
      const stepColor =
        step.highlight !== 'none'
          ? safeColor(step.color, accentFallback)
          : baseColor;
      const textColor =
        step.highlight === 'color' || step.highlight === 'pulse'
          ? stepColor
          : baseColor;

      declLines.push(
        `        eq_${idx} = MathTex(${texArgs(step.latex || 'x')}, font_size=56, color="${textColor}").scale(SKALA_UNIVERSAL)`
      );

      if (idx === 0) {
        if (sIn <= 0.05) {
          animLines.push(`        self.add(eq_0)`);
        } else {
          animLines.push(`        self.play(Write(eq_0), run_time=${stepInRt})`);
        }
      } else {
        animLines.push(
          `        self.play(TransformMatchingTex(eq_${idx - 1}, eq_${idx}), run_time=${stepInRt})`
        );
      }

      if (step.highlight === 'pulse') {
        animLines.push(
          `        self.play(Indicate(eq_${idx}, color="${stepColor}"), run_time=0.55)`
        );
      } else if (step.highlight === 'box') {
        animLines.push(
          `        box_${idx} = SurroundingRectangle(eq_${idx}, color="${stepColor}", buff=0.28, corner_radius=0.12, stroke_width=4)`
        );
        animLines.push(`        self.play(Create(box_${idx}), run_time=0.45)`);
      } else if (step.highlight === 'glow') {
        animLines.push(
          `        glow_outer_${idx} = SurroundingRectangle(eq_${idx}, color="${stepColor}", buff=0.34, corner_radius=0.16, stroke_width=10).set_stroke(opacity=0.28)`
        );
        animLines.push(
          `        glow_inner_${idx} = SurroundingRectangle(eq_${idx}, color="${stepColor}", buff=0.28, corner_radius=0.12, stroke_width=4)`
        );
        animLines.push(
          `        self.play(Create(glow_outer_${idx}), Create(glow_inner_${idx}), run_time=0.5)`
        );
      }

      if (sHold >= 0.05) {
        animLines.push(`        self.wait(${sHold.toFixed(2)})`);
      }

      if (step.highlight === 'box' && idx < steps.length - 1) {
        animLines.push(`        self.play(FadeOut(box_${idx}), run_time=0.2)`);
      } else if (step.highlight === 'glow' && idx < steps.length - 1) {
        animLines.push(
          `        self.play(FadeOut(glow_outer_${idx}), FadeOut(glow_inner_${idx}), run_time=0.2)`
        );
      }

      if (sOut > 0.05 && idx === steps.length - 1) {
        animLines.push(
          `        if self.mobjects:\n            self.play(*[FadeOut(m) for m in self.mobjects], run_time=${stepOutRt})`
        );
      }
    });

    return `${CREATOR_HEADER}

class ManiMoraScene(Scene):
    def construct(self):
        add_optional_bg(self)
${declLines.join('\n')}

${animLines.join('\n')}
`;
  }

  if (presetId === 'function_plot') {
    const expr = String(params.expression || 'x**2').trim() || 'x**2';
    const label = String(params.label || 'y = x^2');
    const rawXMin = Number(params.xMin ?? -3);
    const rawXMax = Number(params.xMax ?? 3);
    const xMin = Number.isFinite(rawXMin) ? rawXMin : -3;
    const xMax = Number.isFinite(rawXMax) && rawXMax > xMin ? rawXMax : xMin + 2;
    const color = safeColor(params.lineColor, '#38bdf8');
    const areaMode = String(params.areaMode || 'none');
    const rawAMin = Number(params.areaMin ?? 0);
    const rawAMax = Number(params.areaMax ?? 2);
    const aMin = Math.max(xMin, Math.min(xMax, Number.isFinite(rawAMin) ? rawAMin : xMin));
    const aMax = Math.max(aMin + 0.1, Math.min(xMax, Number.isFinite(rawAMax) ? rawAMax : xMax));
    const showTangent = Boolean(params.showTangent);

    const axesIn = Math.max(0.1, inDur * 0.4).toFixed(2);
    const graphIn = Math.max(0.1, inDur * 0.6).toFixed(2);

    const areaLines =
      areaMode === 'shaded'
        ? `        area = axes.get_area(graph, x_range=[${aMin}, ${aMax}], color="${color}", opacity=0.32)
        ${inDur <= 0.05 ? 'self.add(area)' : 'self.play(FadeIn(area), run_time=0.4)'}`
        : areaMode === 'riemann'
          ? `        area = axes.get_riemann_rectangles(graph, x_range=[${aMin}, ${aMax}], dx=${Math.max(0.15, (aMax - aMin) / 8).toFixed(2)}, color="${color}", fill_opacity=0.45)
        ${inDur <= 0.05 ? 'self.add(area)' : 'self.play(Create(area), run_time=0.45)'}`
          : '';

    return `${CREATOR_HEADER}import numpy as np


def safe_fit(mob):
    mob.scale(SKALA_UNIVERSAL)
    if mob.width > config.frame_width * 0.85:
        mob.scale_to_fit_width(config.frame_width * 0.85)
    return mob


class ManiMoraScene(Scene):
    def construct(self):
        add_optional_bg(self)
        axes = safe_fit(Axes(
            x_range=[${xMin}, ${xMax}, 1],
            y_range=[-2, 10, 2],
            x_length=6.5,
            y_length=4.5,
            tips=False,
        ).set_color(GREY_B))
        fn = lambda x: ${expr}
        graph = axes.plot(fn, color="${color}", stroke_width=5)
        eq_label = safe_fit(MathTex(${pyLit(label)}, color="${color}")).next_to(axes, UP, buff=0.2)

${
  inDur <= 0.05
    ? '        self.add(axes, graph, eq_label)'
    : `        self.play(Create(axes), run_time=${axesIn})
        self.play(Create(graph), Write(eq_label), run_time=${graphIn})`
}
${areaLines}
${
  showTangent
    ? `        t_tracker = ValueTracker(${xMin + (xMax - xMin) * 0.15})
        def build_tangent():
            xv = t_tracker.get_value()
            yv = fn(xv)
            eps = 1e-4
            slope = (fn(xv + eps) - fn(xv - eps)) / (2 * eps)
            pt = axes.c2p(xv, yv)
            dx = 1.1
            p1 = axes.c2p(xv - dx, yv - slope * dx)
            p2 = axes.c2p(xv + dx, yv + slope * dx)
            line = Line(p1, p2, color=YELLOW, stroke_width=4)
            dot = Dot(pt, color=YELLOW, radius=0.09)
            return VGroup(line, dot)
        tangent_grp = always_redraw(build_tangent)
        self.add(tangent_grp)
        self.play(t_tracker.animate.set_value(${xMax - (xMax - xMin) * 0.15}), run_time=${Math.max(0.5, holdDur).toFixed(2)}, rate_func=smooth)`
    : holdDur > 0.05
      ? `        self.wait(${holdDur.toFixed(2)})`
      : ''
}${outAnimCode(outDur)}
`;
  }

  if (presetId === 'geometry_scene') {
    const shapeType = String(params.shapeType || 'right_triangle');
    const title = String(params.title ?? '').trim();
    const labelA = String(params.labelA ?? 'a').trim();
    const labelB = String(params.labelB ?? 'b').trim();
    const labelC = String(params.labelC ?? 'c').trim();
    const bottomFormula = String(params.bottomFormula ?? '').trim();
    const color = safeColor(params.shapeColor, '#2dd4bf');
    const shapeInRt = Math.max(0.1, inDur * 0.65).toFixed(2);
    const lblInRt = Math.max(0.1, inDur * 0.35).toFixed(2);

    const shapeBody =
      shapeType === 'circle'
        ? `        shape = Circle(radius=1.7 * SKALA_UNIVERSAL, color="${color}", stroke_width=5, fill_color="${color}", fill_opacity=0.12)
        center_dot = Dot(shape.get_center(), color=WHITE, radius=0.07)
        rad_line = Line(shape.get_center(), shape.point_at_angle(25 * DEGREES), color=YELLOW, stroke_width=4)
        geom_grp = VGroup(shape, center_dot, rad_line)
        labels_grp = VGroup()
        ${labelA ? `labels_grp.add(MathTex(${texArgs(labelA)}, font_size=44, color=YELLOW).next_to(rad_line.get_center(), UP, buff=0.15))` : ''}`
        : shapeType === 'rectangle'
          ? `        shape = Rectangle(width=3.8 * SKALA_UNIVERSAL, height=2.3 * SKALA_UNIVERSAL, color="${color}", stroke_width=5, fill_color="${color}", fill_opacity=0.12)
        diag = DashedLine(shape.get_corner(DL), shape.get_corner(UR), color=YELLOW, stroke_width=3.5)
        geom_grp = VGroup(shape, diag)
        labels_grp = VGroup()
        ${labelA ? `labels_grp.add(MathTex(${texArgs(labelA)}, font_size=44, color=WHITE).next_to(shape, DOWN, buff=0.2))` : ''}
        ${labelB ? `labels_grp.add(MathTex(${texArgs(labelB)}, font_size=44, color=WHITE).next_to(shape, LEFT, buff=0.2))` : ''}
        ${labelC ? `labels_grp.add(MathTex(${texArgs(labelC)}, font_size=42, color=YELLOW).move_to(diag.get_center() + UP * 0.28 + LEFT * 0.15))` : ''}`
          : shapeType === 'equilateral'
            ? `        shape = RegularPolygon(n=3, color="${color}", stroke_width=5, fill_color="${color}", fill_opacity=0.12).scale(2.0 * SKALA_UNIVERSAL)
        verts = shape.get_vertices()
        geom_grp = VGroup(shape)
        labels_grp = VGroup()
        ${labelA ? `labels_grp.add(MathTex(${texArgs(labelA)}, font_size=44, color=WHITE).next_to(Line(verts[1], verts[2]).get_center(), DOWN, buff=0.2))` : ''}
        ${labelB ? `labels_grp.add(MathTex(${texArgs(labelB)}, font_size=44, color=WHITE).next_to(Line(verts[0], verts[1]).get_center(), LEFT, buff=0.2))` : ''}
        ${labelC ? `labels_grp.add(MathTex(${texArgs(labelC)}, font_size=44, color=WHITE).next_to(Line(verts[2], verts[0]).get_center(), RIGHT, buff=0.2))` : ''}`
            : `        p_origin = LEFT * 1.6 * SKALA_UNIVERSAL + DOWN * 0.9 * SKALA_UNIVERSAL
        p_right = RIGHT * 1.8 * SKALA_UNIVERSAL + DOWN * 0.9 * SKALA_UNIVERSAL
        p_top = LEFT * 1.6 * SKALA_UNIVERSAL + UP * 1.5 * SKALA_UNIVERSAL
        shape = Polygon(p_origin, p_right, p_top, color="${color}", stroke_width=5, fill_color="${color}", fill_opacity=0.12)
        ra = RightAngle(Line(p_origin, p_right), Line(p_origin, p_top), length=0.32 * SKALA_UNIVERSAL, color=WHITE)
        geom_grp = VGroup(shape, ra)
        labels_grp = VGroup()
        ${labelA ? `labels_grp.add(MathTex(${texArgs(labelA)}, font_size=44, color=WHITE).next_to(Line(p_origin, p_top).get_center(), LEFT, buff=0.22))` : ''}
        ${labelB ? `labels_grp.add(MathTex(${texArgs(labelB)}, font_size=44, color=WHITE).next_to(Line(p_origin, p_right).get_center(), DOWN, buff=0.22))` : ''}
        ${labelC ? `labels_grp.add(MathTex(${texArgs(labelC)}, font_size=44, color=YELLOW).move_to(Line(p_right, p_top).get_center() + UR * 0.26))` : ''}`;

    return `${CREATOR_HEADER}

class ManiMoraScene(Scene):
    def construct(self):
        add_optional_bg(self)
${shapeBody}
        full = VGroup(geom_grp, labels_grp)
        ${bottomFormula ? `btm = MathTex(${texArgs(bottomFormula)}, font_size=50, color=WHITE).scale(SKALA_UNIVERSAL).next_to(full, DOWN, buff=0.45)\n        full.add(btm)` : ''}
        ${title ? `ttl = Text(${pyLit(title)}, font_size=36, color=WHITE).scale(SKALA_UNIVERSAL).next_to(full, UP, buff=0.4)\n        full.add(ttl)` : ''}
        full.move_to(ORIGIN)
        if full.width > config.frame_width * 0.86:
            full.scale_to_fit_width(config.frame_width * 0.86)
        if full.height > config.frame_height * 0.84:
            full.scale_to_fit_height(config.frame_height * 0.84)
${
  inDur <= 0.05
    ? '        self.add(full)'
    : `        ${title ? 'self.add(ttl)\n        ' : ''}self.play(Create(geom_grp), run_time=${shapeInRt})
        if len(labels_grp) > 0:
            self.play(FadeIn(labels_grp), run_time=${lblInRt})
        ${bottomFormula ? `self.play(Write(btm), run_time=0.45)` : ''}`
}
${holdDur > 0.05 ? `        self.wait(${holdDur.toFixed(2)})` : ''}${outAnimCode(outDur)}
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
      const tIn = (inDur * 0.3).toFixed(2);
      const cIn = (inDur * 0.7).toFixed(2);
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

${
  inDur <= 0.05
    ? '        self.add(title, sectors)'
    : `        self.play(Write(title), run_time=${tIn})
        self.play(LaggedStart(*[Create(s) for s in sectors], lag_ratio=0.15), run_time=${cIn})`
}
${holdDur > 0.05 ? `        self.wait(${holdDur.toFixed(2)})` : ''}${outAnimCode(outDur)}
`;
    }

    const tIn = (inDur * 0.3).toFixed(2);
    const cIn = (inDur * 0.7).toFixed(2);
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

${
  inDur <= 0.05
    ? '        self.add(title, chart)'
    : `        self.play(Write(title), run_time=${tIn})
        self.play(Create(chart), run_time=${cIn})`
}
${holdDur > 0.05 ? `        self.wait(${holdDur.toFixed(2)})` : ''}${outAnimCode(outDur)}
`;
  }

  if (presetId === 'formula_callout') {
    const title = String(params.title ?? '').trim();
    const formula = String(params.formula || 'a^2 + b^2 = c^2');
    const color = safeColor(params.boxColor, '#a78bfa');
    const style = String(params.style || 'none');

    const hasTitle = title.length > 0;
    const formulaPos = hasTitle ? '.shift(DOWN * 0.25)' : '';
    const formulaColor = style === 'pulse' ? color : '#ffffff';

    const decls: string[] = [];
    const plays: string[] = [];

    if (hasTitle) {
      decls.push(
        `        title = Text(${pyLit(title)}, font_size=38, color=WHITE).scale(SKALA_UNIVERSAL).shift(UP * 1.25)`
      );
      decls.push(
        `        formula = MathTex(${texArgs(formula)}, font_size=64, color="${formulaColor}").scale(SKALA_UNIVERSAL)${formulaPos}`
      );
      plays.push(
        inDur <= 0.05
          ? `        self.add(title, formula)`
          : `        self.play(FadeIn(title, shift=DOWN * 0.2), Write(formula), run_time=${inDur.toFixed(2)})`
      );
    } else {
      decls.push(
        `        formula = MathTex(${texArgs(formula)}, font_size=68, color="${formulaColor}").scale(SKALA_UNIVERSAL)`
      );
      plays.push(
        inDur <= 0.05
          ? `        self.add(formula)`
          : `        self.play(Write(formula), run_time=${inDur.toFixed(2)})`
      );
    }

    if (style === 'pulse') {
      plays.push(`        self.play(Indicate(formula, color="${color}"), run_time=0.6)`);
    } else if (style === 'underline') {
      decls.push(`        accent = Underline(formula, color="${color}", stroke_width=6)`);
      plays.push(`        self.play(Create(accent), run_time=0.5)`);
    } else if (style === 'box') {
      decls.push(
        `        accent = SurroundingRectangle(formula, color="${color}", buff=0.32, corner_radius=0.14, stroke_width=4)`
      );
      plays.push(`        self.play(Create(accent), run_time=0.5)`);
    } else if (style === 'glow') {
      decls.push(
        `        glow = SurroundingRectangle(formula, color="${color}", buff=0.38, corner_radius=0.18, stroke_width=10).set_stroke(opacity=0.28)`
      );
      decls.push(
        `        accent = SurroundingRectangle(formula, color="${color}", buff=0.32, corner_radius=0.14, stroke_width=4)`
      );
      plays.push(`        self.play(Create(glow), Create(accent), run_time=0.6)`);
      plays.push(`        self.play(Indicate(formula, color="${color}"), run_time=0.5)`);
    }

    if (holdDur > 0.05) {
      plays.push(`        self.wait(${holdDur.toFixed(2)})`);
    }

    return `${CREATOR_HEADER}

class ManiMoraScene(Scene):
    def construct(self):
        add_optional_bg(self)
${decls.join('\n')}

${plays.join('\n')}${outAnimCode(outDur)}
`;
  }

  if (presetId === 'dynamic_variable') {
    const rawIndep = String(params.indepVar || 'n').replace(/[^a-zA-Z0-9_]/g, '') || 'n';
    const indepVar = /^[a-zA-Z_]/.test(rawIndep) ? rawIndep : 'n';
    const depVar = String(params.depVar || 'y').trim() || 'y';
    const expr = String(params.expression || '(1 + 1/n)**n').trim() || '(1 + 1/n)**n';
    const headerLatex = String(params.headerLatex ?? '').trim();
    const rangeMin = Number(params.rangeMin ?? 1);
    const rangeMax = Number(params.rangeMax ?? 100);
    const sweepRt = Math.max(0.2, inDur);
    const holdTime = Math.max(0, holdDur);
    const indepDec = Math.min(4, Math.max(0, Math.round(Number(params.indepDecimals ?? 0))));
    const depDec = Math.min(6, Math.max(0, Math.round(Number(params.depDecimals ?? 4))));
    const curve = ['linear', 'smooth', 'rush_into'].includes(String(params.curve))
      ? String(params.curve)
      : 'smooth';
    const displayMode = String(params.displayMode || 'formula_values');
    const resultLayout = String(params.resultLayout || 'right') === 'down' ? 'DOWN' : 'RIGHT';
    const accent = safeColor(params.accentColor, '#2dd4bf');
    const rawTemplate = headerLatex || expr.replace(/\*\*/g, '^');
    const inlineTemplate = rawTemplate.includes('=')
      ? rawTemplate.replace(/^\s*[^=]+=\s*/, '')
      : rawTemplate;

    return `${CREATOR_HEADER}import math
import re


def safe_fit(mob):
    mob.scale(SKALA_UNIVERSAL)
    if mob.width > config.frame_width * 0.85:
        mob.scale_to_fit_width(config.frame_width * 0.85)
    return mob


def eval_dep(val):
    ns = {
        "sin": math.sin,
        "cos": math.cos,
        "tan": math.tan,
        "exp": math.exp,
        "log": math.log,
        "sqrt": math.sqrt,
        "pi": math.pi,
        "e": math.e,
        "abs": abs,
        "${indepVar}": val,
    }
    try:
        res = eval(${pyLit(expr)}, {"__builtins__": {}}, ns)
        return float(res)
    except (ZeroDivisionError, ValueError, OverflowError):
        try:
            ns["${indepVar}"] = val + 1e-9
            res = eval(${pyLit(expr)}, {"__builtins__": {}}, ns)
            return float(res)
        except Exception:
            return 0.0


class ManiMoraScene(Scene):
    def construct(self):
        add_optional_bg(self)
        tracker = ValueTracker(${rangeMin})
${
  headerLatex && displayMode !== 'counter_only' && displayMode !== 'inline_number'
    ? `        header = safe_fit(MathTex(${pyLit(headerLatex)}, font_size=46, color=WHITE)).to_edge(UP, buff=0.6)
        self.add(header)`
    : ''
}

        def build_readout():
            v = tracker.get_value()
            d = eval_dep(v)
            v_str = f"{v:.${indepDec}f}"
            d_str = f"{d:.${depDec}f}"
${
  displayMode === 'inline_number'
    ? `            tpl_rhs = ${pyLit(inlineTemplate)}
            sub_tex = re.sub(r'(?<![a-zA-Z\\\\])' + re.escape(${pyLit(indepVar)}) + r'(?![a-zA-Z])', lambda _m: "{" + v_str + "}", tpl_rhs)
            t1 = MathTex(sub_tex, font_size=48, color=WHITE)
            t2 = MathTex(f"= {d_str}", font_size=50, color="${accent}")
            lbl = VGroup(t1, t2).arrange(${resultLayout}, buff=${resultLayout === 'RIGHT' ? '0.28' : '0.35'})`
    : displayMode === 'live_sub'
      ? `            lbl = MathTex(f"${indepVar} = {v_str}", r"\\quad\\Rightarrow\\quad", f"${depVar} = {d_str}", font_size=44, color="${accent}")`
      : displayMode === 'counter_only'
        ? `            t1 = MathTex(f"${indepVar} = {v_str}", font_size=52, color=WHITE)
            t2 = MathTex(f"${depVar} = {d_str}", font_size=56, color="${accent}")
            lbl = VGroup(t1, t2).arrange(DOWN, buff=0.4)`
        : `            t1 = MathTex(f"${indepVar} = {v_str}", font_size=48, color=WHITE)
            t2 = MathTex(f"${depVar} = {d_str}", font_size=54, color="${accent}")
            lbl = VGroup(t1, t2).arrange(DOWN, buff=0.35).shift(DOWN * 0.35)`
}
            return safe_fit(lbl)

        readout = always_redraw(build_readout)
        self.add(readout)
        self.play(tracker.animate.set_value(${rangeMax}), run_time=${sweepRt.toFixed(2)}, rate_func=${curve})
${holdTime > 0.05 ? `        self.wait(${holdTime.toFixed(2)})` : ''}${outAnimCode(outDur)}
`;
  }

  if (presetId === 'number_line') {
    const minVal = Number(params.minVal ?? -5);
    const maxVal = Math.max(minVal + 1, Number(params.maxVal ?? 5));
    const step = Math.max(0.25, Number(params.step ?? 1));
    const hStart = Math.max(minVal, Math.min(maxVal, Number(params.highlightStart ?? -2)));
    const hEnd = Math.max(hStart, Math.min(maxVal, Number(params.highlightEnd ?? 3)));
    const showDot = params.showDot !== false;
    const dotVal = Math.max(minVal, Math.min(maxVal, Number(params.dotVal ?? hEnd)));
    const labelText = String(params.labelText ?? '-2 \\le x \\le 3');
    const color = String(params.color ?? '#38bdf8');
    const accent = String(params.accentColor ?? '#facc15');
    const inDur = Math.max(0, Number(params.inDuration ?? 1.0));
    const holdDur = Math.max(0, Number(params.holdDuration ?? 2.0));
    const outDur = Math.max(0, Number(params.outDuration ?? 0.6));

    return `${CREATOR_HEADER}

class ManiMoraScene(Scene):
    def construct(self):
        add_optional_bg(self)
        nl = NumberLine(
            x_range=[${minVal}, ${maxVal}, ${step}],
            length=6.2,
            color="${color}",
            include_numbers=True,
            label_direction=DOWN,
            font_size=26,
        )
        p_start = nl.n2p(${hStart})
        p_end = nl.n2p(${hEnd})
        interval = Line(p_start, p_end, color="${accent}", stroke_width=8)
        dot_a = Dot(p_start, color="${accent}", radius=0.09)
        dot_b = Dot(p_end, color="${accent}", radius=0.09)
${
  showDot
    ? `        marker = Dot(nl.n2p(${dotVal}), color=WHITE, radius=0.11)`
    : `        marker = VGroup()`
}
${
  labelText.trim()
    ? `        lbl = safe_fit(MathTex(${pyLit(labelText)}, font_size=48, color="${accent}")).next_to(nl, UP, buff=0.65)`
    : `        lbl = VGroup()`
}
        group = safe_fit(VGroup(nl, interval, dot_a, dot_b, marker, lbl))
${
  inDur > 0.05
    ? `        self.play(Create(nl), run_time=${(inDur * 0.5).toFixed(2)})
        self.play(Create(interval), FadeIn(dot_a), FadeIn(dot_b)${showDot ? ', FadeIn(marker)' : ''}${labelText.trim() ? ', Write(lbl)' : ''}, run_time=${(inDur * 0.5).toFixed(2)})`
    : `        self.add(group)`
}
${holdDur > 0.05 ? `        self.wait(${holdDur.toFixed(2)})` : ''}${outAnimCode(outDur)}
`;
  }

  if (presetId === 'vector_scene') {
    const ax = Number(params.ax ?? 3);
    const ay = Number(params.ay ?? 1);
    const bx = Number(params.bx ?? 1);
    const by = Number(params.by ?? 3);
    const showResultant = params.showResultant !== false;
    const showAngle = params.showAngle !== false;
    const labelA = String(params.labelA ?? '\\vec{a}');
    const labelB = String(params.labelB ?? '\\vec{b}');
    const colorA = String(params.colorA ?? '#38bdf8');
    const colorB = String(params.colorB ?? '#f472b6');
    const colorR = String(params.colorR ?? '#34d399');
    const inDur = Math.max(0, Number(params.inDuration ?? 1.2));
    const holdDur = Math.max(0, Number(params.holdDuration ?? 2.0));
    const outDur = Math.max(0, Number(params.outDuration ?? 0.6));

    return `${CREATOR_HEADER}

class ManiMoraScene(Scene):
    def construct(self):
        add_optional_bg(self)
        plane = NumberPlane(
            x_range=[-5, 5, 1],
            y_range=[-4, 4, 1],
            x_length=6.0,
            y_length=4.8,
            background_line_style={"stroke_opacity": 0.28},
        )
        origin = plane.c2p(0, 0)
        p_a = plane.c2p(${ax}, ${ay})
        p_b = plane.c2p(${bx}, ${by})
        p_r = plane.c2p(${ax + bx}, ${ay + by})

        vec_a = Arrow(origin, p_a, buff=0, color="${colorA}", stroke_width=5)
        vec_b = Arrow(origin, p_b, buff=0, color="${colorB}", stroke_width=5)
        lbl_a = MathTex(${pyLit(labelA)}, font_size=34, color="${colorA}").next_to(vec_a.get_end(), RIGHT, buff=0.15)
        lbl_b = MathTex(${pyLit(labelB)}, font_size=34, color="${colorB}").next_to(vec_b.get_end(), UP, buff=0.15)
        items = [plane, vec_a, vec_b, lbl_a, lbl_b]
${
  showAngle
    ? `        ang = Angle(Line(origin, p_a), Line(origin, p_b), radius=0.55, color=YELLOW)
        ang_lbl = MathTex(r"\\theta", font_size=28, color=YELLOW).next_to(ang, UR, buff=0.08)
        items.extend([ang, ang_lbl])`
    : ''
}
${
  showResultant
    ? `        dash1 = DashedLine(p_a, p_r, color=GRAY_B, stroke_opacity=0.6)
        dash2 = DashedLine(p_b, p_r, color=GRAY_B, stroke_opacity=0.6)
        vec_r = Arrow(origin, p_r, buff=0, color="${colorR}", stroke_width=5)
        lbl_r = MathTex(${pyLit(`${labelA} + ${labelB}`)}, font_size=32, color="${colorR}").next_to(vec_r.get_end(), UR, buff=0.15)
        items.extend([dash1, dash2, vec_r, lbl_r])`
    : ''
}
        scene_group = safe_fit(VGroup(*items))
${
  inDur > 0.05
    ? `        self.play(Create(plane), run_time=${(inDur * 0.35).toFixed(2)})
        self.play(GrowArrow(vec_a), Write(lbl_a), GrowArrow(vec_b), Write(lbl_b), run_time=${(inDur * 0.4).toFixed(2)})
        ${showAngle ? 'self.play(Create(ang), Write(ang_lbl), run_time=0.35)\n        ' : ''}${showResultant ? `self.play(Create(dash1), Create(dash2), GrowArrow(vec_r), Write(lbl_r), run_time=${Math.max(0.3, inDur * 0.35).toFixed(2)})` : ''}`
    : `        self.add(scene_group)`
}
${holdDur > 0.05 ? `        self.wait(${holdDur.toFixed(2)})` : ''}${outAnimCode(outDur)}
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
