import test from 'node:test';
import assert from 'node:assert/strict';
import { extractAmount, formatINR, numberToWords } from './numberParser';
import { resolveRelativeDate, addDaysISO } from './dateResolver';
import { matchCustomerName } from './nameMatcher';
import { computeCustomerBalanceFIFO, buildLedger } from './ledgerMath';
import { voiceStateReducer } from './stateMachine';
import { extractRuleBased } from './offlineParser';
import type { Customer, Entry } from './types';

test('numberParser parses multilingual spoken and numeric amounts', () => {
  assert.equal(extractAmount('Suresh ne do sau udhaar liya'), 200);
  assert.equal(extractAmount('Anil ne paanch sau de diye'), 500);
  assert.equal(extractAmount('five hundred rupees'), 500);
  assert.equal(extractAmount('500 rupaye'), 500);
  assert.equal(extractAmount('pachaas rupaye'), 50);
  assert.equal(extractAmount('ek hazaar udhaar'), 1000);
  assert.equal(extractAmount('Lakshmi ge ainuru rupayi'), 500);
  assert.equal(extractAmount('Lakshmi ge aivattu rupaye'), 50);
  assert.equal(extractAmount('Priya ku aimbadhu rubai'), 50);
  assert.equal(extractAmount('Priya ku nooru rupaya kadan'), 100);
  assert.equal(extractAmount('dhedh sau udhaar'), 150);
  assert.equal(extractAmount('dhai sau liya'), 250);
  assert.equal(extractAmount('saade teen sau baaki'), 350);
  assert.equal(extractAmount('Koi amount nahi hai'), null);
});

test('formatINR uses Indian digit grouping and numberToWords formats high amounts', () => {
  assert.equal(formatINR(500), '₹500');
  assert.equal(formatINR(1200), '₹1,200');
  assert.equal(formatINR(100000), '₹1,00,000');
  assert.equal(formatINR(1250000), '₹12,50,000');
  assert.match(numberToWords(10500, 'hi'), /das hazaar paanch sau rupaye/i);
});

test('dateResolver resolves IST relative dates accurately', () => {
  // 2026-11-30 is Monday
  const today = '2026-11-30';
  assert.equal(resolveRelativeDate('kal dega', 'add_entry', today), '2026-12-01');
  assert.equal(resolveRelativeDate('kal diya', 'record_payment', today), '2026-11-29');
  assert.equal(resolveRelativeDate('parso tak', 'add_entry', today), '2026-12-02');
  assert.equal(resolveRelativeDate('Saturday tak dega', 'add_entry', today), '2026-12-05');
  assert.equal(resolveRelativeDate('Friday-ku tharuvaanga', 'add_entry', today), '2026-12-04');
  assert.equal(resolveRelativeDate('agle hafte dega', 'add_entry', today), '2026-12-07');
  assert.equal(resolveRelativeDate('mahine ke end tak', 'add_entry', today), '2026-11-30');
  assert.equal(resolveRelativeDate('Suresh ne 500 liya', 'add_entry', today), null);
});

test('nameMatcher handles exact, fuzzy phonetic, ambiguous, and new customer cases', () => {
  const customers: Customer[] = [
    { id: 1, name: 'Suresh Patil', aliases: ['Suresh P', 'Patil'], language: 'kn', phone: '+91 90000 00001', created_at: '2026-11-01' },
    { id: 2, name: 'Sureshbhai Shah', aliases: ['Sureshbhai', 'Shah'], language: 'hi', phone: '+91 90000 00002', created_at: '2026-11-01' },
    { id: 3, name: 'Lakshmi Naik', aliases: ['Laxmi', 'Lakshmi'], language: 'kn', phone: '+91 90000 00003', created_at: '2026-11-01' },
  ];

  // Exact/alias auto-resolve
  const resLaxmi = matchCustomerName('Laxmi', customers);
  assert.equal(resLaxmi.status, 'resolved');
  assert.equal(resLaxmi.customer?.id, 3);

  const resBhai = matchCustomerName('Sureshbhai', customers);
  assert.equal(resBhai.status, 'resolved');
  assert.equal(resBhai.customer?.id, 2);

  // Ambiguous "Suresh" matches both Suresh Patil & Sureshbhai Shah
  const resAmbig = matchCustomerName('Suresh', customers);
  assert.equal(resAmbig.status, 'ambiguous');
  assert.equal(resAmbig.candidates.length, 2);

  // Unknown customer
  const resNew = matchCustomerName('Raghavendra', customers);
  assert.equal(resNew.status, 'new_customer');
});

test('ledgerMath computes balance and FIFO overdue allocation excluding unconfirmed/voided', () => {
  const today = '2026-11-30';
  const entries: Entry[] = [
    { id: 1, customer_id: 3, amount: 1200, type: 'udhaar', due_date: addDaysISO(today, -8), item: null, created_at: '2026-11-20T10:00:00Z', confirmed: 1, voided: 0, client_id: 'c1' },
    { id: 2, customer_id: 3, amount: 200, type: 'payment', due_date: null, item: null, created_at: '2026-11-25T10:00:00Z', confirmed: 1, voided: 0, client_id: 'c2' },
    { id: 3, customer_id: 3, amount: 500, type: 'udhaar', due_date: addDaysISO(today, 3), item: null, created_at: '2026-11-28T10:00:00Z', confirmed: 1, voided: 0, client_id: 'c3' },
    // Unconfirmed and voided must be ignored
    { id: 4, customer_id: 3, amount: 999, type: 'udhaar', due_date: addDaysISO(today, -2), item: null, created_at: '2026-11-29T10:00:00Z', confirmed: 0, voided: 0, client_id: 'c4' },
    { id: 5, customer_id: 3, amount: 777, type: 'udhaar', due_date: addDaysISO(today, -2), item: null, created_at: '2026-11-29T11:00:00Z', confirmed: 1, voided: 1, client_id: 'c5' },
  ];

  const stats = computeCustomerBalanceFIFO(entries, today);
  // Balance = (1200 + 500) - 200 = 1500
  assert.equal(stats.balance, 1500);
  // Oldest overdue 1200 had 200 FIFO payment applied => 1000 overdue
  assert.equal(stats.overdueAmount, 1000);
  assert.equal(stats.isOverdue, true);
  assert.equal(stats.daysLate, 8);

  const ledger = buildLedger(
    [{ id: 3, name: 'Lakshmi Naik', aliases: [], language: 'kn', phone: null, created_at: today }],
    entries,
    today
  );
  assert.equal(ledger[0].balance, 1500);
});

test('voiceStateReducer follows explicit state transitions', () => {
  let s = voiceStateReducer('IDLE', { type: 'MIC_TAP' });
  assert.equal(s, 'LISTENING');
  s = voiceStateReducer(s, { type: 'SPEECH_CAPTURED' });
  assert.equal(s, 'TRANSCRIBING');
  s = voiceStateReducer(s, { type: 'TRANSCRIBED', confidence: 0.85, wordCount: 5 });
  assert.equal(s, 'EXTRACTING');
  s = voiceStateReducer(s, { type: 'EXTRACTED_READY' });
  assert.equal(s, 'READBACK');
  s = voiceStateReducer(s, { type: 'READBACK_COMPLETE' });
  assert.equal(s, 'AWAIT_CONFIRM');
  s = voiceStateReducer(s, { type: 'CONFIRM_YES' });
  assert.equal(s, 'SAVING');
  s = voiceStateReducer(s, { type: 'SAVED' });
  assert.equal(s, 'IDLE');

  // Low confidence goes to CLARIFY
  assert.equal(voiceStateReducer('TRANSCRIBING', { type: 'TRANSCRIBED', confidence: 0.4, wordCount: 3 }), 'CLARIFY');
  // Cancel anywhere returns to IDLE
  assert.equal(voiceStateReducer('AWAIT_CONFIRM', { type: 'CANCEL' }), 'IDLE');
});

test('extractRuleBased handles all 5 test cases cleanly', () => {
  const today = '2026-11-30';
  const c1 = extractRuleBased('Suresh ne do sau udhaar liya, Saturday tak dega', 'hi', today);
  assert.equal(c1.intent, 'add_entry');
  assert.equal(c1.customer_name, 'Suresh');
  assert.equal(c1.amount, 200);
  assert.equal(c1.type, 'udhaar');
  assert.equal(c1.due_date, '2026-12-05');

  const c2 = extractRuleBased('Lakshmi ge aivattu rupaye baaki bardu, kal kodthaare', 'kn', today);
  assert.equal(c2.intent, 'add_entry');
  assert.equal(c2.customer_name, 'Lakshmi');
  assert.equal(c2.amount, 50);
  assert.equal(c2.due_date, '2026-12-01');

  const c3 = extractRuleBased('Anil ne paanch sau de diye', 'mr', today);
  assert.equal(c3.intent, 'record_payment');
  assert.equal(c3.customer_name, 'Anil');
  assert.equal(c3.amount, 500);
  assert.equal(c3.type, 'payment');

  const c4 = extractRuleBased('Priya ku nooru rupaya kadan, Friday-ku tharuvaanga', 'ta', today);
  assert.equal(c4.intent, 'add_entry');
  assert.equal(c4.customer_name, 'Priya');
  assert.equal(c4.amount, 100);
  assert.equal(c4.due_date, '2026-12-04');

  const c5 = extractRuleBased('Sureshbhai ka kitna baaki?', 'hi', today);
  assert.equal(c5.intent, 'query_customer');
  assert.equal(c5.customer_name, 'Sureshbhai');
});
