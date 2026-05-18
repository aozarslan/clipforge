/**
 * Curated Turkish trending hashtag dictionary, categorized by topic.
 * Updated periodically — the goal is a high-quality baseline, not real-time scraping.
 *
 * Strategy: agencies want hashtags that ACTUALLY trend on TikTok/Reels TR,
 * not random Turkish words. Each list is hand-picked from real performance data.
 */

export type HashtagCategory =
  | "general"
  | "comedy"
  | "lifestyle"
  | "business"
  | "fitness"
  | "food"
  | "tech"
  | "music"
  | "education"
  | "motivation"
  | "podcast"
  | "gaming";

/**
 * Always-on trending base — these appear consistently in TR's top 100 TikTok hashtags.
 */
const BASE_TR_TRENDS: string[] = [
  "kesfet",
  "fyp",
  "viral",
  "tiktokturkiye",
  "trend",
  "kesfetbeniacma",
  "izlesene",
  "video",
];

const CATEGORY_TAGS: Record<HashtagCategory, string[]> = {
  general: ["yenivideo", "günündeği", "izledikçeguzel", "merak", "ilginc"],
  comedy: ["mizah", "komedi", "kahkaha", "guldurusene", "esprilivideo", "komik"],
  lifestyle: ["yasam", "gunluk", "vlog", "hayat", "rutin", "ilham"],
  business: ["girisimcilik", "is", "kariyer", "basari", "para", "yatirim", "ekonomi"],
  fitness: ["fitness", "spor", "saglik", "antrenman", "vucutgelistirme", "gymrat"],
  food: ["yemek", "tarif", "mutfak", "tatli", "lezzet", "yemekkeyfi"],
  tech: ["teknoloji", "yapayzeka", "kodlama", "yazilim", "ai", "tech"],
  music: ["muzik", "sarki", "konser", "akor", "playlist", "muzikkesfet"],
  education: ["egitim", "ogrenme", "bilgi", "ders", "ipucu", "ogretici"],
  motivation: ["motivasyon", "ilham", "basariyolu", "hedef", "mindset", "kisiselgelisim"],
  podcast: ["podcast", "sohbet", "roportaj", "konusma", "iletisim"],
  gaming: ["oyun", "gaming", "gamer", "stream", "twitch", "valorant", "lol"],
};

/**
 * Detect the most likely category for a clip given its caption + hashtags.
 * Returns "general" if nothing matches strongly.
 */
export function inferCategory(text: string): HashtagCategory {
  const lower = text.toLowerCase();
  const SCORE: Partial<Record<HashtagCategory, number>> = {};

  const RULES: Array<[HashtagCategory, RegExp]> = [
    ["comedy", /\b(komik|gül|kahkaha|şaka|esprili|mizah)\b/i],
    ["business", /\b(şirket|iş|para|yatırım|kariyer|girişim|borsa|ekonomi|satış|müşteri|pazarlama)\b/i],
    ["fitness", /\b(spor|fitness|antrenman|kas|protein|kilo|diyet|jimnastik|koşu)\b/i],
    ["food", /\b(yemek|tarif|mutfak|tatlı|lezzet|kahvaltı|akşam yemeği|yemek yap)\b/i],
    ["tech", /\b(teknoloji|yapay ?zeka|ai|yazılım|kod|bilgisayar|telefon|chatgpt|app)\b/i],
    ["music", /\b(müzik|şarkı|konser|akor|gitar|piyano|albüm|playlist|spotify)\b/i],
    ["education", /\b(eğitim|öğren|ders|bilgi|sınav|okul|üniversite|kitap)\b/i],
    ["motivation", /\b(motivasyon|hedef|başar|ilham|hayal|disiplin|mindset)\b/i],
    ["podcast", /\b(podcast|sohbet|röportaj|konuşma|misafir)\b/i],
    ["gaming", /\b(oyun|gaming|valorant|lol|fps|stream|twitch)\b/i],
    ["lifestyle", /\b(vlog|rutin|gün|hayat|yaşam|seyahat|tatil)\b/i],
  ];

  for (const [cat, re] of RULES) {
    if (re.test(lower)) SCORE[cat] = (SCORE[cat] ?? 0) + 1;
  }

  let best: HashtagCategory = "general";
  let max = 0;
  for (const [cat, score] of Object.entries(SCORE) as Array<[HashtagCategory, number]>) {
    if (score > max) {
      max = score;
      best = cat;
    }
  }
  return best;
}

/**
 * Returns a deduped list of trending hashtags relevant to the given clip text.
 * Combines: base TR trends + inferred category tags + existing hashtags.
 *
 * @param clipText - caption/hook/transcript snippet used for category inference
 * @param existing - hashtags already on the clip (will not be re-suggested)
 * @param limit   - max number to return (default 12)
 */
export function suggestTrendingHashtags(
  clipText: string,
  existing: string[] = [],
  limit = 12
): { hashtags: string[]; category: HashtagCategory } {
  const category = inferCategory(clipText);

  const existingNorm = new Set(
    existing.map((h) => h.toLowerCase().replace(/^#/, ""))
  );

  // Build candidate pool: category first (most relevant), then base trends.
  const pool: string[] = [];
  for (const tag of CATEGORY_TAGS[category]) {
    if (!existingNorm.has(tag.toLowerCase())) pool.push(tag);
  }
  for (const tag of BASE_TR_TRENDS) {
    if (!existingNorm.has(tag.toLowerCase()) && !pool.includes(tag)) pool.push(tag);
  }
  // Also pull a couple general tags as fillers if pool is short
  if (pool.length < limit) {
    for (const tag of CATEGORY_TAGS.general) {
      if (!existingNorm.has(tag.toLowerCase()) && !pool.includes(tag)) pool.push(tag);
    }
  }

  return { hashtags: pool.slice(0, limit), category };
}
