import { parseYoutubeUrl } from "../src/lib/youtube-url";

const TEST_CASES = [
  "https://www.youtube.com/watch?v=14PgWitIbSk&list=RD14PgWitIbSk&start_radio=1",
  "https://youtu.be/14PgWitIbSk",
  "https://youtu.be/14PgWitIbSk?si=abc123",
  "https://www.youtube.com/shorts/abc123XYZ_-",
  "https://m.youtube.com/watch?v=14PgWitIbSk",
  "youtube.com/watch?v=14PgWitIbSk",
  "14PgWitIbSk",
  "https://www.youtube.com/embed/14PgWitIbSk",
  "https://music.youtube.com/watch?v=14PgWitIbSk",
  "  https://www.youtube.com/watch?v=14PgWitIbSk  ",
  "not a url",
  "",
  "https://example.com/video.mp4",
];

for (const tc of TEST_CASES) {
  const r = parseYoutubeUrl(tc);
  const status = r ? "✓" : "✗";
  console.log(`${status} ${tc.slice(0, 70)}${tc.length > 70 ? "…" : ""} → ${r?.videoId ?? "null"}`);
}
