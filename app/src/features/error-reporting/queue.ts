import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppErrorReport } from '@bevi/shared';
import { isApiError } from '@bevi/shared';
import type { CrashReport } from '@/lib/crashReporting';
import { scrubText } from '@/lib/crashScrub';

const PREFIX = 'bevi.errors.v1.';
const ENABLED_KEY = 'bevi.errors.enabled';
const TTL = 24 * 60 * 60 * 1000;
const RETRIES = [1000, 5000, 30000, 60000];
interface Pending { report: AppErrorReport; attempts: number; nextAt: number }
type Context = Pick<AppErrorReport, 'appVersion' | 'build' | 'runtimeVersion' | 'platform'>;
const SOURCES = ['query', 'mutation', 'render', 'unhandled', 'rejection', 'test'];

export function createErrorQueue(send: (report: AppErrorReport) => Promise<string>, context: Context) {
  let owner: string | null | undefined = undefined, generation = 0, enabled = true, disposed = false;
  let bootstrapReports: CrashReport[] = [];
  let preferenceReady = false;
  let restoring = false;
  let pending: Pending[] = [], busy = false;
  let writes: Promise<unknown> = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const seen = new Map<string, number>();
  function persist() {
    const mine = generation, who = owner, value = JSON.stringify(pending);
    writes = writes.catch(() => undefined).then(async () => {
      if (who && mine === generation) await AsyncStorage.setItem(PREFIX + who, value);
    });
    // No storage failure is allowed to trigger a reporting loop.
    void writes.catch(() => undefined);
    return writes;
  }
  async function setOwner(next: string | null) {
    if (next === owner || disposed) return;
    const mine = ++generation;
    const early = owner === undefined ? bootstrapReports : [];
    bootstrapReports = [];
    owner = next; pending = []; seen.clear(); clearTimeout(timer);
    restoring = true;
    try {
      if (!preferenceReady) await loadEnabled();
      await writes.catch(() => undefined);
      const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(PREFIX) && k !== PREFIX + next);
      await AsyncStorage.multiRemove(keys);
      if (!next) { restoring = false; return; }
      const raw = await AsyncStorage.getItem(PREFIX + next);
      if (mine !== generation) return;
      const restored: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(restored) && enabled) pending = restored.filter((p: Pending) => p?.report && typeof p.report.id === 'string'
        && Number.isFinite(Date.parse(p.report.capturedAt)) && Date.now() - Date.parse(p.report.capturedAt) < TTL
        && Date.parse(p.report.capturedAt) <= Date.now() && Number.isInteger(p.attempts) && p.attempts >= 0 && p.attempts <= RETRIES.length
        && Number.isFinite(p.nextAt)).slice(-20);
      await persist().catch(() => undefined);
      if (mine === generation) {
        restoring = false;
        const all = [...early, ...bootstrapReports]; bootstrapReports = [];
        if (enabled) all.forEach(capture);
        void flush();
      }
    } catch {
      if (mine === generation) {
        restoring = false;
        const all = [...early, ...bootstrapReports]; bootstrapReports = [];
        if (enabled && owner) all.forEach(capture);
      }
    }
  }
  async function setEnabled(next: boolean) {
    preferenceReady = true;
    enabled = next;
    if (!next) { generation++; pending = []; seen.clear(); clearTimeout(timer); }
    await AsyncStorage.setItem(ENABLED_KEY, next ? 'true' : 'false');
    if (!next) {
      bootstrapReports = [];
      await writes.catch(() => undefined);
      await AsyncStorage.multiRemove((await AsyncStorage.getAllKeys()).filter(k => k.startsWith(PREFIX)));
    }
  }
  async function loadEnabled() {
    try { enabled = await AsyncStorage.getItem(ENABLED_KEY) !== 'false'; } catch { enabled = false; }
    preferenceReady = true;
    if (owner !== undefined && !restoring) {
      const early = bootstrapReports;
      bootstrapReports = [];
      if (owner && enabled) early.forEach(capture);
    }
    return enabled;
  }
  function capture(crash: CrashReport) {
    if (restoring && enabled && !disposed) { bootstrapReports.push(crash); bootstrapReports = bootstrapReports.slice(-5); return; }
    if (!preferenceReady && !disposed) { bootstrapReports.push(crash); bootstrapReports = bootstrapReports.slice(-5); return; }
    if (owner === undefined && enabled && !disposed) { bootstrapReports.push(crash); bootstrapReports = bootstrapReports.slice(-5); return; }
    if (!enabled || !owner || disposed) return;
    const source = (SOURCES.includes(crash.source ?? '') ? crash.source : 'unhandled') as AppErrorReport['source'];
    const name = scrubText(crash.name).slice(0, 100), message = scrubText(crash.message).slice(0, 1000);
    const signature = `${source}:${name}:${message}`;
    const now = Date.now();
    if (now - (seen.get(signature) ?? 0) < 60000) return;
    seen.set(signature, now);
    if (seen.size > 100) seen.delete(seen.keys().next().value!);
    const report: AppErrorReport = { ...context, id: `${now.toString(36)}-${Math.random().toString(36).slice(2)}-error`,
      capturedAt: new Date(now).toISOString(), name, message, source,
      ...(crash.stack ? { stack: scrubText(crash.stack).slice(0, 4000) } : {}) };
    pending.push({ report, attempts: 0, nextAt: now });
    pending = pending.slice(-20);
    void persist().then(() => flush(), () => flush());
  }
  async function flush() {
    if (busy || restoring || !preferenceReady || !enabled || !owner || disposed) return;
    busy = true;
    const mine = generation;
    try {
      pending = pending.filter(p => Date.now() - Date.parse(p.report.capturedAt) < TTL);
      for (const item of [...pending]) {
        if (mine !== generation || disposed) break;
        if (item.nextAt > Date.now()) continue;
        try {
          await send(item.report);
          if (mine === generation) pending = pending.filter(p => p !== item);
        } catch (error) {
          if (mine !== generation) break;
          const retryable = !isApiError(error) || ['network','rate_limited','unknown'].includes(error.code);
          if (!retryable || item.attempts >= RETRIES.length) pending = pending.filter(p => p !== item);
          else { item.nextAt = Date.now() + RETRIES[item.attempts]!; item.attempts++; }
        }
      }
      if (mine === generation) await persist().catch(() => undefined);
    } finally {
      busy = false;
      clearTimeout(timer);
      if (!disposed && pending.length && enabled && owner) {
        timer = setTimeout(() => void flush(), Math.max(1000, Math.min(...pending.map(p => p.nextAt)) - Date.now()));
      }
    }
  }
  function dispose() { disposed = true; generation++; clearTimeout(timer); }
  async function drainWrites() { await writes.catch(() => undefined); }
  return { capture, flush, setOwner, setEnabled, loadEnabled, dispose, drainWrites };
}
