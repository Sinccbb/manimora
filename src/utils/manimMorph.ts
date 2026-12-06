import type {
  EquationStep,
  ManimParamValue,
  TimelineClip,
  TransitionKind,
} from '../types/project';

/**
 * Splits a LaTeX string into tokens for Manim Community v0.21+/v0.22+
 * `MathTex(*tokens)` + `TransformMatchingTex` (no `key_map`).
 *
 * Manim joins the tokens with `\special{dvisvgm:raw <g ...>}` markers, so every
 * token must be valid LaTeX on its own boundary. That means:
 *  - `^` / `_` never stand alone: they stay glued to their base and argument
 *    (`x^2`, `x^{n+1}`, `a_n`, `x_1^2`).
 *  - commands keep their arguments (`\frac{a}{b}`, `\sqrt[3]{x}`, `\text{...}`).
 *  - balanced `{...}` groups stay intact.
 *  - operators, numbers and single variables split so matching parts can fly.
 */
export function tokenizeLatexForManim(latex: string): string[] {
  const src = latex.trim();
  if (!src) return [latex];

  const tokens: string[] = [];
  let i = 0;
  const n = src.length;

  const skipSpaces = () => {
    while (i < n && /\s/.test(src[i])) i++;
  };

  // Reads a balanced group starting at src[i] === open. Returns '' if unbalanced.
  const readGroup = (open: string, close: string): string => {
    if (src[i] !== open) return '';
    let depth = 0;
    const start = i;
    for (let j = i; j < n; j++) {
      const ch = src[j];
      if (ch === '\\') {
        j++; // skip escaped char like \{ or \}
        continue;
      }
      if (ch === open) depth++;
      else if (ch === close) {
        depth--;
        if (depth === 0) {
          i = j + 1;
          return src.slice(start, j + 1);
        }
      }
    }
    // Unbalanced: swallow the rest so we never emit broken LaTeX fragments
    i = n;
    return src.slice(start);
  };

  const readCommand = (): string => {
    // src[i] === '\\'
    const start = i;
    i++;
    if (i < n && /[a-zA-Z]/.test(src[i])) {
      while (i < n && /[a-zA-Z]/.test(src[i])) i++;
    } else if (i < n) {
      i++; // control symbol: \, \; \{ \} \\ etc.
    }
    let out = src.slice(start, i);

    // \left( / \right) keep their delimiter
    if (out === '\\left' || out === '\\right') {
      skipSpaces();
      if (i < n) {
        if (src[i] === '\\') out += readCommand();
        else out += src[i++];
      }
      return out;
    }

    // Swallow arguments: optional [..] then any number of {..}
    for (;;) {
      const save = i;
      skipSpaces();
      if (src[i] === '[' && out.match(/^\\(sqrt|root)$/)) {
        out += readGroup('[', ']');
      } else if (src[i] === '{') {
        out += readGroup('{', '}');
      } else {
        i = save;
        break;
      }
    }
    return out;
  };

  // A single script argument: {group}, \command(+args), or one character
  const readScriptArg = (): string => {
    skipSpaces();
    if (i >= n) return '{}';
    if (src[i] === '{') return readGroup('{', '}');
    if (src[i] === '\\') return readCommand();
    return src[i++];
  };

  const readAtom = (): string => {
    const ch = src[i];
    if (ch === '\\') return readCommand();
    if (ch === '{') return readGroup('{', '}');
    if (/[0-9]/.test(ch)) {
      const start = i;
      while (i < n && /[0-9.]/.test(src[i])) i++;
      return src.slice(start, i);
    }
    i++;
    return ch;
  };

  while (i < n) {
    skipSpaces();
    if (i >= n) break;

    let token: string;
    if (src[i] === '^' || src[i] === '_') {
      // Script with no base (e.g. leading ^2): give it an empty base
      token = '{}';
    } else {
      token = readAtom();
    }

    // Glue any following sub/superscripts onto this token
    for (;;) {
      const save = i;
      skipSpaces();
      if (src[i] === '^' || src[i] === '_') {
        const op = src[i++];
        token += op + readScriptArg();
      } else {
        i = save;
        break;
      }
    }

    // A closing ")" followed by a script, e.g. (x+1)^2, keeps the script on ")"
    tokens.push(token);
  }

  return tokens.length > 0 ? tokens : [latex];
}

function pyLit(val: string): string {
  return JSON.stringify(val);
}

function texArgs(latex: string): string {
  return tokenizeLatexForManim(latex).map(pyLit).join(', ');
}

/** Pull the LaTeX out of a MathTex(...) call in generated or hand-written code. */
function latexFromCode(code: string, which: 'first' | 'last'): string | null {
  const calls = [...code.matchAll(/MathTex\(([^)]*)\)/g)];
  if (calls.length === 0) return null;
  const call = which === 'first' ? calls[0] : calls[calls.length - 1];
  const parts: string[] = [];
  for (const m of call[1].matchAll(/r?("(?:[^"\\]|\\.)*")/g)) {
    const isRaw = m[0].startsWith('r');
    if (isRaw) {
      parts.push(m[1].slice(1, -1));
    } else {
      try {
        parts.push(JSON.parse(m[1]) as string);
      } catch {
        parts.push(m[1].slice(1, -1));
      }
    }
  }
  return parts.length ? parts.join(' ') : null;
}

interface ExtractedClipVisual {
  latex: string;
  title: string;
  color: string;
  fontSize: number;
  shiftDown: number;
  offsetX: number;
  offsetY: number;
  scale: number;
  rotation: number;
}

function safeHexColor(val: unknown, fallback: string): string {
  const s = String(val ?? '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fallback;
}

function extractClipVisual(
  clip: TimelineClip | undefined,
  which: 'first' | 'last',
  projectWidth = 1080,
  projectHeight = 1440
): ExtractedClipVisual {
  const manimFrameH = 8.0;
  const manimFrameW = manimFrameH * (projectWidth / Math.max(1, projectHeight));
  const offsetX = clip ? (clip.transform.x / Math.max(1, projectWidth)) * manimFrameW : 0;
  const offsetY = clip ? (-clip.transform.y / Math.max(1, projectHeight)) * manimFrameH : 0;
  const scale = clip ? Math.max(0.2, (clip.transform.scaleX + clip.transform.scaleY) / 2) : 1;
  const rotation = clip ? clip.transform.rotation || 0 : 0;

  if (!clip?.manim) {
    if (clip?.kind === 'text' && clip.textOverlay?.text) {
      return {
        latex: `\\text{${clip.textOverlay.text.replace(/[{}]/g, '')}}`,
        title: '',
        color: safeHexColor(clip.textOverlay.color, '#ffffff'),
        fontSize: 56,
        shiftDown: 0,
        offsetX,
        offsetY,
        scale,
        rotation,
      };
    }
    return {
      latex: 'x^2 + 2x = 8',
      title: '',
      color: '#ffffff',
      fontSize: 60,
      shiftDown: 0,
      offsetX,
      offsetY,
      scale,
      rotation,
    };
  }

  const presetId = clip.manim.presetId;
  const p = clip.manim.params ?? {};

  if (presetId === 'equation_morph') {
    const steps = Array.isArray(p.steps) ? (p.steps as EquationStep[]) : [];
    if (steps.length > 0) {
      const chosen = which === 'last' ? steps[steps.length - 1] : steps[0];
      const baseColor = safeHexColor(p.baseColor, '#ffffff');
      const stepColor =
        chosen.highlight === 'color' || chosen.highlight === 'pulse'
          ? safeHexColor(chosen.color, '#2dd4bf')
          : baseColor;
      return {
        latex: String(chosen.latex || 'x'),
        title: '',
        color: stepColor,
        fontSize: 56,
        shiftDown: 0,
        offsetX,
        offsetY,
        scale,
        rotation,
      };
    }
  }

  if (presetId === 'formula_callout') {
    const title = String(p.title ?? '').trim();
    const style = String(p.style || 'none');
    const boxColor = safeHexColor(p.boxColor, '#a78bfa');
    return {
      latex: String(p.formula || 'a^2 + b^2 = c^2'),
      title,
      color: style === 'pulse' ? boxColor : '#ffffff',
      fontSize: title ? 64 : 68,
      shiftDown: title ? 0.25 : 0,
      offsetX,
      offsetY,
      scale,
      rotation,
    };
  }

  if (presetId === 'dynamic_variable') {
    const rawHeader = String(p.headerLatex || p.expression || 'y = x').replace(/\*\*/g, '^');
    return {
      latex: rawHeader,
      title: '',
      color: safeHexColor(p.accentColor, '#2dd4bf'),
      fontSize: 52,
      shiftDown: 0,
      offsetX,
      offsetY,
      scale,
      rotation,
    };
  }

  if (presetId === 'function_plot') {
    return {
      latex: String(p.label || p.expression || 'y = x^2').replace(/\*\*/g, '^'),
      title: '',
      color: safeHexColor(p.lineColor, '#38bdf8'),
      fontSize: 52,
      shiftDown: 0,
      offsetX,
      offsetY,
      scale,
      rotation,
    };
  }

  if (presetId === 'geometry_scene') {
    return {
      latex: String(p.bottomFormula || 'a^2 + b^2 = c^2'),
      title: String(p.title ?? '').trim(),
      color: safeHexColor(p.shapeColor, '#2dd4bf'),
      fontSize: 54,
      shiftDown: 0.2,
      offsetX,
      offsetY,
      scale,
      rotation,
    };
  }

  // Legacy or custom Python code fallback
  let fallbackTex: string | null = null;
  if (which === 'last') {
    if (p.step3) fallbackTex = String(p.step3);
    else if (p.step2) fallbackTex = String(p.step2);
  }
  if (!fallbackTex && p.step1) fallbackTex = String(p.step1);
  if (!fallbackTex && p.formula) fallbackTex = String(p.formula);
  if (!fallbackTex && p.label) fallbackTex = String(p.label);
  if (!fallbackTex) fallbackTex = latexFromCode(clip.manim.code, which);

  return {
    latex: fallbackTex || 'x^2 + 2x = 8',
    title: String(p.title ?? '').trim(),
    color: '#ffffff',
    fontSize: 60,
    shiftDown: 0,
    offsetX,
    offsetY,
    scale,
    rotation,
  };
}

const MORPH_HEADER = `from manim import *

SKALA_UNIVERSAL = 1.2
`;

export function buildManimShapeExpr(
  params: Record<string, ManimParamValue> | undefined
): string {
  const p = params ?? {};
  const kind = String(p.shapeKind || 'circle');
  const stroke = safeHexColor(p.strokeColor, '#2dd4bf');
  const fill = safeHexColor(p.fillColor, stroke);
  const op = Math.min(1, Math.max(0, Number(p.fillOpacity ?? 0.25)));
  const sw = Math.min(20, Math.max(1, Number(p.strokeWidth ?? 6)));
  const r = Math.min(3.5, Math.max(0.4, Number(p.size ?? 1.6)));
  const radius = Math.min(4.0, Math.max(0.3, Number(p.radius ?? r)));
  const sideLen = Math.min(6.0, Math.max(0.4, Number(p.sideLength ?? r * 1.8)));
  const rectW = Math.min(7.0, Math.max(0.5, Number(p.width ?? r * 2.4)));
  const rectH = Math.min(7.0, Math.max(0.5, Number(p.height ?? r * 1.45)));
  const outerR = Math.min(4.0, Math.max(0.4, Number(p.outerRadius ?? r)));
  const innerR = Math.min(outerR * 0.9, Math.max(0.15, Number(p.innerRadius ?? r * 0.45)));
  const arrowLen = Math.min(7.0, Math.max(0.5, Number(p.length ?? r * 2)));

  switch (kind) {
    case 'square':
      return `Square(side_length=${sideLen.toFixed(2)}, color="${stroke}", stroke_width=${sw}, fill_color="${fill}", fill_opacity=${op.toFixed(2)})`;
    case 'rectangle':
      return `Rectangle(width=${rectW.toFixed(2)}, height=${rectH.toFixed(2)}, color="${stroke}", stroke_width=${sw}, fill_color="${fill}", fill_opacity=${op.toFixed(2)})`;
    case 'triangle':
      return `Triangle(color="${stroke}", stroke_width=${sw}, fill_color="${fill}", fill_opacity=${op.toFixed(2)}).scale_to_fit_width(${sideLen.toFixed(2)})`;
    case 'diamond':
      return `Square(side_length=${sideLen.toFixed(2)}, color="${stroke}", stroke_width=${sw}, fill_color="${fill}", fill_opacity=${op.toFixed(2)}).rotate(45 * DEGREES)`;
    case 'pentagon':
      return `RegularPolygon(n=5, color="${stroke}", stroke_width=${sw}, fill_color="${fill}", fill_opacity=${op.toFixed(2)}).scale_to_fit_width(${sideLen.toFixed(2)})`;
    case 'hexagon':
      return `RegularPolygon(n=6, color="${stroke}", stroke_width=${sw}, fill_color="${fill}", fill_opacity=${op.toFixed(2)}).scale_to_fit_width(${sideLen.toFixed(2)})`;
    case 'star':
      return `Star(n=5, outer_radius=${outerR.toFixed(2)}, inner_radius=${innerR.toFixed(2)}, color="${stroke}", stroke_width=${sw}, fill_color="${fill}", fill_opacity=${op.toFixed(2)})`;
    case 'arrow':
      return `Arrow(LEFT * ${(arrowLen / 2).toFixed(2)}, RIGHT * ${(arrowLen / 2).toFixed(2)}, color="${stroke}", stroke_width=${sw}, buff=0)`;
    case 'circle':
    default:
      return `Circle(radius=${radius.toFixed(2)}, color="${stroke}", stroke_width=${sw}, fill_color="${fill}", fill_opacity=${op.toFixed(2)})`;
  }
}

export function generateManimMorphCode(
  kind: TransitionKind,
  leftClip: TimelineClip | undefined,
  rightClip: TimelineClip | undefined,
  duration: number,
  projectWidth = 1080,
  projectHeight = 1440
): string {
  const visA = extractClipVisual(leftClip, 'last', projectWidth, projectHeight);
  const visB = extractClipVisual(rightClip, 'first', projectWidth, projectHeight);
  const rt = Math.max(0.25, duration).toFixed(2);

  const isShapeA = leftClip?.manim?.presetId === 'shape_object';
  const isShapeB = rightClip?.manim?.presetId === 'shape_object';

  const posA = `RIGHT * ${visA.offsetX.toFixed(3)} + UP * ${(visA.offsetY - visA.shiftDown).toFixed(3)}`;
  const posB = `RIGHT * ${visB.offsetX.toFixed(3)} + UP * ${(visB.offsetY - visB.shiftDown).toFixed(3)}`;
  const titlePosA = `RIGHT * ${visA.offsetX.toFixed(3)} + UP * ${(visA.offsetY + 1.25).toFixed(3)}`;
  const titlePosB = `RIGHT * ${visB.offsetX.toFixed(3)} + UP * ${(visB.offsetY + 1.25).toFixed(3)}`;

  const rotAChain =
    Math.abs(visA.rotation) > 0.01
      ? `.rotate(${(-visA.rotation).toFixed(3)} * DEGREES)`
      : '';
  const rotBChain =
    Math.abs(visB.rotation) > 0.01
      ? `.rotate(${(-visB.rotation).toFixed(3)} * DEGREES)`
      : '';

  const objALine = isShapeA
    ? `        eq_a = ${buildManimShapeExpr(leftClip?.manim?.params)}.scale(SKALA_UNIVERSAL * ${visA.scale.toFixed(3)})${rotAChain}.move_to(${posA})`
    : `        eq_a = MathTex(${texArgs(visA.latex)}, font_size=${visA.fontSize}, color="${visA.color}").scale(SKALA_UNIVERSAL * ${visA.scale.toFixed(3)})${rotAChain}.move_to(${posA})`;

  const objBLine = isShapeB
    ? `        eq_b = ${buildManimShapeExpr(rightClip?.manim?.params)}.scale(SKALA_UNIVERSAL * ${visB.scale.toFixed(3)})${rotBChain}.move_to(${posB})`
    : `        eq_b = MathTex(${texArgs(visB.latex)}, font_size=${visB.fontSize}, color="${visB.color}").scale(SKALA_UNIVERSAL * ${visB.scale.toFixed(3)})${rotBChain}.move_to(${posB})`;

  const setupLines: string[] = [
    objALine,
    objBLine,
    `        if eq_a.width > config.frame_width * 0.88: eq_a.scale_to_fit_width(config.frame_width * 0.88)`,
    `        if eq_b.width > config.frame_width * 0.88: eq_b.scale_to_fit_width(config.frame_width * 0.88)`,
    `        self.add(eq_a)`,
  ];

  const extraAnims: string[] = [];

  // Handle optional labels on Shape objects
  const lblA = isShapeA ? String(leftClip?.manim?.params?.label ?? '').trim() : '';
  const lblB = isShapeB ? String(rightClip?.manim?.params?.label ?? '').trim() : '';
  if (lblA && lblB) {
    setupLines.push(
      `        slbl_a = Text(${pyLit(lblA)}, font_size=40, color=WHITE).scale(SKALA_UNIVERSAL * ${visA.scale.toFixed(3)}).move_to(eq_a.get_center())`,
      `        slbl_b = Text(${pyLit(lblB)}, font_size=40, color=WHITE).scale(SKALA_UNIVERSAL * ${visB.scale.toFixed(3)}).move_to(eq_b.get_center())`,
      `        self.add(slbl_a)`
    );
    extraAnims.push('ReplacementTransform(slbl_a, slbl_b)');
  } else if (lblA) {
    setupLines.push(
      `        slbl_a = Text(${pyLit(lblA)}, font_size=40, color=WHITE).scale(SKALA_UNIVERSAL * ${visA.scale.toFixed(3)}).move_to(eq_a.get_center())`,
      `        self.add(slbl_a)`
    );
    extraAnims.push('FadeOut(slbl_a)');
  } else if (lblB) {
    setupLines.push(
      `        slbl_b = Text(${pyLit(lblB)}, font_size=40, color=WHITE).scale(SKALA_UNIVERSAL * ${visB.scale.toFixed(3)}).move_to(eq_b.get_center())`
    );
    extraAnims.push('FadeIn(slbl_b)');
  }

  if (visA.title && visB.title) {
    setupLines.push(
      `        title_a = Text(${pyLit(visA.title)}, font_size=38, color=WHITE).scale(SKALA_UNIVERSAL * ${visA.scale.toFixed(3)}).move_to(${titlePosA})`,
      `        title_b = Text(${pyLit(visB.title)}, font_size=38, color=WHITE).scale(SKALA_UNIVERSAL * ${visB.scale.toFixed(3)}).move_to(${titlePosB})`,
      `        self.add(title_a)`
    );
    if (visA.title !== visB.title || posA !== posB) {
      extraAnims.push('ReplacementTransform(title_a, title_b)');
    }
  } else if (visA.title && !visB.title) {
    setupLines.push(
      `        title_a = Text(${pyLit(visA.title)}, font_size=38, color=WHITE).scale(SKALA_UNIVERSAL * ${visA.scale.toFixed(3)}).move_to(${titlePosA})`,
      `        self.add(title_a)`
    );
    extraAnims.push('FadeOut(title_a, shift=UP * 0.2)');
  } else if (!visA.title && visB.title) {
    setupLines.push(
      `        title_b = Text(${pyLit(visB.title)}, font_size=38, color=WHITE).scale(SKALA_UNIVERSAL * ${visB.scale.toFixed(3)}).move_to(${titlePosB})`
    );
    extraAnims.push('FadeIn(title_b, shift=DOWN * 0.2)');
  }

  const extraSuffix = extraAnims.length > 0 ? `, ${extraAnims.join(', ')}` : '';

  if (kind === 'manim_transform_matching_tex' && !isShapeA && !isShapeB) {
    return `${MORPH_HEADER}

class ManiMoraMorphScene(Scene):
    def construct(self):
${setupLines.join('\n')}
        self.play(TransformMatchingTex(eq_a, eq_b)${extraSuffix}, run_time=${rt})
`;
  }

  if (
    kind === 'manim_replacement_transform' ||
    (kind === 'manim_transform_matching_tex' && (isShapeA || isShapeB))
  ) {
    return `${MORPH_HEADER}

class ManiMoraMorphScene(Scene):
    def construct(self):
${setupLines.join('\n')}
        self.play(ReplacementTransform(eq_a, eq_b)${extraSuffix}, run_time=${rt})
`;
  }

  const half = Math.max(0.15, duration / 2).toFixed(2);
  const outCmd = isShapeA ? 'Uncreate(eq_a)' : 'Unwrite(eq_a)';
  const inCmd = isShapeB ? 'Create(eq_b)' : 'Write(eq_b)';
  const outTitle = visA.title && !visB.title ? ', FadeOut(title_a)' : '';
  const inTitle = !visA.title && visB.title ? ', FadeIn(title_b)' : visA.title && visB.title && visA.title !== visB.title ? ', ReplacementTransform(title_a, title_b)' : '';
  return `${MORPH_HEADER}

class ManiMoraMorphScene(Scene):
    def construct(self):
${setupLines.join('\n')}
        self.play(${outCmd}${outTitle}, run_time=${half})
        self.play(${inCmd}${inTitle}, run_time=${half})
`;
}
