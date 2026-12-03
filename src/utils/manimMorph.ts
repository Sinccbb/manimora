import type { TimelineClip, TransitionKind } from '../types/project';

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

function extractPrimaryLatex(
  clip: TimelineClip | undefined,
  which: 'first' | 'last'
): string {
  if (!clip?.manim) return 'x^2 + 2x = 8';
  const p = clip.manim.params;
  if (which === 'last') {
    if (p?.step3) return String(p.step3);
    if (p?.step2) return String(p.step2);
  }
  if (p?.step1) return String(p.step1);
  if (p?.formula) return String(p.formula);
  if (p?.label) return String(p.label);
  return latexFromCode(clip.manim.code, which) ?? 'x^2 + 2x = 8';
}

const MORPH_HEADER = `from manim import *

SKALA_UNIVERSAL = 1.2
`;

export function generateManimMorphCode(
  kind: TransitionKind,
  leftClip: TimelineClip | undefined,
  rightClip: TimelineClip | undefined,
  duration: number
): string {
  // Outgoing clip ends on its last equation, incoming clip starts on its first.
  const texA = extractPrimaryLatex(leftClip, 'last');
  const texB = extractPrimaryLatex(rightClip, 'first');
  const rt = Math.max(0.3, duration).toFixed(2);

  const objects = `        eq_a = MathTex(${texArgs(texA)}, font_size=60).scale(SKALA_UNIVERSAL)
        eq_b = MathTex(${texArgs(texB)}, font_size=60, color=TEAL).scale(SKALA_UNIVERSAL)
        self.add(eq_a)`;

  if (kind === 'manim_transform_matching_tex') {
    return `${MORPH_HEADER}

class ManiMoraMorphScene(Scene):
    def construct(self):
${objects}
        self.play(TransformMatchingTex(eq_a, eq_b), run_time=${rt})
`;
  }

  if (kind === 'manim_replacement_transform') {
    return `${MORPH_HEADER}

class ManiMoraMorphScene(Scene):
    def construct(self):
${objects}
        self.play(ReplacementTransform(eq_a, eq_b), run_time=${rt})
`;
  }

  const half = Math.max(0.2, duration / 2).toFixed(2);
  return `${MORPH_HEADER}

class ManiMoraMorphScene(Scene):
    def construct(self):
${objects}
        self.play(Unwrite(eq_a), run_time=${half})
        self.play(Write(eq_b), run_time=${half})
`;
}
