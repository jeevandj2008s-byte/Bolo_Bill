import React from 'react';
import { ArrowDownLeft, ArrowUpRight, ChevronRight, Mic, Phone, X } from 'lucide-react';
import { formatDateFriendly } from '../shared/dateResolver';
import { getPhrases } from '../shared/i18n';
import { formatINR } from '../shared/numberParser';
import { useBoloStore } from '../store/useBoloStore';

interface LedgerViewProps {
  onVoiceSearchTap: () => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({ onVoiceSearchTap }) => {
  const language = useBoloStore((s) => s.language);
  const ledger = useBoloStore((s) => s.ledger);
  const selectedCustomerId = useBoloStore((s) => s.selectedCustomerId);
  const selectedCustomerHistory = useBoloStore((s) => s.selectedCustomerHistory);
  const selectCustomer = useBoloStore((s) => s.selectCustomer);
  const voiceFilterCustomerId = useBoloStore((s) => s.voiceFilterCustomerId);
  const clearVoiceFilter = useBoloStore((s) => s.clearVoiceFilter);
  const submitVoiceInput = useBoloStore((s) => s.submitVoiceInput);

  const phrases = getPhrases(language);

  const displayedCustomers = voiceFilterCustomerId
    ? ledger.customers.filter((c) => c.id === voiceFilterCustomerId)
    : ledger.customers;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-48">
      {/* Voice-only search bar (never a keyboard input!) */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">{phrases.ledgerTab}</h1>
          <p className="text-xs font-semibold text-slate-600">
            {phrases.totalOutstanding}: {formatINR(ledger.total_outstanding)} · {phrases.overdueCount}:{' '}
            {ledger.overdue_count}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onVoiceSearchTap}
            data-testid="voice-search-button"
            className="min-h-[56px] px-4 py-2.5 rounded-2xl bg-white hover:bg-stone-100 border border-stone-300 text-slate-900 text-sm font-extrabold flex items-center gap-2.5 shadow-2xs"
          >
            <Mic className="w-5 h-5 text-emerald-700" />
            <span>{phrases.voiceSearchHint} (“Lakshmi dikhao”)</span>
          </button>

          {voiceFilterCustomerId && (
            <button
              type="button"
              onClick={clearVoiceFilter}
              className="min-h-[56px] px-4 py-2.5 rounded-2xl bg-slate-900 text-white text-sm font-bold"
            >
              {phrases.clearFilter}
            </button>
          )}
        </div>
      </div>

      {/* Quick voice filter buttons for hands-free demoing */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        {ledger.customers.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() =>
              submitVoiceInput({
                transcript: `${c.name} dikhao`,
                langHint: c.language,
              })
            }
            className="min-h-[44px] px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 border border-stone-200 text-xs font-bold text-slate-800"
          >
            “{c.name} dikhao”
          </button>
        ))}
      </div>

      {/* Customer rows sorted by balance, overdue in red with kitne din late count */}
      <div
        data-testid="ledger-customer-list"
        className="rounded-2xl bg-white border border-stone-200 divide-y divide-stone-200 overflow-hidden"
      >
        {displayedCustomers.map((cust) => {
          const isOverdue = cust.is_overdue;
          return (
            <button
              key={cust.id}
              type="button"
              data-testid={`ledger-row-${cust.id}`}
              onClick={() => selectCustomer(cust.id)}
              className={`w-full min-h-[72px] px-4 sm:px-5 py-4 flex items-center justify-between gap-4 text-left transition-colors ${
                isOverdue ? 'bg-red-50/60 hover:bg-red-50' : 'hover:bg-stone-50'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-lg font-extrabold truncate ${
                      isOverdue ? 'text-red-950' : 'text-slate-900'
                    }`}
                  >
                    {cust.name}
                  </span>
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                  {isOverdue ? (
                    <span className="text-red-800 font-extrabold">
                      {phrases.daysLate(cust.days_late)} · Overdue {formatINR(cust.overdue_amount)}
                    </span>
                  ) : (
                    <span className="text-emerald-800">{phrases.onTime}</span>
                  )}
                  {cust.nearest_due_date && (
                    <>
                      <span aria-hidden="true" className="text-slate-400">
                        ·
                      </span>
                      <span className="text-slate-600">
                        Due {formatDateFriendly(cust.nearest_due_date, language)}
                      </span>
                    </>
                  )}
                  {cust.phone && (
                    <>
                      <span aria-hidden="true" className="text-slate-400">
                        ·
                      </span>
                      <span className="text-slate-500 font-mono">{cust.phone}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="text-right">
                  <div
                    className={`text-xl font-extrabold tabular-nums ${
                      isOverdue ? 'text-red-800' : 'text-slate-900'
                    }`}
                  >
                    {formatINR(cust.balance)}
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-400" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Customer History Bottom Sheet / Modal */}
      {selectedCustomerId && selectedCustomerHistory?.customer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedCustomerHistory.customer.name} history`}
          data-testid="customer-history-sheet"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
        >
          <div className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white border border-stone-300 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">
                  {selectedCustomerHistory.customer.name}
                </h2>
                {selectedCustomerHistory.customer.phone && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mt-0.5">
                    <Phone className="w-3.5 h-3.5" />
                    <span className="font-mono">{selectedCustomerHistory.customer.phone}</span>
                  </div>
                )}
              </div>
              <button
                type="button"
                aria-label="Close history"
                onClick={() => selectCustomer(null)}
                className="min-h-[48px] min-w-[48px] rounded-xl bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto divide-y divide-stone-200">
              {selectedCustomerHistory.entries.map((entry) => {
                const isPayment = entry.type === 'payment';
                const isVoided = entry.voided === 1;
                return (
                  <div
                    key={entry.id}
                    className={`py-3.5 flex items-center justify-between gap-3 ${
                      isVoided ? 'opacity-45 line-through' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center ${
                          isPayment ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {isPayment ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {isPayment ? 'Payment Received' : 'Udhaar Taken'}
                          {isVoided ? ' (Voided)' : ''}
                        </div>
                        <div className="text-xs text-slate-600">
                          {entry.created_at.slice(0, 10)}
                          {entry.due_date ? ` · Due ${entry.due_date}` : ''}
                          {entry.item ? ` · ${entry.item}` : ''}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`text-base font-extrabold tabular-nums ${
                        isPayment ? 'text-emerald-800' : 'text-red-800'
                      }`}
                    >
                      {isPayment ? '-' : '+'}
                      {formatINR(entry.amount)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
