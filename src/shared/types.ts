export type LangCode = 'kn' | 'hi' | 'mr' | 'ta' | 'en';

export type VoiceState =
  | 'IDLE'
  | 'LISTENING'
  | 'TRANSCRIBING'
  | 'EXTRACTING'
  | 'CLARIFY'
  | 'READBACK'
  | 'AWAIT_CONFIRM'
  | 'SAVING';

export type IntentType =
  | 'add_entry'
  | 'record_payment'
  | 'query_total'
  | 'query_customer'
  | 'remind_overdue'
  | 'fix_last'
  | 'confirm_yes'
  | 'confirm_no'
  | 'cancel'
  | 'unknown';

export type EntryType = 'udhaar' | 'payment';

export interface ExtractedPayload {
  intent: IntentType;
  customer_name: string | null;
  amount: number | null;
  type: EntryType | null;
  due_date: string | null;
  item: string | null;
  corrected_field: 'amount' | 'name' | 'date' | null;
  missing: Array<'customer_name' | 'amount'>;
  language: LangCode;
  confidence: number;
}

export interface Customer {
  id: number;
  name: string;
  aliases: string[];
  language: LangCode;
  phone: string | null;
  created_at: string;
}

export interface Entry {
  id: number;
  customer_id: number;
  customer_name?: string;
  amount: number;
  type: EntryType;
  due_date: string | null;
  item: string | null;
  created_at: string;
  confirmed: number;
  voided: number;
  client_id: string;
}

export interface LedgerCustomer {
  id: number;
  name: string;
  aliases: string[];
  language: LangCode;
  phone: string | null;
  balance: number;
  overdue_amount: number;
  is_overdue: boolean;
  days_late: number;
  nearest_due_date: string | null;
  last_activity_at: string | null;
}

export interface ConfirmationCard {
  kind: 'entry_confirm' | 'high_value_confirm' | 'disambiguate_name' | 'new_customer' | 'fix_confirm' | 'remind_draft';
  pending_id: string;
  customer_id?: number | null;
  customer_name: string;
  amount?: number | null;
  amount_words?: string | null;
  type?: EntryType | null;
  due_date?: string | null;
  item?: string | null;
  candidates?: Array<{ id: number; name: string; score: number }>;
  remind_queue?: RemindDraft[];
  remind_index?: number;
  whatsapp_url?: string | null;
  draft_message?: string | null;
  phone?: string | null;
  misheard_count?: number;
  show_buttons_fallback?: boolean;
}

export interface RemindDraft {
  customer_id: number;
  customer_name: string;
  language: LangCode;
  phone: string | null;
  balance: number;
  overdue_amount: number;
  days_late: number;
  message: string;
  whatsapp_url: string | null;
}

export interface VoiceResponse {
  transcript: string;
  confidence: number;
  language: LangCode;
  parsed: ExtractedPayload;
  reply_text: string;
  reply_audio_url: string | null;
  next_state: VoiceState;
  card: ConfirmationCard | null;
  ledger_changed?: boolean;
  filter_customer_id?: number | null;
  latency_ms?: number;
}

export interface OfflineQueueItem {
  client_id: string;
  customer_name: string;
  amount: number;
  type: EntryType;
  due_date: string | null;
  item: string | null;
  language: LangCode;
  created_at: string;
  transcript: string;
}

export interface TestClipCase {
  id: string;
  label: string;
  audio_url: string;
  noise_profile: string;
  scripted_transcript: string;
  language_hint: LangCode;
  mode: 'audio' | 'text-only';
  expected: {
    customer_name: string | null;
    amount: number | null;
    type: EntryType | null;
    due_date: string | null;
    intent: IntentType;
  };
}

export interface TestClipResult {
  id: string;
  label: string;
  noise_profile: string;
  mode: 'audio' | 'text-only';
  transcript: string;
  extracted: ExtractedPayload;
  expected: TestClipCase['expected'];
  fields: {
    customer: boolean;
    amount: boolean;
    type: boolean;
    date: boolean;
  };
  entry_pass: boolean;
  latency_ms: number;
}

export interface TestRunSummary {
  run_at: string;
  field_accuracy: number;
  entry_accuracy: number;
  p50_ms: number;
  p95_ms: number;
  results: TestClipResult[];
}
