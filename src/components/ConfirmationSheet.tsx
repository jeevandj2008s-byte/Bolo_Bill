import React from 'react';
import { Check, MessageSquare, UserPlus, X } from 'lucide-react';
import { formatDateFriendly } from '../shared/dateResolver';
import { getPhrases } from '../shared/i18n';
import { formatINR } from '../shared/numberParser';
import { useBoloStore } from '../store/useBoloStore';

export const ConfirmationSheet: React.FC = () => {
  const activeCard = useBoloStore((s) => s.activeCard);
  const language = useBoloStore((s) => s.language);
  const replyText = useBoloStore((s) => s.replyText);
  const confirmCard = useBoloStore((s) => s.confirmCard);
  const cancelActiveFlow = useBoloStore((s) => s.cancelActiveFlow);
  const phrases = getPhrases(language);

  if (!activeCard) return null;

  const isDisambig = activeCard.kind === 'disambiguate_name';
  const isRemind = activeCard.kind === 'remind_draft';
  const isNewCust = activeCard.kind === 'new_customer';
  const isHighVal = activeCard.kind === 'high_value_confirm';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voice Confirmation"
      data-testid="confirmation-sheet"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white border-t sm:border border-stone-300 p-6 shadow-2xl">
        {/* Grab handle */}
        <div className="w-12 h-1.5 bg-stone-300 rounded-full mx-auto mb-4" />

        {/* Readback prompt banner */}
        <p className="text-sm font-semibold text-slate-600 mb-2">{replyText}</p>

        {/* Main 32px+ display block */}
        <div className="py-4 border-y border-stone-200 space-y-2">
          <div className="text-[32px] leading-tight font-extrabold text-slate-900">
            {activeCard.customer_name}
          </div>

          {typeof activeCard.amount === 'number' && (
            <div
              className={`text-[36px] leading-none font-extrabold tabular-nums ${
                activeCard.type === 'payment' ? 'text-emerald-800' : 'text-red-800'
              }`}
            >
              {formatINR(activeCard.amount)}
              <span className="ml-2.5 text-lg font-bold text-slate-600">
                · {activeCard.type === 'payment' ? 'Payment' : 'Udhaar'}
              </span>
            </div>
          )}

          {isHighVal && activeCard.amount_words && (
            <div className="text-lg font-bold text-amber-900 bg-amber-50 border border-amber-300 rounded-xl px-3.5 py-2">
              {activeCard.amount_words}
            </div>
          )}

          {activeCard.due_date && (
            <div className="text-[28px] leading-snug font-bold text-slate-800">
              {formatDateFriendly(activeCard.due_date, language)} ({activeCard.due_date})
            </div>
          )}

          {isRemind && activeCard.draft_message && (
            <div className="mt-2 p-3.5 rounded-2xl bg-stone-100 border border-stone-200 text-base font-medium text-slate-900">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 mb-1">
                <MessageSquare className="w-4 h-4" />
                <span>WhatsApp · {activeCard.phone}</span>
              </div>
              <p>{activeCard.draft_message}</p>
            </div>
          )}

          {isNewCust && (
            <div className="flex items-center gap-2 text-base font-bold text-emerald-800">
              <UserPlus className="w-5 h-5" />
              <span>{phrases.newCustomerAsk(activeCard.customer_name)}</span>
            </div>
          )}
        </div>

        {/* Disambiguation buttons when 2 names are within 0.05 */}
        {isDisambig && activeCard.candidates && (
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeCard.candidates.map((cand) => (
              <button
                key={cand.id}
                type="button"
                onClick={() => confirmCard(true, cand.id)}
                className="min-h-[60px] px-4 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-lg font-extrabold shadow-md transition-transform active:scale-98"
              >
                {cand.name}
              </button>
            ))}
            <button
              type="button"
              onClick={cancelActiveFlow}
              className="sm:col-span-2 min-h-[56px] px-4 py-3 rounded-2xl bg-stone-200 hover:bg-stone-300 text-slate-900 text-base font-bold"
            >
              {phrases.noLabel}
            </button>
          </div>
        )}

        {/* Standard big Yes (green) and No (red) buttons >= 56px */}
        {!isDisambig && (
          <div className="mt-5 grid grid-cols-2 gap-3.5">
            <button
              type="button"
              data-testid="confirm-yes-button"
              onClick={() => confirmCard(true)}
              className="min-h-[64px] px-4 py-3.5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-lg font-extrabold flex items-center justify-center gap-2 shadow-md transition-transform active:scale-98"
            >
              <Check className="w-6 h-6 stroke-[3]" />
              <span>{isRemind ? phrases.sendLabel : phrases.yesLabel}</span>
            </button>

            <button
              type="button"
              data-testid="confirm-no-button"
              onClick={() => confirmCard(false)}
              className="min-h-[64px] px-4 py-3.5 rounded-2xl bg-red-700 hover:bg-red-800 text-white text-lg font-extrabold flex items-center justify-center gap-2 shadow-md transition-transform active:scale-98"
            >
              <X className="w-6 h-6 stroke-[3]" />
              <span>{isRemind ? phrases.skipLabel : phrases.noLabel}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
