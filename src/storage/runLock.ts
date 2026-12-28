const TAB_ID = typeof crypto !== 'undefined' && crypto.randomUUID
  ? crypto.randomUUID()
  : `tab-${Math.random().toString(36).slice(2)}`;

const LEASE_TTL_MS = 10_000;
const LOCK_PREFIX = 'rolegraph:runlock:';

interface LockRecord {
  tabId: string;
  runId: string;
  expiresAt: number;
}

const channel =
  typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('rolegraph-run-lock')
    : null;

export function getCurrentTabId(): string {
  return TAB_ID;
}

function readLock(factoryId: string): LockRecord | null {
  try {
    const raw = localStorage.getItem(`${LOCK_PREFIX}${factoryId}`);
    if (!raw) return null;
    return JSON.parse(raw) as LockRecord;
  } catch {
    return null;
  }
}

export function acquireFactoryRunLock(factoryId: string, runId: string): boolean {
  const now = Date.now();
  const existing = readLock(factoryId);
  if (existing && existing.expiresAt > now && existing.tabId !== TAB_ID) {
    return false;
  }
  const record: LockRecord = {
    tabId: TAB_ID,
    runId,
    expiresAt: now + LEASE_TTL_MS,
  };
  try {
    localStorage.setItem(`${LOCK_PREFIX}${factoryId}`, JSON.stringify(record));
    channel?.postMessage({ type: 'lock_acquired', factoryId, runId, tabId: TAB_ID });
  } catch {
    // Ignore storage quota errors in restricted environments
  }
  return true;
}

export function renewFactoryRunLock(factoryId: string, runId: string): boolean {
  const existing = readLock(factoryId);
  if (existing && existing.tabId !== TAB_ID && existing.expiresAt > Date.now()) {
    return false;
  }
  return acquireFactoryRunLock(factoryId, runId);
}

export function releaseFactoryRunLock(factoryId: string): void {
  const existing = readLock(factoryId);
  if (existing && existing.tabId !== TAB_ID) return;
  try {
    localStorage.removeItem(`${LOCK_PREFIX}${factoryId}`);
    channel?.postMessage({ type: 'lock_released', factoryId, tabId: TAB_ID });
  } catch {
    // Ignore
  }
}

export function isFactoryLockedByOtherTab(factoryId: string): boolean {
  const existing = readLock(factoryId);
  if (!existing) return false;
  return existing.expiresAt > Date.now() && existing.tabId !== TAB_ID;
}

export function subscribeToLockChanges(cb: (factoryId: string) => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith(LOCK_PREFIX)) {
      cb(e.key.slice(LOCK_PREFIX.length));
    }
  };
  const onMessage = (e: MessageEvent) => {
    if (e.data?.factoryId) cb(e.data.factoryId);
  };
  window.addEventListener('storage', onStorage);
  channel?.addEventListener('message', onMessage);
  return () => {
    window.removeEventListener('storage', onStorage);
    channel?.removeEventListener('message', onMessage);
  };
}
