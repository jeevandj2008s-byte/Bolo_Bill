import { getBcp47ForLang } from '../shared/i18n';
import type { LangCode } from '../shared/types';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function playSuccessChime(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([45, 30, 70]);
    }
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5 pleasant confirmation chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.2);
    });
  } catch {
    // Audio playback is best-effort
  }
}

export function speakReply(
  text: string,
  lang: LangCode,
  audioUrl?: string | null,
  onEnd?: () => void
): void {
  if (!text) {
    onEnd?.();
    return;
  }

  if (audioUrl && typeof Audio !== 'undefined') {
    const audio = new Audio(audioUrl);
    audio.onended = () => onEnd?.();
    audio.onerror = () => speakWithWebSpeech(text, lang, onEnd);
    audio.play().catch(() => speakWithWebSpeech(text, lang, onEnd));
    return;
  }

  speakWithWebSpeech(text, lang, onEnd);
}

function speakWithWebSpeech(text: string, lang: LangCode, onEnd?: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = getBcp47ForLang(lang);
    utter.rate = 1.02;
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        onEnd?.();
      }
    };
    utter.onend = finish;
    utter.onerror = finish;
    // Safety fallback timer in case headless browser never fires speechSynthesis.onend
    setTimeout(finish, Math.min(4500, Math.max(1200, text.length * 65)));
    window.speechSynthesis.speak(utter);
  } catch {
    onEnd?.();
  }
}

export function encodeMonoWav16k(samples: Float32Array, sampleRate: number): Blob {
  // Downsample to 16 kHz mono PCM16 WAV
  const targetRate = 16000;
  const ratio = sampleRate / targetRate;
  const outLength = Math.max(1, Math.floor(samples.length / ratio));
  const buffer = new ArrayBuffer(44 + outLength * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + outLength * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, outLength * 2, true);

  let offset = 44;
  for (let i = 0; i < outLength; i++) {
    const srcIdx = Math.min(samples.length - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, samples[srcIdx]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}
