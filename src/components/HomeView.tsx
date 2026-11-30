import React from 'react';
import { ArrowDownLeft, ArrowUpRight, Volume2 } from 'lucide-react';
import { formatDateFriendly } from '../shared/dateResolver';
import { getPhrases } from '../shared/i18n';
import { formatINR } from '../shared/numberParser';
import type { LangCode } from '../shared/types';
import { useBoloStore } from '../store/useBoloStore';

interface VoicePreset {
  id: string;
  label: string;
  utterance: string;
  lang: LangCode;
  rms?: number;
}

const VOICE_PRESETS: VoicePreset[] = [
  {
    id: 'preset-add-udhaar',
    label: '1. Add Udhaar (Hinglish)',
    utterance: 'Sureshbhai ne 500 udhaar liya, Saturday tak dega',
    lang: 'hi',
  },
  {
    id: 'preset-confirm-yes',
    label: '2. Speak "Haan"',
    utterance: 'Haan sahi hai',
    lang: 'hi',
  },
  {
    id: 'preset-payment',
    label: '3. Payment (Marathi-Hindi)',
    utterance: 'Anil ne 200 de diye',
    lang: 'mr',
  },
  {
    id: 'preset-ask-total',
    label: '4. Ask Total Due',
    utterance: 'Aaj kitna baaki hai?',
    lang: 'hi',
  },
  {
    id: 'preset-ask-customer',
    label: '5. Ask Customer Balance',
    utterance: 'Lakshmi ka kitna baaki?',
    lang: 'kn',
  },
  {
    id: 'preset-remind',
    label: '6. Remind Overdue (WhatsApp)',
    utterance: 'Overdue logon ko yaad dilao',
    lang: 'hi',
  },
  {
    id: 'preset-fix-last',
    label: '7. Fix Last Entry',
    utterance: 'Last wala galat tha, 300 tha',
    lang: 'hi',
  },
  {
    id: 'preset-ambiguous',
    label: '8. Ambiguous Name ("Suresh")',
    utterance: 'Suresh ne do sau udhaar liya, kal dega',
    lang: 'hi',
  },
  {
    id: 'preset-high-value',
    label: '9. High Value (> ₹10,000)',
    utterance: 'Priya ne 10500 udhaar liya',
    lang: 'ta',
  },
  {
    id: 'preset-noisy-low',
    label: '10. Noisy / Low Confidence',
    utterance: 'hmm',
    lang: 'hi',
    rms: 0.005,
  },
];

export const HomeView: React.FC = () => {
  const language = useBoloStore((s) => s.language);
  const transcript = useBoloStore((s) => s.transcript);
  const replyText = useBoloStore((s) => s.replyText);
  const confidence = useBoloStore((s) => s.confidence);
  const lastLatencyMs = useBoloStore((s) => s.lastLatencyMs);
  const ledger = useBoloStore((s) => s.ledger);
  const recentEntries = useBoloStore((s) => s.recentEntries);
  const submitVoiceInput = useBoloStore((s) => s.submitVoiceInput);
  const selectCustomer = useBoloStore((s) => s.selectCustomer);
  const setTab = useBoloStore((s) => s.setTab);

  const phrases = getPhrases(language);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-48">
      {/* Top 3 summary metrics */}
      <section aria-label="Shop summary" className="grid grid-cols-3 gap-3 sm:gap-4 mb-6">
        <div className="rounded-2xl bg-white border border-stone-200 p-4">
          <div className="text-xs font-semibold text-slate-600">{phrases.totalOutstanding}</div>
          <div
            data-testid="total-outstanding-value"
            className="mt-1 text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums"
          >
            {formatINR(ledger.total_outstanding)}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-stone-200 p-4">
          <div className="text-xs font-semibold text-red-800">{phrases.overdueCount}</div>
          <div
            data-testid="overdue-count-value"
            className="mt-1 text-xl sm:text-2xl font-extrabold text-red-700 tabular-nums"
          >
            {ledger.overdue_count}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-stone-200 p-4">
          <div className="text-xs font-semibold text-slate-600">{phrases.todayUdhaar}</div>
          <div className="mt-1 text-xl sm:text-2xl font-extrabold text-emerald-800 tabular-nums">
            {formatINR(ledger.today_udhaar)}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Primary column: Live Voice Mirror & Last 5 Entries */}
        <div className="lg:col-span-7 space-y-6">
          {/* Live Voice Mirror Card (No text input!) */}
          <section
            aria-label="Live voice transcript mirror"
            data-testid="voice-mirror-card"
            className="rounded-2xl bg-white border border-stone-300 p-5 shadow-xs"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-2">
              <span>Voice Mirror · {phrases.langLabel}</span>
              {lastLatencyMs !== null && (
                <span className="font-mono tabular-nums">
                  {lastLatencyMs} ms
                  {confidence !== null ? ` · ${Math.round(confidence * 100)}%` : ''}
                </span>
              )}
            </div>

            <div
              data-testid="live-transcript-text"
              className="text-xl sm:text-2xl font-extrabold text-slate-900 min-h-[36px]"
            >
              {transcript ? `“${transcript}”` : phrases.speakPrompt}
            </div>

            {replyText && (
              <div
                data-testid="spoken-reply-text"
                className="mt-3 pt-3 border-t border-stone-200 flex items-start gap-2.5 text-base font-bold text-emerald-900"
              >
                <Volume2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <span>{replyText}</span>
              </div>
            )}
          </section>

          {/* Last 5 Confirmed Entries */}
          <section aria-label={phrases.recentEntries}>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-extrabold text-slate-900">{phrases.recentEntries}</h2>
              <button
                type="button"
                onClick={() => setTab('ledger')}
                className="min-h-[44px] px-2 text-sm font-bold text-emerald-800 hover:underline"
              >
                {phrases.ledgerTab} →
              </button>
            </div>

            {recentEntries.length === 0 ? (
              <div className="rounded-2xl bg-white border border-stone-200 p-6 text-center text-sm font-semibold text-slate-500">
                {phrases.noEntries}
              </div>
            ) : (
              <div
                data-testid="recent-entries-list"
                className="rounded-2xl bg-white border border-stone-200 divide-y divide-stone-200 overflow-hidden"
              >
                {recentEntries.map((entry) => {
                  const isPayment = entry.type === 'payment';
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => {
                        if (entry.customer_id) {
                          selectCustomer(entry.customer_id);
                          setTab('ledger');
                        }
                      }}
                      className="w-full min-h-[64px] px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-stone-50 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                            isPayment
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {isPayment ? (
                            <ArrowDownLeft className="w-5 h-5" />
                          ) : (
                            <ArrowUpRight className="w-5 h-5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-base font-extrabold text-slate-900 truncate">
                            {entry.customer_name}
                          </div>
                          <div className="text-xs font-medium text-slate-600">
                            <span>{isPayment ? 'Payment' : 'Udhaar'}</span>
                            {entry.due_date && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span>{formatDateFriendly(entry.due_date, language)}</span>
                              </>
                            )}
                            {entry.item && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span>{entry.item}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div
                        className={`text-lg font-extrabold tabular-nums shrink-0 ${
                          isPayment ? 'text-emerald-800' : 'text-red-800'
                        }`}
                      >
                        {isPayment ? '-' : '+'}
                        {formatINR(entry.amount)}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right column: One-tap Spoken Utterance Simulator (Hands-Free Shopkeeper Demo Bar) */}
        <aside
          aria-label="Spoken utterance simulator"
          className="lg:col-span-5 rounded-2xl bg-white border border-stone-200 p-5"
        >
          <h2 className="text-base font-extrabold text-slate-900">
            60-Second Shopkeeper Voice Flows
          </h2>
          <p className="mt-1 text-xs font-medium text-slate-600">
            Tap any spoken clip below to feed that utterance through the voice pipeline without a keyboard.
          </p>

          <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
            {VOICE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                data-testid={preset.id}
                onClick={() =>
                  submitVoiceInput({
                    transcript: preset.utterance,
                    langHint: preset.lang,
                    rms: preset.rms ?? 0.09,
                    noiseFloor: 0.02,
                  })
                }
                className="min-h-[56px] px-3.5 py-2.5 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-200 text-left transition-colors"
              >
                <div className="text-xs font-extrabold text-emerald-800">{preset.label}</div>
                <div className="text-sm font-semibold text-slate-900 truncate">
                  “{preset.utterance}”
                </div>
              </button>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
};
