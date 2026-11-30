import { getTodayIST, resolveRelativeDate } from './dateResolver';
import { extractAmount } from './numberParser';
import type { ExtractedPayload, LangCode } from './types';

const YES_WORDS = /\b(haan|ha|han|sahi hai|sahi|yes|yep|yeah|ok|okay|theek hai|houdu|howdu|aamam|aama|ho|hoy|bhej do|bhejo|pakka|karo|done)\b/i;
const NO_WORDS = /\b(nahi|nahin|na|galat|illa|illai|no|nope|rehne do|mat bhejo|skip|wrong)\b/i;
const CANCEL_WORDS = /\b(ruko|cancel|chhodo|chodo|band karo|stop|quit|abort)\b/i;

export function detectLanguageHeuristic(text: string, hint?: LangCode): LangCode {
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
  if (/[\u0900-\u097F]/.test(text)) return hint === 'mr' ? 'mr' : 'hi';

  const lower = text.toLowerCase();
  if (/\b(aivattu|ainuru|innuru|udri|baaki bardu|kodthaare|houdu|illa|ge\b|naale|ivattu)\b/.test(lower)) {
    return 'kn';
  }
  if (/\b(nooru|aimbadhu|kadan|tharuvaanga|aamam|illai|ku\b|naalai|indru|koduthaanga)\b/.test(lower)) {
    return 'ta';
  }
  if (/\b(udya|pannaas|shambhar|udhari|dile|ghetle|hoy|bhetle)\b/.test(lower)) {
    return 'mr';
  }
  if (/\b(ne|ka|ke|ki|ko|liya|diya|diye|baaki|udhaar|rupaye|sau|hazaar|haan|nahi|aaj|kal|kitna|bhej|yaad)\b/.test(lower)) {
    return 'hi';
  }
  if (hint) return hint;
  return 'en';
}

export function extractRuleBased(
  transcript: string,
  hintLang?: LangCode,
  todayISO: string = getTodayIST()
): ExtractedPayload {
  const clean = transcript.trim();
  const language = detectLanguageHeuristic(clean, hintLang);
  const lower = clean.toLowerCase();

  if (CANCEL_WORDS.test(lower)) {
    return {
      intent: 'cancel',
      customer_name: null,
      amount: null,
      type: null,
      due_date: null,
      item: null,
      corrected_field: null,
      missing: [],
      language,
      confidence: 0.96,
    };
  }

  // Pure yes/no utterances
  const wordCount = clean.split(/\s+/).filter(Boolean).length;
  if (wordCount <= 4 && YES_WORDS.test(lower) && !/\d/.test(lower)) {
    return {
      intent: 'confirm_yes',
      customer_name: null,
      amount: null,
      type: null,
      due_date: null,
      item: null,
      corrected_field: null,
      missing: [],
      language,
      confidence: 0.94,
    };
  }
  if (wordCount <= 4 && NO_WORDS.test(lower) && !/\d/.test(lower)) {
    return {
      intent: 'confirm_no',
      customer_name: null,
      amount: null,
      type: null,
      due_date: null,
      item: null,
      corrected_field: null,
      missing: [],
      language,
      confidence: 0.94,
    };
  }

  // Remind overdue
  if (/\b(overdue|yaad dilao|remind|reminder|vasooli)\b/i.test(lower)) {
    return {
      intent: 'remind_overdue',
      customer_name: null,
      amount: null,
      type: null,
      due_date: null,
      item: null,
      corrected_field: null,
      missing: [],
      language,
      confidence: 0.92,
    };
  }

  // Fix last entry
  if (/\b(last wala|pichla|galat tha|fix|correct|badlo|change)\b/i.test(lower)) {
    const amount = extractAmount(clean);
    const dueDate = resolveRelativeDate(clean, 'fix_last', todayISO);
    const correctedField = amount !== null ? 'amount' : dueDate !== null ? 'date' : null;
    return {
      intent: 'fix_last',
      customer_name: null,
      amount,
      type: null,
      due_date: dueDate,
      item: null,
      corrected_field: correctedField,
      missing: [],
      language,
      confidence: 0.9,
    };
  }

  // Query total
  if (/\b(aaj kitna|total|sabka|kul|overall)\b/i.test(lower) && /\b(baaki|due|udhaar|udri|kadan|outstanding)\b/i.test(lower)) {
    return {
      intent: 'query_total',
      customer_name: null,
      amount: null,
      type: null,
      due_date: null,
      item: null,
      corrected_field: null,
      missing: [],
      language,
      confidence: 0.91,
    };
  }

  const amount = extractAmount(clean);
  const name = extractNameHeuristic(clean);

  // Query customer (e.g. "Sureshbhai ka kitna baaki?" or "Suresh dikhao")
  if (/\b(kitna|dikhao|balance|hisab|hisaab|baaki hai|how much)\b/i.test(lower) && amount === null) {
    return {
      intent: 'query_customer',
      customer_name: name,
      amount: null,
      type: null,
      due_date: null,
      item: null,
      corrected_field: null,
      missing: name ? [] : ['customer_name'],
      language,
      confidence: name ? 0.9 : 0.72,
    };
  }

  // Payment vs Udhaar detection
  const isPayment = /\b(de diye|de diya|diya|diye|chukta|paid|jama|mile|mila|dile|bhetle|koduthaanga|kottaru|wapas)\b/i.test(lower);
  const isUdhaar = /\b(udhaar|udhar|udri|udhari|baaki|likh do|bardu|kadan|credit|liya|liye|ghetle)\b/i.test(lower);

  if (isPayment || isUdhaar || amount !== null) {
    const intent = isPayment && !isUdhaar ? 'record_payment' : 'add_entry';
    const entryType = intent === 'record_payment' ? 'payment' : 'udhaar';
    const dueDate = intent === 'add_entry' ? resolveRelativeDate(clean, intent, todayISO) : null;
    const missing: Array<'customer_name' | 'amount'> = [];
    if (!name) missing.push('customer_name');
    if (amount === null) missing.push('amount');
    return {
      intent,
      customer_name: name,
      amount,
      type: entryType,
      due_date: dueDate,
      item: extractItemHeuristic(clean),
      corrected_field: null,
      missing,
      language,
      confidence: missing.length === 0 ? 0.91 : 0.76,
    };
  }

  return {
    intent: 'unknown',
    customer_name: name,
    amount: null,
    type: null,
    due_date: null,
    item: null,
    corrected_field: null,
    missing: [],
    language,
    confidence: 0.45,
  };
}

const STOPWORDS = new Set([
  'ne', 'ka', 'ke', 'ki', 'ko', 'se', 'ge', 'ku', 'ne', 'aaj', 'kal', 'parso', 'udhaar', 'udhar', 'udri',
  'udhari', 'baaki', 'kadan', 'liya', 'diya', 'diye', 'de', 'likh', 'do', 'bardu', 'rupaye', 'rupees',
  'rs', 'kitna', 'hai', 'tak', 'dega', 'kodthaare', 'tharuvaanga', 'paid', 'jama', 'chukta', 'kiya',
  'do', 'sau', 'paanch', 'ek', 'hazaar', 'aivattu', 'nooru', 'aimbadhu', 'five', 'hundred', 'pachaas',
  'dhedh', 'dhai', 'saade', 'teen', 'dikhao', 'balance', 'last', 'wala', 'galat', 'tha', 'for', 'from',
  'saturday', 'friday', 'monday', 'tuesday', 'wednesday', 'thursday', 'sunday', 'tomorrow', 'today',
]);

function extractNameHeuristic(text: string): string | null {
  // Common Indian shopkeeper pattern: "<Name> ne/ge/ku/ka/ne ..."
  const relMatch = text.match(/^([A-Za-z][A-Za-z]+(?:\s+[A-Za-z]+)?)\s+(?:ne|ge|ku|ka|ki|ke|owes|paid)\b/i);
  if (relMatch) {
    const candidate = relMatch[1].trim();
    if (!STOPWORDS.has(candidate.toLowerCase())) {
      return toTitleCase(candidate);
    }
  }
  // Otherwise take leading capitalized or non-stopword alpha token(s)
  const tokens = text.replace(/[^A-Za-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  const picked: string[] = [];
  for (const tok of tokens) {
    const low = tok.toLowerCase();
    if (STOPWORDS.has(low)) {
      if (picked.length > 0) break;
      continue;
    }
    picked.push(tok);
    if (picked.length >= 2) break;
  }
  if (picked.length === 0) return null;
  return toTitleCase(picked.join(' '));
}

function extractItemHeuristic(text: string): string | null {
  const m = text.match(/\b(?:for|ke liye|item)\s+([a-zA-Z\s]{2,20})/i);
  return m ? m[1].trim() : null;
}

function toTitleCase(s: string): string {
  return s
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ');
}

/**
 * Degraded offline parser (spec section 8):
 * Digits + basic udhaar / de diye detection only.
 */
export function parseOfflineDegraded(transcript: string, hintLang: LangCode = 'hi'): {
  customer_name: string | null;
  amount: number | null;
  type: 'udhaar' | 'payment' | null;
  language: LangCode;
} {
  const language = detectLanguageHeuristic(transcript, hintLang);
  const digitMatch = transcript.match(/\b(\d{1,6})\b/);
  const amount = digitMatch ? parseInt(digitMatch[1], 10) : extractAmount(transcript);
  const lower = transcript.toLowerCase();
  const isPayment = /\b(de diye|de diya|diya|paid|jama)\b/i.test(lower);
  const isUdhaar = /\b(udhaar|udhar|baaki|udri|kadan)\b/i.test(lower);
  const type = isPayment && !isUdhaar ? 'payment' : 'udhaar';
  const customer_name = extractNameHeuristic(transcript);
  return { customer_name, amount, type, language };
}
