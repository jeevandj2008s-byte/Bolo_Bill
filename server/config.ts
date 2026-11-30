import dotenv from 'dotenv';

dotenv.config();

process.env.TZ = process.env.TZ || 'Asia/Kolkata';

const isRealKey = (val?: string) =>
  Boolean(val && val.trim() && !val.startsWith('MY_') && !val.startsWith('YOUR_'));

export const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mockAi:
    process.env.MOCK_AI === '1' ||
    process.env.MOCK_AI === 'true' ||
    (process.env.MOCK_AI !== '0' &&
      !isRealKey(process.env.SARVAM_API_KEY) &&
      !isRealKey(process.env.GROQ_API_KEY)),
  hasExplicitRealProviders:
    process.env.MOCK_AI === '0' &&
    (isRealKey(process.env.SARVAM_API_KEY) ||
      isRealKey(process.env.GROQ_API_KEY) ||
      isRealKey(process.env.GEMINI_API_KEY)),
  sttProvider: (process.env.STT_PROVIDER || 'mock').toLowerCase(),
  llmProvider: (process.env.LLM_PROVIDER || 'mock').toLowerCase(),
  ttsProvider: (process.env.TTS_PROVIDER || 'mock').toLowerCase(),
  sarvamApiKey: isRealKey(process.env.SARVAM_API_KEY) ? process.env.SARVAM_API_KEY! : '',
  groqApiKey: isRealKey(process.env.GROQ_API_KEY)
    ? process.env.GROQ_API_KEY!
    : isRealKey(process.env.OPENAI_API_KEY)
    ? process.env.OPENAI_API_KEY!
    : '',
  openaiApiKey: isRealKey(process.env.OPENAI_API_KEY) ? process.env.OPENAI_API_KEY! : '',
  geminiApiKey: isRealKey(process.env.GEMINI_API_KEY) ? process.env.GEMINI_API_KEY! : '',
  sarvamSttUrl: 'https://api.sarvam.ai/speech-to-text',
  sarvamSttModel: 'saarika:v2',
  sarvamLlmUrl: 'https://api.sarvam.ai/v1/chat/completions',
  sarvamLlmModel: 'sarvam-m',
  sarvamTtsUrl: 'https://api.sarvam.ai/text-to-speech',
  sarvamTtsModel: 'bulbul:v2',
  groqSttUrl: 'https://api.groq.com/openai/v1/audio/transcriptions',
  groqSttModel: process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo',
  groqLlmUrl: 'https://api.groq.com/openai/v1/chat/completions',
  groqLlmModel: process.env.GROQ_LLM_MODEL || 'llama-3.3-70b-versatile',
  geminiLlmModel: 'gemini-4-hydrogen',
  geminiSttModel: 'gemini-3.5-transcribe',
  providerTimeoutMs: 4000,
  dbPath: process.env.DB_PATH || (process.env.VERCEL ? '/tmp/bolobill.db' : './bolobill.db'),
  saveAudioSamples: process.env.SAVE_AUDIO_SAMPLES === '1',
  allowedOrigins: (
    process.env.ALLOWED_ORIGINS ||
    'http://localhost:3000,http://127.0.0.1:3000,https://bolobill-silk.vercel.app'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
};
