export interface VideoChapterInput {
  startSec: number;
  title: string;
}

export type TextSegment =
  | { type: 'text'; value: string }
  | { type: 'timecode'; value: string; seconds: number };

export function parseTimecodeToSeconds(raw: string): number | null {
  const parts = raw.trim().split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isInteger(n) || n < 0)) return null;
  if (parts.length === 2) {
    const [m, s] = parts;
    if (s >= 60) return null;
    return m * 60 + s;
  }
  if (parts.length === 3) {
    const [h, m, s] = parts;
    if (m >= 60 || s >= 60) return null;
    return h * 3600 + m * 60 + s;
  }
  return null;
}

export function formatTimecode(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${ss}`;
  }
  return `${m}:${ss}`;
}

export function parseChaptersFromDescription(
  description: string,
  durationSec?: number
): VideoChapterInput[] {
  if (!description.trim()) return [];

  const lineRegex = /^\s*(?:\[(\d{1,2}:\d{2}(?::\d{2})?)\]|(\d{1,2}:\d{2}(?::\d{2})?))\s*(?:[-–—:]\s*|\s+)(.+?)\s*$/;
  const bySec = new Map<number, string>();

  for (const line of description.split(/\r?\n/)) {
    const match = line.match(lineRegex);
    if (!match) continue;
    const rawTime = match[1] ?? match[2];
    const title = match[3]?.trim();
    if (!rawTime || !title) continue;
    const sec = parseTimecodeToSeconds(rawTime);
    if (sec === null) continue;
    if (typeof durationSec === 'number' && durationSec > 0 && sec >= durationSec) {
      continue;
    }
    if (!bySec.has(sec)) {
      bySec.set(sec, title.slice(0, 120));
    }
  }

  return Array.from(bySec.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([startSec, title]) => ({ startSec, title }));
}

export function splitTextWithTimecodes(text: string): TextSegment[] {
  const regex = /\b(\d{1,2}:\d{2}(?::\d{2})?)\b/g;
  const segments: TextSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(regex)) {
    const idx = match.index ?? 0;
    const raw = match[1];
    const sec = parseTimecodeToSeconds(raw);
    if (sec === null) continue;

    if (idx > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, idx) });
    }
    segments.push({ type: 'timecode', value: raw, seconds: sec });
    lastIndex = idx + raw.length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }

  if (segments.length === 0) {
    segments.push({ type: 'text', value: text });
  }

  return segments;
}
