import {
  getDB,
  hydrateDesktopStore,
  mirrorStoreToDesktop,
  type StoredUser,
} from '../storage/db';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  provider?: 'local' | 'google' | 'github';
  createdAt: number;
}

const SESSION_KEY = 'rolegraph:authSession';

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function hashPassword(password: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: 120_000,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return toBase64(new Uint8Array(bits));
}

function toAuthUser(u: StoredUser): AuthUser {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    provider: u.provider ?? 'local',
    createdAt: u.createdAt,
  };
}

export function getActiveSessionUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

function saveSessionUser(user: AuthUser | null): void {
  try {
    if (user) localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export async function registerUser(
  name: string,
  email: string,
  password: string
): Promise<AuthUser> {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanName) throw new Error('Name is required.');
  if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Valid email is required.');
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');

  await hydrateDesktopStore();
  const db = await getDB();
  const existing = await db.getFromIndex('users', 'by-email', cleanEmail);
  if (existing) {
    throw new Error('An account with this email already exists.');
  }

  const salt = new Uint8Array(new ArrayBuffer(16));
  crypto.getRandomValues(salt);
  const passwordHash = await hashPassword(password, salt);

  const stored: StoredUser = {
    id: crypto.randomUUID(),
    name: cleanName,
    email: cleanEmail,
    salt: toBase64(salt),
    passwordHash,
    createdAt: Date.now(),
  };

  await db.put('users', stored);
  void mirrorStoreToDesktop('users');
  const session = toAuthUser(stored);
  saveSessionUser(session);
  return session;
}

export async function loginUser(email: string, password: string): Promise<AuthUser> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new Error('Email and password are required.');
  }

  await hydrateDesktopStore();
  const db = await getDB();
  const stored = await db.getFromIndex('users', 'by-email', cleanEmail);
  if (!stored) {
    throw new Error('Invalid email or password.');
  }

  const salt = fromBase64(stored.salt);
  const candidateHash = await hashPassword(password, salt);
  if (candidateHash !== stored.passwordHash) {
    throw new Error('Invalid email or password.');
  }

  const session = toAuthUser(stored);
  saveSessionUser(session);
  return session;
}

export function logoutUser(): void {
  saveSessionUser(null);
}

export async function loginWithOAuthProfile(
  provider: 'google' | 'github',
  profile: { name: string; email: string }
): Promise<AuthUser> {
  const cleanEmail = profile.email.trim().toLowerCase();
  const cleanName = profile.name.trim() || cleanEmail.split('@')[0];
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('A valid email address is required.');
  }

  await hydrateDesktopStore();
  const db = await getDB();
  let stored = await db.getFromIndex('users', 'by-email', cleanEmail);

  if (stored && (stored.provider ?? 'local') !== provider) {
    throw new Error(
      `An account with "${cleanEmail}" already exists using ${stored.provider ?? 'local'} sign-in.`
    );
  }

  if (!stored) {
    stored = {
      id: crypto.randomUUID(),
      name: cleanName,
      email: cleanEmail,
      provider,
      salt: '',
      passwordHash: '',
      createdAt: Date.now(),
    };
    await db.put('users', stored);
    void mirrorStoreToDesktop('users');
  }

  const session = toAuthUser(stored);
  saveSessionUser(session);
  return session;
}

const OAUTH_PENDING_KEY = 'rolegraph:pendingOAuth';

function toBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function generateOAuthState(): string {
  const bytes = new Uint8Array(new ArrayBuffer(24));
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export function generatePkceVerifier(): string {
  const bytes = new Uint8Array(new ArrayBuffer(32));
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export async function derivePkceChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toBase64Url(new Uint8Array(digest));
}

export function savePendingOAuth(record: {
  provider: 'google' | 'github';
  state: string;
  verifier: string;
}): void {
  try {
    sessionStorage.setItem(OAUTH_PENDING_KEY, JSON.stringify(record));
  } catch {
    // ignore
  }
}

export function consumePendingOAuth(returnedState: string): {
  provider: 'google' | 'github';
  state: string;
  verifier: string;
} {
  const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(OAUTH_PENDING_KEY) : null;
  if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(OAUTH_PENDING_KEY);
  if (!raw) throw new Error('Missing OAuth state session.');
  const parsed = JSON.parse(raw) as {
    provider: 'google' | 'github';
    state: string;
    verifier: string;
  };
  if (!returnedState || parsed.state !== returnedState) {
    throw new Error('OAuth state mismatch (CSRF check failed).');
  }
  return parsed;
}
