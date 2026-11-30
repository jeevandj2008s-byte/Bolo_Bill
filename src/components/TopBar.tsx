import React, { useState } from 'react';
import { Download, Mic, Wifi, WifiOff } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getPhrases } from '../shared/i18n';
import type { LangCode } from '../shared/types';
import { useBoloStore, type AppTab } from '../store/useBoloStore';

const LANGUAGES: Array<{ code: LangCode; short: string; label: string }> = [
  { code: 'hi', short: 'हिन्दी', label: 'Hindi / Hinglish' },
  { code: 'kn', short: 'ಕನ್ನಡ', label: 'Kannada' },
  { code: 'mr', short: 'मराठी', label: 'Marathi' },
  { code: 'ta', short: 'தமிழ்', label: 'Tamil' },
  { code: 'en', short: 'EN', label: 'English' },
];

export const TopBar: React.FC<{ onQuickMic: () => void }> = ({ onQuickMic }) => {
  const activeTab = useBoloStore((s) => s.activeTab);
  const setTab = useBoloStore((s) => s.setTab);
  const language = useBoloStore((s) => s.language);
  const setLanguage = useBoloStore((s) => s.setLanguage);
  const isOnline = useBoloStore((s) => s.isOnline);
  const simulatedOffline = useBoloStore((s) => s.simulatedOffline);
  const toggleSimulatedOffline = useBoloStore((s) => s.toggleSimulatedOffline);
  const offlineQueueCount = useBoloStore((s) => s.offlineQueueCount);
  const phrases = getPhrases(language);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSModal, setShowIOSModal] = useState(false);

  const effectiveOnline = isOnline && !simulatedOffline;

  const navItems: Array<{ id: AppTab; label: string }> = [
    { id: 'home', label: phrases.homeTab },
    { id: 'ledger', label: phrases.ledgerTab },
    { id: 'test', label: phrases.testTab },
  ];

  const cycleLanguage = () => {
    const idx = LANGUAGES.findIndex((l) => l.code === language);
    const next = LANGUAGES[(idx + 1) % LANGUAGES.length];
    setLanguage(next.code);
  };

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 h-14 bg-[#FAF9F6]/95 backdrop-blur-md border-b border-stone-200">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            setTab('home');
          }}
          className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          Bolo-Bill
        </a>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav aria-label="Main navigation" className="flex items-center gap-3 sm:gap-6 text-xs sm:text-sm font-semibold">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[44px] px-0.5 sm:px-1 flex items-center transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === item.id
                  ? 'border-emerald-700 text-emerald-800'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Primary action / language & offline controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleSimulatedOffline}
            aria-label={effectiveOnline ? phrases.onlineBadge : phrases.offlineBadge}
            title="Toggle online/offline mode for testing"
            className={`min-h-[40px] sm:min-h-[44px] px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 border ${
              effectiveOnline
                ? 'bg-stone-100 text-slate-700 border-stone-200 hover:bg-stone-200'
                : 'bg-amber-100 text-amber-950 border-amber-400'
            }`}
          >
            {effectiveOnline ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-800 shrink-0" />
            )}
            <span>
              {effectiveOnline ? phrases.onlineBadge : phrases.offlineBadge}
              {offlineQueueCount > 0 ? ` (${offlineQueueCount})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={cycleLanguage}
            aria-label={`Change language (${phrases.langLabel})`}
            className="min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-bold bg-white text-slate-900 border border-stone-300 hover:bg-stone-100 transition-colors whitespace-nowrap shrink-0"
          >
            {LANGUAGES.find((l) => l.code === language)?.short || 'हिन्दी'}
          </button>

          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              className="hidden sm:flex min-h-[44px] items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install</span>
            </button>
          )}

          {!isInstalled && !isInstallable && isIOS && (
            <button
              type="button"
              onClick={() => setShowIOSModal(true)}
              className="hidden sm:flex min-h-[44px] items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>iOS App</span>
            </button>
          )}

          <button
            type="button"
            onClick={onQuickMic}
            aria-label={phrases.tapToSpeak}
            className="hidden md:flex min-h-[44px] items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-700 text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{phrases.tapToSpeak}</span>
          </button>
        </div>
      </header>

      {showIOSModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-stone-200">
            <h3 className="text-lg font-bold text-slate-900">Install Bolo-Bill on iPhone</h3>
            <p className="mt-2 text-sm text-slate-600">
              1. Tap the <strong>Share</strong> button in Safari.
              <br />
              2. Tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSModal(false)}
              className="mt-4 w-full min-h-[48px] rounded-xl bg-slate-900 text-sm font-bold text-white"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};
