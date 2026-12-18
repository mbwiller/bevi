import { ApiError, type UsageEvent } from '@bevi/shared';
import { createUsageQueue, USAGE_ENABLED_KEY, USAGE_LIMIT, USAGE_QUEUE_KEY, USAGE_TTL } from '../queue';
import { safeUsageEvent } from '../events';

const owner = '00000000-0000-4000-8000-000000003931';
const other = '00000000-0000-4000-8000-000000003932';
const context = { platform: 'ios' as const, appVersion: '0.1.0', build: '13' };
let t: number, serial: number;
let store: Map<string,string>;
const uuid = () => `00000000-0000-4000-8000-${String(++serial).padStart(12,'0')}`;
const storage = { getItem: async (key: string) => store.get(key) ?? null,
  setItem: async (key: string,value: string) => { store.set(key,value); }, removeItem: async (key: string) => { store.delete(key); } };
const receipt = async (events: readonly UsageEvent[],_owner: string) => ({ acceptedIds: events.map(e => e.id), receivedAt: new Date(t).toISOString() });
beforeEach(() => { jest.useFakeTimers(); t=Date.parse('2026-12-08T12:00:00Z'); serial=0; store=new Map(); });
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });
async function fixture(send=jest.fn(receipt)) {
  store.set(USAGE_ENABLED_KEY,'true');
  const q=createUsageQueue({ storage,send,context,now: () => t,uuid });
  q.setVisible(true); await q.setOwner(owner);
  return { q,send };
}
it('retries stable event IDs, keeps an account guard and removes only acknowledged entries', async () => {
  const send=jest.fn(receipt).mockRejectedValueOnce(new ApiError('network','offline'));
  const { q }=await fixture(send);
  q.begin()('action',{ action:'save',ok:true,durationMs:10 });
  await q.flush();
  const first=send.mock.calls[0]![0].map(e => e.id);
  await q.flush();
  expect(send.mock.calls[1]![0].slice(0,first.length).map(e => e.id)).toEqual(first);
  expect(send.mock.calls.every(([,id]) => id===owner)).toBe(true);
  await q.drainWrites();
  expect(JSON.parse(store.get(USAGE_QUEUE_KEY)!).events).toEqual([]);
  q.dispose();
});
it('expires observations and reports bounded known loss', async () => {
  const { q,send }=await fixture();
  for (let i=0;i<USAGE_LIMIT+3;i++) q.begin()('foreground');
  await q.drainWrites();
  expect(JSON.parse(store.get(USAGE_QUEUE_KEY)!).events).toHaveLength(USAGE_LIMIT);
  t+=USAGE_TTL+1;
  await q.flush();
  expect(send.mock.calls[0]![0]).toHaveLength(1);
  expect(send.mock.calls[0]![0][0]).toMatchObject({ name:'delivery_health',properties:{ dropped:USAGE_LIMIT+4 } });
  q.dispose();
});
it('discards old callbacks, disk state and in-flight acknowledgements across account switches', async () => {
  let complete!: (value: Awaited<ReturnType<typeof receipt>>) => void;
  const send=jest.fn(receipt).mockImplementationOnce(() => new Promise(resolve => { complete=resolve; }));
  const { q }=await fixture(send);
  const oldCapture=q.begin();
  const running=q.flush();
  await q.setOwner(other);
  oldCapture('action',{ action:'save',ok:true,durationMs:1 });
  complete({ acceptedIds: send.mock.calls[0]![0].map(e => e.id), receivedAt:new Date(t).toISOString() });
  await running; await q.flush();
  expect(send.mock.calls[1]![1]).toBe(other);
  expect(send.mock.calls[1]![0].some(e => e.name==='action')).toBe(false);
  await q.drainWrites();
  expect(JSON.parse(store.get(USAGE_QUEUE_KEY)!).owner).toBe(other);
  await q.setOwner(null); await q.drainWrites();
  expect(store.has(USAGE_QUEUE_KEY)).toBe(false);
  q.dispose();
});
it('does not treat background calls or same-user auth refreshes as visits', async () => {
  const { q,send }=await fixture();
  q.setVisible(false);
  q.begin()('action',{ action:'save',ok:true,durationMs:1 });
  await q.setOwner(owner); await q.flush();
  expect(send.mock.calls[0]![0].map(e => e.name)).toEqual(['foreground']);
  q.dispose();
});
it('extends sessions with activity, expires them after 30 minutes, and does not extend them with context', async () => {
  const { q,send }=await fixture();
  t+=29*60*1000; q.begin(false)('recommendation_context',{ requestId:uuid() });
  t+=2*60*1000; q.begin()('action',{ action:'save',ok:true,durationMs:1 });
  await q.flush();
  const events=send.mock.calls[0]![0];
  expect(events[0]!.sessionId).toBe(events[1]!.sessionId);
  expect(events[2]!.sessionId).not.toBe(events[0]!.sessionId);
  q.dispose();
});
it('a foreground request settling after suspension stays on its original day and session', async () => {
  const { q,send }=await fixture();
  const started=t, capture=q.begin();
  q.setVisible(false); t+=36*60*60*1000;
  capture('action',{ action:'save',ok:true,durationMs:120000 });
  await q.flush();
  const events=send.mock.calls[0]![0];
  expect(events).toHaveLength(2);
  expect(events[1]!.occurredAt).toBe(new Date(started).toISOString());
  expect(events[1]!.sessionId).toBe(events[0]!.sessionId);
  q.dispose();
});
it('restores the same owner queue and session after relaunch without exposing extra disk fields', async () => {
  const { q }=await fixture(); await q.drainWrites();
  const stored=JSON.parse(store.get(USAGE_QUEUE_KEY)!);
  stored.events.push({ ...stored.events[0],id:uuid(),properties:{ password:'PRIVATE' } });
  store.set(USAGE_QUEUE_KEY,JSON.stringify(stored)); q.dispose();
  const send=jest.fn(receipt), second=createUsageQueue({ storage,send,context,now:()=>t,uuid });
  second.setVisible(true); await second.setOwner(owner); await second.flush();
  const sent=send.mock.calls[0]![0];
  expect(JSON.stringify(sent)).not.toContain('PRIVATE');
  expect(new Set(sent.filter(e => e.name==='foreground').map(e => e.sessionId)).size).toBe(1);
  second.dispose();
});
it('opt-out clears disk, memory and pending callbacks', async () => {
  const { q,send }=await fixture();
  const capture=q.begin();
  await q.setEnabled(false);
  capture('foreground'); q.begin()('foreground'); await q.flush();
  expect(send).not.toHaveBeenCalled();
  expect(store.get(USAGE_ENABLED_KEY)).toBe('false'); expect(store.has(USAGE_QUEUE_KEY)).toBe(false);
  q.dispose();
});
it('a delayed startup preference read cannot override an opt-out', async () => {
  let release!: (value: string | null) => void;
  const send=jest.fn(receipt);
  const delayed={ ...storage,getItem: (key:string) => key===USAGE_ENABLED_KEY ? new Promise<string | null>(resolve => { release=resolve; }) : storage.getItem(key) };
  const q=createUsageQueue({ storage: delayed,send,context,now:()=>t,uuid });
  q.setVisible(true);
  const restoring=q.setOwner(owner);
  await q.setEnabled(false); release(null); await restoring;
  q.begin()('foreground'); await q.flush();
  expect(await q.loadEnabled()).toBe(false); expect(send).not.toHaveBeenCalled();
  expect(store.has(USAGE_QUEUE_KEY)).toBe(false); q.dispose();
});
it('keeps a failed opt-in off and never replays activity from before a successful retry', async () => {
  const send = jest.fn(receipt);
  const unreliable = { ...storage, setItem: jest.fn(storage.setItem).mockRejectedValueOnce(new Error('unavailable')) };
  const q = createUsageQueue({ storage: unreliable, send, context, now: () => t, uuid });
  q.setVisible(true);
  await q.setOwner(owner);
  const before = q.begin();
  await expect(q.setEnabled(true)).rejects.toThrow('unavailable');
  expect(await q.loadEnabled()).toBe(false);
  q.begin()('onboarding', { step: 'profile' });
  await q.flush();
  expect(send).not.toHaveBeenCalled();
  expect(store.has(USAGE_QUEUE_KEY)).toBe(false);
  await q.setEnabled(true);
  expect(await q.loadEnabled()).toBe(true);
  before('onboarding', { step: 'picks' });
  q.begin()('onboarding', { step: 'complete' });
  await q.flush();
  expect(send.mock.calls[0]![0].map(e => [e.name, e.properties])).toEqual([
    ['foreground', {}], ['onboarding', { step: 'complete' }],
  ]);
  q.dispose();
});

it('does not collect during a pending write or let a late opt-in replace an opt-out', async () => {
  const send = jest.fn(receipt);
  let release!: () => void;
  let signalStart!: () => void;
  const started = new Promise<void>(resolve => { signalStart = resolve; });
  const delayed = {
    ...storage,
    async setItem(key: string, value: string) {
      if (key === USAGE_ENABLED_KEY && value === 'true') {
        signalStart();
        await new Promise<void>(resolve => { release = resolve; });
      }
      await storage.setItem(key, value);
    },
  };
  const q = createUsageQueue({ storage: delayed, send, context, now: () => t, uuid });
  q.setVisible(true);
  await q.setOwner(owner);
  await q.drainWrites();
  const optingIn = q.setEnabled(true);
  await started;
  q.begin()('onboarding', { step: 'profile' });
  await q.flush();
  const optingOut = q.setEnabled(false);
  release();
  await Promise.all([optingIn, optingOut]);
  await q.flush();
  await q.drainWrites();
  expect(await q.loadEnabled()).toBe(false);
  expect(store.get(USAGE_ENABLED_KEY)).toBe('false');
  expect(store.has(USAGE_QUEUE_KEY)).toBe(false);
  expect(send).not.toHaveBeenCalled();
  q.dispose();
});

it('removes a stale opt-in if storage rejects the off value', async () => {
  store.set(USAGE_ENABLED_KEY, 'true');
  const send = jest.fn(receipt);
  const full = {
    ...storage,
    async setItem(key: string, value: string) {
      if (key === USAGE_ENABLED_KEY) throw new Error('storage full');
      await storage.setItem(key, value);
    },
  };
  const q = createUsageQueue({ storage: full, send, context, now: () => t, uuid });
  q.setVisible(true);
  await q.setOwner(owner);
  await q.setEnabled(false);
  await q.flush();
  expect(store.has(USAGE_ENABLED_KEY)).toBe(false);
  expect(store.has(USAGE_QUEUE_KEY)).toBe(false);
  expect(send).not.toHaveBeenCalled();
  q.dispose();
  const reopened = createUsageQueue({ storage, send, context, now: () => t, uuid });
  expect(await reopened.loadEnabled()).toBe(false);
  reopened.dispose();
});

it('stops in memory and reports a failed opt-out if even deletion is unavailable', async () => {
  store.set(USAGE_ENABLED_KEY, 'true');
  const send = jest.fn(receipt);
  const offline = {
    ...storage,
    async setItem(key: string, value: string) {
      if (key === USAGE_ENABLED_KEY) throw new Error('cannot write');
      await storage.setItem(key, value);
    },
    async removeItem(key: string) {
      if (key === USAGE_ENABLED_KEY) throw new Error('cannot remove');
      await storage.removeItem(key);
    },
  };
  const q = createUsageQueue({ storage: offline, send, context, now: () => t, uuid });
  q.setVisible(true);
  await q.setOwner(owner);
  const saved = q.begin();
  await expect(q.setEnabled(false)).rejects.toThrow('cannot remove');
  saved('onboarding', { step: 'complete' });
  q.begin()('foreground');
  await q.flush();
  expect(await q.loadEnabled()).toBe(false);
  expect(store.has(USAGE_QUEUE_KEY)).toBe(false);
  expect(send).not.toHaveBeenCalled();
  q.dispose();
});

it('rejects raw fields before persistence', async () => {
  const { q,send }=await fixture();
  q.begin()('search',{ source:'catalog',resultCount:0,query:'PRIVATE',caption:'PRIVATE' } as never);
  await q.flush(); await q.drainWrites();
  expect(JSON.stringify(send.mock.calls)).not.toContain('PRIVATE');
  expect(store.get(USAGE_QUEUE_KEY)).not.toContain('PRIVATE');
  expect(safeUsageEvent({ name:'foreground' })).toBeNull();
  q.dispose();
});

it.each([null, 'false', '', 'TRUE', 'garbage'])('never collects without explicit opt-in (%s)', async value => {
  if (value !== null) store.set(USAGE_ENABLED_KEY, value);
  const send = jest.fn(receipt);
  const q = createUsageQueue({ storage, send, context, now: () => t, uuid });
  q.setVisible(true); await q.setOwner(owner);
  expect(await q.loadEnabled()).toBe(false);
  q.begin()('foreground'); await q.flush(); await q.drainWrites();
  expect(send).not.toHaveBeenCalled(); expect(store.has(USAGE_QUEUE_KEY)).toBe(false);
  q.dispose();
});
it('drops unsupported-backend delivery without retrying or creating delivery-health events', async () => {
  const send = jest.fn(receipt).mockRejectedValue(new ApiError('unsupported', 'old backend'));
  const { q } = await fixture(send);
  await q.flush(); await q.flush(); await q.drainWrites();
  expect(send).toHaveBeenCalledTimes(1);
  expect(JSON.parse(store.get(USAGE_QUEUE_KEY)!).events).toEqual([]);
  q.dispose();
});
