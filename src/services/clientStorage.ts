/**
 * Client-side persistence layer for SEISMO IRAN.
 * - IndexedDB for larger cached datasets & uploaded GeoJSON layers with TTL expiration
 * - localStorage fallback & synchronous lightweight user preferences
 * Zero paid databases or external servers required.
 */
import type { CacheEntrySummary, NotificationHistoryRecord } from '../types/seismic';

const IDB_NAME = 'seismo_iran_client_db';
const IDB_VERSION = 1;
const IDB_CACHE_STORE = 'seismic_cache';
const PREFS_KEY = 'seismo_iran_user_prefs_v1';
const CACHE_MIRROR_PREFIX = 'seismo_iran_cache_';
const NOTIFICATION_HISTORY_KEY = 'seismo_iran_notification_history_v1';

export interface CachedRecord<T> {
  data: T;
  cachedAt: string;
  expiresAt?: string | null;
}

export interface UserPreferences {
  timeWindow?: '1h' | '24h' | '7d' | '30d';
  minMag?: number;
  maxDepth?: number;
  province?: string;
  tileMode?: 'dark' | 'osm' | 'topo';
  regionPreset?: 'all' | 'north' | 'zagros' | 'east' | 'south' | 'central';
  showStations?: boolean;
  showEvents?: boolean;
  showFaults?: boolean;
  showDensity?: boolean;
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_CACHE_STORE)) {
          db.createObjectStore(IDB_CACHE_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function isRecordExpired(record: CachedRecord<unknown>): boolean {
  if (!record.expiresAt) return false;
  const expMs = Date.parse(record.expiresAt);
  return Number.isFinite(expMs) && Date.now() > expMs;
}

export function readCachedDatasetSync<T>(
  key: string,
  options?: { allowStale?: boolean }
): (CachedRecord<T> & { isStale: boolean }) | null {
  const allowStale = options?.allowStale ?? true;
  try {
    const raw = localStorage.getItem(`${CACHE_MIRROR_PREFIX}${key}`);
    if (!raw) return null;
    const found = JSON.parse(raw) as CachedRecord<T>;
    if (!found) return null;
    const expired = isRecordExpired(found);
    if (expired && !allowStale) return null;
    return { ...found, isStale: expired };
  } catch {
    return null;
  }
}

export async function readCachedDataset<T>(
  key: string,
  options?: { allowStale?: boolean }
): Promise<(CachedRecord<T> & { isStale: boolean }) | null> {
  const allowStale = options?.allowStale ?? true;
  let found: CachedRecord<T> | null = null;

  const db = await openDatabase();
  if (db) {
    try {
      const result = await new Promise<CachedRecord<T> | null>((resolve) => {
        const tx = db.transaction(IDB_CACHE_STORE, 'readonly');
        const store = tx.objectStore(IDB_CACHE_STORE);
        const getReq = store.get(key);
        getReq.onsuccess = () => resolve((getReq.result as CachedRecord<T>) || null);
        getReq.onerror = () => resolve(null);
      });
      if (result) found = result;
    } catch {
      // Fallback to localStorage below
    }
  }

  if (!found) {
    try {
      const raw = localStorage.getItem(`${CACHE_MIRROR_PREFIX}${key}`);
      found = raw ? (JSON.parse(raw) as CachedRecord<T>) : null;
    } catch {
      found = null;
    }
  }

  if (!found) return null;
  const expired = isRecordExpired(found);
  if (expired && !allowStale) return null;
  return { ...found, isStale: expired };
}

export async function writeCachedDataset<T>(
  key: string,
  data: T,
  ttlMs?: number
): Promise<void> {
  const now = Date.now();
  const payload: CachedRecord<T> = {
    data,
    cachedAt: new Date(now).toISOString(),
    expiresAt: typeof ttlMs === 'number' && ttlMs > 0 ? new Date(now + ttlMs).toISOString() : null,
  };

  const db = await openDatabase();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_CACHE_STORE, 'readwrite');
        tx.objectStore(IDB_CACHE_STORE).put(payload, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Continue to localStorage mirror
    }
  }

  try {
    localStorage.setItem(`${CACHE_MIRROR_PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    // Ignore quota limits for large caches (IndexedDB stores them)
  }
}

export async function listCacheEntries(): Promise<CacheEntrySummary[]> {
  const entries = new Map<string, CacheEntrySummary>();
  const db = await openDatabase();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_CACHE_STORE, 'readonly');
        const store = tx.objectStore(IDB_CACHE_STORE);
        const cursorReq = store.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) {
            resolve();
            return;
          }
          const key = String(cursor.key);
          const val = cursor.value as CachedRecord<unknown>;
          let sizeBytes = 0;
          try {
            sizeBytes = JSON.stringify(val).length * 2;
          } catch {
            sizeBytes = 0;
          }
          entries.set(key, {
            key,
            cachedAt: val?.cachedAt || '',
            expiresAt: val?.expiresAt || null,
            isExpired: val ? isRecordExpired(val) : false,
            sizeBytes,
          });
          cursor.continue();
        };
        cursorReq.onerror = () => resolve();
      });
    } catch {
      // Fallback below
    }
  }

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(CACHE_MIRROR_PREFIX)) continue;
      const cleanKey = k.slice(CACHE_MIRROR_PREFIX.length);
      if (entries.has(cleanKey)) continue;
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const val = JSON.parse(raw) as CachedRecord<unknown>;
      entries.set(cleanKey, {
        key: cleanKey,
        cachedAt: val?.cachedAt || '',
        expiresAt: val?.expiresAt || null,
        isExpired: val ? isRecordExpired(val) : false,
        sizeBytes: raw.length * 2,
      });
    }
  } catch {
    // ignore
  }

  return Array.from(entries.values()).sort((a, b) => Date.parse(b.cachedAt) - Date.parse(a.cachedAt));
}

export async function clearAllCaches(preserveCustomFaults = true): Promise<void> {
  const db = await openDatabase();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_CACHE_STORE, 'readwrite');
        const store = tx.objectStore(IDB_CACHE_STORE);
        const cursorReq = store.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) {
            resolve();
            return;
          }
          if (!preserveCustomFaults || String(cursor.key) !== 'custom_faults_geojson') {
            cursor.delete();
          }
          cursor.continue();
        };
        cursorReq.onerror = () => resolve();
      });
    } catch {
      // ignore
    }
  }

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(CACHE_MIRROR_PREFIX)) continue;
      if (preserveCustomFaults && k === `${CACHE_MIRROR_PREFIX}custom_faults_geojson`) continue;
      keysToRemove.push(k);
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export function readUserPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? (JSON.parse(raw) as UserPreferences) : {};
  } catch {
    return {};
  }
}

export function updateUserPreferences(patch: Partial<UserPreferences>): UserPreferences {
  const next = { ...readUserPreferences(), ...patch };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function readNotificationHistory(): NotificationHistoryRecord[] {
  try {
    const raw = localStorage.getItem(NOTIFICATION_HISTORY_KEY);
    const parsed = raw ? (JSON.parse(raw) as NotificationHistoryRecord[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendNotificationHistory(record: NotificationHistoryRecord): NotificationHistoryRecord[] {
  const prev = readNotificationHistory();
  if (prev.some((r) => r.id === record.id)) return prev;
  const next = [record, ...prev].slice(0, 60);
  try {
    localStorage.setItem(NOTIFICATION_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function clearNotificationHistory(): void {
  try {
    localStorage.removeItem(NOTIFICATION_HISTORY_KEY);
  } catch {
    // ignore
  }
}
