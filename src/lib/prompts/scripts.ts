/**
 * Script Writer prompt — boş konudan viral senaryo üretir.
 */

import { registerPrompt } from "./registry";

registerPrompt({
  key: "scriptWriter",
  displayName: "AI Script Writer",
  description:
    "Konu + parametre alıp 30/60/90 saniyelik viral senaryo üretir (hook + vuruşlar + CTA). /api/scripts/generate kullanır.",
  versions: [
    {
      version: "v1.0.0",
      status: "stable",
      model: "gpt-4o-mini",
      temperature: 0.85,
      maxTokens: 1200,
      responseFormat: "json_object",
      changelog: "Initial production. Used by /scripts page.",
      // System prompt content is built at runtime with user parameters,
      // so registry stores a "template marker" — endpoint inlines the full text.
      system: "__TEMPLATE_AT_CALLSITE__",
    },
  ],
});
