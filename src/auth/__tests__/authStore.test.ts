import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDBCacheForTests } from '../../storage/db';
import { getActiveSessionUser, loginUser, logoutUser, registerUser } from '../authStore';

// Minimal localStorage polyfill for Node test environment
const memStorage: Record<string, string> = {};
if (typeof globalThis.localStorage === 'undefined') {
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => memStorage[k] ?? null,
      setItem: (k: string, v: string) => {
        memStorage[k] = String(v);
      },
      removeItem: (k: string) => {
        delete memStorage[k];
      },
    },
  });
}

describe('Auth Store (WebCrypto PBKDF2 + IndexedDB)', () => {
  beforeEach(() => {
    resetDBCacheForTests();
    logoutUser();
  });

  it('registers a user, stores salted PBKDF2 hash, logs in, and logs out', async () => {
    const email = `ceo-${Date.now()}@rolegraph.dev`;
    const user = await registerUser('Ada Lovelace', email, 'secret123');
    expect(user.name).toBe('Ada Lovelace');
    expect(user.email).toBe(email);
    expect(getActiveSessionUser()?.email).toBe(email);

    logoutUser();
    expect(getActiveSessionUser()).toBeNull();

    const loggedIn = await loginUser(email, 'secret123');
    expect(loggedIn.id).toBe(user.id);
    expect(getActiveSessionUser()?.id).toBe(user.id);

    await expect(loginUser(email, 'wrong-password')).rejects.toThrow('Invalid email or password');
    await expect(registerUser('Dup', email, 'secret123')).rejects.toThrow('already exists');
  });
});
