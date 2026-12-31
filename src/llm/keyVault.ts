import type { ProviderId } from '../types/factory';
import { getDesktopAPI } from '../electron/bridge';

export type KeyProvider = Exclude<ProviderId, 'demo'>;

const ENCRYPTED_STORAGE_KEY = 'rolegraph:encryptedKeys';

// In-memory session-only key stores (never written to logs, exports, or WebContainer)
const sessionKeys: Partial<Record<KeyProvider, string>> = {};
const nodeSessionKeys: Record<string, string> = {};

interface EncryptedPayload {
  v: 1;
  salt: string;
  iv: string;
  ciphertext: string;
}

interface VaultData {
  providers: Partial<Record<KeyProvider, string>>;
  nodes: Record<string, string>;
}

function toBase64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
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

async function deriveAesKey(passphrase: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 120_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function syncDesktopVault(): Promise<void> {
  const desktop = getDesktopAPI();
  if (!desktop) return;
  try {
    await desktop.vault.save({
      providers: { ...sessionKeys } as Record<string, string>,
      nodes: { ...nodeSessionKeys },
    });
  } catch {
    // ignore
  }
}

export async function initDesktopVault(): Promise<boolean> {
  const desktop = getDesktopAPI();
  if (!desktop) return false;
  try {
    const data = await desktop.vault.load();
    for (const [k, v] of Object.entries(data.providers ?? {})) {
      if (v) sessionKeys[k as KeyProvider] = v;
    }
    for (const [nid, v] of Object.entries(data.nodes ?? {})) {
      if (v) nodeSessionKeys[nid] = v;
    }
    return true;
  } catch {
    return false;
  }
}

export function setSessionKey(provider: KeyProvider, key: string): void {
  const trimmed = key.trim();
  if (trimmed) {
    sessionKeys[provider] = trimmed;
  } else {
    delete sessionKeys[provider];
  }
  void syncDesktopVault();
}

export function getSessionKey(provider: KeyProvider): string | undefined {
  return sessionKeys[provider];
}

export function removeSessionKey(provider: KeyProvider): void {
  delete sessionKeys[provider];
  void syncDesktopVault();
}

export function setNodeSessionKey(nodeId: string, key: string): void {
  const trimmed = key.trim();
  if (trimmed) {
    nodeSessionKeys[nodeId] = trimmed;
  } else {
    delete nodeSessionKeys[nodeId];
  }
  void syncDesktopVault();
}

export function getNodeSessionKey(nodeId: string): string | undefined {
  return nodeSessionKeys[nodeId];
}

export function removeNodeSessionKey(nodeId: string): void {
  delete nodeSessionKeys[nodeId];
  void syncDesktopVault();
}

export function hasEncryptedSavedKeys(): boolean {
  try {
    return Boolean(localStorage.getItem(ENCRYPTED_STORAGE_KEY));
  } catch {
    return false;
  }
}

export function clearEncryptedSavedKeys(): void {
  try {
    localStorage.removeItem(ENCRYPTED_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function saveKeysEncrypted(passphrase: string): Promise<void> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Passphrase must be at least 4 characters.');
  }
  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);
  const aesKey = await deriveAesKey(passphrase, salt);
  const vaultData: VaultData = {
    providers: { ...sessionKeys },
    nodes: { ...nodeSessionKeys },
  };
  const plaintext = new TextEncoder().encode(JSON.stringify(vaultData));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, plaintext);
  const payload: EncryptedPayload = {
    v: 1,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(ciphertext),
  };
  localStorage.setItem(ENCRYPTED_STORAGE_KEY, JSON.stringify(payload));
}

export async function unlockEncryptedKeys(
  passphrase: string
): Promise<Partial<Record<KeyProvider, string>>> {
  const raw = localStorage.getItem(ENCRYPTED_STORAGE_KEY);
  if (!raw) throw new Error('No encrypted keys saved on this device.');
  const payload = JSON.parse(raw) as EncryptedPayload;
  if (payload.v !== 1) throw new Error('Unsupported encrypted key format.');

  const salt = fromBase64(payload.salt);
  const iv = fromBase64(payload.iv);
  const ciphertext = fromBase64(payload.ciphertext);
  const aesKey = await deriveAesKey(passphrase, salt);

  try {
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, ciphertext);
    const parsed = JSON.parse(new TextDecoder().decode(decrypted)) as
      | VaultData
      | Partial<Record<KeyProvider, string>>;

    if ('providers' in parsed && parsed.providers) {
      for (const [k, v] of Object.entries(parsed.providers)) {
        if (v) sessionKeys[k as KeyProvider] = v;
      }
      if (parsed.nodes) {
        for (const [nid, v] of Object.entries(parsed.nodes)) {
          if (v) nodeSessionKeys[nid] = v;
        }
      }
    } else {
      const legacy = parsed as Partial<Record<KeyProvider, string>>;
      if (legacy.gemini) sessionKeys.gemini = legacy.gemini;
      if (legacy.claude) sessionKeys.claude = legacy.claude;
      if (legacy.openai) sessionKeys.openai = legacy.openai;
      if (legacy.openai_compat) sessionKeys.openai_compat = legacy.openai_compat;
    }

    return { ...sessionKeys };
  } catch {
    throw new Error('Incorrect passphrase or corrupted key data.');
  }
}

export function maskApiKey(key?: string): string {
  if (!key) return '';
  if (key.length <= 10) return '••••••••';
  return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

export function redactSecrets(text: string): string {
  if (!text) return text;
  let out = text;
  const allSecrets = [
    ...Object.values(sessionKeys),
    ...Object.values(nodeSessionKeys),
  ].filter((v): v is string => Boolean(v && v.length >= 6));

  for (const secret of allSecrets) {
    out = out.split(secret).join('[REDACTED_KEY]');
  }
  return out;
}
