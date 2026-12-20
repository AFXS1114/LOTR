import * as SQLite from 'expo-sqlite';
import { migrate } from './migrations';

/** The subset of the database API that repositories use. Works for both the db and a transaction. */
export type Exec = Pick<SQLite.SQLiteDatabase, 'getAllAsync' | 'getFirstAsync' | 'runAsync'>;

const DB_NAME = 'lotr.db';
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/** Opens the database once, applies pending migrations, and caches the connection. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    const p = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync('PRAGMA journal_mode = WAL;');
      await migrate(db);
      return db;
    })();
    p.catch(() => {
      dbPromise = null; // allow the "Try again" button to retry
    });
    dbPromise = p;
  }
  return dbPromise;
}

export async function initDatabase(): Promise<void> {
  await getDb();
}

/** Runs fn atomically: all writes commit together or none do. */
export async function transaction<T>(fn: (tx: Exec) => Promise<T>): Promise<T> {
  const db = await getDb();
  let result!: T;
  await db.withExclusiveTransactionAsync(async (txn) => {
    result = await fn(txn);
  });
  return result;
}
