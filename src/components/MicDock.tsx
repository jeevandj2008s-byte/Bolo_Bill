import React from 'react';
import { Loader2, Mic, Square } from 'lucide-react';
import { getPhrases } from '../shared/i18n';
import { useBoloStore } from '../store/useBoloStore';

interface MicDockProps {
  onMicTap: () => void;
}

export const MicDock: React.FC<MicDockProps> = ({ onMicTap }) => {
  const voiceState = useBoloStore((s) => s.voiceState);
  const language = useBoloStore((s) => s.language);
  const waveformBars = useBoloStore((s) => s.waveformBars);
  const phrases = getPhrases(language);

  const isListening = voiceState === 'LISTENING';
  const isThinking =
    voiceState === 'TRANSCRIBING' || voiceState === 'EXTRACTING' || voiceState === 'SAVING';

  const statusText = isListening
    ? phrases.listening
    : isThinking
    ? phrases.thinking
    : phrases.speakPrompt;

  return (
    <div
      data-testid="mic-dock"
      data-voice-state={voiceState}
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center pointer-events-none"
    >
      {/* Waveform visualizer when listening */}
      {isListening && (
        <div
          aria-hidden="true"
          className="mb-2.5 px-4 py-1.5 rounded-2xl bg-white/95 border border-red-200 shadow-sm flex items-end gap-1.5 h-9"
        >
          {waveformBars.map((val, i) => (
            <span
              key={i}
              style={{ transform: `scaleY(${val})` }}
              className="w-1.5 h-6 bg-red-600 rounded-full origin-bottom transition-transform duration-75"
            />
          ))}
        </div>
      )}

      {/* >= 120px high-contrast primary voice button */}
      <button
        type="button"
        onClick={onMicTap}
        aria-label={`${phrases.tapToSpeak} (${voiceState})`}
        data-testid="primary-mic-button"
        className={`pointer-events-auto w-[120px] h-[120px] rounded-full flex flex-col items-center justify-center shadow-xl transition-transform active:scale-95 focus-visible:outline-4 focus-visible:outline-offset-4 ${
          isListening
            ? 'bg-red-700 hover:bg-red-800 text-white ring-8 ring-red-600/25 focus-visible:outline-red-700'
            : isThinking
            ? 'bg-amber-600 text-white ring-8 ring-amber-500/20 focus-visible:outline-amber-600'
            : 'bg-emerald-700 hover:bg-emerald-800 text-white ring-8 ring-emerald-700/15 focus-visible:outline-emerald-700'
        }`}
      >
        {isThinking ? (
          <Loader2 className="w-11 h-11 animate-spin" />
        ) : isListening ? (
          <Square className="w-10 h-10 fill-current" />
        ) : (
          <Mic className="w-12 h-12" />
        )}
        <span className="mt-1.5 text-xs font-extrabold tracking-wide whitespace-nowrap">
          {isListening ? 'STOP' : isThinking ? '...' : phrases.tapToSpeak}
        </span>
      </button>

      <span className="mt-1.5 px-3 py-0.5 rounded-md bg-[#FAF9F6]/90 text-xs font-semibold text-slate-700">
        {statusText}
      </span>
    </div>
  );
};
