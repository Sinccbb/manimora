import { tokenizeLatexForManim } from './manimMorph';

export interface AIConfig {
  apiKey: string;
  model: string;
}

const STORAGE_KEY = 'manimora_gemini_config';

export function loadAIConfig(): AIConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AIConfig>;
      return {
        apiKey: parsed.apiKey ?? '',
        model: parsed.model || 'gemini-4-hydrogen',
      };
    }
  } catch {
    // ignore
  }
  return {
    apiKey: '',
    model: 'gemini-4-hydrogen',
  };
}

export function saveAIConfig(cfg: AIConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

function offlinePromptToManim(prompt: string): string {
  const p = prompt.toLowerCase();

  if (p.includes('solve') || p.includes('step') || p.includes('=')) {
    const eqMatch = prompt.match(
      /([a-zA-Z0-9^+\-*/().\s]+=+[a-zA-Z0-9^+\-*/().\s]+)/
    );
    const eq1 = eqMatch ? eqMatch[1].trim() : 'x^2 + 2x = 8';
    const tokens1 = tokenizeLatexForManim(eq1)
      .map((t) => JSON.stringify(t))
      .join(', ');
    return `from manim import *

SKALA_UNIVERSAL = 1.2

class ManiMoraScene(Scene):
    def construct(self):
        title = Text("Step-by-Step Solution", font_size=34, color=TEAL).to_edge(UP)
        eq1 = MathTex(${tokens1}, font_size=56).scale(SKALA_UNIVERSAL)
        eq2 = MathTex("x^2", "+", "2", "x", "-", "8", "=", "0", font_size=56).scale(SKALA_UNIVERSAL)
        eq3 = MathTex("(", "x", "+", "4", ")", "(", "x", "-", "2", ")", "=", "0", font_size=56, color=YELLOW).scale(SKALA_UNIVERSAL)
        ans = MathTex("x", "=", "-4", r"\\quad \\text{or} \\quad", "x", "=", "2", font_size=52, color=GREEN).scale(SKALA_UNIVERSAL).shift(DOWN * 1.4)

        self.play(Write(title), Write(eq1))
        self.wait(0.7)
        self.play(TransformMatchingTex(eq1, eq2))
        self.wait(0.7)
        self.play(TransformMatchingTex(eq2, eq3))
        self.play(FadeIn(ans, shift=UP * 0.3))
        self.wait(1.0)
`;
  }

  if (
    p.includes('sin') ||
    p.includes('cos') ||
    p.includes('wave') ||
    p.includes('graph') ||
    p.includes('plot')
  ) {
    const fn = p.includes('cos') ? 'np.cos(x)' : 'np.sin(x)';
    const label = p.includes('cos') ? 'y = \\cos(x)' : 'y = \\sin(x)';
    return `from manim import *
import numpy as np

SKALA_UNIVERSAL = 1.2

class ManiMoraScene(Scene):
    def construct(self):
        axes = Axes(x_range=[-4, 4, 1], y_range=[-1.5, 1.5, 0.5], x_length=7, y_length=4).set_color(GREY_B).scale(SKALA_UNIVERSAL * 0.9)
        curve = axes.plot(lambda x: ${fn}, color=TEAL, stroke_width=5)
        lbl = MathTex(r"${label}", color=TEAL).scale(SKALA_UNIVERSAL).next_to(axes, UP, buff=0.2)
        self.play(Create(axes))
        self.play(Create(curve), Write(lbl), run_time=1.8)
        self.wait(1.0)
`;
  }

  if (p.includes('integral') || p.includes('area') || p.includes('calculus')) {
    return `from manim import *

SKALA_UNIVERSAL = 1.2

class ManiMoraScene(Scene):
    def construct(self):
        axes = Axes(x_range=[0, 4, 1], y_range=[0, 10, 2], x_length=6.5, y_length=4.5).scale(SKALA_UNIVERSAL * 0.9)
        curve = axes.plot(lambda x: 0.6 * x**2, color=BLUE)
        area = axes.get_area(curve, x_range=[1, 3], color=TEAL, opacity=0.45)
        formula = MathTex(r"\\int_1^3 0.6x^2\\,dx", color=TEAL).scale(SKALA_UNIVERSAL).next_to(axes, UP, buff=0.2)
        self.play(Create(axes), Create(curve))
        self.play(FadeIn(area), Write(formula))
        self.wait(1.2)
`;
  }

  const safePrompt = prompt.replace(/\\/g, '').replace(/"/g, "'").slice(0, 48);
  return `from manim import *

SKALA_UNIVERSAL = 1.2

class ManiMoraScene(Scene):
    def construct(self):
        heading = Text("${safePrompt || 'ManiMora Math'}", font_size=40, color=TEAL).scale(SKALA_UNIVERSAL)
        box = SurroundingRectangle(heading, color=TEAL, buff=0.35, corner_radius=0.15)
        self.play(Write(heading))
        self.play(Create(box))
        self.wait(1.2)
`;
}

export async function generateManimFromPrompt(
  prompt: string
): Promise<{ code: string; usedOfflineFallback: boolean }> {
  const cfg = loadAIConfig();
  if (window.manimora?.aiGenerateManim) {
    const res = await window.manimora.aiGenerateManim({
      prompt,
      apiKey: cfg.apiKey,
      model: cfg.model,
    });
    if (!res.usedOfflineFallback && res.code) {
      return { code: res.code, usedOfflineFallback: false };
    }
  }
  return { code: offlinePromptToManim(prompt), usedOfflineFallback: true };
}

function offlineFixPython(code: string, errorMsg: string): string {
  const lines = code.split(/\r?\n/);
  const fixed = lines.map((line) => {
    const openP = (line.match(/\(/g) || []).length;
    const closeP = (line.match(/\)/g) || []).length;
    if (openP > closeP) {
      return line + ')'.repeat(openP - closeP);
    }
    return line;
  });

  let result = fixed.join('\n');
  if (errorMsg.includes('import') && !result.includes('from manim import')) {
    result = 'from manim import *\n\n' + result;
  }
  return result;
}

export async function fixManimCodeWithAI(
  code: string,
  errorMessage: string
): Promise<{ code: string; usedOfflineFallback: boolean }> {
  const cfg = loadAIConfig();
  if (window.manimora?.aiFixManim) {
    const res = await window.manimora.aiFixManim({
      code,
      errorMessage,
      apiKey: cfg.apiKey,
      model: cfg.model,
    });
    if (!res.usedOfflineFallback && res.code) {
      return { code: res.code, usedOfflineFallback: false };
    }
  }
  return {
    code: offlineFixPython(code, errorMessage),
    usedOfflineFallback: true,
  };
}
