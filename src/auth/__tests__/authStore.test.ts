import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { listFactories, resetDBCacheForTests, saveFactory } from '../../storage/db';
import { createDefaultFactory } from '../../data/defaultBlueprint';
import {
  consumePendingOAuth,
  derivePkceChallenge,
  generateOAuthState,
  generatePkceVerifier,
  getActiveSessionUser,
  loginUser,
  loginWithOAuthProfile,
  logoutUser,
  registerUser,
  savePendingOAuth,
} from '../authStore';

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

  it('isolates factories per ownerId in IndexedDB', async () => {
    const fA = { ...createDefaultFactory('User A Factory'), ownerId: 'user-a' };
    const fB = { ...createDefaultFactory('User B Factory'), ownerId: 'user-b' };
    const fGuest = createDefaultFactory('Guest Factory');
    await saveFactory(fA);
    await saveFactory(fB);
    await saveFactory(fGuest);

    const listA = await listFactories('user-a');
    const listB = await listFactories('user-b');
    const listGuest = await listFactories('guest');

    expect(listA.map((f) => f.name)).toEqual(['User A Factory']);
    expect(listB.map((f) => f.name)).toEqual(['User B Factory']);
    expect(listGuest.map((f) => f.name)).toEqual(['Guest Factory']);
  });

  it('supports Google and GitHub OAuth profile sign-in', async () => {
    const googleUser = await loginWithOAuthProfile('google', {
      name: 'Grace Hopper',
      email: 'grace@gmail.com',
    });
    expect(googleUser.provider).toBe('google');
    expect(getActiveSessionUser()?.email).toBe('grace@gmail.com');

    const ghUser = await loginWithOAuthProfile('github', {
      name: 'octocat',
      email: 'octocat@users.noreply.github.com',
    });
    expect(ghUser.provider).toBe('github');
    expect(getActiveSessionUser()?.name).toBe('octocat');
  });

  it('prevents cross-provider account takeover and enforces PKCE/state validation', async () => {
    const email = `protected-${Date.now()}@rolegraph.dev`;
    await registerUser('Owner', email, 'strongPass123');
    logoutUser();

    await expect(
      loginWithOAuthProfile('google', { name: 'Attacker', email })
    ).rejects.toThrow('already exists using local sign-in');

    // PKCE + state test
    const memSess: Record<string, string> = {};
    if (typeof globalThis.sessionStorage === 'undefined') {
      Object.defineProperty(globalThis, 'sessionStorage', {
        value: {
          getItem: (k: string) => memSess[k] ?? null,
          setItem: (k: string, v: string) => {
            memSess[k] = String(v);
          },
          removeItem: (k: string) => {
            delete memSess[k];
          },
        },
      });
    }

    const state = generateOAuthState();
    const verifier = generatePkceVerifier();
    const challenge = await derivePkceChallenge(verifier);
    expect(challenge.length).toBeGreaterThan(20);
    expect(challenge).not.toBe(verifier);

    savePendingOAuth({ provider: 'google', state, verifier });
    expect(() => consumePendingOAuth('wrong-state')).toThrow('state mismatch');

    savePendingOAuth({ provider: 'google', state, verifier });
    const consumed = consumePendingOAuth(state);
    expect(consumed.verifier).toBe(verifier);
  });
});
