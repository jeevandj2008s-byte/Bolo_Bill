# Bolo-Bill — Voice-First Udhaar Bookkeeper

**Bolo-Bill** is a mobile-first, sunlight-readable voice udhaar ledger built for Indian kirana shopkeepers who speak code-mixed **Kannada (`kn-IN`), Hindi/Hinglish (`hi-IN`), Marathi (`mr-IN`), Tamil (`ta-IN`), and English (`en-IN`)**.

Voice is the product: no keyboard or text input is ever shown in the main flow. Nothing is ever saved, modified, voided, or sent without a spoken or large-button confirmation.

---

## 1. Three-Command Setup

```bash
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:3000` (and `http://localhost:3000/test` for the 5-clip noisy extraction benchmark).

---

## 2. Environment Variables & Groq / Sarvam Providers

Configure `.env` (all keys remain strictly server-side):

| Variable | Default | Description |
| :--- | :--- | :--- |
| `MOCK_AI` | `1` | `1` runs canned/deterministic STT, LLM, and TTS with zero API keys or network required. Set to `0` to call live providers. |
| `SARVAM_API_KEY` | `""` | Sarvam AI key for **Saarika (`saarika:v2`)** STT, **Sarvam-M (`sarvam-m`)** LLM, and **Bulbul (`bulbul:v2`)** TTS. |
| `GROQ_API_KEY` | `""` | Groq API key for **Groq Whisper (`whisper-large-v3-turbo`)** STT fallback/primary and **Llama 3.3 (`llama-3.3-70b-versatile`)** structured JSON extraction. |
| `STT_PROVIDER` | `mock` | `sarvam` \| `groq` \| `gemini` \| `mock` |
| `LLM_PROVIDER` | `mock` | `sarvam` \| `groq` \| `gemini` \| `mock` |
| `TTS_PROVIDER` | `mock` | `sarvam` \| `browser` \| `mock` (falls back automatically to browser `speechSynthesis`) |
| `TZ` | `Asia/Kolkata` | Enforces IST relative date resolution (`aaj`, `kal`, `parso`, `Saturday tak`, `Friday-ku`, `agle hafte`, `mahine ke end tak`). |
| `SAVE_AUDIO_SAMPLES` | `0` | Audio buffers stay in RAM and are discarded immediately unless set to `1`. |

### Using Groq Instead of OpenAI
Set in `.env`:
```env
MOCK_AI="0"
GROQ_API_KEY="gsk_..."
STT_PROVIDER="groq"
LLM_PROVIDER="groq"
```
When `STT_PROVIDER="sarvam"` and `GROQ_API_KEY` is provided, Groq's `whisper-large-v3-turbo` and `llama-3.3-70b-versatile` automatically act as the 4-second timeout failover secondary providers.

---

## 3. Architecture Diagram (ASCII)

```text
+-------------------------------------------------------------------------+
|                   FRONTEND PWA (React + Vite + Zustand)                 |
|                                                                         |
|  [ >=120px MicDock ] ---> WebAudio 16kHz Mono + Adaptive VAD (900ms)    |
|         |                 (6s quiet silence timeout / 15s max cap)      |
|         v                                                               |
|  [ Voice State Machine ]                                                |
|  IDLE -> LISTENING -> TRANSCRIBING -> EXTRACTING -> (CLARIFY|READBACK)  |
|       -> AWAIT_CONFIRM -> SAVING -> IDLE                                |
|         |                                                               |
|         +---> Offline? ---> [ IndexedDB Queue (`idb`) + Degraded Rule ] |
|                             (Auto-syncs idempotently on `client_id`)    |
+------------------------------------+------------------------------------+
                                     |
                           POST /api/voice (multipart)
                           POST /api/entries/confirm
                           POST /api/sync
                                     v
+-------------------------------------------------------------------------+
|                  BACKEND API (Node/TS Server & FastAPI)                 |
|                                                                         |
|  1. SpeechProvider.transcribe(audio)                                    |
|     Primary: Sarvam Saarika (kn/hi/mr/ta/en)                            |
|     Fallback (4s timeout): Groq Whisper (whisper-large-v3-turbo)        |
|     Confidence gate: < 0.6 or < 2 words -> "Thoda aur paas se bolo"     |
|                                                                         |
|  2. Extractor.extract(transcript, lang, today_ist, customers)           |
|     Primary: Sarvam-M / Groq Llama-3.3-70b (Temp 0 + 14 few-shots)      |
|     Strict Schema Validation -> Retry once -> "Dobara bolo"             |
|                                                                         |
|  3. Fuzzy + Phonetic Name Matcher & Money Safety                        |
|     Jaro-Winkler + Indian Double Metaphone                              |
|     - Top >= 0.92 & > 0.05 lead -> Auto-resolve                         |
|     - Top 2 within 0.05 -> "Suresh Patil ya Sureshbhai Shah?"           |
|     - Amount > ₹10,000 -> Words read-back ("Das hazaar paanch sau...")  |
|     - Pending Store (60s TTL) -> Confirmed=1 only after spoken "Haan"   |
+------------------------------------+------------------------------------+
                                     |
                                     v
+-------------------------------------------------------------------------+
|                       SQLite (`customers`, `entries`)                   |
|  Balance = sum(udhaar) - sum(payment) WHERE confirmed=1 AND voided=0    |
|  Overdue = FIFO oldest-first payment allocation against due_date < IST  |
+-------------------------------------------------------------------------+
```

---

## 4. 60-Second Demo Script

1. **0:00–0:10 · Add Udhaar**: Tap **1. Add Udhaar (Hinglish)** (*"Sureshbhai ne 500 udhaar liya, Saturday tak dega"*). The confirmation bottom sheet opens in 32px+ type and reads back: *"Sureshbhai Shah, ₹500, Sat. Sahi hai?"*
2. **0:10–0:16 · Spoken Confirm**: Tap **2. Speak "Haan"** (or say *"Haan"* into the mic). Plays the C5-E5-G5 success chime, triggers haptic feedback, saves with `confirmed=1`, and updates Total Due live.
3. **0:16–0:25 · Record Payment**: Tap **3. Payment (Marathi-Hindi)** (*"Anil ne 200 de diye"*). Reads back *"Anil Deshmukh, ₹200 मिले। बाकी ₹150। बरोबर आहे का?"* -> Confirm.
4. **0:25–0:33 · Ask Total & Customer**: Tap **4. Ask Total Due** (*"Aaj kitna baaki hai?"*) to hear total outstanding, today's new udhaar, and the top 3 overdue customers. Tap **5. Ask Customer Balance** (*"Lakshmi ka kitna baaki?"*) to jump straight to Lakshmi's ₹1,000 FIFO overdue balance.
5. **0:33–0:43 · Overdue WhatsApp Reminders**: Tap **6. Remind Overdue (WhatsApp)** (*"Overdue logon ko yaad dilao"*). Reads out a polite Kannada/Marathi/Hindi reminder in each customer's language and asks *"Bhej doon?"*. Confirming opens `https://wa.me/<phone>?text=...`.
6. **0:43–0:51 · Ambiguous Name & Noisy Failure**: Tap **8. Ambiguous Name ("Suresh")** to see disambiguation between *Suresh Patil* and *Sureshbhai Shah*. Tap **10. Noisy / Low Confidence** (*"hmm"*) to see the <0.6 confidence gate reply *"Thoda aur paas se bolo"* without guessing.
7. **0:51–1:00 · Offline Queue & Auto-Sync**: Click the **Online** badge in the top bar to switch to **Offline Mode**. Trigger an entry and confirm—it queues in IndexedDB (`Offline (1)`) using the local rule parser and browser TTS. Click **Offline** again to reconnect and watch it auto-sync idempotently to SQLite.

---

## 5. Sensible Defaults & Known Limitations

- **Runtime Dual Compatibility**: The live web container runs Express + Vite + `node:sqlite` on port 3000 for instant zero-config preview, while mirroring the Python 3.11 + FastAPI + SQLite implementation and unit test suite under `/backend`, `/tests`, and `/seed`.
- **Browser Web Speech Synthesis Fallback**: When `SARVAM_API_KEY` is not set or offline mode is active, TTS uses the browser's `window.speechSynthesis` with `kn-IN`, `hi-IN`, `mr-IN`, `ta-IN`, and `en-IN` voices.
- **Last-Entry Voice Edit Scope**: Per financial safety rules, voice edits (*"Last wala galat tha, 300 tha"*) only apply to the most recent confirmed entry and soft-void (`voided=1`) the replaced record after confirmation.
