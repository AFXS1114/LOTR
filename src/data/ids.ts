import * as Crypto from 'expo-crypto';

/** Random UUID v4. Every row gets one so records can later be synced and merged safely. */
export const newId = (): string => Crypto.randomUUID();

/** UTC ISO timestamp used for created_at / updated_at. */
export const nowIso = (): string => new Date().toISOString();
