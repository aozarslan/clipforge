/**
 * Robust YouTube URL parser & normalizer.
 *
 * Tek bir kaynak — hem client (UploadClient) hem server (api/upload/youtube)
 * aynı normalize fonksiyonunu kullanır. Edge case'leri burada toplandı:
 *
 * Desteklenen formatlar:
 *   - https://www.youtube.com/watch?v=ID
 *   - https://www.youtube.com/watch?v=ID&list=...&start_radio=1   (playlist params)
 *   - https://youtu.be/ID
 *   - https://youtu.be/ID?si=...                                  (share param)
 *   - https://www.youtube.com/shorts/ID
 *   - https://m.youtube.com/watch?...
 *   - https://www.youtube.com/embed/ID
 *   - https://www.youtube.com/v/ID
 *   - youtube.com/watch?v=ID (protokol yok)
 *   - youtu.be/ID
 *   - Sadece 11 karakterlik video ID
 *
 * Geri döner:
 *   - { id: string, canonicalUrl: string } veya null (geçersizse)
 */

const VIDEO_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;

export interface ParsedYouTube {
  videoId: string;
  /** Canonical watch URL — yt-dlp / oEmbed için kullan */
  canonicalUrl: string;
}

/**
 * Bir input string'inden YouTube video ID'sini çıkarmaya çalışır.
 * Trim eder, protokolsüz URL'leri tolere eder, playlist parametrelerini yutar.
 */
export function parseYoutubeUrl(input: string): ParsedYouTube | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1) Sadece video ID yapıştırıldıysa
  if (VIDEO_ID_PATTERN.test(trimmed)) {
    return {
      videoId: trimmed,
      canonicalUrl: `https://www.youtube.com/watch?v=${trimmed}`,
    };
  }

  // 2) URL parse'i dene. Protokol yoksa ekle.
  let parsed: URL;
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    parsed = new URL(withProtocol);
  } catch {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./i, "").replace(/^m\./i, "").toLowerCase();
  let videoId: string | null = null;

  if (host === "youtu.be") {
    // https://youtu.be/ID[?si=...]
    videoId = parsed.pathname.slice(1).split("/")[0] || null;
  } else if (host === "youtube.com" || host === "music.youtube.com" || host.endsWith(".youtube.com")) {
    const path = parsed.pathname;
    if (path === "/watch") {
      // /watch?v=ID
      videoId = parsed.searchParams.get("v");
    } else if (path.startsWith("/shorts/")) {
      videoId = path.slice("/shorts/".length).split("/")[0] || null;
    } else if (path.startsWith("/embed/")) {
      videoId = path.slice("/embed/".length).split("/")[0] || null;
    } else if (path.startsWith("/v/")) {
      videoId = path.slice("/v/".length).split("/")[0] || null;
    } else if (path.startsWith("/live/")) {
      videoId = path.slice("/live/".length).split("/")[0] || null;
    }
  }

  if (!videoId || !VIDEO_ID_PATTERN.test(videoId)) {
    return null;
  }

  return {
    videoId,
    canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
  };
}

/**
 * Boolean shortcut for form validation. Hata mesajı vermez — sadece doğru mu test eder.
 */
export function isValidYoutubeUrl(input: string): boolean {
  return parseYoutubeUrl(input) !== null;
}
