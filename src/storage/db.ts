import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Factory } from '../types/factory';
import type { ArtifactFile, RunLogEntry, RunState } from '../types/run';
import { getDesktopAPI } from '../electron/bridge';

interface StoredArtifact extends ArtifactFile {
  id: string; // `${runId}::${path}`
  runId: string;
}

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  provider?: 'local' | 'google' | 'github';
  salt: string;
  passwordHash: string;
  createdAt: number;
}

interface RoleGraphDB extends DBSchema {
  factories: {
    key: string;
    value: Factory;
  };
  runs: {
    key: string;
    value: RunState;
    indexes: { 'by-factory': string };
  };
  logs: {
    key: string;
    value: RunLogEntry;
    indexes: { 'by-run': string };
  };
  artifacts: {
    key: string;
    value: StoredArtifact;
    indexes: { 'by-run': string };
  };
  users: {
    key: string;
    value: StoredUser;
    indexes: { 'by-email': string };
  };
}

const DB_NAME = 'rolegraph-db';
const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<RoleGraphDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<RoleGraphDB>> {
  if (!dbPromise) {
    dbPromise = openDB<RoleGraphDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('factories')) {
          db.createObjectStore('factories', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('runs')) {
          const runsStore = db.createObjectStore('runs', { keyPath: 'id' });
          runsStore.createIndex('by-factory', 'factoryId');
        }
        if (!db.objectStoreNames.contains('logs')) {
          const logsStore = db.createObjectStore('logs', { keyPath: 'id' });
          logsStore.createIndex('by-run', 'runId');
        }
        if (!db.objectStoreNames.contains('artifacts')) {
          const artStore = db.createObjectStore('artifacts', { keyPath: 'id' });
          artStore.createIndex('by-run', 'runId');
        }
        if (!db.objectStoreNames.contains('users')) {
          const usersStore = db.createObjectStore('users', { keyPath: 'id' });
          usersStore.createIndex('by-email', 'email', { unique: true });
        }
      },
    });
  }
  return dbPromise;
}

export function resetDBCacheForTests(): void {
  dbPromise = null;
}

let hydratedFromDesktop = false;

export async function hydrateDesktopStore(): Promise<void> {
  if (hydratedFromDesktop) return;
  const desktop = getDesktopAPI();
  if (!desktop) return;
  hydratedFromDesktop = true;

  const db = await getDB();
  const stores: Array<'factories' | 'runs' | 'logs' | 'artifacts' | 'users'> = [
    'factories',
    'runs',
    'logs',
    'artifacts',
    'users',
  ];
  for (const name of stores) {
    const data = (await desktop.store.read(name)) as Array<Record<string, unknown>> | null;
    if (Array.isArray(data) && data.length > 0) {
      const tx = db.transaction(name, 'readwrite');
      const os = tx.objectStore(name);
      for (const item of data) {
        const key = item.id as string;
        if (!key) continue;
        const existing = (await os.get(key)) as Record<string, unknown> | undefined;
        const itemTs = Number(item.updatedAt ?? item.startedAt ?? item.timestamp ?? item.createdAt ?? 0);
        const existingTs = existing
          ? Number(existing.updatedAt ?? existing.startedAt ?? existing.timestamp ?? existing.createdAt ?? 0)
          : -1;
        if (!existing || itemTs > existingTs) {
          await os.put(item as never);
        }
      }
      await tx.done;
    }
  }
}

const mirrorQueues = new Map<string, Promise<void>>();

export function mirrorStoreToDesktop(
  name: 'factories' | 'runs' | 'logs' | 'artifacts' | 'users'
): Promise<void> {
  const desktop = getDesktopAPI();
  if (!desktop) return Promise.resolve();
  const prev = mirrorQueues.get(name) ?? Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(async () => {
      const db = await getDB();
      const all = await db.getAll(name);
      await desktop.store.write(name, all);
    });
  mirrorQueues.set(name, next);
  return next;
}

function isQuotaError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'QuotaExceededError';
}

// --- Factories ---

export async function listFactories(ownerId?: string): Promise<Factory[]> {
  await hydrateDesktopStore();
  const db = await getDB();
  const all = await db.getAll('factories');
  const scope = ownerId ?? 'guest';
  return all
    .filter((f) => (f.ownerId ?? 'guest') === scope)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getFactory(id: string): Promise<Factory | undefined> {
  await hydrateDesktopStore();
  const db = await getDB();
  return db.get('factories', id);
}

export async function saveFactory(factory: Factory): Promise<void> {
  const db = await getDB();
  await db.put('factories', { ...factory, updatedAt: Date.now() });
  void mirrorStoreToDesktop('factories');
}

export async function deleteFactory(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('factories', id);
  void mirrorStoreToDesktop('factories');
}

// --- Runs ---

export async function listRunsForFactory(factoryId: string): Promise<RunState[]> {
  const db = await getDB();
  const runs = await db.getAllFromIndex('runs', 'by-factory', factoryId);
  return runs.sort((a, b) => b.startedAt - a.startedAt);
}

export async function listAllRuns(): Promise<RunState[]> {
  const db = await getDB();
  const runs = await db.getAll('runs');
  return runs.sort((a, b) => b.startedAt - a.startedAt);
}

export async function getRun(runId: string): Promise<RunState | undefined> {
  const db = await getDB();
  return db.get('runs', runId);
}

export async function saveRun(run: RunState): Promise<void> {
  const db = await getDB();
  try {
    await db.put('runs', run);
  } catch (err) {
    if (isQuotaError(err)) {
      await pruneOldRuns(run.factoryId, 10);
      await db.put('runs', run);
    } else {
      throw err;
    }
  }
  void mirrorStoreToDesktop('runs');
}

export async function deleteRunData(runId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['runs', 'logs', 'artifacts'], 'readwrite');
  await tx.objectStore('runs').delete(runId);

  const logKeys = await tx.objectStore('logs').index('by-run').getAllKeys(runId);
  for (const k of logKeys) {
    await tx.objectStore('logs').delete(k);
  }

  const artKeys = await tx.objectStore('artifacts').index('by-run').getAllKeys(runId);
  for (const k of artKeys) {
    await tx.objectStore('artifacts').delete(k);
  }
  await tx.done;
}

// --- Logs ---

export async function appendLog(entry: RunLogEntry): Promise<void> {
  const db = await getDB();
  await db.put('logs', entry);
  void mirrorStoreToDesktop('logs');
}

export async function getLogsForRun(runId: string): Promise<RunLogEntry[]> {
  const db = await getDB();
  const logs = await db.getAllFromIndex('logs', 'by-run', runId);
  return logs.sort((a, b) => a.timestamp - b.timestamp);
}

// --- Artifacts ---

export async function saveArtifact(runId: string, artifact: ArtifactFile): Promise<void> {
  const db = await getDB();
  const stored: StoredArtifact = {
    ...artifact,
    id: `${runId}::${artifact.path}`,
    runId,
  };
  await db.put('artifacts', stored);
  void mirrorStoreToDesktop('artifacts');
}

export async function getArtifactsForRun(runId: string): Promise<ArtifactFile[]> {
  const db = await getDB();
  const rows = await db.getAllFromIndex('artifacts', 'by-run', runId);
  return rows
    .map(({ id: _id, runId: _runId, ...rest }) => rest)
    .sort((a, b) => a.path.localeCompare(b.path));
}

export async function clearArtifactsAndLogsForRun(runId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['logs', 'artifacts'], 'readwrite');
  const logKeys = await tx.objectStore('logs').index('by-run').getAllKeys(runId);
  for (const k of logKeys) await tx.objectStore('logs').delete(k);
  const artKeys = await tx.objectStore('artifacts').index('by-run').getAllKeys(runId);
  for (const k of artKeys) await tx.objectStore('artifacts').delete(k);
  await tx.done;
}

export async function pruneOldRuns(factoryId: string, keepCount = 25): Promise<number> {
  const runs = await listRunsForFactory(factoryId);
  if (runs.length <= keepCount) return 0;
  const toDelete = runs.slice(keepCount);
  for (const r of toDelete) {
    await deleteRunData(r.id);
  }
  return toDelete.length;
}
