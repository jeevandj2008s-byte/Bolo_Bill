import { GoogleGenAI, Type } from '@google/genai';
import { config } from './config';
import { getBcp47ForLang, mapBcp47ToLang } from '../src/shared/i18n';
import { detectLanguageHeuristic, extractRuleBased } from '../src/shared/offlineParser';
import type { Customer, ExtractedPayload, IntentType, LangCode } from '../src/shared/types';

export interface SpeechResult {
  text: string;
  language: LangCode;
  confidence: number;
}

export interface SpeechProvider {
  transcribe(
    audioBuffer: Buffer,
    mimeType: string,
    langHint?: LangCode,
    meta?: { rms?: number; noiseFloor?: number; overrideTranscript?: string }
  ): Promise<SpeechResult>;
}

export interface Extractor {
  extract(
    transcript: string,
    language: LangCode,
    todayISO: string,
    weekdayISO: string,
    knownCustomers: Customer[]
  ): Promise<ExtractedPayload>;
}

export interface TTSProvider {
  synthesize(text: string, language: LangCode): Promise<string | null>;
}

/**
 * Computes confidence heuristic from audio RMS vs noise floor, transcript length, and language ID score
 * when an STT provider does not return token logprobs.
 */
export function deriveSpeechConfidence(
  transcript: string,
  rms?: number,
  noiseFloor?: number
): number {
  const words = transcript.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0.15;
  let score = words.length >= 2 ? 0.78 : 0.58;
  if (words.length >= 4) score += 0.1;

  if (typeof rms === 'number') {
    const floor = typeof noiseFloor === 'number' && noiseFloor > 0 ? noiseFloor : 0.015;
    const snr = rms / floor;
    if (rms < 0.01 || snr < 1.2) {
      score = Math.min(score, 0.42);
    } else if (snr >= 2.2) {
      score = Math.min(0.96, score + 0.08);
    }
  }
  return Number(Math.max(0.1, Math.min(0.99, score)).toFixed(2));
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = config.providerTimeoutMs): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export class SarvamSpeechProvider implements SpeechProvider {
  async transcribe(
    audioBuffer: Buffer,
    mimeType: string,
    langHint?: LangCode,
    meta?: { rms?: number; noiseFloor?: number; overrideTranscript?: string }
  ): Promise<SpeechResult> {
    if (meta?.overrideTranscript) {
      const lang = detectLanguageHeuristic(meta.overrideTranscript, langHint);
      return {
        text: meta.overrideTranscript,
        language: lang,
        confidence: deriveSpeechConfidence(meta.overrideTranscript, meta.rms, meta.noiseFloor),
      };
    }
    const form = new FormData();
    const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType || 'audio/wav' });
    form.append('file', blob, 'utterance.wav');
    form.append('model', config.sarvamSttModel);
    form.append('language_code', langHint ? getBcp47ForLang(langHint) : 'unknown');

    const res = await fetchWithTimeout(config.sarvamSttUrl, {
      method: 'POST',
      headers: { 'api-subscription-key': config.sarvamApiKey },
      body: form,
    });
    if (!res.ok) throw new Error(`Sarvam STT failed: ${res.status}`);
    const data = (await res.json()) as { transcript?: string; language_code?: string; confidence?: number };
    const text = (data.transcript || '').trim();
    const language = data.language_code ? mapBcp47ToLang(data.language_code) : detectLanguageHeuristic(text, langHint);
    const confidence =
      typeof data.confidence === 'number'
        ? data.confidence
        : deriveSpeechConfidence(text, meta?.rms, meta?.noiseFloor);
    return { text, language, confidence };
  }
}

export class GroqWhisperSpeechProvider implements SpeechProvider {
  async transcribe(
    audioBuffer: Buffer,
    mimeType: string,
    langHint?: LangCode,
    meta?: { rms?: number; noiseFloor?: number; overrideTranscript?: string }
  ): Promise<SpeechResult> {
    if (meta?.overrideTranscript) {
      const lang = detectLanguageHeuristic(meta.overrideTranscript, langHint);
      return {
        text: meta.overrideTranscript,
        language: lang,
        confidence: deriveSpeechConfidence(meta.overrideTranscript, meta.rms, meta.noiseFloor),
      };
    }
    const form = new FormData();
    const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType || 'audio/wav' });
    form.append('file', blob, 'utterance.wav');
    form.append('model', config.groqSttModel);
    if (langHint) form.append('language', langHint);

    const res = await fetchWithTimeout(config.groqSttUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.groqApiKey}` },
      body: form,
    });
    if (!res.ok) throw new Error(`Groq Whisper STT failed: ${res.status}`);
    const data = (await res.json()) as { text?: string; language?: string };
    const text = (data.text || '').trim();
    const language = detectLanguageHeuristic(text, langHint);
    return {
      text,
      language,
      confidence: deriveSpeechConfidence(text, meta?.rms, meta?.noiseFloor),
    };
  }
}

export class GeminiSpeechProvider implements SpeechProvider {
  private ai = new GoogleGenAI({
    apiKey: config.geminiApiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  async transcribe(
    audioBuffer: Buffer,
    mimeType: string,
    langHint?: LangCode,
    meta?: { rms?: number; noiseFloor?: number; overrideTranscript?: string }
  ): Promise<SpeechResult> {
    if (meta?.overrideTranscript) {
      const lang = detectLanguageHeuristic(meta.overrideTranscript, langHint);
      return {
        text: meta.overrideTranscript,
        language: lang,
        confidence: deriveSpeechConfidence(meta.overrideTranscript, meta.rms, meta.noiseFloor),
      };
    }
    const res = await this.ai.models.generateContent({
      model: config.geminiSttModel,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType || 'audio/wav',
              data: audioBuffer.toString('base64'),
            },
          },
          {
            text: `Transcribe this Indian kirana shopkeeper speech verbatim. Languages may mix Kannada, Hindi, Marathi, Tamil, and English. Hint: ${langHint || 'auto'}. Output ONLY the transcript text.`,
          },
        ],
      },
    });
    const text = (res.text || '').trim();
    const language = detectLanguageHeuristic(text, langHint);
    return {
      text,
      language,
      confidence: deriveSpeechConfidence(text, meta?.rms, meta?.noiseFloor),
    };
  }
}

export class MockSpeechProvider implements SpeechProvider {
  async transcribe(
    audioBuffer: Buffer,
    _mimeType: string,
    langHint?: LangCode,
    meta?: { rms?: number; noiseFloor?: number; overrideTranscript?: string }
  ): Promise<SpeechResult> {
    const text = (meta?.overrideTranscript || '').trim();
    if (!text) {
      // No speech transcript in mock audio buffer
      const isTinyOrSilent = audioBuffer.byteLength < 1000 || (meta?.rms ?? 0) < 0.015;
      return {
        text: isTinyOrSilent ? '' : 'Suresh ne do sau udhaar liya, Saturday tak dega',
        language: isTinyOrSilent ? langHint || 'hi' : 'hi',
        confidence: isTinyOrSilent ? 0.25 : 0.88,
      };
    }
    const language = detectLanguageHeuristic(text, langHint);
    const confidence = deriveSpeechConfidence(text, meta?.rms ?? 0.09, meta?.noiseFloor ?? 0.02);
    return { text, language, confidence };
  }
}

export const FEW_SHOT_PROMPT = `You are a strict structured JSON extractor for an Indian kirana shop voice udhaar ledger called Bolo-Bill.
Extract ONLY valid JSON matching the schema. Do NOT invent names or dates. Return names as heard. Convert number words across Hindi/Hinglish/Kannada/Marathi/Tamil/English into integer rupees.

Examples:
1. "Suresh ne do sau udhaar liya, Saturday tak dega" -> {"intent":"add_entry","customer_name":"Suresh","amount":200,"type":"udhaar","due_date":"<next_saturday>","item":null,"corrected_field":null,"missing":[],"language":"hi","confidence":0.95}
2. "Lakshmi ge aivattu rupaye baaki bardu, kal kodthaare" -> {"intent":"add_entry","customer_name":"Lakshmi","amount":50,"type":"udhaar","due_date":"<tomorrow>","item":null,"corrected_field":null,"missing":[],"language":"kn","confidence":0.94}
3. "Anil ne paanch sau de diye" -> {"intent":"record_payment","customer_name":"Anil","amount":500,"type":"payment","due_date":null,"item":null,"corrected_field":null,"missing":[],"language":"mr","confidence":0.96}
4. "Priya ku nooru rupaya kadan, Friday-ku tharuvaanga" -> {"intent":"add_entry","customer_name":"Priya","amount":100,"type":"udhaar","due_date":"<next_friday>","item":null,"corrected_field":null,"missing":[],"language":"ta","confidence":0.94}
5. "Sureshbhai ka kitna baaki?" -> {"intent":"query_customer","customer_name":"Sureshbhai","amount":null,"type":null,"due_date":null,"item":null,"corrected_field":null,"missing":[],"language":"hi","confidence":0.95}
6. "Aaj kitna baaki hai?" -> {"intent":"query_total","customer_name":null,"amount":null,"type":null,"due_date":null,"item":null,"corrected_field":null,"missing":[],"language":"hi","confidence":0.95}
7. "Overdue logon ko yaad dilao" -> {"intent":"remind_overdue","customer_name":null,"amount":null,"type":null,"due_date":null,"item":null,"corrected_field":null,"missing":[],"language":"hi","confidence":0.95}
8. "Last wala galat tha, 300 tha" -> {"intent":"fix_last","customer_name":null,"amount":300,"type":null,"due_date":null,"item":null,"corrected_field":"amount","missing":[],"language":"hi","confidence":0.93}
9. "Ramesh ne dhedh sau ka chawal udhaar liya" -> {"intent":"add_entry","customer_name":"Ramesh","amount":150,"type":"udhaar","due_date":null,"item":"chawal","corrected_field":null,"missing":[],"language":"hi","confidence":0.92}
10. "Lakshmi ge ainuru rupayi udri, parso kodthaare" -> {"intent":"add_entry","customer_name":"Lakshmi","amount":500,"type":"udhaar","due_date":"<day_after_tomorrow>","item":null,"corrected_field":null,"missing":[],"language":"kn","confidence":0.92}
11. "Anil ne dhai sau jama kele" -> {"intent":"record_payment","customer_name":"Anil","amount":250,"type":"payment","due_date":null,"item":null,"corrected_field":null,"missing":[],"language":"mr","confidence":0.92}
12. "Priya ku aimbadhu rubai paid" -> {"intent":"record_payment","customer_name":"Priya","amount":50,"type":"payment","due_date":null,"item":null,"corrected_field":null,"missing":[],"language":"ta","confidence":0.93}
13. "Suresh ne udhaar liya" -> {"intent":"add_entry","customer_name":"Suresh","amount":null,"type":"udhaar","due_date":null,"item":null,"corrected_field":null,"missing":["amount"],"language":"hi","confidence":0.85}
14. "Haan sahi hai" -> {"intent":"confirm_yes","customer_name":null,"amount":null,"type":"null","due_date":null,"item":null,"corrected_field":null,"missing":[],"language":"hi","confidence":0.98}`;

const VALID_INTENTS = new Set<IntentType>([
  'add_entry',
  'record_payment',
  'query_total',
  'query_customer',
  'remind_overdue',
  'fix_last',
  'confirm_yes',
  'confirm_no',
  'cancel',
  'unknown',
]);

export function validateExtractedPayload(raw: unknown, fallbackLang: LangCode): ExtractedPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const intent = typeof obj.intent === 'string' && VALID_INTENTS.has(obj.intent as IntentType)
    ? (obj.intent as IntentType)
    : null;
  if (!intent) return null;

  const lang = typeof obj.language === 'string' && ['kn', 'hi', 'mr', 'ta', 'en'].includes(obj.language)
    ? (obj.language as LangCode)
    : fallbackLang;

  const amount =
    obj.amount === null || obj.amount === undefined
      ? null
      : typeof obj.amount === 'number' && Number.isFinite(obj.amount)
      ? Math.round(obj.amount)
      : null;

  const entryType =
    obj.type === 'udhaar' || obj.type === 'payment' ? obj.type : null;

  const dueDate =
    typeof obj.due_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.due_date) ? obj.due_date : null;

  const missing = Array.isArray(obj.missing)
    ? obj.missing.filter((m): m is 'customer_name' | 'amount' => m === 'customer_name' || m === 'amount')
    : [];

  return {
    intent,
    customer_name: typeof obj.customer_name === 'string' && obj.customer_name.trim() ? obj.customer_name.trim() : null,
    amount,
    type: entryType,
    due_date: dueDate,
    item: typeof obj.item === 'string' && obj.item.trim() ? obj.item.trim() : null,
    corrected_field:
      obj.corrected_field === 'amount' || obj.corrected_field === 'name' || obj.corrected_field === 'date'
        ? obj.corrected_field
        : null,
    missing,
    language: lang,
    confidence: typeof obj.confidence === 'number' ? Math.max(0, Math.min(1, obj.confidence)) : 0.85,
  };
}

export class GeminiExtractor implements Extractor {
  private ai = new GoogleGenAI({
    apiKey: config.geminiApiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  async extract(
    transcript: string,
    language: LangCode,
    todayISO: string,
    weekdayISO: string,
    knownCustomers: Customer[]
  ): Promise<ExtractedPayload> {
    const names = knownCustomers.map((c) => `${c.name} (aliases: ${c.aliases.join(', ')})`).join('; ');
    const prompt = `${FEW_SHOT_PROMPT}

Today IST: ${todayISO} (${weekdayISO})
Detected Language: ${language}
Known Customers: ${names}
Transcript: "${transcript}"`;

    const res = await this.ai.models.generateContent({
      model: config.geminiLlmModel,
      contents: prompt,
      config: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent: { type: Type.STRING },
            customer_name: { type: Type.STRING, nullable: true },
            amount: { type: Type.INTEGER, nullable: true },
            type: { type: Type.STRING, nullable: true },
            due_date: { type: Type.STRING, nullable: true },
            item: { type: Type.STRING, nullable: true },
            corrected_field: { type: Type.STRING, nullable: true },
            missing: { type: Type.ARRAY, items: { type: Type.STRING } },
            language: { type: Type.STRING },
            confidence: { type: Type.NUMBER },
          },
          required: ['intent', 'missing', 'language', 'confidence'],
        },
      },
    });
    const parsed = JSON.parse((res.text || '{}').trim());
    const validated = validateExtractedPayload(parsed, language);
    if (!validated) throw new Error('Gemini extractor schema validation failed');
    return validated;
  }
}

export class OpenAICompatibleExtractor implements Extractor {
  constructor(private url: string, private apiKey: string, private model: string, private isSarvam = false) {}

  async extract(
    transcript: string,
    language: LangCode,
    todayISO: string,
    weekdayISO: string,
    knownCustomers: Customer[]
  ): Promise<ExtractedPayload> {
    const names = knownCustomers.map((c) => `${c.name} (${c.aliases.join(', ')})`).join('; ');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(this.isSarvam
        ? { 'api-subscription-key': this.apiKey }
        : { Authorization: `Bearer ${this.apiKey}` }),
    };

    const res = await fetchWithTimeout(this.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: this.model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: FEW_SHOT_PROMPT },
          {
            role: 'user',
            content: `Today IST: ${todayISO} (${weekdayISO})\nLanguage: ${language}\nKnown Customers: ${names}\nTranscript: "${transcript}"`,
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`LLM extraction failed: ${res.status}`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content || '{}';
    const validated = validateExtractedPayload(JSON.parse(content), language);
    if (!validated) throw new Error('Extractor schema validation failed');
    return validated;
  }
}

export class MockRuleExtractor implements Extractor {
  async extract(
    transcript: string,
    language: LangCode,
    todayISO: string,
    _weekdayISO: string,
    _knownCustomers: Customer[]
  ): Promise<ExtractedPayload> {
    return extractRuleBased(transcript, language, todayISO);
  }
}

export class SarvamTTSProvider implements TTSProvider {
  async synthesize(text: string, language: LangCode): Promise<string | null> {
    if (!config.sarvamApiKey || config.ttsProvider !== 'sarvam') return null;
    try {
      const res = await fetchWithTimeout(config.sarvamTtsUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': config.sarvamApiKey,
        },
        body: JSON.stringify({
          inputs: [text],
          target_language_code: getBcp47ForLang(language),
          speaker: 'anushka',
          model: config.sarvamTtsModel,
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { audios?: string[] };
      if (data.audios && data.audios[0]) {
        return `data:audio/wav;base64,${data.audios[0]}`;
      }
      return null;
    } catch {
      return null;
    }
  }
}

export function getSpeechProviders(): { primary: SpeechProvider; secondary: SpeechProvider } {
  const mock = new MockSpeechProvider();
  if (config.mockAi || config.sttProvider === 'mock') return { primary: mock, secondary: mock };
  if (config.sttProvider === 'sarvam' && config.sarvamApiKey) {
    return {
      primary: new SarvamSpeechProvider(),
      secondary: config.groqApiKey
        ? new GroqWhisperSpeechProvider()
        : config.geminiApiKey
        ? new GeminiSpeechProvider()
        : mock,
    };
  }
  if ((config.sttProvider === 'groq' || config.sttProvider === 'openai') && config.groqApiKey) {
    return {
      primary: new GroqWhisperSpeechProvider(),
      secondary: config.geminiApiKey ? new GeminiSpeechProvider() : mock,
    };
  }
  if (config.sttProvider === 'gemini' && config.geminiApiKey) {
    return { primary: new GeminiSpeechProvider(), secondary: mock };
  }
  return { primary: mock, secondary: mock };
}

export function getExtractors(): { primary: Extractor; secondary: Extractor } {
  const mock = new MockRuleExtractor();
  if (config.mockAi || config.llmProvider === 'mock') return { primary: mock, secondary: mock };
  if (config.llmProvider === 'sarvam' && config.sarvamApiKey) {
    return {
      primary: new OpenAICompatibleExtractor(config.sarvamLlmUrl, config.sarvamApiKey, config.sarvamLlmModel, true),
      secondary: config.groqApiKey
        ? new OpenAICompatibleExtractor(config.groqLlmUrl, config.groqApiKey, config.groqLlmModel, false)
        : config.geminiApiKey
        ? new GeminiExtractor()
        : mock,
    };
  }
  if ((config.llmProvider === 'groq' || config.llmProvider === 'openai') && config.groqApiKey) {
    return {
      primary: new OpenAICompatibleExtractor(config.groqLlmUrl, config.groqApiKey, config.groqLlmModel, false),
      secondary: config.geminiApiKey ? new GeminiExtractor() : mock,
    };
  }
  if (config.llmProvider === 'gemini' && config.geminiApiKey) {
    return { primary: new GeminiExtractor(), secondary: mock };
  }
  return { primary: mock, secondary: mock };
}
