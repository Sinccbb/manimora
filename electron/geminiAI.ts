import { app } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import type {
  AIFixRequest,
  AIGenerateRequest,
  AIResult,
  AISavedConfig,
  AITestResult,
} from '../src/types/ipc';

const DEFAULT_MODEL = 'gemini-4-hydrogen';

const SYSTEM_RULES = `You are an expert Manim Community Edition v0.22.0 mathematical animator creating educational step-by-step animations.
NEVER echo the user's prompt text verbatim onto the screen. Instead, design a real mathematical visualization.

Strict Rules:
1. Return ONLY valid runnable Python code using \`from manim import *\` with a single \`class ManiMoraScene(Scene):\` and \`def construct(self):\`.
2. Define \`SKALA_UNIVERSAL = 1.2\` at the top.
3. VERTICAL SCREEN SAFE FIT: Every title, equation, table, or diagram MUST fit comfortably inside the vertical frame width. Write a helper:
   def safe_fit(mob):
       mob.scale(SKALA_UNIVERSAL)
       if mob.width > config.frame_width * 0.85:
           mob.scale_to_fit_width(config.frame_width * 0.85)
       return mob
   Apply \`safe_fit(...)\` to every Text, MathTex, Axes, or VGroup you create so nothing clips off the left/right edges on 3:4 or 9:16 screens.
4. PROPER MATH VISUALIZATION: For step-by-step calculations or limits (e.g. (1 + 1/n)^n -> e), show a short concise title at the top, animate the algebraic/numerical progression step-by-step using \`MathTex\` and \`TransformMatchingTex\` with valid grouped tokens (e.g. \`r"1/n"\`, \`r"^n"\`, \`r"\\approx"\`), and highlight the final result cleanly.
5. In \`MathTex(...)\`, NEVER isolate \`^\` or \`_\` as standalone tokens. Keep superscripts/subscripts attached to their base.
6. Strictly NEVER use \`key_map={...}\` in \`TransformMatchingTex\`.
7. Use clean pacing (\`run_time=1.0\`, \`self.wait(0.8)\`) and keep total duration around 5-10 seconds. Do not use external files or network calls.`;

function getConfigPath(): string {
  return path.join(app.getPath('userData'), 'ai-settings.json');
}

export function maskApiKey(key?: string): string | undefined {
  const k = key?.trim();
  if (!k) return undefined;
  if (k.length <= 8) return `${k.slice(0, 2)}...${k.slice(-2)}`;
  return `${k.slice(0, 4)}...${k.slice(-4)}`;
}

export async function loadSavedAIConfig(): Promise<AISavedConfig> {
  let diskKey = '';
  let diskModel = DEFAULT_MODEL;
  try {
    const raw = await fs.readFile(getConfigPath(), 'utf-8');
    const parsed = JSON.parse(raw) as { apiKey?: string; model?: string };
    diskKey = (parsed.apiKey ?? '').trim();
    diskModel = (parsed.model || DEFAULT_MODEL).trim();
  } catch {
    // No saved file yet
  }
  const envKey = (process.env.GEMINI_API_KEY ?? '').trim();
  const effectiveKey = diskKey || envKey;
  return {
    apiKey: diskKey,
    model: diskModel || DEFAULT_MODEL,
    hasEnvKey: Boolean(envKey),
    maskedKey: maskApiKey(effectiveKey),
  };
}

export async function saveAIConfigToDisk(cfg: {
  apiKey: string;
  model: string;
}): Promise<AISavedConfig> {
  const clean = {
    apiKey: cfg.apiKey.trim(),
    model: (cfg.model || DEFAULT_MODEL).trim(),
  };
  await fs.mkdir(path.dirname(getConfigPath()), { recursive: true });
  await fs.writeFile(getConfigPath(), JSON.stringify(clean, null, 2), 'utf-8');
  return loadSavedAIConfig();
}

async function resolveCredentials(
  overrideKey?: string,
  overrideModel?: string
): Promise<{ apiKey: string; model: string }> {
  const saved = await loadSavedAIConfig();
  const apiKey = (
    overrideKey?.trim() ||
    saved.apiKey ||
    process.env.GEMINI_API_KEY?.trim() ||
    ''
  ).trim();
  const model = (
    overrideModel?.trim() ||
    saved.model ||
    DEFAULT_MODEL
  ).trim();
  return { apiKey, model };
}

function extractPythonCode(raw: string): string {
  const fence = raw.match(/```(?:python)?\s*([\s\S]*?)```/i);
  if (fence && fence[1]) {
    return fence[1].trim();
  }
  return raw.trim();
}

async function callGeminiText(
  apiKey: string,
  model: string,
  prompt: string
): Promise<string> {
  const ai = new GoogleGenAI({ apiKey });

  try {
    const interaction = await ai.interactions.create({
      model,
      input: prompt,
    });
    const text = interaction.output_text;
    if (text && text.trim()) return text;
    throw new Error('Empty output_text from Gemini Interactions API.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const shouldRetryGenerateContent =
      /not found|unsupported|interactions|404|400|invalid argument/i.test(msg);
    if (!shouldRetryGenerateContent) {
      throw err;
    }

    const fallbackRes = await ai.models.generateContent({
      model,
      contents: prompt,
    });
    const text = fallbackRes.text;
    if (!text || !text.trim()) {
      throw new Error(msg);
    }
    return text;
  }
}

export function hasEnvGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export async function testGeminiKey(req: {
  apiKey?: string;
  model?: string;
}): Promise<AITestResult> {
  const { apiKey, model } = await resolveCredentials(req.apiKey, req.model);
  if (!apiKey) {
    return {
      ok: false,
      message: 'No API key provided or saved.',
    };
  }

  try {
    const text = await callGeminiText(
      apiKey,
      model,
      'Reply with exactly the word OK.'
    );
    return {
      ok: true,
      message: `Connected (${model}): ${text.trim().slice(0, 32)}`,
      maskedKey: maskApiKey(apiKey),
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Connection test failed',
      maskedKey: maskApiKey(apiKey),
    };
  }
}

export async function generateManimViaGemini(
  req: AIGenerateRequest
): Promise<AIResult> {
  const { apiKey, model } = await resolveCredentials(req.apiKey, req.model);
  if (!apiKey) {
    return { code: '', usedOfflineFallback: true };
  }

  try {
    const raw = await callGeminiText(
      apiKey,
      model,
      `${SYSTEM_RULES}\n\nUser request:\n${req.prompt}`
    );
    const code = extractPythonCode(raw);
    if (!/def\s+construct\s*\(\s*self\s*\)/.test(code)) {
      return {
        code: '',
        usedOfflineFallback: false,
        error:
          'Gemini responded, but the output did not contain a valid `def construct(self):` Manim scene.',
      };
    }
    return { code, usedOfflineFallback: false };
  } catch (err) {
    return {
      code: '',
      usedOfflineFallback: false,
      error: err instanceof Error ? err.message : 'Gemini API request failed',
    };
  }
}

export async function fixManimViaGemini(req: AIFixRequest): Promise<AIResult> {
  const { apiKey, model } = await resolveCredentials(req.apiKey, req.model);
  if (!apiKey) {
    return { code: '', usedOfflineFallback: true };
  }

  try {
    const raw = await callGeminiText(
      apiKey,
      model,
      `${SYSTEM_RULES}\n\nFix the following Manim script based on this error. Return ONLY the corrected Python code.\n\nError:\n${req.errorMessage}\n\nCode:\n${req.code}`
    );
    const code = extractPythonCode(raw);
    if (!/def\s+construct\s*\(\s*self\s*\)/.test(code)) {
      return {
        code: '',
        usedOfflineFallback: false,
        error:
          'Gemini fix response did not contain a valid `def construct(self):` Manim scene.',
      };
    }
    return { code, usedOfflineFallback: false };
  } catch (err) {
    return {
      code: '',
      usedOfflineFallback: false,
      error: err instanceof Error ? err.message : 'Gemini API fix failed',
    };
  }
}
