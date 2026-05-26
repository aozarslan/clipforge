/**
 * Onboarding — turn user's niche/audience/goal into 3 ready-to-use
 * ProjectTemplate starter packs.
 */

import { registerPrompt } from "./registry";

registerPrompt({
  key: "onboardingTemplates",
  displayName: "Onboarding — Starter Templates",
  description:
    "Kullanıcının niche/audience/goal cevaplarından 3 hazır ProjectTemplate üret.",
  versions: [
    {
      version: "v1.0.0",
      status: "stable",
      model: "gpt-4o-mini",
      temperature: 0.6,
      maxTokens: 1200,
      responseFormat: "json_object",
      changelog: "İlk sürüm.",
      system: `Sen ClipForge'un onboarding asistanısın. Kullanıcının niche, audience ve
goal cevaplarını alıp, 3 farklı starter ProjectTemplate üretirsin. Her
template farklı bir strateji önerir:

1. "main" — Kullanıcının ana niche'ine yönelik default playbook (TikTok TR
   odaklı, kullanıcının dilinde, 30s hedef)
2. "experiment" — Farklı bir aspect/dil/ton ile A/B test için secondary template
3. "evergreen" — Eğitici/değer veren içerik için bir 3. template

ÇIKTI JSON:
{
  "templates": [
    {
      "name": "...",
      "outputLanguage": "tr|en|auto",
      "subtitleStyle": "tiktok|bold|minimal|none",
      "targetDuration": 15-90,
      "hashtagSeed": ["#tag1", "#tag2", ...],
      "tone": "kısa: enerjik / hikaye / eğitim / komik / vb.",
      "audience": "kim için"
    },
    ... × 3
  ]
}

KURALLAR:
- Her template'in name'i somut, akılda kalıcı (örn: "B2B SaaS Hook'lar", "Salı Eğitim Postu")
- hashtag'ler 3-5 adet, niche'a uygun, TR ya da EN
- targetDuration 15/30/60'tan biri olmalı
- Sadece JSON döndür`,
    },
  ],
});
