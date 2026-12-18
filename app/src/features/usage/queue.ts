import type { UsageEvent, UsageReceipt } from '@bevi/shared';
import { safeUsageEvent, usageErrorCode, usageId, type UsageCapture } from './events';

export const USAGE_QUEUE_KEY = 'bevi.usage.queue.v1';
export const USAGE_ENABLED_KEY = 'bevi.usage.enabled';
export const USAGE_TTL = 7*24*60*60*1000;
export const USAGE_LIMIT = 300;
const SESSION_IDLE = 30*60*1000;
interface Storage { getItem(key: string): Promise<string | null>; setItem(key: string,value: string): Promise<unknown>; removeItem(key: string): Promise<unknown> }
interface Options {
  storage: Storage;
  send(events: readonly UsageEvent[],expectedUserId: string): Promise<UsageReceipt>;
  context: Pick<UsageEvent,'platform'|'appVersion'|'build'>;
  now?: () => number;
  uuid?: () => string;
}
/** Best-effort bounded queue. No event data, credentials or errors are logged. */
export function createUsageQueue({ storage,send,context,now = Date.now,uuid = usageId }: Options) {
  let owner: string | null | undefined, generation=0, enabled=false, ready=false, disposed=false, visible=false;
  let pending: UsageEvent[]=[], dropped=0, attempts=0, failures=0, busy=false;
  let session: { id: string; last: number } | null=null;
  let writes: Promise<unknown>=Promise.resolve(), timer: ReturnType<typeof setTimeout> | undefined;
  let preference: Promise<boolean> | null=null, preferenceVersion=0;
  function persist() {
    const mine=generation, who=owner;
    const value=JSON.stringify({ owner: who, events: pending, dropped, attempts, session });
    writes=writes.catch(() => undefined).then(async () => {
      if (mine!==generation || disposed) return;
      if (who && enabled) await storage.setItem(USAGE_QUEUE_KEY,value);
      else await storage.removeItem(USAGE_QUEUE_KEY);
    });
    void writes.catch(() => undefined);
    return writes;
  }
  function schedule(delay=1500) {
    if (timer || disposed || !enabled || !ready || !owner) return;
    timer=setTimeout(() => { timer=undefined; void flush(); },delay);
  }
  function prune() {
    const kept=pending.filter(e => now()-Date.parse(e.occurredAt)<USAGE_TTL && Date.parse(e.occurredAt)<=now()+300000);
    dropped+=pending.length-kept.length;
    pending=kept;
  }
  function append(e: UsageEvent) {
    const safe=safeUsageEvent(e);
    if (!safe) { dropped++; return; }
    prune(); pending.push(safe);
    if (pending.length>USAGE_LIMIT) { dropped+=pending.length-USAGE_LIMIT; pending=pending.slice(-USAGE_LIMIT); }
    void persist(); schedule();
  }
  const begin = (activity = true): UsageCapture => {
    if (!enabled || !ready || !owner || !visible || disposed) return () => {};
    const mine=generation, ts=now();
    if (activity && (!session || ts-session.last>=SESSION_IDLE)) session={ id: uuid(),last: ts };
    if (activity && session) session.last=ts;
    const sid=session?.id ?? uuid();
    return (name,properties={},flowId) => {
      if (mine!==generation || !owner || !enabled || disposed) return;
      // Attribute a settled result to its initiating visible interaction. A
      // suspended app cannot create a new visit when its promise finally settles.
      append({ schemaVersion: 1,id: uuid(),sessionId: sid,occurredAt: new Date(ts).toISOString(),...context,
        name,properties,...(flowId ? { flowId } : {}) });
    };
  };
  async function loadEnabled(): Promise<boolean> {
    if (!preference) {
      const v=preferenceVersion;
      preference=storage.getItem(USAGE_ENABLED_KEY).then(value => {
        if (v===preferenceVersion) enabled=value==='true'; return enabled;
      },() => { if (v===preferenceVersion) enabled=false; return enabled; });
    }
    await preference; return enabled;
  }
  async function setOwner(next: string | null) {
    if (disposed || next===owner) return;
    const restore=owner===undefined, mine=++generation;
    owner=next; ready=false; pending=[]; dropped=0; attempts=0; failures=0; session=null;
    clearTimeout(timer); timer=undefined;
    try {
      await loadEnabled(); await writes.catch(() => undefined);
      if (mine!==generation || disposed) return;
      if (restore && next && enabled) {
        const raw=await storage.getItem(USAGE_QUEUE_KEY);
        if (mine!==generation || disposed) return;
        const saved=raw && raw.length<524288 ? JSON.parse(raw) : null;
        if (saved?.owner===next && Array.isArray(saved.events)) {
          pending=saved.events.map(safeUsageEvent).filter((e: UsageEvent | null): e is UsageEvent => e!==null).slice(-USAGE_LIMIT);
          dropped=Math.max(0,saved.events.length-pending.length)+(Number.isSafeInteger(saved.dropped) ? Math.min(10000,Math.max(0,saved.dropped)) : 0);
          attempts=Number.isSafeInteger(saved.attempts) ? Math.min(10000,Math.max(0,saved.attempts)) : 0;
          if (typeof saved.session?.id==='string' && /^[\da-f-]{36}$/i.test(saved.session.id)
            && Number.isFinite(saved.session.last) && saved.session.last<=now() && now()-saved.session.last<SESSION_IDLE) session={ id: saved.session.id,last: saved.session.last };
          prune();
        }
      }
    } catch { /* Storage unavailable: use bounded memory only. */ }
    if (mine!==generation || disposed) return;
    ready=true; void persist();
    if (visible) begin()('foreground');
    schedule();
  }
  async function setEnabled(next: boolean) {
    if (disposed) return;
    const version = ++preferenceVersion;
    generation++;
    // Stop immediately. Never accept or replay events while opt-in is being saved.
    enabled = false;
    ready = true;
    session = null;
    clearTimeout(timer);
    timer = undefined;
    if (!next) {
      pending = [];
      dropped = attempts = failures = 0;
    }

    // Serialize preference and queue writes so a slow opt-in cannot undo a later opt-out.
    const change = writes.catch(() => undefined).then(async () => {
      if (next) {
        if (version !== preferenceVersion) return;
        await storage.setItem(USAGE_ENABLED_KEY, 'true');
      } else {
        try {
          await storage.setItem(USAGE_ENABLED_KEY, 'false');
        } catch {
          // A full store can still allow deletion. A missing preference is off.
          await storage.removeItem(USAGE_ENABLED_KEY);
        } finally {
          await storage.removeItem(USAGE_QUEUE_KEY);
        }
      }
      if (version !== preferenceVersion || disposed) return;
      enabled = next;
      if (next && visible) begin()('foreground');
    });
    writes = change;
    preference = change.then(() => enabled, () => false);
    await change;
  }
  function setVisible(next: boolean) {
    if (visible===next || disposed) return;
    visible=next;
    if (next) { begin()('foreground'); schedule(); }
    else void persist();
  }
  async function flush() {
    if (disposed || busy || !enabled || !ready || !owner) return;
    clearTimeout(timer); timer=undefined;
    prune();
    if ((dropped || attempts) && !pending.some(e => e.name==='delivery_health')) {
      const report: UsageEvent={ schemaVersion: 1,id: uuid(),sessionId: session?.id ?? uuid(),occurredAt: new Date(now()).toISOString(),
        ...context,name:'delivery_health',properties:{ dropped: Math.min(10000,dropped),attempts: Math.min(10000,attempts) } };
      dropped=0; attempts=0; append(report);
    }
    if (!pending.length) { void persist(); return; }
    const mine=generation, who=owner, batch=pending.slice(0,50);
    busy=true;
    try {
      const result=await send(batch,who);
      if (mine!==generation || disposed) return;
      const accepted=new Set(result.acceptedIds);
      const sent=new Set(batch.map(e => e.id));
      pending=pending.filter(e => !(sent.has(e.id) && accepted.has(e.id)));
      failures=0;
      if (!batch.some(e => accepted.has(e.id))) { attempts++; failures++; }
    } catch (error) {
      if (mine!==generation || disposed) return;
      if ((error as { code?: string })?.code === 'unsupported') {
        const sent = new Set(batch.map(e => e.id));
        pending = pending.filter(e => !sent.has(e.id));
        return;
      }
      attempts++; failures++;
      if (usageErrorCode(error)==='validation') {
        const rejected=new Set(batch.map(e => e.id));
        pending=pending.filter(e => !rejected.has(e.id)); dropped+=batch.length;
      }
    } finally {
      busy=false;
      if (!disposed) {
        void persist();
        if (pending.length || dropped || attempts) schedule(Math.min(300000,1000*2**Math.min(failures,9)));
      }
    }
  }
  function dispose() { disposed=true; generation++; clearTimeout(timer); timer=undefined; }
  return { begin,loadEnabled,setEnabled,setOwner,setVisible,flush,dispose,drainWrites: async () => { await writes.catch(() => undefined); } };
}
