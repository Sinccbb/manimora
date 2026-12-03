import { GoogleGenAI } from '@google/genai';
import type { AIFixRequest, AIGenerateRequest, AIResult } from '../src/types/ipc';

const SYSTEM_RULES = `You are a Manim Community Edition v0.22.0 expert.
Rules:
1. Return ONLY valid runnable Python code using \`from manim import *\` with a single \`class ManiMoraScene(Scene):\` and \`def construct(self):\`.
2. Define \`SKALA_UNIVERSAL = 1.2\` at the top and scale main math/text mobjects by \`SKALA_UNIVERSAL\`.
3. When using \`MathTex\` for \`TransformMatchingTex\`, split into valid LaTeX tokens where superscripts/subscripts stay attached to their base (e.g. \`MathTex("x^2", "+", "2", "x", "=", "8")\`). NEVER isolate \`^\` or \`_\` as standalone tokens.
4. Strictly NEVER use \`key_map={...}\` in \`TransformMatchingTex\`.
5. Keep animations concise (3-6 seconds). Do not use external files or network calls.`;

function extractPythonCode(raw: string): string {
  const fence = raw.match(/```(?:python)?\s*([\s\S]*?)```/i);
  if (fence && fence[1]) {
    return fence[1].trim();
  }
  return raw.trim();
}

function resolveApiKey(userKey?: string): string {
  return (userKey || process.env.GEMINI_API_KEY || '').trim();
}

export function hasEnvGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export async function generateManimViaGemini(
  req: AIGenerateRequest
): Promise<AIResult> {
  const apiKey = resolveApiKey(req.apiKey);
  if (!apiKey) {
    return { code: '', usedOfflineFallback: true };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const interaction = await ai.interactions.create({
      model: (req.model || 'gemini-4-hydrogen').trim(),
      input: `${SYSTEM_RULES}\n\nUser request:\n${req.prompt}`,
    });
    const text = interaction.output_text;
    if (!text) {
      throw new Error('Empty response from Gemini Interactions API');
    }
    return {
      code: extractPythonCode(text),
      usedOfflineFallback: false,
    };
  } catch (err) {
    return {
      code: '',
      usedOfflineFallback: true,
      error: err instanceof Error ? err.message : 'Gemini request failed',
    };
  }
}

export async function fixManimViaGemini(req: AIFixRequest): Promise<AIResult> {
  const apiKey = resolveApiKey(req.apiKey);
  if (!apiKey) {
    return { code: '', usedOfflineFallback: true };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const interaction = await ai.interactions.create({
      model: (req.model || 'gemini-4-hydrogen').trim(),
      input: `${SYSTEM_RULES}\n\nFix the following Manim script based on this error. Return ONLY the corrected Python code.\n\nError:\n${req.errorMessage}\n\nCode:\n${req.code}`,
    });
    const text = interaction.output_text;
    if (!text) {
      throw new Error('Empty response from Gemini Interactions API');
    }
    return {
      code: extractPythonCode(text),
      usedOfflineFallback: false,
    };
  } catch (err) {
    return {
      code: '',
      usedOfflineFallback: true,
      error: err instanceof Error ? err.message : 'Gemini request failed',
    };
  }
}
