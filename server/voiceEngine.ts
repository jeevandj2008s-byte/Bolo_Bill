import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { formatDateFriendly, getTodayIST, getWeekdayIST } from '../src/shared/dateResolver';
import { getPhrases } from '../src/shared/i18n';
import { buildLedger, computeCustomerBalanceFIFO } from '../src/shared/ledgerMath';
import { matchCustomerName } from '../src/shared/nameMatcher';
import { formatINR, numberToWords } from '../src/shared/numberParser';
import type {
  ConfirmationCard,
  Customer,
  EntryType,
  ExtractedPayload,
  LangCode,
  RemindDraft,
  VoiceResponse,
} from '../src/shared/types';
import {
  createCustomer,
  getLastConfirmedEntry,
  insertConfirmedEntry,
  listCustomers,
  listEntries,
  voidAndReplaceEntry,
} from './db';
import { getExtractors, getSpeechProviders, SarvamTTSProvider } from './providers';

const PENDING_TTL_MS = 60_000;

interface PendingRecord {
  pending_id: string;
  session_id: string;
  kind: ConfirmationCard['kind'];
  customer_id: number | null;
  customer_name: string;
  amount: number | null;
  type: EntryType | null;
  due_date: string | null;
  item: string | null;
  language: LangCode;
  replace_entry_id?: number | null;
  candidates?: Array<{ id: number; name: string; score: number }>;
  remind_queue?: RemindDraft[];
  remind_index?: number;
  misheard_count: number;
  expires_at: number;
}

interface SessionState {
  last_lang: LangCode;
  partial: {
    intent: 'add_entry' | 'record_payment';
    customer_name: string | null;
    amount: number | null;
    type: EntryType;
    due_date: string | null;
    item: string | null;
    expires_at: number;
  } | null;
}

const pendingStore = new Map<string, PendingRecord>();
const sessionPendingIndex = new Map<string, string>();
const sessionStates = new Map<string, SessionState>();
const ttsProvider = new SarvamTTSProvider();

function cleanupExpired(): void {
  const now = Date.now();
  for (const [pid, rec] of pendingStore.entries()) {
    if (rec.expires_at <= now) {
      pendingStore.delete(pid);
      if (sessionPendingIndex.get(rec.session_id) === pid) {
        sessionPendingIndex.delete(rec.session_id);
      }
    }
  }
  for (const [sid, st] of sessionStates.entries()) {
    if (st.partial && st.partial.expires_at <= now) {
      st.partial = null;
      sessionStates.set(sid, st);
    }
  }
}

function getSession(sessionId: string): SessionState {
  let st = sessionStates.get(sessionId);
  if (!st) {
    st = { last_lang: 'hi', partial: null };
    sessionStates.set(sessionId, st);
  }
  return st;
}

function clearPendingForSession(sessionId: string): void {
  const pid = sessionPendingIndex.get(sessionId);
  if (pid) {
    pendingStore.delete(pid);
    sessionPendingIndex.delete(sessionId);
  }
}

function savePending(rec: Omit<PendingRecord, 'pending_id' | 'expires_at'>): PendingRecord {
  clearPendingForSession(rec.session_id);
  const full: PendingRecord = {
    ...rec,
    pending_id: randomUUID(),
    expires_at: Date.now() + PENDING_TTL_MS,
  };
  pendingStore.set(full.pending_id, full);
  sessionPendingIndex.set(rec.session_id, full.pending_id);
  return full;
}

function toCard(rec: PendingRecord, lang: LangCode): ConfirmationCard {
  const currentRemind =
    rec.kind === 'remind_draft' && rec.remind_queue && typeof rec.remind_index === 'number'
      ? rec.remind_queue[rec.remind_index]
      : undefined;

  return {
    kind: rec.kind,
    pending_id: rec.pending_id,
    customer_id: rec.customer_id,
    customer_name: currentRemind ? currentRemind.customer_name : rec.customer_name,
    amount: currentRemind ? currentRemind.overdue_amount : rec.amount,
    amount_words:
      rec.kind === 'high_value_confirm' && rec.amount ? numberToWords(rec.amount, lang) : null,
    type: rec.type,
    due_date: rec.due_date,
    item: rec.item,
    candidates: rec.candidates,
    remind_queue: rec.remind_queue,
    remind_index: rec.remind_index,
    whatsapp_url: currentRemind?.whatsapp_url ?? null,
    draft_message: currentRemind?.message ?? null,
    phone: currentRemind?.phone ?? null,
    misheard_count: rec.misheard_count,
    show_buttons_fallback: rec.misheard_count >= 2,
  };
}

export function buildOverdueReminders(db: DatabaseSync): {
  drafts: RemindDraft[];
  skippedNoPhone: string[];
} {
  const today = getTodayIST();
  const customers = listCustomers(db);
  const entries = listEntries(db);
  const ledger = buildLedger(customers, entries, today);
  const drafts: RemindDraft[] = [];
  const skippedNoPhone: string[] = [];

  for (const c of ledger) {
    if (!c.is_overdue || c.overdue_amount <= 0) continue;
    if (!c.phone) {
      skippedNoPhone.push(c.name);
      continue;
    }
    const phrases = getPhrases(c.language);
    const msg = phrases.remindTemplate(c.name, formatINR(c.balance), c.days_late);
    const digits = c.phone.replace(/[^\d]/g, '');
    const whatsapp_url = `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
    drafts.push({
      customer_id: c.id,
      customer_name: c.name,
      language: c.language,
      phone: c.phone,
      balance: c.balance,
      overdue_amount: c.overdue_amount,
      days_late: c.days_late,
      message: msg,
      whatsapp_url,
    });
  }
  return { drafts, skippedNoPhone };
}

export async function processVoiceTurn(
  db: DatabaseSync,
  params: {
    sessionId: string;
    audioBuffer: Buffer;
    mimeType: string;
    langHint?: LangCode;
    rms?: number;
    noiseFloor?: number;
    overrideTranscript?: string;
  }
): Promise<VoiceResponse> {
  const startedAt = Date.now();
  cleanupExpired();
  const session = getSession(params.sessionId);
  const activePendingId = sessionPendingIndex.get(params.sessionId);
  const activePending = activePendingId ? pendingStore.get(activePendingId) ?? null : null;

  // 1. Speech-to-text with retry once + secondary fallback
  const stt = getSpeechProviders();
  let speechRes: { text: string; language: LangCode; confidence: number } | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const provider = attempt === 0 ? stt.primary : stt.secondary;
      speechRes = await provider.transcribe(params.audioBuffer, params.mimeType, params.langHint, {
        rms: params.rms,
        noiseFloor: params.noiseFloor,
        overrideTranscript: params.overrideTranscript,
      });
      break;
    } catch {
      // retry once with secondary
    }
  }

  if (!speechRes) {
    const p = getPhrases(params.langHint || session.last_lang);
    return {
      transcript: '',
      confidence: 0,
      language: params.langHint || session.last_lang,
      parsed: {
        intent: 'unknown',
        customer_name: null,
        amount: null,
        type: null,
        due_date: null,
        item: null,
        corrected_field: null,
        missing: [],
        language: params.langHint || session.last_lang,
        confidence: 0,
      },
      reply_text: p.networkWeak,
      reply_audio_url: null,
      next_state: 'IDLE',
      card: null,
      latency_ms: Date.now() - startedAt,
    };
  }

  const lang = speechRes.language || params.langHint || session.last_lang;
  session.last_lang = lang;
  const phrases = getPhrases(lang);
  const words = speechRes.text.trim().split(/\s+/).filter(Boolean);

  // Check if waiting for confirmation (single word "haan"/"nahi" allowed here!)
  const isWaitingConfirm = Boolean(activePending);
  const minWords = isWaitingConfirm ? 1 : 2;

  if (speechRes.confidence < 0.6 || words.length < minWords) {
    return {
      transcript: speechRes.text,
      confidence: speechRes.confidence,
      language: lang,
      parsed: {
        intent: 'unknown',
        customer_name: null,
        amount: null,
        type: null,
        due_date: null,
        item: null,
        corrected_field: null,
        missing: [],
        language: lang,
        confidence: speechRes.confidence,
      },
      reply_text: phrases.lowConfidence,
      reply_audio_url: await ttsProvider.synthesize(phrases.lowConfidence, lang),
      next_state: 'CLARIFY',
      card: activePending ? toCard(activePending, lang) : null,
      latency_ms: Date.now() - startedAt,
    };
  }

  // 2. Extraction with retry once + secondary fallback
  const todayIST = getTodayIST();
  const weekdayIST = getWeekdayIST();
  const customers = listCustomers(db);
  const extractors = getExtractors();

  let extracted: ExtractedPayload | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const ext = attempt === 0 ? extractors.primary : extractors.secondary;
      extracted = await ext.extract(speechRes.text, lang, todayIST, weekdayIST, customers);
      break;
    } catch {
      // retry once with fallback
    }
  }

  if (!extracted) {
    return {
      transcript: speechRes.text,
      confidence: speechRes.confidence,
      language: lang,
      parsed: {
        intent: 'unknown',
        customer_name: null,
        amount: null,
        type: null,
        due_date: null,
        item: null,
        corrected_field: null,
        missing: [],
        language: lang,
        confidence: 0,
      },
      reply_text: phrases.tryAgain,
      reply_audio_url: await ttsProvider.synthesize(phrases.tryAgain, lang),
      next_state: 'IDLE',
      card: null,
      latency_ms: Date.now() - startedAt,
    };
  }

  const replyLang = extracted.language || lang;
  session.last_lang = replyLang;
  const rp = getPhrases(replyLang);

  // 3. Cancel anywhere ("ruko / cancel / chhodo")
  if (extracted.intent === 'cancel') {
    clearPendingForSession(params.sessionId);
    session.partial = null;
    return {
      transcript: speechRes.text,
      confidence: speechRes.confidence,
      language: replyLang,
      parsed: extracted,
      reply_text: rp.cancelled,
      reply_audio_url: await ttsProvider.synthesize(rp.cancelled, replyLang),
      next_state: 'IDLE',
      card: null,
      latency_ms: Date.now() - startedAt,
    };
  }

  // 4. If we have an active pending confirmation/disambiguation
  if (activePending) {
    if (activePending.kind === 'disambiguate_name' && activePending.candidates) {
      // Check if user answered with one of the candidate names
      const candidateCustomers = customers.filter((c) =>
        activePending.candidates!.some((cand) => cand.id === c.id)
      );
      const picked = matchCustomerName(speechRes.text, candidateCustomers);
      if (picked.customer) {
        return await prepareEntryConfirmation(db, {
          sessionId: params.sessionId,
          customerId: picked.customer.id,
          customerName: picked.customer.name,
          amount: activePending.amount!,
          type: activePending.type!,
          dueDate: activePending.due_date,
          item: activePending.item,
          lang: replyLang,
          transcript: speechRes.text,
          confidence: speechRes.confidence,
          parsed: extracted,
          startedAt,
        });
      }
    }

    if (extracted.intent === 'confirm_yes') {
      const conf = await confirmPendingAction(db, activePending.pending_id, true);
      return {
        transcript: speechRes.text,
        confidence: speechRes.confidence,
        language: replyLang,
        parsed: extracted,
        reply_text: conf.reply_text,
        reply_audio_url: await ttsProvider.synthesize(conf.reply_text, replyLang),
        next_state: conf.next_state,
        card: conf.card,
        ledger_changed: conf.ledger_changed,
        latency_ms: Date.now() - startedAt,
      };
    }

    if (extracted.intent === 'confirm_no') {
      const conf = await confirmPendingAction(db, activePending.pending_id, false);
      return {
        transcript: speechRes.text,
        confidence: speechRes.confidence,
        language: replyLang,
        parsed: extracted,
        reply_text: conf.reply_text,
        reply_audio_url: await ttsProvider.synthesize(conf.reply_text, replyLang),
        next_state: conf.next_state,
        card: conf.card,
        ledger_changed: conf.ledger_changed,
        latency_ms: Date.now() - startedAt,
      };
    }

    // Misheard confirm! Increment counter; after 2 failures, show big Yes/No buttons & keep listening
    if (activePending.kind !== 'disambiguate_name') {
      activePending.misheard_count += 1;
      activePending.expires_at = Date.now() + PENDING_TTL_MS;
      pendingStore.set(activePending.pending_id, activePending);
      return {
        transcript: speechRes.text,
        confidence: speechRes.confidence,
        language: replyLang,
        parsed: extracted,
        reply_text: rp.askConfirmAgain,
        reply_audio_url: await ttsProvider.synthesize(rp.askConfirmAgain, replyLang),
        next_state: 'AWAIT_CONFIRM',
        card: toCard(activePending, replyLang),
        latency_ms: Date.now() - startedAt,
      };
    }
  }

  // 5. Merge with partial session memory if missing details were previously asked
  if (session.partial) {
    if (!extracted.customer_name && session.partial.customer_name) {
      extracted.customer_name = session.partial.customer_name;
    }
    if (extracted.amount === null && session.partial.amount !== null) {
      extracted.amount = session.partial.amount;
    }
    if (extracted.intent === 'unknown') {
      extracted.intent = session.partial.intent;
      extracted.type = session.partial.type;
    }
    if (!extracted.due_date && session.partial.due_date) {
      extracted.due_date = session.partial.due_date;
    }
  }

  // 6. Route by Intent
  switch (extracted.intent) {
    case 'query_total': {
      session.partial = null;
      const entries = listEntries(db);
      const ledger = buildLedger(customers, entries, todayIST);
      const totalOutstanding = ledger.reduce((acc, c) => acc + Math.max(0, c.balance), 0);
      const todayUdhaar = entries
        .filter((e) => e.confirmed === 1 && e.voided === 0 && e.type === 'udhaar' && e.created_at.startsWith(todayIST))
        .reduce((acc, e) => acc + e.amount, 0);
      const topOverdue = ledger
        .filter((c) => c.is_overdue)
        .slice(0, 3)
        .map((c) => `${c.name} ${formatINR(c.overdue_amount)}`)
        .join(', ');
      const replyText = rp.summaryTotal(
        formatINR(totalOutstanding),
        formatINR(todayUdhaar),
        topOverdue || rp.noOverdue
      );
      return {
        transcript: speechRes.text,
        confidence: speechRes.confidence,
        language: replyLang,
        parsed: extracted,
        reply_text: replyText,
        reply_audio_url: await ttsProvider.synthesize(replyText, replyLang),
        next_state: 'IDLE',
        card: null,
        latency_ms: Date.now() - startedAt,
      };
    }

    case 'query_customer': {
      session.partial = null;
      if (!extracted.customer_name) {
        return {
          transcript: speechRes.text,
          confidence: speechRes.confidence,
          language: replyLang,
          parsed: extracted,
          reply_text: rp.askCustomer,
          reply_audio_url: await ttsProvider.synthesize(rp.askCustomer, replyLang),
          next_state: 'CLARIFY',
          card: null,
          latency_ms: Date.now() - startedAt,
        };
      }
      const match = matchCustomerName(extracted.customer_name, customers);
      if (match.status === 'resolved' && match.customer) {
        const entries = listEntries(db).filter((e) => e.customer_id === match.customer!.id);
        const stats = computeCustomerBalanceFIFO(entries, todayIST);
        const dueText = stats.nearestDueDate
          ? formatDateFriendly(stats.nearestDueDate, replyLang, todayIST)
          : '';
        const replyText = rp.summaryCustomer(match.customer.name, formatINR(stats.balance), dueText);
        return {
          transcript: speechRes.text,
          confidence: speechRes.confidence,
          language: replyLang,
          parsed: extracted,
          reply_text: replyText,
          reply_audio_url: await ttsProvider.synthesize(replyText, replyLang),
          next_state: 'IDLE',
          card: null,
          filter_customer_id: match.customer.id,
          latency_ms: Date.now() - startedAt,
        };
      }
      if (match.status === 'ambiguous') {
        const msg = rp.ambiguousNames(match.candidates[0].customer.name, match.candidates[1].customer.name);
        return {
          transcript: speechRes.text,
          confidence: speechRes.confidence,
          language: replyLang,
          parsed: extracted,
          reply_text: msg,
          reply_audio_url: await ttsProvider.synthesize(msg, replyLang),
          next_state: 'CLARIFY',
          card: null,
          latency_ms: Date.now() - startedAt,
        };
      }
      const notFoundMsg = rp.newCustomerAsk(extracted.customer_name);
      return {
        transcript: speechRes.text,
        confidence: speechRes.confidence,
        language: replyLang,
        parsed: extracted,
        reply_text: notFoundMsg,
        reply_audio_url: await ttsProvider.synthesize(notFoundMsg, replyLang),
        next_state: 'CLARIFY',
        card: null,
        latency_ms: Date.now() - startedAt,
      };
    }

    case 'remind_overdue': {
      session.partial = null;
      const { drafts, skippedNoPhone } = buildOverdueReminders(db);
      if (drafts.length === 0) {
        const msg =
          skippedNoPhone.length > 0
            ? `${rp.noPhoneSkipped(skippedNoPhone[0])} ${rp.noOverdue}`
            : rp.noOverdue;
        return {
          transcript: speechRes.text,
          confidence: speechRes.confidence,
          language: replyLang,
          parsed: extracted,
          reply_text: msg,
          reply_audio_url: await ttsProvider.synthesize(msg, replyLang),
          next_state: 'IDLE',
          card: null,
          latency_ms: Date.now() - startedAt,
        };
      }
      const pending = savePending({
        session_id: params.sessionId,
        kind: 'remind_draft',
        customer_id: drafts[0].customer_id,
        customer_name: drafts[0].customer_name,
        amount: drafts[0].overdue_amount,
        type: 'udhaar',
        due_date: null,
        item: null,
        language: replyLang,
        remind_queue: drafts,
        remind_index: 0,
        misheard_count: 0,
      });
      const skipPrefix = skippedNoPhone.length > 0 ? `${rp.noPhoneSkipped(skippedNoPhone[0])} ` : '';
      const replyText = `${skipPrefix}${drafts[0].message} ${rp.remindAsk}`;
      return {
        transcript: speechRes.text,
        confidence: speechRes.confidence,
        language: replyLang,
        parsed: extracted,
        reply_text: replyText,
        reply_audio_url: await ttsProvider.synthesize(replyText, replyLang),
        next_state: 'AWAIT_CONFIRM',
        card: toCard(pending, replyLang),
        latency_ms: Date.now() - startedAt,
      };
    }

    case 'fix_last': {
      session.partial = null;
      const last = getLastConfirmedEntry(db);
      if (!last) {
        return {
          transcript: speechRes.text,
          confidence: speechRes.confidence,
          language: replyLang,
          parsed: extracted,
          reply_text: rp.noEntries,
          reply_audio_url: await ttsProvider.synthesize(rp.noEntries, replyLang),
          next_state: 'IDLE',
          card: null,
          latency_ms: Date.now() - startedAt,
        };
      }
      const newAmount = extracted.amount ?? last.amount;
      if (newAmount <= 0 || newAmount > 100_000) {
        return {
          transcript: speechRes.text,
          confidence: speechRes.confidence,
          language: replyLang,
          parsed: extracted,
          reply_text: rp.amountOutOfRange,
          reply_audio_url: await ttsProvider.synthesize(rp.amountOutOfRange, replyLang),
          next_state: 'CLARIFY',
          card: null,
          latency_ms: Date.now() - startedAt,
        };
      }
      const newDue = extracted.due_date ?? last.due_date;
      const pending = savePending({
        session_id: params.sessionId,
        kind: 'fix_confirm',
        customer_id: last.customer_id,
        customer_name: last.customer_name || 'Customer',
        amount: newAmount,
        type: last.type,
        due_date: newDue,
        item: last.item,
        language: replyLang,
        replace_entry_id: last.id,
        misheard_count: 0,
      });
      const dateStr = formatDateFriendly(newDue, replyLang, todayIST);
      const replyText = rp.readbackFix(pending.customer_name, formatINR(newAmount), dateStr);
      return {
        transcript: speechRes.text,
        confidence: speechRes.confidence,
        language: replyLang,
        parsed: extracted,
        reply_text: replyText,
        reply_audio_url: await ttsProvider.synthesize(replyText, replyLang),
        next_state: 'AWAIT_CONFIRM',
        card: toCard(pending, replyLang),
        latency_ms: Date.now() - startedAt,
      };
    }

    case 'add_entry':
    case 'record_payment': {
      const entryType: EntryType = extracted.intent === 'record_payment' ? 'payment' : 'udhaar';

      // Money safety bounds: <= 0 or > 100,000
      if (extracted.amount !== null && (extracted.amount <= 0 || extracted.amount > 100_000)) {
        return {
          transcript: speechRes.text,
          confidence: speechRes.confidence,
          language: replyLang,
          parsed: extracted,
          reply_text: rp.amountOutOfRange,
          reply_audio_url: await ttsProvider.synthesize(rp.amountOutOfRange, replyLang),
          next_state: 'CLARIFY',
          card: null,
          latency_ms: Date.now() - startedAt,
        };
      }

      // Missing details -> keep partial in memory and ask only missing field
      if (!extracted.customer_name || extracted.amount === null) {
        session.partial = {
          intent: extracted.intent,
          customer_name: extracted.customer_name,
          amount: extracted.amount,
          type: entryType,
          due_date: extracted.due_date,
          item: extracted.item,
          expires_at: Date.now() + PENDING_TTL_MS,
        };
        const ask = !extracted.customer_name ? rp.askCustomer : rp.askAmount;
        return {
          transcript: speechRes.text,
          confidence: speechRes.confidence,
          language: replyLang,
          parsed: extracted,
          reply_text: ask,
          reply_audio_url: await ttsProvider.synthesize(ask, replyLang),
          next_state: 'CLARIFY',
          card: null,
          latency_ms: Date.now() - startedAt,
        };
      }

      session.partial = null;
      const match = matchCustomerName(extracted.customer_name, customers);

      if (match.status === 'ambiguous') {
        const pending = savePending({
          session_id: params.sessionId,
          kind: 'disambiguate_name',
          customer_id: null,
          customer_name: extracted.customer_name,
          amount: extracted.amount,
          type: entryType,
          due_date: extracted.due_date,
          item: extracted.item,
          language: replyLang,
          candidates: match.candidates.map((c) => ({
            id: c.customer.id,
            name: c.customer.name,
            score: c.score,
          })),
          misheard_count: 0,
        });
        const msg = rp.ambiguousNames(match.candidates[0].customer.name, match.candidates[1].customer.name);
        return {
          transcript: speechRes.text,
          confidence: speechRes.confidence,
          language: replyLang,
          parsed: extracted,
          reply_text: msg,
          reply_audio_url: await ttsProvider.synthesize(msg, replyLang),
          next_state: 'CLARIFY',
          card: toCard(pending, replyLang),
          latency_ms: Date.now() - startedAt,
        };
      }

      if (match.status === 'new_customer') {
        const pending = savePending({
          session_id: params.sessionId,
          kind: 'new_customer',
          customer_id: null,
          customer_name: extracted.customer_name,
          amount: extracted.amount,
          type: entryType,
          due_date: extracted.due_date,
          item: extracted.item,
          language: replyLang,
          misheard_count: 0,
        });
        const msg = rp.newCustomerAsk(extracted.customer_name);
        return {
          transcript: speechRes.text,
          confidence: speechRes.confidence,
          language: replyLang,
          parsed: extracted,
          reply_text: msg,
          reply_audio_url: await ttsProvider.synthesize(msg, replyLang),
          next_state: 'AWAIT_CONFIRM',
          card: toCard(pending, replyLang),
          latency_ms: Date.now() - startedAt,
        };
      }

      return await prepareEntryConfirmation(db, {
        sessionId: params.sessionId,
        customerId: match.customer!.id,
        customerName: match.customer!.name,
        amount: extracted.amount,
        type: entryType,
        dueDate: extracted.due_date,
        item: extracted.item,
        lang: replyLang,
        transcript: speechRes.text,
        confidence: speechRes.confidence,
        parsed: extracted,
        startedAt,
      });
    }

    default: {
      return {
        transcript: speechRes.text,
        confidence: speechRes.confidence,
        language: replyLang,
        parsed: extracted,
        reply_text: rp.tryAgain,
        reply_audio_url: await ttsProvider.synthesize(rp.tryAgain, replyLang),
        next_state: 'IDLE',
        card: null,
        latency_ms: Date.now() - startedAt,
      };
    }
  }
}

async function prepareEntryConfirmation(
  db: DatabaseSync,
  args: {
    sessionId: string;
    customerId: number;
    customerName: string;
    amount: number;
    type: EntryType;
    dueDate: string | null;
    item: string | null;
    lang: LangCode;
    transcript: string;
    confidence: number;
    parsed: ExtractedPayload;
    startedAt: number;
  }
): Promise<VoiceResponse> {
  const rp = getPhrases(args.lang);
  const todayIST = getTodayIST();
  const isHighValue = args.amount > 10_000;

  const pending = savePending({
    session_id: args.sessionId,
    kind: isHighValue ? 'high_value_confirm' : 'entry_confirm',
    customer_id: args.customerId,
    customer_name: args.customerName,
    amount: args.amount,
    type: args.type,
    due_date: args.dueDate,
    item: args.item,
    language: args.lang,
    misheard_count: 0,
  });

  let replyText: string;
  if (isHighValue) {
    replyText = rp.highValueConfirm(numberToWords(args.amount, args.lang));
  } else if (args.type === 'payment') {
    const entries = listEntries(db).filter((e) => e.customer_id === args.customerId);
    const currentBal = computeCustomerBalanceFIFO(entries, todayIST).balance;
    const remaining = Math.max(0, currentBal - args.amount);
    replyText = rp.readbackPayment(args.customerName, formatINR(args.amount), formatINR(remaining));
  } else {
    const dateStr = formatDateFriendly(args.dueDate, args.lang, todayIST);
    replyText = rp.readbackUdhaar(args.customerName, formatINR(args.amount), dateStr);
  }

  return {
    transcript: args.transcript,
    confidence: args.confidence,
    language: args.lang,
    parsed: args.parsed,
    reply_text: replyText,
    reply_audio_url: await ttsProvider.synthesize(replyText, args.lang),
    next_state: 'AWAIT_CONFIRM',
    card: toCard(pending, args.lang),
    latency_ms: Date.now() - args.startedAt,
  };
}

export async function confirmPendingAction(
  db: DatabaseSync,
  pendingId: string,
  confirmed: boolean,
  selectedCustomerId?: number
): Promise<{
  ok: boolean;
  reply_text: string;
  next_state: 'IDLE' | 'AWAIT_CONFIRM';
  card: ConfirmationCard | null;
  ledger_changed: boolean;
  whatsapp_url?: string | null;
}> {
  cleanupExpired();
  const rec = pendingStore.get(pendingId);
  if (!rec) {
    return {
      ok: false,
      reply_text: 'Session expired. Please speak again.',
      next_state: 'IDLE',
      card: null,
      ledger_changed: false,
    };
  }

  const rp = getPhrases(rec.language);

  // Disambiguation button selection
  if (rec.kind === 'disambiguate_name' && selectedCustomerId) {
    const cust = listCustomers(db).find((c) => c.id === selectedCustomerId);
    if (!cust) {
      return { ok: false, reply_text: rp.tryAgain, next_state: 'IDLE', card: null, ledger_changed: false };
    }
    const todayIST = getTodayIST();
    const isHigh = (rec.amount ?? 0) > 10_000;
    const nextRec = savePending({
      session_id: rec.session_id,
      kind: isHigh ? 'high_value_confirm' : 'entry_confirm',
      customer_id: cust.id,
      customer_name: cust.name,
      amount: rec.amount,
      type: rec.type,
      due_date: rec.due_date,
      item: rec.item,
      language: rec.language,
      misheard_count: 0,
    });
    const reply = isHigh
      ? rp.highValueConfirm(numberToWords(rec.amount!, rec.language))
      : rec.type === 'payment'
      ? rp.readbackPayment(
          cust.name,
          formatINR(rec.amount!),
          formatINR(Math.max(0, computeCustomerBalanceFIFO(listEntries(db).filter((e) => e.customer_id === cust.id), todayIST).balance - rec.amount!))
        )
      : rp.readbackUdhaar(cust.name, formatINR(rec.amount!), formatDateFriendly(rec.due_date, rec.language, todayIST));
    return {
      ok: true,
      reply_text: reply,
      next_state: 'AWAIT_CONFIRM',
      card: toCard(nextRec, rec.language),
      ledger_changed: false,
    };
  }

  // Remind queue stepping
  if (rec.kind === 'remind_draft' && rec.remind_queue) {
    const idx = rec.remind_index ?? 0;
    const current = rec.remind_queue[idx];
    const nextIdx = idx + 1;
    const whatsappUrl = confirmed ? current?.whatsapp_url ?? null : null;

    if (nextIdx < rec.remind_queue.length) {
      rec.remind_index = nextIdx;
      rec.expires_at = Date.now() + PENDING_TTL_MS;
      pendingStore.set(rec.pending_id, rec);
      const nextItem = rec.remind_queue[nextIdx];
      const prefix = confirmed ? `${rp.remindSent} ` : `${rp.remindSkipped} `;
      return {
        ok: true,
        reply_text: `${prefix}${nextItem.message} ${rp.remindAsk}`,
        next_state: 'AWAIT_CONFIRM',
        card: toCard(rec, rec.language),
        ledger_changed: false,
        whatsapp_url: whatsappUrl,
      };
    }

    clearPendingForSession(rec.session_id);
    return {
      ok: true,
      reply_text: confirmed ? rp.remindSent : rp.remindSkipped,
      next_state: 'IDLE',
      card: null,
      ledger_changed: false,
      whatsapp_url: whatsappUrl,
    };
  }

  if (!confirmed) {
    clearPendingForSession(rec.session_id);
    return {
      ok: true,
      reply_text: rp.discarded,
      next_state: 'IDLE',
      card: null,
      ledger_changed: false,
    };
  }

  // New customer step -> create customer, then proceed to entry confirmation
  if (rec.kind === 'new_customer') {
    const created = createCustomer(db, rec.customer_name, rec.language, null);
    const todayIST = getTodayIST();
    const isHigh = (rec.amount ?? 0) > 10_000;
    const nextRec = savePending({
      session_id: rec.session_id,
      kind: isHigh ? 'high_value_confirm' : 'entry_confirm',
      customer_id: created.id,
      customer_name: created.name,
      amount: rec.amount,
      type: rec.type,
      due_date: rec.due_date,
      item: rec.item,
      language: rec.language,
      misheard_count: 0,
    });
    const reply = isHigh
      ? rp.highValueConfirm(numberToWords(rec.amount!, rec.language))
      : rp.readbackUdhaar(
          created.name,
          formatINR(rec.amount!),
          formatDateFriendly(rec.due_date, rec.language, todayIST)
        );
    return {
      ok: true,
      reply_text: reply,
      next_state: 'AWAIT_CONFIRM',
      card: toCard(nextRec, rec.language),
      ledger_changed: false,
    };
  }

  // High value first confirmation -> escalate to final confirm OR save if already high_value_confirm?
  // Spec: "Amounts above ₹10,000 need a second confirmation that reads the amount in words: 'Das hazaar paanch sau rupaye. Pakka?'"
  if (rec.kind === 'entry_confirm' && (rec.amount ?? 0) > 10_000) {
    const nextRec = savePending({
      session_id: rec.session_id,
      kind: 'high_value_confirm',
      customer_id: rec.customer_id,
      customer_name: rec.customer_name,
      amount: rec.amount,
      type: rec.type,
      due_date: rec.due_date,
      item: rec.item,
      language: rec.language,
      misheard_count: 0,
    });
    return {
      ok: true,
      reply_text: rp.highValueConfirm(numberToWords(rec.amount!, rec.language)),
      next_state: 'AWAIT_CONFIRM',
      card: toCard(nextRec, rec.language),
      ledger_changed: false,
    };
  }

  if (rec.kind === 'fix_confirm' && rec.replace_entry_id && rec.customer_id && rec.amount && rec.type) {
    voidAndReplaceEntry(db, rec.replace_entry_id, {
      customer_id: rec.customer_id,
      amount: rec.amount,
      type: rec.type,
      due_date: rec.due_date,
      item: rec.item,
      client_id: randomUUID(),
    });
    clearPendingForSession(rec.session_id);
    return {
      ok: true,
      reply_text: rp.savedChimeMsg,
      next_state: 'IDLE',
      card: null,
      ledger_changed: true,
    };
  }

  if (rec.customer_id && rec.amount && rec.type) {
    insertConfirmedEntry(db, {
      customer_id: rec.customer_id,
      amount: rec.amount,
      type: rec.type,
      due_date: rec.due_date,
      item: rec.item,
      client_id: randomUUID(),
    });
    clearPendingForSession(rec.session_id);
    return {
      ok: true,
      reply_text: rp.savedChimeMsg,
      next_state: 'IDLE',
      card: null,
      ledger_changed: true,
    };
  }

  clearPendingForSession(rec.session_id);
  return {
    ok: false,
    reply_text: rp.tryAgain,
    next_state: 'IDLE',
    card: null,
    ledger_changed: false,
  };
}
