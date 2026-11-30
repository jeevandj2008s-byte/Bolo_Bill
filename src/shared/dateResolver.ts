import type { IntentType, LangCode } from './types';

export function getTodayIST(referenceDate: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(referenceDate); // YYYY-MM-DD
}

export function getWeekdayIST(referenceDate: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
  }).format(referenceDate);
}

export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const [y1, m1, d1] = fromISO.split('-').map(Number);
  const [y2, m2, d2] = toISO.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

const WEEKDAY_MAP: Record<string, number> = {
  sunday: 0, ravivar: 0, raviwar: 0, bhanuvara: 0, gnayiru: 0,
  monday: 1, somvar: 1, somwar: 1, somavara: 1, thingal: 1,
  tuesday: 2, mangalvar: 2, mangalwar: 2, mangalavara: 2, chevvai: 2,
  wednesday: 3, budhvar: 3, budhwar: 3, budhavara: 3, budhan: 3,
  thursday: 4, guruvar: 4, guruwar: 4, brihaspativar: 4, guruvara: 4, viyazhan: 4,
  friday: 5, shukravar: 5, shukrawar: 5, shukravara: 5, velli: 5,
  saturday: 6, shanivar: 6, shaniwar: 6, shanivara: 6, sani: 6,
};

export function resolveRelativeDate(
  text: string,
  intent: IntentType,
  todayISO: string = getTodayIST()
): string | null {
  const lower = text.toLowerCase();

  // Explicit ISO date YYYY-MM-DD
  const isoMatch = lower.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  // "aaj" / "today" / "ivattu" / "indru"
  if (/\b(aaj|today|ivattu|indru|innaiku|aajch)\b/.test(lower)) {
    return todayISO;
  }

  // "kal" / "udya" / "nale" / "naalai" / "tomorrow" / "yesterday"
  if (/\b(tomorrow|nale|naale|naalai|udya)\b/.test(lower)) {
    return addDaysISO(todayISO, 1);
  }
  if (/\b(yesterday|ninne|netru|kaal)\b/.test(lower)) {
    return addDaysISO(todayISO, -1);
  }
  if (/\bkal\b/.test(lower)) {
    // "kal" = tomorrow for due dates/future udhaar promises; yesterday for past payment/query events
    if (intent === 'record_payment' || intent === 'fix_last') {
      return addDaysISO(todayISO, -1);
    }
    return addDaysISO(todayISO, 1);
  }

  // "parso" / "parwa" / "naaliddu"
  if (/\b(parso|parson|parwa|naaliddu|marunaal)\b/.test(lower)) {
    if (intent === 'record_payment') return addDaysISO(todayISO, -2);
    return addDaysISO(todayISO, 2);
  }

  // "agle hafte" / "next week" / "mundina vaara"
  if (/\b(agle\s+hafte|next\s+week|mundina\s+vaara|pudhe\s+athavde|adutha\s+vaaram)\b/.test(lower)) {
    return addDaysISO(todayISO, 7);
  }

  // "mahine ke end tak" / "month end"
  if (/\b(mahine\s+ke\s+end|month\s+end|end\s+of\s+month|tingala\s+kone)\b/.test(lower)) {
    const [y, m] = todayISO.split('-').map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0));
    return lastDay.toISOString().slice(0, 10);
  }

  // Named weekday e.g. "Saturday tak", "Friday-ku", "Somvar"
  for (const [word, targetDow] of Object.entries(WEEKDAY_MAP)) {
    const re = new RegExp(`\\b${word}\\b`, 'i');
    if (re.test(lower)) {
      const [y, m, d] = todayISO.split('-').map(Number);
      const currentDow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      let delta = (targetDow - currentDow + 7) % 7;
      if (delta === 0) delta = 7; // next upcoming weekday unless "aaj" was said
      return addDaysISO(todayISO, delta);
    }
  }

  return null;
}

export function formatDateFriendly(isoDate: string | null, lang: LangCode = 'en', todayISO: string = getTodayIST()): string {
  if (!isoDate) return '';
  const diff = diffDaysISO(todayISO, isoDate);
  if (diff === 0) {
    return lang === 'kn' ? 'ಇಂದು' : lang === 'ta' ? 'இன்று' : lang === 'en' ? 'Today' : 'आज';
  }
  if (diff === 1) {
    return lang === 'kn' ? 'ನಾಳೆ' : lang === 'ta' ? 'நாளை' : lang === 'mr' ? 'उद्या' : lang === 'en' ? 'Tomorrow' : 'कल';
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(dt);
}
