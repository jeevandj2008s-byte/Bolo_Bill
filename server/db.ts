import { DatabaseSync } from 'node:sqlite';
import { config } from './config';
import { addDaysISO, getTodayIST } from '../src/shared/dateResolver';
import type { Customer, Entry, EntryType, LangCode } from '../src/shared/types';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  dbInstance = new DatabaseSync(config.dbPath);
  initSchema(dbInstance);
  seedIfEmpty(dbInstance);
  return dbInstance;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      aliases TEXT NOT NULL DEFAULT '[]',
      language TEXT NOT NULL DEFAULT 'hi',
      phone TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      amount INTEGER NOT NULL CHECK(amount > 0),
      type TEXT NOT NULL CHECK(type IN ('udhaar','payment')),
      due_date TEXT NULL,
      item TEXT NULL,
      created_at TEXT NOT NULL,
      confirmed INTEGER NOT NULL DEFAULT 0,
      voided INTEGER NOT NULL DEFAULT 0,
      client_id TEXT UNIQUE NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_entries_customer ON entries(customer_id);
    CREATE INDEX IF NOT EXISTS idx_entries_created ON entries(created_at DESC);
  `);
}

export function seedIfEmpty(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM customers').get() as { cnt: number };
  if (row && row.cnt > 0) return;

  const today = getTodayIST();
  const nowIso = new Date().toISOString();

  const insertCustomer = db.prepare(
    'INSERT INTO customers (name, aliases, language, phone, created_at) VALUES (?, ?, ?, ?, ?)'
  );

  const c1 = insertCustomer.run('Suresh Patil', JSON.stringify(['Suresh Patil', 'Patil']), 'kn', '+91 90000 00001', nowIso);
  const c2 = insertCustomer.run('Sureshbhai Shah', JSON.stringify(['Sureshbhai', 'Shah']), 'hi', '+91 90000 00002', nowIso);
  const c3 = insertCustomer.run('Lakshmi Naik', JSON.stringify(['Lakshmi', 'Laxmi']), 'kn', '+91 90000 00003', nowIso);
  const c4 = insertCustomer.run('Priya Iyer', JSON.stringify(['Priya']), 'ta', '+91 90000 00004', nowIso);
  const c5 = insertCustomer.run('Anil Deshmukh', JSON.stringify(['Anil', 'Deshmukh']), 'mr', '+91 90000 00005', nowIso);

  const insertEntry = db.prepare(
    `INSERT INTO entries (customer_id, amount, type, due_date, item, created_at, confirmed, voided, client_id)
     VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?)`
  );

  // 3 overdue udhaar, 2 current udhaar, 1 partial payment (dates relative to today IST)
  insertEntry.run(
    Number(c1.lastInsertRowid),
    500,
    'udhaar',
    addDaysISO(today, -3),
    'Atta & oil',
    `${addDaysISO(today, -6)}T09:15:00+05:30`,
    'seed-suresh-patil-1'
  );
  insertEntry.run(
    Number(c3.lastInsertRowid),
    1200,
    'udhaar',
    addDaysISO(today, -8),
    'Monthly ration',
    `${addDaysISO(today, -12)}T11:30:00+05:30`,
    'seed-lakshmi-naik-1'
  );
  insertEntry.run(
    Number(c5.lastInsertRowid),
    350,
    'udhaar',
    addDaysISO(today, -1),
    'Dal & sugar',
    `${addDaysISO(today, -4)}T17:45:00+05:30`,
    'seed-anil-deshmukh-1'
  );
  insertEntry.run(
    Number(c4.lastInsertRowid),
    800,
    'udhaar',
    addDaysISO(today, 4),
    'Rice 10kg',
    `${addDaysISO(today, -1)}T10:20:00+05:30`,
    'seed-priya-iyer-1'
  );
  insertEntry.run(
    Number(c2.lastInsertRowid),
    250,
    'udhaar',
    addDaysISO(today, 3),
    'Tea & biscuits',
    `${today}T08:10:00+05:30`,
    'seed-sureshbhai-shah-1'
  );
  insertEntry.run(
    Number(c3.lastInsertRowid),
    200,
    'payment',
    null,
    null,
    `${addDaysISO(today, -2)}T18:05:00+05:30`,
    'seed-lakshmi-naik-pay-1'
  );
}

export function listCustomers(db: DatabaseSync): Customer[] {
  const rows = db.prepare('SELECT id, name, aliases, language, phone, created_at FROM customers ORDER BY id ASC').all() as Array<{
    id: number;
    name: string;
    aliases: string;
    language: string;
    phone: string | null;
    created_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    aliases: safeJsonArray(r.aliases),
    language: (r.language as LangCode) || 'hi',
    phone: r.phone,
    created_at: r.created_at,
  }));
}

export function listEntries(db: DatabaseSync): Entry[] {
  const rows = db
    .prepare(
      `SELECT e.id, e.customer_id, c.name as customer_name, e.amount, e.type, e.due_date, e.item, e.created_at, e.confirmed, e.voided, e.client_id
       FROM entries e
       JOIN customers c ON c.id = e.customer_id
       ORDER BY e.created_at ASC, e.id ASC`
    )
    .all() as Array<{
    id: number;
    customer_id: number;
    customer_name: string;
    amount: number;
    type: EntryType;
    due_date: string | null;
    item: string | null;
    created_at: string;
    confirmed: number;
    voided: number;
    client_id: string;
  }>;
  return rows;
}

export function getRecentConfirmedEntries(db: DatabaseSync, limit = 5): Entry[] {
  return db
    .prepare(
      `SELECT e.id, e.customer_id, c.name as customer_name, e.amount, e.type, e.due_date, e.item, e.created_at, e.confirmed, e.voided, e.client_id
       FROM entries e
       JOIN customers c ON c.id = e.customer_id
       WHERE e.confirmed = 1 AND e.voided = 0
       ORDER BY e.created_at DESC, e.id DESC
       LIMIT ?`
    )
    .all(limit) as unknown as Entry[];
}

export function getCustomerHistory(db: DatabaseSync, customerId: number): { customer: Customer | null; entries: Entry[] } {
  const cRow = db
    .prepare('SELECT id, name, aliases, language, phone, created_at FROM customers WHERE id = ?')
    .get(customerId) as
    | { id: number; name: string; aliases: string; language: string; phone: string | null; created_at: string }
    | undefined;
  if (!cRow) return { customer: null, entries: [] };
  const customer: Customer = {
    id: cRow.id,
    name: cRow.name,
    aliases: safeJsonArray(cRow.aliases),
    language: (cRow.language as LangCode) || 'hi',
    phone: cRow.phone,
    created_at: cRow.created_at,
  };
  const entries = db
    .prepare(
      `SELECT e.id, e.customer_id, c.name as customer_name, e.amount, e.type, e.due_date, e.item, e.created_at, e.confirmed, e.voided, e.client_id
       FROM entries e
       JOIN customers c ON c.id = e.customer_id
       WHERE e.customer_id = ? AND e.confirmed = 1
       ORDER BY e.created_at DESC, e.id DESC`
    )
    .all(customerId) as unknown as Entry[];
  return { customer, entries };
}

export function createCustomer(db: DatabaseSync, name: string, language: LangCode, phone: string | null = null): Customer {
  const now = new Date().toISOString();
  const res = db
    .prepare('INSERT INTO customers (name, aliases, language, phone, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(name.trim(), JSON.stringify([name.trim()]), language, phone, now);
  return {
    id: Number(res.lastInsertRowid),
    name: name.trim(),
    aliases: [name.trim()],
    language,
    phone,
    created_at: now,
  };
}

export function insertConfirmedEntry(
  db: DatabaseSync,
  params: {
    customer_id: number;
    amount: number;
    type: EntryType;
    due_date: string | null;
    item: string | null;
    client_id: string;
    created_at?: string;
  }
): Entry {
  const existing = db
    .prepare(
      `SELECT e.id, e.customer_id, c.name as customer_name, e.amount, e.type, e.due_date, e.item, e.created_at, e.confirmed, e.voided, e.client_id
       FROM entries e JOIN customers c ON c.id = e.customer_id WHERE e.client_id = ?`
    )
    .get(params.client_id) as Entry | undefined;
  if (existing) return existing;

  const createdAt = params.created_at || new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO entries (customer_id, amount, type, due_date, item, created_at, confirmed, voided, client_id)
       VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?)`
    )
    .run(params.customer_id, params.amount, params.type, params.due_date, params.item, createdAt, params.client_id);

  return db
    .prepare(
      `SELECT e.id, e.customer_id, c.name as customer_name, e.amount, e.type, e.due_date, e.item, e.created_at, e.confirmed, e.voided, e.client_id
       FROM entries e JOIN customers c ON c.id = e.customer_id WHERE e.id = ?`
    )
    .get(Number(res.lastInsertRowid)) as unknown as Entry;
}

export function getLastConfirmedEntry(db: DatabaseSync): Entry | null {
  const row = db
    .prepare(
      `SELECT e.id, e.customer_id, c.name as customer_name, e.amount, e.type, e.due_date, e.item, e.created_at, e.confirmed, e.voided, e.client_id
       FROM entries e JOIN customers c ON c.id = e.customer_id
       WHERE e.confirmed = 1 AND e.voided = 0
       ORDER BY e.created_at DESC, e.id DESC
       LIMIT 1`
    )
    .get() as Entry | undefined;
  return row ?? null;
}

export function voidAndReplaceEntry(
  db: DatabaseSync,
  oldEntryId: number,
  replacement: {
    customer_id: number;
    amount: number;
    type: EntryType;
    due_date: string | null;
    item: string | null;
    client_id: string;
  }
): Entry {
  db.prepare('UPDATE entries SET voided = 1 WHERE id = ?').run(oldEntryId);
  return insertConfirmedEntry(db, replacement);
}

function safeJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
