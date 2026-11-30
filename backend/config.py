"""Central configuration for Bolo-Bill FastAPI backend."""
import os

os.environ.setdefault("TZ", "Asia/Kolkata")

SARVAM_API_KEY = os.getenv("SARVAM_API_KEY", "")
GROQ_API_KEY = os.getenv("GROQ_API_KEY", os.getenv("OPENAI_API_KEY", ""))
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "mock").lower()
STT_PROVIDER = os.getenv("STT_PROVIDER", "mock").lower()
TTS_PROVIDER = os.getenv("TTS_PROVIDER", "mock").lower()
MOCK_AI = os.getenv("MOCK_AI", "1") != "0"

# Provider Endpoints & Models
SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text"
SARVAM_STT_MODEL = "saarika:v2"

SARVAM_LLM_URL = "https://api.sarvam.ai/v1/chat/completions"
SARVAM_LLM_MODEL = "sarvam-m"

SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech"
SARVAM_TTS_MODEL = "bulbul:v2"

GROQ_STT_URL = "https://api.groq.com/openai/v1/audio/transcriptions"
GROQ_STT_MODEL = os.getenv("GROQ_STT_MODEL", "whisper-large-v3-turbo")

GROQ_LLM_URL = "https://api.groq.com/openai/v1/chat/completions"
GROQ_LLM_MODEL = os.getenv("GROQ_LLM_MODEL", "llama-3.3-70b-versatile")

PROVIDER_TIMEOUT_SECONDS = 4.0
DB_PATH = os.getenv("DB_PATH", "./bolobill.db")
SAVE_AUDIO_SAMPLES = os.getenv("SAVE_AUDIO_SAMPLES", "0") == "1"
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:5173").split(",")
    if o.strip()
]
