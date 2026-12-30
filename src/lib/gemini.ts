import { GoogleGenAI } from '@google/genai';
import { getCleanEnv } from './env.ts';

let cachedClient: GoogleGenAI | null = null;
let cachedKeyFingerprint = '';

export function getGeminiClient(): GoogleGenAI {
  const apiKey = getCleanEnv('GEMINI_API_KEY');
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  const fingerprint = `${apiKey.length}:${apiKey.slice(-4)}`;
  if (!cachedClient || cachedKeyFingerprint !== fingerprint) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKeyFingerprint = fingerprint;
  }
  return cachedClient;
}

export async function probeGeminiConnectivity(): Promise<{
  configured: boolean;
  reachable: boolean;
  latencyMs: number;
  error?: string;
}> {
  const apiKey = getCleanEnv('GEMINI_API_KEY');
  if (!apiKey) {
    return {
      configured: false,
      reachable: false,
      latencyMs: 0,
      error: 'GEMINI_API_KEY is not configured.',
    };
  }
  const startedAt = Date.now();
  try {
    const ai = getGeminiClient();
    const model = await ai.models.get({ model: 'gemini-helium' });
    return {
      configured: true,
      reachable: Boolean(model?.name),
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    return {
      configured: true,
      reachable: false,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message.slice(0, 160) : 'Gemini connectivity check failed.',
    };
  }
}
