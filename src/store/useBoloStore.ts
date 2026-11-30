import { create } from 'zustand';
import { getPhrases } from '../shared/i18n';
import { formatINR } from '../shared/numberParser';
import { parseOfflineDegraded } from '../shared/offlineParser';
import { voiceStateReducer, type VoiceEvent } from '../shared/stateMachine';
import type {
  ConfirmationCard,
  Customer,
  Entry,
  LangCode,
  LedgerCustomer,
  OfflineQueueItem,
  TestRunSummary,
  VoiceResponse,
  VoiceState,
} from '../shared/types';
import { playSuccessChime, speakReply } from '../utils/audio';
import {
  enqueueOfflineEntry,
  getOfflineQueue,
  getOfflineQueueCount,
  removeSyncedItems,
} from '../utils/offlineDb';

export type AppTab = 'home' | 'ledger' | 'test';

interface LedgerSnapshot {
  today_ist: string;
  total_outstanding: number;
  overdue_count: number;
  today_udhaar: number;
  customers: LedgerCustomer[];
}

interface BoloStore {
  sessionId: string;
  activeTab: AppTab;
  voiceState: VoiceState;
  language: LangCode;
  isOnline: boolean;
  simulatedOffline: boolean;
  offlineQueueCount: number;
  transcript: string;
  replyText: string;
  confidence: number | null;
  lastLatencyMs: number | null;
  activeCard: ConfirmationCard | null;
  offlinePendingItem: OfflineQueueItem | null;
  ledger: LedgerSnapshot;
  recentEntries: Entry[];
  selectedCustomerId: number | null;
  selectedCustomerHistory: { customer: Customer | null; entries: Entry[] } | null;
  voiceFilterCustomerId: number | null;
  waveformBars: number[];
  testSummary: TestRunSummary | null;
  isRunningTests: boolean;
  autoListenTrigger: number;

  setTab: (tab: AppTab) => void;
  setLanguage: (lang: LangCode) => void;
  setOnline: (online: boolean) => void;
  toggleSimulatedOffline: () => void;
  dispatchVoice: (event: VoiceEvent) => void;
  setWaveformBars: (bars: number[]) => void;
  fetchInitialData: () => Promise<void>;
  selectCustomer: (id: number | null) => Promise<void>;
  clearVoiceFilter: () => void;
  submitVoiceInput: (payload: {
    audioBlob?: Blob;
    transcript?: string;
    rms?: number;
    noiseFloor?: number;
    langHint?: LangCode;
  }) => Promise<void>;
  confirmCard: (confirmed: boolean, selectedCustomerId?: number) => Promise<void>;
  syncOfflineQueue: () => Promise<void>;
  runTestSuite: () => Promise<void>;
  cancelActiveFlow: () => void;
}

function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return 'ssr-session';
  const existing = window.sessionStorage.getItem('bolobill_session_id');
  if (existing) return existing;
  const created =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `sess-${Date.now()}`;
  window.sessionStorage.setItem('bolobill_session_id', created);
  return created;
}

export const useBoloStore = create<BoloStore>((set, get) => ({
  sessionId: getOrCreateSessionId(),
  activeTab: typeof window !== 'undefined' && window.location.pathname === '/test' ? 'test' : 'home',
  voiceState: 'IDLE',
  language: 'hi',
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  simulatedOffline: false,
  offlineQueueCount: 0,
  transcript: '',
  replyText: '',
  confidence: null,
  lastLatencyMs: null,
  activeCard: null,
  offlinePendingItem: null,
  ledger: {
    today_ist: '',
    total_outstanding: 0,
    overdue_count: 0,
    today_udhaar: 0,
    customers: [],
  },
  recentEntries: [],
  selectedCustomerId: null,
  selectedCustomerHistory: null,
  voiceFilterCustomerId: null,
  waveformBars: [0.15, 0.25, 0.2, 0.35, 0.2, 0.25, 0.15],
  testSummary: null,
  isRunningTests: false,
  autoListenTrigger: 0,

  setTab: (tab) => {
    set({ activeTab: tab });
    if (typeof window !== 'undefined') {
      const targetPath = tab === 'test' ? '/test' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
  },

  setLanguage: (lang) => set({ language: lang }),

  setOnline: (online) => {
    set({ isOnline: online });
    if (online && !get().simulatedOffline) {
      get().syncOfflineQueue().catch(() => {});
    }
  },

  toggleSimulatedOffline: () => {
    const next = !get().simulatedOffline;
    set({ simulatedOffline: next });
    if (!next && get().isOnline) {
      get().syncOfflineQueue().catch(() => {});
    }
  },

  dispatchVoice: (event) => {
    set((state) => ({ voiceState: voiceStateReducer(state.voiceState, event) }));
  },

  setWaveformBars: (bars) => set({ waveformBars: bars }),

  clearVoiceFilter: () => set({ voiceFilterCustomerId: null }),

  cancelActiveFlow: () => {
    const phrases = getPhrases(get().language);
    set({
      voiceState: 'IDLE',
      activeCard: null,
      offlinePendingItem: null,
      replyText: phrases.cancelled,
    });
  },

  fetchInitialData: async () => {
    try {
      const qCount = await getOfflineQueueCount().catch(() => 0);
      set({ offlineQueueCount: qCount });
      if (!get().isOnline || get().simulatedOffline) return;

      const [ledgerRes, recentRes] = await Promise.all([
        fetch('/api/ledger'),
        fetch('/api/entries/recent?limit=5'),
      ]);
      if (ledgerRes.ok) {
        const ledger = (await ledgerRes.json()) as LedgerSnapshot;
        set({ ledger });
      }
      if (recentRes.ok) {
        const data = (await recentRes.json()) as { entries: Entry[] };
        set({ recentEntries: data.entries });
      }
      if (qCount > 0) {
        await get().syncOfflineQueue();
      }
    } catch {
      // Offline or unreachable — keep cached UI state
    }
  },

  selectCustomer: async (id) => {
    set({ selectedCustomerId: id });
    if (!id) {
      set({ selectedCustomerHistory: null });
      return;
    }
    try {
      const res = await fetch(`/api/customers/${id}/history`);
      if (res.ok) {
        const data = (await res.json()) as { customer: Customer; entries: Entry[] };
        set({ selectedCustomerHistory: data });
      }
    } catch {
      const fallbackCust = get().ledger.customers.find((c) => c.id === id) || null;
      set({
        selectedCustomerHistory: fallbackCust
          ? {
              customer: {
                id: fallbackCust.id,
                name: fallbackCust.name,
                aliases: fallbackCust.aliases,
                language: fallbackCust.language,
                phone: fallbackCust.phone,
                created_at: '',
              },
              entries: [],
            }
          : null,
      });
    }
  },

  submitVoiceInput: async ({ audioBlob, transcript, rms, noiseFloor, langHint }) => {
    const startTime = performance.now();
    const state = get();
    const effectiveOffline = !state.isOnline || state.simulatedOffline;
    const activeLang = langHint || state.language;

    set({ voiceState: 'TRANSCRIBING' });

    // Offline degraded fallback path (IndexedDB + rule-based parser + browser TTS)
    if (effectiveOffline) {
      const text = (transcript || '').trim();
      const phrases = getPhrases(activeLang);

      // Handle confirm/cancel offline if offlinePendingItem exists
      if (state.offlinePendingItem) {
        if (/\b(haan|ha|yes|sahi|houdu|aamam|ho)\b/i.test(text)) {
          await get().confirmCard(true);
          return;
        }
        if (/\b(nahi|no|galat|illa|illai|ruko|cancel)\b/i.test(text)) {
          await get().confirmCard(false);
          return;
        }
      }

      if (!text || text.split(/\s+/).length < 2) {
        set({
          voiceState: 'CLARIFY',
          transcript: text,
          replyText: phrases.lowConfidence,
        });
        speakReply(phrases.lowConfidence, activeLang);
        return;
      }

      const parsed = parseOfflineDegraded(text, activeLang);
      set({ language: parsed.language, transcript: text });
      const rp = getPhrases(parsed.language);

      if (!parsed.customer_name || !parsed.amount || parsed.amount <= 0 || parsed.amount > 100_000) {
        set({
          voiceState: 'CLARIFY',
          replyText: !parsed.amount ? rp.askAmount : rp.askCustomer,
        });
        speakReply(!parsed.amount ? rp.askAmount : rp.askCustomer, parsed.language);
        return;
      }

      const clientId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `off-${Date.now()}`;

      const queueItem: OfflineQueueItem = {
        client_id: clientId,
        customer_name: parsed.customer_name,
        amount: parsed.amount,
        type: parsed.type || 'udhaar',
        due_date: null,
        item: null,
        language: parsed.language,
        created_at: new Date().toISOString(),
        transcript: text,
      };

      const card: ConfirmationCard = {
        kind: 'entry_confirm',
        pending_id: `offline-${clientId}`,
        customer_name: parsed.customer_name,
        amount: parsed.amount,
        type: parsed.type || 'udhaar',
        due_date: null,
      };

      const readback =
        parsed.type === 'payment'
          ? rp.readbackPayment(parsed.customer_name, formatINR(parsed.amount), '')
          : rp.readbackUdhaar(parsed.customer_name, formatINR(parsed.amount), '');

      set({
        voiceState: 'AWAIT_CONFIRM',
        activeCard: card,
        offlinePendingItem: queueItem,
        replyText: readback,
        lastLatencyMs: Math.round(performance.now() - startTime),
      });
      speakReply(readback, parsed.language);
      return;
    }

    // Online backend API path
    try {
      set({ voiceState: 'EXTRACTING' });
      const form = new FormData();
      form.append('session_id', state.sessionId);
      form.append('lang_hint', activeLang);
      if (transcript) form.append('transcript', transcript);
      if (typeof rms === 'number') form.append('rms', String(rms));
      if (typeof noiseFloor === 'number') form.append('noise_floor', String(noiseFloor));
      if (audioBlob && audioBlob.size > 0) {
        form.append('audio', audioBlob, 'utterance.wav');
      } else {
        form.append('audio', new Blob([new Uint8Array(2048)], { type: 'audio/wav' }), 'utterance.wav');
      }

      const res = await fetch('/api/voice', { method: 'POST', body: form });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as VoiceResponse;

      set({
        transcript: data.transcript,
        confidence: data.confidence,
        language: data.language,
        replyText: data.reply_text,
        voiceState: data.next_state,
        activeCard: data.card,
        lastLatencyMs: data.latency_ms ?? Math.round(performance.now() - startTime),
        voiceFilterCustomerId: data.filter_customer_id ?? get().voiceFilterCustomerId,
      });

      if (data.filter_customer_id) {
        set({ activeTab: 'ledger' });
      }

      if (data.ledger_changed) {
        playSuccessChime();
        await get().fetchInitialData();
      }

      speakReply(data.reply_text, data.language, data.reply_audio_url, () => {
        // Auto-listen when awaiting confirmation or clarification
        const cur = get();
        if (cur.voiceState === 'AWAIT_CONFIRM' && cur.activeCard) {
          set((s) => ({ autoListenTrigger: s.autoListenTrigger + 1 }));
        }
      });
    } catch {
      const rp = getPhrases(activeLang);
      set({
        voiceState: 'IDLE',
        replyText: rp.networkWeak,
      });
      speakReply(rp.networkWeak, activeLang);
    }
  },

  confirmCard: async (confirmed, selectedCustomerId) => {
    const state = get();
    const card = state.activeCard;
    if (!card) return;

    // Offline local confirmation path
    if (card.pending_id.startsWith('offline-') && state.offlinePendingItem) {
      const rp = getPhrases(state.offlinePendingItem.language);
      if (!confirmed) {
        set({
          activeCard: null,
          offlinePendingItem: null,
          voiceState: 'IDLE',
          replyText: rp.discarded,
        });
        speakReply(rp.discarded, state.offlinePendingItem.language);
        return;
      }

      await enqueueOfflineEntry(state.offlinePendingItem);
      const count = await getOfflineQueueCount();
      playSuccessChime();

      // Optimistic local recent entry preview
      const optEntry: Entry = {
        id: Date.now(),
        customer_id: 0,
        customer_name: `${state.offlinePendingItem.customer_name} (Offline queued)`,
        amount: state.offlinePendingItem.amount,
        type: state.offlinePendingItem.type,
        due_date: state.offlinePendingItem.due_date,
        item: state.offlinePendingItem.item,
        created_at: state.offlinePendingItem.created_at,
        confirmed: 1,
        voided: 0,
        client_id: state.offlinePendingItem.client_id,
      };

      set((s) => ({
        activeCard: null,
        offlinePendingItem: null,
        voiceState: 'IDLE',
        offlineQueueCount: count,
        recentEntries: [optEntry, ...s.recentEntries].slice(0, 5),
        replyText: rp.savedChimeMsg,
      }));
      speakReply(rp.savedChimeMsg, state.offlinePendingItem.language);
      return;
    }

    // Online confirmation path
    set({ voiceState: 'SAVING' });
    try {
      const res = await fetch('/api/entries/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pending_id: card.pending_id,
          confirmed,
          selected_customer_id: selectedCustomerId,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        reply_text: string;
        next_state: 'IDLE' | 'AWAIT_CONFIRM';
        card: ConfirmationCard | null;
        ledger_changed: boolean;
        whatsapp_url?: string | null;
      };

      set({
        voiceState: data.next_state,
        activeCard: data.card,
        replyText: data.reply_text,
      });

      if (data.ledger_changed) {
        playSuccessChime();
        await get().fetchInitialData();
        if (get().selectedCustomerId) {
          await get().selectCustomer(get().selectedCustomerId);
        }
      }

      if (data.whatsapp_url && typeof window !== 'undefined') {
        // Navigate anchor programmatically or render direct wa.me link without blocking
        const a = document.createElement('a');
        a.href = data.whatsapp_url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.click();
      }

      speakReply(data.reply_text, state.language);
    } catch {
      const rp = getPhrases(state.language);
      set({ voiceState: 'IDLE', activeCard: null, replyText: rp.networkWeak });
    }
  },

  syncOfflineQueue: async () => {
    try {
      const items = await getOfflineQueue();
      if (items.length === 0) {
        set({ offlineQueueCount: 0 });
        return;
      }
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { synced_ids: string[] };
      await removeSyncedItems(data.synced_ids || []);
      const remaining = await getOfflineQueueCount();
      set({ offlineQueueCount: remaining });
      if ((data.synced_ids || []).length > 0) {
        await get().fetchInitialData();
      }
    } catch {
      // Keep items safely in IndexedDB until network returns
    }
  },

  runTestSuite: async () => {
    set({ isRunningTests: true });
    try {
      const res = await fetch('/api/test/run');
      if (res.ok) {
        const summary = (await res.json()) as TestRunSummary;
        set({ testSummary: summary });
      }
    } finally {
      set({ isRunningTests: false });
    }
  },
}));
