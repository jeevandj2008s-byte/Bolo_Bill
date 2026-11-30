import { useCallback, useEffect, useRef } from 'react';
import { getBcp47ForLang } from '../shared/i18n';
import { useBoloStore } from '../store/useBoloStore';
import { encodeMonoWav16k } from '../utils/audio';

const SILENCE_INITIAL_TIMEOUT_MS = 6000;
const SILENCE_TAIL_MS = 900;
const MAX_UTTERANCE_MS = 15000;

interface BrowserSpeechRec {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function useVoiceRecorder() {
  const voiceState = useBoloStore((s) => s.voiceState);
  const language = useBoloStore((s) => s.language);
  const dispatchVoice = useBoloStore((s) => s.dispatchVoice);
  const setWaveformBars = useBoloStore((s) => s.setWaveformBars);
  const submitVoiceInput = useBoloStore((s) => s.submitVoiceInput);

  const cleanupRef = useRef<(() => void) | null>(null);
  const isRecordingRef = useRef(false);

  const stopCleanup = useCallback(() => {
    if (cleanupRef.current) {
      cleanupRef.current();
      cleanupRef.current = null;
    }
    isRecordingRef.current = false;
  }, []);

  useEffect(() => stopCleanup, [stopCleanup]);

  const startListening = useCallback(async () => {
    if (isRecordingRef.current) {
      stopCleanup();
      dispatchVoice({ type: 'CANCEL' });
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      dispatchVoice({ type: 'SILENCE_TIMEOUT' });
      return;
    }

    dispatchVoice({ type: 'MIC_TAP' });
    isRecordingRef.current = true;

    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    let recognition: BrowserSpeechRec | null = null;
    let finished = false;
    let finalTranscript = '';
    const chunks: Float32Array[] = [];
    let noiseFloorSum = 0;
    let noiseSamples = 0;
    let speechDetected = false;
    let speechRmsPeak = 0;
    let lastSpeechAt = Date.now();
    const startedAt = Date.now();
    let rafTimer: number | null = null;

    const teardown = () => {
      if (rafTimer !== null) {
        window.clearInterval(rafTimer);
        rafTimer = null;
      }
      try {
        recognition?.stop();
      } catch {
        // ignore
      }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
      setWaveformBars([0.15, 0.25, 0.2, 0.35, 0.2, 0.25, 0.15]);
      isRecordingRef.current = false;
    };

    cleanupRef.current = teardown;

    const finalize = (reason: 'speech' | 'silence') => {
      if (finished) return;
      finished = true;
      teardown();
      cleanupRef.current = null;

      if (reason === 'silence' && !speechDetected && !finalTranscript.trim()) {
        // Spec section 8: after 6s with no speech, stop listening quietly. No error sound, no toast.
        dispatchVoice({ type: 'SILENCE_TIMEOUT' });
        return;
      }

      const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
      const merged = new Float32Array(totalLen);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.length;
      }
      const wavBlob = encodeMonoWav16k(merged, audioCtx?.sampleRate || 16000);
      const avgFloor = noiseSamples > 0 ? noiseFloorSum / noiseSamples : 0.015;
      dispatchVoice({ type: 'SPEECH_CAPTURED' });
      submitVoiceInput({
        audioBlob: wavBlob,
        transcript: finalTranscript.trim() || undefined,
        rms: speechRmsPeak || avgFloor,
        noiseFloor: avgFloor,
        langHint: language,
      });
    };

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
          sampleRate: 16000,
        },
      });

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new AudioCtx({ sampleRate: 16000 });
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      const processor = audioCtx.createScriptProcessor(2048, 1, 1);

      source.connect(analyser);
      analyser.connect(processor);
      processor.connect(audioCtx.destination);

      processor.onaudioprocess = (ev) => {
        if (finished) return;
        const input = ev.inputBuffer.getChannelData(0);
        chunks.push(new Float32Array(input));

        let sumSq = 0;
        for (let i = 0; i < input.length; i++) {
          sumSq += input[i] * input[i];
        }
        const rms = Math.sqrt(sumSq / input.length);
        const elapsed = Date.now() - startedAt;

        if (elapsed < 350) {
          noiseFloorSum += rms;
          noiseSamples += 1;
        }
        const floor = noiseSamples > 0 ? noiseFloorSum / noiseSamples : 0.015;
        const threshold = Math.max(0.025, floor * 2.1);

        if (rms > threshold) {
          speechDetected = true;
          speechRmsPeak = Math.max(speechRmsPeak, rms);
          lastSpeechAt = Date.now();
        }
      };

      // Optional browser SpeechRecognition companion for real-time Hinglish/Indic transcript capture
      const SpeechRecCtor =
        (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRec }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRec }).webkitSpeechRecognition;

      if (SpeechRecCtor) {
        try {
          recognition = new SpeechRecCtor();
          recognition.lang = getBcp47ForLang(language);
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.onresult = (ev) => {
            let text = '';
            for (let i = 0; i < ev.results.length; i++) {
              text += ev.results[i][0].transcript + ' ';
            }
            finalTranscript = text.trim();
            if (finalTranscript) {
              speechDetected = true;
              lastSpeechAt = Date.now();
            }
          };
          recognition.onerror = () => {};
          recognition.start();
        } catch {
          recognition = null;
        }
      }

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      rafTimer = window.setInterval(() => {
        if (finished) return;
        analyser.getByteFrequencyData(freqData);
        const bars = [2, 5, 9, 13, 18, 24, 30].map((idx) =>
          Math.max(0.14, Math.min(1, (freqData[idx] || 0) / 190))
        );
        setWaveformBars(bars);

        const now = Date.now();
        const elapsed = now - startedAt;

        if (!speechDetected && elapsed >= SILENCE_INITIAL_TIMEOUT_MS) {
          finalize('silence');
        } else if (speechDetected && now - lastSpeechAt >= SILENCE_TAIL_MS) {
          finalize('speech');
        } else if (elapsed >= MAX_UTTERANCE_MS) {
          finalize('speech');
        }
      }, 60);
    } catch {
      // Mic permission denied or no mic hardware -> return quietly to IDLE
      teardown();
      cleanupRef.current = null;
      dispatchVoice({ type: 'SILENCE_TIMEOUT' });
    }
  }, [dispatchVoice, language, setWaveformBars, stopCleanup, submitVoiceInput]);

  return {
    voiceState,
    startListening,
    stopListening: stopCleanup,
  };
}
