import type { VoiceState } from './types';

export type VoiceEvent =
  | { type: 'MIC_TAP' }
  | { type: 'SPEECH_CAPTURED' }
  | { type: 'SILENCE_TIMEOUT' }
  | { type: 'TRANSCRIBED'; confidence: number; wordCount: number }
  | { type: 'EXTRACTED_NEED_CLARIFY' }
  | { type: 'EXTRACTED_READY' }
  | { type: 'EXTRACTED_DIRECT_ANSWER' }
  | { type: 'READBACK_COMPLETE' }
  | { type: 'CONFIRM_YES' }
  | { type: 'CONFIRM_NO' }
  | { type: 'CONFIRM_MISHEARD' }
  | { type: 'SAVED' }
  | { type: 'CANCEL' }
  | { type: 'ERROR' };

export function voiceStateReducer(state: VoiceState, event: VoiceEvent): VoiceState {
  if (event.type === 'CANCEL' || event.type === 'ERROR') {
    return 'IDLE';
  }
  switch (state) {
    case 'IDLE':
      if (event.type === 'MIC_TAP') return 'LISTENING';
      return state;
    case 'LISTENING':
      if (event.type === 'SPEECH_CAPTURED') return 'TRANSCRIBING';
      if (event.type === 'SILENCE_TIMEOUT') return 'IDLE';
      return state;
    case 'TRANSCRIBING':
      if (event.type === 'TRANSCRIBED') {
        if (event.confidence < 0.6 || event.wordCount < 1) {
          return 'CLARIFY';
        }
        return 'EXTRACTING';
      }
      return state;
    case 'EXTRACTING':
      if (event.type === 'EXTRACTED_NEED_CLARIFY') return 'CLARIFY';
      if (event.type === 'EXTRACTED_READY') return 'READBACK';
      if (event.type === 'EXTRACTED_DIRECT_ANSWER') return 'IDLE';
      return state;
    case 'CLARIFY':
      if (event.type === 'MIC_TAP') return 'LISTENING';
      if (event.type === 'EXTRACTED_READY') return 'READBACK';
      if (event.type === 'EXTRACTED_DIRECT_ANSWER') return 'IDLE';
      return state;
    case 'READBACK':
      if (event.type === 'READBACK_COMPLETE') return 'AWAIT_CONFIRM';
      return state;
    case 'AWAIT_CONFIRM':
      if (event.type === 'MIC_TAP') return 'LISTENING';
      if (event.type === 'CONFIRM_YES') return 'SAVING';
      if (event.type === 'CONFIRM_NO') return 'IDLE';
      if (event.type === 'CONFIRM_MISHEARD') return 'AWAIT_CONFIRM';
      return state;
    case 'SAVING':
      if (event.type === 'SAVED') return 'IDLE';
      return state;
    default:
      return 'IDLE';
  }
}
