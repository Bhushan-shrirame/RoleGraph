const MEMORY_PREFIX = 'rolegraph:memory:';
const inMemoryFallback = new Map<string, string>();

function getStorage(): Storage | null {
  try {
    if (
      typeof globalThis.localStorage !== 'undefined' &&
      typeof globalThis.localStorage.getItem === 'function' &&
      typeof globalThis.localStorage.setItem === 'function'
    ) {
      return globalThis.localStorage;
    }
  } catch {
    // ignore
  }
  return null;
}

export function loadFactoryMemory(factoryId: string): string {
  const storage = getStorage();
  if (storage) {
    try {
      const val = storage.getItem(`${MEMORY_PREFIX}${factoryId}`);
      if (val !== null) return val;
    } catch {
      // fall through to in-memory
    }
  }
  return inMemoryFallback.get(factoryId) ?? '';
}

export function saveFactoryMemory(factoryId: string, content: string): void {
  if (!content.trim()) {
    inMemoryFallback.delete(factoryId);
  } else {
    inMemoryFallback.set(factoryId, content);
  }
  const storage = getStorage();
  if (storage) {
    try {
      if (!content.trim()) {
        storage.removeItem(`${MEMORY_PREFIX}${factoryId}`);
      } else {
        storage.setItem(`${MEMORY_PREFIX}${factoryId}`, content);
      }
    } catch {
      // ignore storage quota errors
    }
  }
}

export function appendFactoryMemory(factoryId: string, entry: string): string {
  const current = loadFactoryMemory(factoryId).trim();
  const next = current ? `${current}\n\n${entry.trim()}` : entry.trim();
  saveFactoryMemory(factoryId, next);
  return next;
}
