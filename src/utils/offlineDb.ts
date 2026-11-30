import { openDB, type IDBPDatabase } from 'idb';
import type { OfflineQueueItem } from '../shared/types';

const DB_NAME = 'bolobill-offline-v1';
const STORE_NAME = 'pending_entries';

let dbPromise: Promise<IDBPDatabase> | null = null;

function getOfflineDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'client_id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function enqueueOfflineEntry(item: OfflineQueueItem): Promise<void> {
  const db = await getOfflineDb();
  await db.put(STORE_NAME, item);
}

export async function getOfflineQueue(): Promise<OfflineQueueItem[]> {
  const db = await getOfflineDb();
  return (await db.getAll(STORE_NAME)) as OfflineQueueItem[];
}

export async function removeSyncedItems(clientIds: string[]): Promise<void> {
  if (clientIds.length === 0) return;
  const db = await getOfflineDb();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  for (const id of clientIds) {
    await tx.store.delete(id);
  }
  await tx.done;
}

export async function getOfflineQueueCount(): Promise<number> {
  const db = await getOfflineDb();
  return await db.count(STORE_NAME);
}
