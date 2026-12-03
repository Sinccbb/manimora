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
        apiKey: (parsed.apiKey ?? '').trim(),
        model: (parsed.model || 'gemini-4-hydrogen').trim(),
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
    const clean: AIConfig = {
      apiKey: cfg.apiKey.trim(),
      model: (cfg.model || 'gemini-4-hydrogen').trim(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore
  }
}

function offlinePromptToManim(prompt: string): string {
  const p = prompt.toLowerCase();

  if (p.includes('euler') || p.includes('1/n') || p.includes('limit')) {
    return `from manim import *

SKALA_UNIVERSAL = 1.2

def safe_fit(mob):
    mob.scale(SKALA_UNIVERSAL)
    if mob.width > config.frame_width * 0.85:
        mob.scale_to_fit_width(config.frame_width * 0.85)
    return mob

class ManiMoraScene(Scene):
    def construct(self):
        title = safe_fit(Text("Euler's Number (e)", font_size=34, color=TEAL)).to_edge(UP)
        eq1 = safe_fit(MathTex(r"\\lim_{n \\to \\infty}", r"\\left(", r"1", r"+", r"\\frac{1}{n}", r"\\right)^n", font_size=48))
        eq2 = safe_fit(MathTex(r"\\left(", r"1", r"+", r"\\frac{1}{1000}", r"\\right)^{1000}", r"\\approx", r"2.7169", font_size=44))
        eq3 = safe_fit(MathTex(r"e", r"\\approx", r"2.71828...", font_size=56, color=YELLOW))

        self.play(Write(title), Write(eq1), run_time=1.0)
        self.wait(0.8)
        self.play(TransformMatchingTex(eq1, eq2), run_time=1.0)
        self.wait(0.8)
        self.play(TransformMatchingTex(eq2, eq3), run_time=1.0)
        self.wait(1.0)
`;
  }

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

def safe_fit(mob):
    mob.scale(SKALA_UNIVERSAL)
    if mob.width > config.frame_width * 0.85:
        mob.scale_to_fit_width(config.frame_width * 0.85)
    return mob

class ManiMoraScene(Scene):
    def construct(self):
        title = safe_fit(Text("Step-by-Step", font_size=34, color=TEAL)).to_edge(UP)
        eq1 = safe_fit(MathTex(${tokens1}, font_size=52))
        eq2 = safe_fit(MathTex("x^2", "+", "2", "x", "-", "8", "=", "0", font_size=52))
        eq3 = safe_fit(MathTex("(", "x", "+", "4", ")", "(", "x", "-", "2", ")", "=", "0", font_size=52, color=YELLOW))

        self.play(Write(title), Write(eq1), run_time=1.0)
        self.wait(0.8)
        self.play(TransformMatchingTex(eq1, eq2), run_time=1.0)
        self.wait(0.8)
        self.play(TransformMatchingTex(eq2, eq3), run_time=1.0)
        self.wait(0.8)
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

def safe_fit(mob):
    mob.scale(SKALA_UNIVERSAL)
    if mob.width > config.frame_width * 0.85:
        mob.scale_to_fit_width(config.frame_width * 0.85)
    return mob

class ManiMoraScene(Scene):
    def construct(self):
        axes = safe_fit(Axes(x_range=[-4, 4, 1], y_range=[-1.5, 1.5, 0.5], x_length=6.5, y_length=3.8).set_color(GREY_B))
        curve = axes.plot(lambda x: ${fn}, color=TEAL, stroke_width=5)
        lbl = safe_fit(MathTex(r"${label}", color=TEAL)).next_to(axes, UP, buff=0.25)
        self.play(Create(axes))
        self.play(Create(curve), Write(lbl), run_time=1.5)
        self.wait(0.8)
`;
  }

  // Clean math placeholder that never echoes raw prompt text
  return `from manim import *

SKALA_UNIVERSAL = 1.2

def safe_fit(mob):
    mob.scale(SKALA_UNIVERSAL)
    if mob.width > config.frame_width * 0.85:
        mob.scale_to_fit_width(config.frame_width * 0.85)
    return mob

class ManiMoraScene(Scene):
    def construct(self):
        title = safe_fit(Text("Offline Math Preview", font_size=32, color=TEAL)).to_edge(UP)
        eq = safe_fit(MathTex(r"e^{i\\pi} + 1 = 0", font_size=60, color=WHITE))
        self.play(Write(title), Write(eq), run_time=1.0)
        self.wait(1.0)
`;
}

export async function generateManimFromPrompt(prompt: string): Promise<{
  code: string;
  usedOfflineFallback: boolean;
  error?: string;
}> {
  const cfg = loadAIConfig();
  if (window.manimora?.aiGenerateManim) {
    const res = await window.manimora.aiGenerateManim({
      prompt,
      apiKey: cfg.apiKey,
      model: cfg.model,
    });
    if (!res.usedOfflineFallback) {
      return {
        code: res.code,
        usedOfflineFallback: false,
        error: res.error,
      };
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
): Promise<{
  code: string;
  usedOfflineFallback: boolean;
  error?: string;
}> {
  const cfg = loadAIConfig();
  if (window.manimora?.aiFixManim) {
    const res = await window.manimora.aiFixManim({
      code,
      errorMessage,
      apiKey: cfg.apiKey,
      model: cfg.model,
    });
    if (!res.usedOfflineFallback) {
      return {
        code: res.code,
        usedOfflineFallback: false,
        error: res.error,
      };
    }
  }
  return {
    code: offlineFixPython(code, errorMessage),
    usedOfflineFallback: true,
  };
}
