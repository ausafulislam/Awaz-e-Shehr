import { GoogleGenAI } from '@google/genai';
import { isGeminiConfigured } from './env';

let standardClient: GoogleGenAI | null = null;
let alphaClient: GoogleGenAI | null = null;

/**
 * Lazy server-side Gemini SDK client (default API version).
 */
export function getGeminiServerClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  if (!standardClient) {
    standardClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY!.trim(),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return standardClient;
}

/**
 * Lazy server-side Gemini SDK client configured for v1alpha (required for authTokens.create).
 */
export function getGeminiAlphaServerClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  if (!alphaClient) {
    alphaClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY!.trim(),
      httpOptions: {
        apiVersion: 'v1alpha',
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return alphaClient;
}
