import Link from "next/link";
import { requireAuth } from "@/lib/auth";

export const metadata = {
  title: "Yardım & SSS — ClipForge",
  description:
    "ClipForge ile nasıl çalışılır, sık sorulan sorular ve özellik rehberi.",
};

// ---------------------------------------------------------------------------
// Content data — keeping copy in one place makes editing trivial
// ---------------------------------------------------------------------------

const PIPELINE_STEPS = [
  {
    icon: "📤",
    title: "Yükle veya YouTube linki ver",
    body: "Dosya sürükle-bırak veya YouTube/Shorts URL'i yapıştır. Aynı anda 10'a kadar batch yükleme.",
  },
  {
    icon: "🎯",
    title: "AI viral anları seçer",
    body: "Whisper transkript üretir, GPT-4o en güçlü 3-15 anı seçer, her birine 0-100 viral skor atar.",
  },
  {
    icon: "✂️",
    title: "Akıllı kırpma + içerik",
    body: "Smart Reframe ile face/pose takipli 9:16 dikey crop, kelime-kelime altyazı, Türkçe caption/hook/hashtag.",
  },
  {
    icon: "🚀",
    title: "İndir veya paylaş",
    body: "ZIP toplu indir, 1080×1080 IG poster, X/WhatsApp tek-tık paylaş, public share link.",
  },
];

const FAQS: { q: string; a: string }[] = [
  {
    q: "Bir video kaç klibe dönüşür?",
    a: "Genelde 3-15 klip — videonun süresine ve içeriğine göre değişir. Plan limitleri: FREE 5, STARTER 10, PRO 15, AGENCY 25 klip/proje.",
  },
  {
    q: "AI hangi dilde caption üretir?",
    a: "Varsayılan Türkçe. /new sayfasında Türkçe / English / Otomatik (kaynak diline göre) seçimi var. Hook ve hashtag de aynı dilde üretilir.",
  },
  {
    q: "Bir klibi nasıl düzenlerim?",
    a: "Klip kartında 6 buton var: İndir, Düzenle (caption/hook/hashtag), Yeniden Üret, Paylaş, Trend +6 (TR trend hashtag), Emoji (otomatik). Ayrıca 'AI Editör'e konuş' panelinden doğal dille düzenleyebilirsin.",
  },
  {
    q: "AI Editör ne yapabilir?",
    a: "'Caption'a emoji ekle', 'hook'u daha agresif yap', 'fitness hashtag'leri ekle', 'hashtag'leri komedi için yeniden yaz' gibi Türkçe komutlar verirsin, AI sıraylar uygular. Tek mesajda birden çok değişiklik yapabilirsin.",
  },
  {
    q: "Bir klibi paylaşırsam herkes görebilir mi?",
    a: "Evet — /share/[clipId] linki public. Login gerekmez. Sadece linki bilenler görür. Sayfa branded OG image üretir, WhatsApp/Twitter/LinkedIn'de profesyonel preview çıkar.",
  },
  {
    q: "Toplu indirme nasıl çalışır?",
    a: "Proje sayfası header'ında 'Toplu indir' butonu var. ZIP'i seçersen tüm klipler + metadata.csv tek dosyada gelir. Ajans iş akışı için ideal.",
  },
  {
    q: "Smart Reframe nasıl çalışır?",
    a: "Python MediaPipe ile face + pose detection. Konuşan kişiyi takip ederek 9:16 dikey crop merkezini kaydırır. Yüz veya hareket yoksa orta crop'a düşer (graceful fallback).",
  },
  {
    q: "Altyazı stillerini nasıl seçerim?",
    a: "/new sayfasında 4 stil: TikTok (beyaz + outline), Kalın (sarı, vurgulu), Minimal (ince), Yok (altyazı eklenmez). Yanında canlı önizleme görürsün.",
  },
  {
    q: "Hook A/B/C variants ne demek?",
    a: "Bazı kliplerde AI 2-3 farklı hook üretir. PlatformTabs'ta A/B/C pill'leri görünür, tıkla → farklı hook'u gör. 'Bunu birincil yap ⭐' ile favorini seç.",
  },
  {
    q: "Klavye kısayolları var mı?",
    a: "Evet — Cmd+K (Mac) / Ctrl+K (Windows) komut paletini açar. Buradan Yeni Proje, Tüm Projeler, Analitik, Ayarlar vb. tek kısayolla.",
  },
  {
    q: "Watermark nasıl kaldırılır?",
    a: "FREE planda watermark var. STARTER ve üzeri planlarda yok. Settings → Planları Gör → yükselt.",
  },
  {
    q: "İşlem ne kadar sürer?",
    a: "Tipik 20 dk videoda 3-5 dk. Pipeline sayfasında ETA gözükür. Sayfayı kapatabilirsin, arka planda devam eder.",
  },
];

const FEATURE_HIGHLIGHTS = [
  {
    icon: "🤖",
    title: "AI Editör (chat)",
    desc: "Doğal dille düzenleme — 'caption'a emoji ekle, hashtagleri fitness için yaz'",
  },
  {
    icon: "🔥",
    title: "AI Viral Analiz",
    desc: "Her klipte 'neden viral olabilir' açıklaması (3 güçlü yön + 2 risk + öneri)",
  },
  {
    icon: "📱",
    title: "Quick Start şablonları",
    desc: "Podcast / Röportaj / Komedi / Fitness / Eğitim / İş — tek tıkla preset",
  },
  {
    icon: "✨",
    title: "Otomatik emoji + trend hashtag",
    desc: "TR-aware emoji ekleme + kategori-spesifik trend hashtag (rakiplerde yok)",
  },
  {
    icon: "🎨",
    title: "1080×1080 IG poster",
    desc: "Her klip için branded quote card otomatik — Canva gerek yok",
  },
  {
    icon: "📦",
    title: "Toplu indir (ZIP + CSV)",
    desc: "Ajans iş akışı — tek dosyada tüm klipler + metadata Excel için",
  },
  {
    icon: "⌘",
    title: "Cmd+K komut paleti",
    desc: "Klavyeden çıkmadan tüm uygulamayı yönet (Linear / Vercel kalitesi)",
  },
  {
    icon: "🔗",
    title: "Public share link + 4-platform menü",
    desc: "Link kopyala / poster indir / X / WhatsApp tek popover",
  },
];

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default async function HelpPage() {
  await requireAuth();

  return (
    <div className="mx-auto max-w-3xl space-y-10 p-6">
      {/* Header */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">
          Yardım Merkezi
        </p>
        <h1 className="mt-1 text-2xl font-bold text-white">
          ClipForge nasıl çalışır?
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Pipeline, özellikler ve sık sorulan sorular — tek sayfa.
        </p>
      </div>

      {/* Pipeline */}
      <section>
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-zinc-400">
          🛠 Pipeline — 4 adım
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {PIPELINE_STEPS.map((s, i) => (
            <div
              key={s.title}
              className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4"
            >
              <div className="mb-2 flex items-center gap-2">
                <span className="text-2xl">{s.icon}</span>
                <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-600">
                  {i + 1}. adım
                </span>
              </div>
              <h3 className="mb-1 text-sm font-semibold text-white">{s.title}</h3>
              <p className="text-xs leading-relaxed text-zinc-400">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section>
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-zinc-400">
          ⭐ Öne çıkan özellikler
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {FEATURE_HIGHLIGHTS.map((f) => (
            <div
              key={f.title}
              className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 transition hover:border-violet-500/30 hover:bg-zinc-900/60"
            >
              <div className="mb-1.5 flex items-center gap-2">
                <span className="text-xl">{f.icon}</span>
                <h3 className="text-sm font-semibold text-white">{f.title}</h3>
              </div>
              <p className="text-xs leading-relaxed text-zinc-500">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section>
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-zinc-400">
          ❓ Sık sorulan sorular
        </h2>
        <div className="divide-y divide-zinc-800 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/40">
          {FAQS.map((item) => (
            <details key={item.q} className="group">
              <summary className="flex cursor-pointer items-center justify-between px-4 py-3 transition hover:bg-zinc-900/60">
                <span className="text-sm font-medium text-zinc-100">{item.q}</span>
                <svg
                  className="h-4 w-4 text-zinc-500 transition-transform group-open:rotate-180"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </summary>
              <div className="px-4 pb-4 pt-1 text-xs leading-relaxed text-zinc-400">
                {item.a}
              </div>
            </details>
          ))}
        </div>
      </section>

      {/* CTA — start onboarding */}
      <section className="rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-500/10 via-zinc-900 to-pink-500/10 p-6 text-center">
        <h2 className="mb-2 text-lg font-bold text-white">
          Tanıtım turunu tekrar mı izlemek istiyorsun?
        </h2>
        <p className="mb-4 text-sm text-zinc-400">
          3 adımda ClipForge nasıl çalıştığını gösterir.
        </p>
        <Link
          href="/dashboard?onboarding=1"
          className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-500/30 transition hover:bg-violet-500"
        >
          Tanıtım turunu başlat →
        </Link>
      </section>

      {/* Contact */}
      <section className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5">
        <h2 className="mb-2 text-sm font-semibold text-zinc-200">
          📧 Hala takıldın mı?
        </h2>
        <p className="text-xs leading-relaxed text-zinc-500">
          Tüm bunlar yardımcı olmadıysa, e-posta gönder:{" "}
          <a
            href="mailto:destek@clipforge.app"
            className="text-violet-400 underline-offset-2 hover:underline"
          >
            destek@clipforge.app
          </a>
          {" · "}24 saat içinde dönüyoruz.
        </p>
      </section>
    </div>
  );
}
