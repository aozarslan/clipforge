/**
 * Server-side OpenAI client (shared by API routes in src/).
 * Worker has its own client in worker/utils/ai.ts — keeping them separate
 * means each side can iterate without risk of cross-importing build artefacts.
 */

import OpenAI from "openai";

let _client: OpenAI | null = null;

export function openai(): OpenAI {
  if (!_client) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY is not set");
    }
    _client = new OpenAI({ apiKey });
  }
  return _client;
}
