import type { AuthStorageAdapter } from '@bevi/api';

const PREFIX = 'bevi:founders:v1:';
/** Tab-scoped session only. Never reads the app's localStorage session or stores passwords. */
export function dashboardStorage(storage: Storage | null): { adapter: AuthStorageAdapter; storageKey: string; clear: () => void; forgetMemory: () => void } {
  // auth-js broadcasts on its storageKey even with a sessionStorage adapter. A
  // fresh page key prevents another tab's auth event from disagreeing with this
  // tab's stored credentials. Persistence is still stable across page reloads.
  const nonce = new Uint8Array(16);
  crypto.getRandomValues(nonce);
  const storageKey = `bevi-founders-${Array.from(nonce, b => b.toString(16).padStart(2, '0')).join('')}`;
  const persistedKey = (key: string) => PREFIX + (key === storageKey ? 'session'
    : key === `${storageKey}-user` ? 'session-user'
    : key === `${storageKey}-code-verifier` ? 'session-code-verifier' : key);
  const memory = new Map<string, string>();
  let memoryOnly = storage === null;
  const adapter: AuthStorageAdapter = {
    getItem(key) {
      if (!memoryOnly) {
        // A missing persisted key is an explicit removal, never an invitation
        // to resurrect a cached credential after sign-out in another page.
        try {
          const value = storage!.getItem(persistedKey(key));
          if (value === null) memory.delete(key);
          else memory.set(key, value);
          return value;
        }
        catch { memoryOnly = true; }
      }
      return memory.get(key) ?? null;
    },
    setItem(key, value) {
      memory.set(key, value);
      if (!memoryOnly) {
        try { storage!.setItem(persistedKey(key), value); } catch { memoryOnly = true; }
      }
    },
    removeItem(key) {
      memory.delete(key);
      try { storage?.removeItem(persistedKey(key)); } catch { /* Storage may be disabled. */ }
    },
  };
  return { adapter, storageKey, forgetMemory: () => { memory.clear(); }, clear() {
    memory.clear();
    if (!storage) return;
    try {
      const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((key): key is string => key?.startsWith(PREFIX) === true);
      for (const key of keys) storage.removeItem(key);
    } catch { /* Access-disabled storage cannot be read by this tab either. */ }
  } };
}

export function downloadCsv(csv: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
