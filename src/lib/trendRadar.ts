/**
 * Trend Radar v0 — curated TR sosyal medya trend kaynağı.
 *
 * Şimdilik statik dictionary; ileride scraping + Discord/Telegram trend
 * bot'larından besleme yapılacak. Bu yapı sözleşmeyi sabit tutar — UI
 * değişmez, data backend'i değişir.
 *
 * 4 kategori:
 *   - sounds: TikTok'ta trend olan müzikler/sesler (örnek: "Tarkan - Geri Dönüş")
 *   - hashtags: O hafta öne çıkan hashtagler
 *   - topics: Konu fikirleri (örn: "Faiz indi, gençler ne yapsın?")
 *   - formats: Trend olan video formatları (örn: "POV reaksiyon", "1 hafta vlog")
 *
 * Her trend bir momentum skoru taşır (0-100) — son 7 gün artış hızı.
 */

export type TrendKind = "sound" | "hashtag" | "topic" | "format";

export interface Trend {
  id: string;
  kind: TrendKind;
  title: string;
  description?: string;
  momentum: number; // 0-100
  growth: "rising" | "peak" | "stable" | "declining";
  category: string; // örn: "Komedi", "İş", "Mizah"
  /** Bu trendi kullanan örnek video URL'si (varsa) */
  exampleUrl?: string;
  /** Trend ne kadar süredir yükseliyor — örn "3 gün" */
  age?: string;
  /** İçerik üretici için pratik öneri */
  contentSuggestion: string;
}

// ---------------------------------------------------------------------------
// Hafta hafta güncellenen dictionary
// Production'da bu /api/trends/refresh endpoint'iyle güncellenecek.
// ---------------------------------------------------------------------------

const TRENDS_TR: Trend[] = [
  // SOUNDS
  {
    id: "snd-1",
    kind: "sound",
    title: "Sezen Aksu - Tutuklu",
    description: "Drop'tan sonra POV/anı edit'leri viral oluyor",
    momentum: 92,
    growth: "rising",
    category: "Müzik",
    age: "2 hafta",
    contentSuggestion: "Kişisel anı/hatıra POV'si — son saniyede twist ile bitir",
  },
  {
    id: "snd-2",
    kind: "sound",
    title: "Acoustic guitar lo-fi (FreeBeats)",
    description: "İş tavsiyesi/girişim sound'u olarak kullanılıyor",
    momentum: 78,
    growth: "stable",
    category: "İş",
    age: "1 ay",
    contentSuggestion: "Voiceover + tavsiye + arka plan müzik — düşük prodüksiyon kalitesi yeter",
  },
  {
    id: "snd-3",
    kind: "sound",
    title: "Tarkan - Yolla",
    description: "Cuma akşamı/hafta sonu vibe edit'leri",
    momentum: 65,
    growth: "peak",
    category: "Yaşam",
    age: "3 hafta",
    contentSuggestion: "Hafta sonu rutini / arkadaş buluşması transition'lı edit",
  },

  // HASHTAGS
  {
    id: "tag-1",
    kind: "hashtag",
    title: "#KeşfetBeniAcma",
    description: "Algoritma trigger'ı — son 7 günde 3M görüntülenme",
    momentum: 88,
    growth: "rising",
    category: "Genel",
    age: "Sürekli",
    contentSuggestion: "Hook'u 'kesfetbeniacma' ile başlayan caption'a yerleştir",
  },
  {
    id: "tag-2",
    kind: "hashtag",
    title: "#GünlükRutin",
    description: "Sabah/akşam rutin videoları için baz hashtag",
    momentum: 72,
    growth: "stable",
    category: "Yaşam",
    contentSuggestion: "Kahvaltı/sabah rutini yaparken 5 sn aralıklarla kesim",
  },
  {
    id: "tag-3",
    kind: "hashtag",
    title: "#TürkGirişimci",
    description: "Startup hikayesi/başarısızlık paylaşımları yükseliyor",
    momentum: 80,
    growth: "rising",
    category: "İş",
    age: "1 hafta",
    contentSuggestion: "Bir başarısızlık hikayesi + alınan ders + bugünkü öğrenme",
  },
  {
    id: "tag-4",
    kind: "hashtag",
    title: "#FinansalÖzgürlük",
    description: "30 yaş öncesi para yönetimi içerikleri viral",
    momentum: 85,
    growth: "rising",
    category: "Finans",
    age: "2 hafta",
    contentSuggestion: "Somut rakam ver — 'X TL ile başladım, Y TL'ye geldim' tipinde",
  },
  {
    id: "tag-5",
    kind: "hashtag",
    title: "#KodlamaYolu",
    description: "Self-taught developer içerikleri trend",
    momentum: 71,
    growth: "stable",
    category: "Teknoloji",
    contentSuggestion: "0 → developer journey, kullandığın kaynaklar listesi",
  },

  // TOPICS
  {
    id: "tpc-1",
    kind: "topic",
    title: "Faiz indi, gençler ne yapsın?",
    description: "Ekonomi içeriklerinde son 7 gün en çok izlenen tema",
    momentum: 95,
    growth: "rising",
    category: "Finans",
    age: "3 gün",
    contentSuggestion: "Net 3 strateji (yatırım/borç/birikim) — 60 sn'de aç",
  },
  {
    id: "tpc-2",
    kind: "topic",
    title: "Uzaktan çalışmanın gerçek psikolojik etkisi",
    description: "Şimdiye kadar romantize edilmişti, eleştiri içerikleri yükseliyor",
    momentum: 82,
    growth: "rising",
    category: "Yaşam",
    age: "1 hafta",
    contentSuggestion: "Kendi deneyimin: ofise dönmeli miyiz? Karşıt görüş savun",
  },
  {
    id: "tpc-3",
    kind: "topic",
    title: "AI işimi elimden alıyor mu? Gerçek deneyim",
    description: "Beyaz yaka panik içerikleri viral",
    momentum: 90,
    growth: "rising",
    category: "Teknoloji",
    age: "2 hafta",
    contentSuggestion: "Kendi mesleğinde AI'ı 1 ay kullan, bulgularını paylaş",
  },
  {
    id: "tpc-4",
    kind: "topic",
    title: "İstanbul'da 30K TL maaşla nasıl yaşanır?",
    description: "Gen-Z gerçekçi yaşam bütçesi içerikleri patlamış",
    momentum: 88,
    growth: "peak",
    category: "Finans",
    age: "1 hafta",
    contentSuggestion: "Kendi aylık harcama dökümü — kalem kalem aç",
  },

  // FORMATS
  {
    id: "fmt-1",
    kind: "format",
    title: "POV: 2 yıl önceki ben şimdiki beni görse",
    description: "Anı/değişim formatı — son 30 günde 8x büyüdü",
    momentum: 91,
    growth: "peak",
    category: "Genel",
    contentSuggestion: "Eski selfie + yeni klip + alt yazı 'şu 1 şeyi değiştirdim'",
  },
  {
    id: "fmt-2",
    kind: "format",
    title: "Hiçbir zaman yapma listesi",
    description: "'5 şey' formatı yerini 'asla yapma' uyarısına bıraktı",
    momentum: 76,
    growth: "rising",
    category: "Genel",
    age: "1 ay",
    contentSuggestion: "Kendi alanında 3-5 'asla yapma' — sebep ekle",
  },
  {
    id: "fmt-3",
    kind: "format",
    title: "Tek shot, kesim yok — sadece konuş",
    description: "Editing-heavy içeriklere karşı raw-talk trend yükseliyor",
    momentum: 80,
    growth: "rising",
    category: "Genel",
    age: "2 hafta",
    contentSuggestion: "60 saniye boyunca tek kamera, kesim YOK, sadece samimi konuşma",
  },
  {
    id: "fmt-4",
    kind: "format",
    title: "Story mode (3 bölüm cliffhanger)",
    description: "AI Yönetmen ile uyumlu — dizi içerik formatı",
    momentum: 73,
    growth: "rising",
    category: "Anlatı",
    contentSuggestion: "1 hikaye, 3 bölüm, her bölüm sonu 'devam edecek' bitir",
  },
];

// ---------------------------------------------------------------------------
// Query helpers
// ---------------------------------------------------------------------------

export function getTrends(opts: { kind?: TrendKind; category?: string; limit?: number } = {}): Trend[] {
  let filtered = [...TRENDS_TR];
  if (opts.kind) filtered = filtered.filter((t) => t.kind === opts.kind);
  if (opts.category && opts.category !== "Tümü") {
    filtered = filtered.filter((t) => t.category === opts.category);
  }
  // Sort by momentum
  filtered.sort((a, b) => b.momentum - a.momentum);
  if (opts.limit) filtered = filtered.slice(0, opts.limit);
  return filtered;
}

export function getCategories(): string[] {
  const set = new Set(TRENDS_TR.map((t) => t.category));
  return ["Tümü", ...Array.from(set).sort()];
}
