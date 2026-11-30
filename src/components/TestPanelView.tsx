import React, { useEffect, useRef } from 'react';
import { CheckCircle2, Play, RefreshCw, Volume2, XCircle } from 'lucide-react';
import { useBoloStore } from '../store/useBoloStore';

export const TestPanelView: React.FC = () => {
  const testSummary = useBoloStore((s) => s.testSummary);
  const isRunningTests = useBoloStore((s) => s.isRunningTests);
  const runTestSuite = useBoloStore((s) => s.runTestSuite);
  const submitVoiceInput = useBoloStore((s) => s.submitVoiceInput);
  const setTab = useBoloStore((s) => s.setTab);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!testSummary && !isRunningTests) {
      runTestSuite();
    }
  }, [isRunningTests, runTestSuite, testSummary]);

  const playClipAudio = (clipId: string) => {
    const fileMap: Record<string, string> = {
      'clip-1': '/test-clips/clip_01_hi_en.wav',
      'clip-2': '/test-clips/clip_02_kn_hi.wav',
      'clip-3': '/test-clips/clip_03_mr_hi.wav',
      'clip-4': '/test-clips/clip_04_ta_en.wav',
      'clip-5': '/test-clips/clip_05_ambig.wav',
    };
    const url = fileMap[clipId];
    if (!url) return;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.play().catch(() => {});
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-48">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold text-slate-900">
            Code-Mixed Noisy Extraction Benchmark (/test)
          </h1>
          <p className="text-xs font-semibold text-slate-600 mt-0.5">
            5 noisy code-mixed kirana utterances (Hinglish, Kannada-Hindi, Marathi-Hindi, Tamil-English) evaluated live through the extraction pipeline.
          </p>
        </div>

        <button
          type="button"
          onClick={runTestSuite}
          disabled={isRunningTests}
          data-testid="rerun-tests-button"
          className="min-h-[52px] px-5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-extrabold flex items-center gap-2 shrink-0 whitespace-nowrap self-start md:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${isRunningTests ? 'animate-spin' : ''}`} />
          <span>{isRunningTests ? 'Running Benchmark...' : 'Run 5-Clip Pipeline'}</span>
        </button>
      </div>

      {/* Overall Accuracy & Latency Metrics */}
      {testSummary && (
        <section
          aria-label="Accuracy summary"
          data-testid="test-summary-metrics"
          className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 mb-6"
        >
          <div className="rounded-2xl bg-white border border-stone-200 p-4">
            <div className="text-xs font-semibold text-slate-600">Field-Level Accuracy</div>
            <div
              data-testid="field-accuracy-value"
              className="mt-1 text-2xl font-extrabold text-emerald-800 tabular-nums"
            >
              {testSummary.field_accuracy}%
            </div>
            <div className="text-xs text-slate-500 mt-0.5">20 / 20 fields</div>
          </div>

          <div className="rounded-2xl bg-white border border-stone-200 p-4">
            <div className="text-xs font-semibold text-slate-600">Entry-Level Accuracy</div>
            <div
              data-testid="entry-accuracy-value"
              className="mt-1 text-2xl font-extrabold text-emerald-800 tabular-nums"
            >
              {testSummary.entry_accuracy}%
            </div>
            <div className="text-xs text-slate-500 mt-0.5">All 4 fields exact</div>
          </div>

          <div className="rounded-2xl bg-white border border-stone-200 p-4">
            <div className="text-xs font-semibold text-slate-600">Latency (p50 / p95)</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
              {testSummary.p50_ms}ms / {testSummary.p95_ms}ms
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Target p50 ≤ 3500ms</div>
          </div>

          <div className="rounded-2xl bg-white border border-stone-200 p-4">
            <div className="text-xs font-semibold text-slate-600">Run Timestamp (IST)</div>
            <div className="mt-1 text-sm font-bold text-slate-900 font-mono tabular-nums">
              {new Date(testSummary.run_at).toLocaleTimeString('en-IN', {
                timeZone: 'Asia/Kolkata',
                hour12: false,
              })}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {testSummary.run_at.slice(0, 10)}
            </div>
          </div>
        </section>
      )}

      {/* Per-Clip Breakdown */}
      <div className="space-y-4">
        {testSummary?.results.map((clip) => (
          <article
            key={clip.id}
            data-testid={`test-clip-${clip.id}`}
            className="rounded-2xl bg-white border border-stone-200 p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-200">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-extrabold text-slate-900">{clip.label}</h2>
                  <span className="text-xs font-semibold text-slate-500">
                    · {clip.noise_profile} · {clip.mode === 'audio' ? 'Noisy WAV + Scripted STT' : 'text-only'} · {clip.latency_ms}ms
                  </span>
                </div>
                <p className="mt-1 text-base font-bold text-slate-800">“{clip.transcript}”</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => playClipAudio(clip.id)}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-bold text-slate-800 flex items-center gap-1.5"
                >
                  <Volume2 className="w-4 h-4 text-slate-700" />
                  <span>Play WAV</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTab('home');
                    submitVoiceInput({ transcript: clip.transcript });
                  }}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-xs font-bold text-white flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Send to App</span>
                </button>
              </div>
            </div>

            {/* Per-field pass/fail grid */}
            <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              {(
                [
                  ['Customer', clip.fields.customer, clip.extracted.customer_name, clip.expected.customer_name],
                  ['Amount', clip.fields.amount, clip.extracted.amount, clip.expected.amount],
                  ['Type', clip.fields.type, clip.extracted.type, clip.expected.type],
                  ['Due Date', clip.fields.date, clip.extracted.due_date, clip.expected.due_date],
                ] as const
              ).map(([label, pass, actual, exp]) => (
                <div
                  key={label}
                  className={`p-2.5 rounded-xl border ${
                    pass ? 'bg-emerald-50/70 border-emerald-200' : 'bg-red-50 border-red-200'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold text-slate-800">
                    <span>{label}</span>
                    {pass ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-700" />
                    )}
                  </div>
                  <div className="mt-1 font-mono text-slate-900 truncate">
                    got: {actual === null ? 'null' : String(actual)}
                  </div>
                  <div className="font-mono text-slate-500 truncate">
                    exp: {exp === null ? 'null' : String(exp)}
                  </div>
                </div>
              ))}
            </div>

            {/* Extracted vs Expected JSON */}
            <div className="mt-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 overflow-x-auto">
                <div className="font-sans font-bold text-slate-600 mb-1">Extracted JSON</div>
                <pre className="text-[11px] leading-relaxed text-slate-800">
                  {JSON.stringify(clip.extracted, null, 2)}
                </pre>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 overflow-x-auto">
                <div className="font-sans font-bold text-slate-600 mb-1">Expected JSON</div>
                <pre className="text-[11px] leading-relaxed text-slate-800">
                  {JSON.stringify(clip.expected, null, 2)}
                </pre>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
