import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { config } from './config';
import {
  createCustomer,
  getCustomerHistory,
  getDb,
  getRecentConfirmedEntries,
  insertConfirmedEntry,
  listCustomers,
  listEntries,
} from './db';
import { getTodayIST } from '../src/shared/dateResolver';
import { buildLedger } from '../src/shared/ledgerMath';
import { matchCustomerName } from '../src/shared/nameMatcher';
import type { LangCode, OfflineQueueItem } from '../src/shared/types';
import { getTestClipCases, runTestPanel } from './testClips';
import { buildOverdueReminders, confirmPendingAction, processVoiceTurn } from './voiceEngine';

export function createApiApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  const db = getDb();

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
  });

  const voiceHits = new Map<string, { count: number; resetAt: number }>();
  function rateLimitVoice(req: express.Request, res: express.Response, next: express.NextFunction): void {
    const ip = req.ip || 'local';
    const now = Date.now();
    const entry = voiceHits.get(ip);
    if (!entry || entry.resetAt <= now) {
      voiceHits.set(ip, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    if (entry.count >= 30) {
      res.status(429).json({ error: 'Too many voice requests, slow down slightly.' });
      return;
    }
    entry.count += 1;
    next();
  }

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (
      origin &&
      (config.allowedOrigins.includes(origin) || origin.endsWith('.run.app') || origin.endsWith('.vercel.app'))
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use((req, res, next) => {
    const ct = req.headers['content-type'] || '';
    if (ct.startsWith('multipart/form-data')) {
      next();
      return;
    }
    express.json({ limit: '1mb' })(req, res, next);
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mock_ai: config.mockAi,
      tz: process.env.TZ,
      today_ist: getTodayIST(),
    });
  });

  app.post('/api/voice', rateLimitVoice, upload.single('audio'), async (req, res) => {
    try {
      const sessionId =
        typeof req.body?.session_id === 'string' && req.body.session_id.trim()
          ? req.body.session_id.trim()
          : 'default-session';
      const langHint =
        typeof req.body?.lang_hint === 'string' && ['kn', 'hi', 'mr', 'ta', 'en'].includes(req.body.lang_hint)
          ? (req.body.lang_hint as LangCode)
          : undefined;
      const overrideTranscript = typeof req.body?.transcript === 'string' ? req.body.transcript : undefined;
      const rms = req.body?.rms !== undefined ? Number(req.body.rms) : undefined;
      const noiseFloor = req.body?.noise_floor !== undefined ? Number(req.body.noise_floor) : undefined;
      const audioBuffer = req.file?.buffer ?? Buffer.alloc(0);
      const mimeType = req.file?.mimetype || 'audio/wav';

      if (config.saveAudioSamples && audioBuffer.byteLength > 0) {
        const dir = path.resolve(process.cwd(), 'saved_samples');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, `sample_${Date.now()}.wav`), audioBuffer);
      }

      const result = await processVoiceTurn(db, {
        sessionId,
        audioBuffer,
        mimeType,
        langHint,
        rms: Number.isFinite(rms) ? rms : undefined,
        noiseFloor: Number.isFinite(noiseFloor) ? noiseFloor : undefined,
        overrideTranscript,
      });

      if (config.nodeEnv !== 'production') {
        console.log(`[voice] intent=${result.parsed.intent} lang=${result.language} conf=${result.confidence}`);
      }

      res.json(result);
    } catch (err) {
      console.error('[api/voice] error:', err instanceof Error ? err.message : 'unknown');
      res.status(500).json({ error: 'Voice processing failed' });
    }
  });

  app.post('/api/entries/confirm', async (req, res) => {
    try {
      const pendingId = typeof req.body?.pending_id === 'string' ? req.body.pending_id : '';
      const confirmed = Boolean(req.body?.confirmed);
      const selectedCustomerId =
        typeof req.body?.selected_customer_id === 'number' ? req.body.selected_customer_id : undefined;

      if (!pendingId) {
        res.status(400).json({ error: 'pending_id is required' });
        return;
      }

      const result = await confirmPendingAction(db, pendingId, confirmed, selectedCustomerId);
      res.json(result);
    } catch (err) {
      console.error('[api/entries/confirm] error:', err instanceof Error ? err.message : 'unknown');
      res.status(500).json({ error: 'Confirmation failed' });
    }
  });

  app.get('/api/ledger', (_req, res) => {
    const today = getTodayIST();
    const customers = listCustomers(db);
    const entries = listEntries(db);
    const ledger = buildLedger(customers, entries, today);
    const totalOutstanding = ledger.reduce((acc, c) => acc + Math.max(0, c.balance), 0);
    const overdueCustomers = ledger.filter((c) => c.is_overdue).length;
    const todayUdhaar = entries
      .filter((e) => e.confirmed === 1 && e.voided === 0 && e.type === 'udhaar' && e.created_at.startsWith(today))
      .reduce((acc, e) => acc + e.amount, 0);

    res.json({
      today_ist: today,
      total_outstanding: totalOutstanding,
      overdue_count: overdueCustomers,
      today_udhaar: todayUdhaar,
      customers: ledger,
    });
  });

  app.get('/api/entries/recent', (req, res) => {
    const limit = Math.min(20, Math.max(1, Number(req.query.limit || 5)));
    const entries = getRecentConfirmedEntries(db, limit);
    res.json({ entries });
  });

  app.get('/api/customers/:id/history', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid customer id' });
      return;
    }
    const { customer, entries } = getCustomerHistory(db, id);
    if (!customer) {
      res.status(404).json({ error: 'Customer not found' });
      return;
    }
    res.json({ customer, entries });
  });

  app.post('/api/sync', (req, res) => {
    try {
      const items = Array.isArray(req.body?.items) ? (req.body.items as OfflineQueueItem[]) : [];
      const syncedIds: string[] = [];
      const customers = listCustomers(db);

      for (const item of items) {
        if (!item?.client_id || !item.customer_name || !item.amount || item.amount <= 0 || item.amount > 100_000) {
          continue;
        }
        const match = matchCustomerName(item.customer_name, customers);
        let customerId = match.customer?.id;
        if (!customerId) {
          const created = createCustomer(db, item.customer_name, item.language || 'hi', null);
          customers.push(created);
          customerId = created.id;
        }
        insertConfirmedEntry(db, {
          customer_id: customerId,
          amount: Math.round(item.amount),
          type: item.type === 'payment' ? 'payment' : 'udhaar',
          due_date: item.due_date || null,
          item: item.item || null,
          client_id: item.client_id,
          created_at: item.created_at || new Date().toISOString(),
        });
        syncedIds.push(item.client_id);
      }

      res.json({ ok: true, synced_ids: syncedIds });
    } catch (err) {
      console.error('[api/sync] error:', err instanceof Error ? err.message : 'unknown');
      res.status(500).json({ error: 'Sync failed' });
    }
  });

  app.post('/api/remind/draft', (_req, res) => {
    const { drafts, skippedNoPhone } = buildOverdueReminders(db);
    res.json({ drafts, skipped_no_phone: skippedNoPhone });
  });

  app.get('/api/test/clips', (_req, res) => {
    res.json({ clips: getTestClipCases() });
  });

  app.get('/api/test/run', async (_req, res) => {
    try {
      const summary = await runTestPanel(db);
      res.json(summary);
    } catch (err) {
      console.error('[api/test/run] error:', err instanceof Error ? err.message : 'unknown');
      res.status(500).json({ error: 'Test run failed' });
    }
  });

  return app;
}
