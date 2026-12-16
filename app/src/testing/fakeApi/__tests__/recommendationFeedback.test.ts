import { FakeApi } from '../FakeApi';
import { ME, FRIEND } from '../people';
import { STORAGE_KEY, type FakeDb, type StorageLike } from '../db';
function storage(): StorageLike {
  const data = new Map<string,string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k,v) => { data.set(k,v); }, removeItem: (k) => { data.delete(k); } };
}
async function make(s: StorageLike) { const api = new FakeApi({ storage: s, latency: 0 }); api.signInAs(ME.handle); return api; }
it('persists hiding before top-N, restores/reset it and never modifies rankings', async () => {
  const s=storage(); const api=await make(s); const before=(await api.rankings.listMine()).items;
  const first=(await api.recs.getRecommendations({ limit:1,categoryId:'coffee' })).items[0]!.bev.id;
  await api.recs.dismiss!(first); await api.recs.dismiss!(first);
  const later=await make(s); const next=await later.recs.getRecommendations({ limit:1,categoryId:'coffee' });
  expect(next.items).toHaveLength(1); expect(next.items[0]!.bev.id).not.toBe(first); expect(next.hiddenCount).toBe(1);
  expect((await later.rankings.listMine()).items).toEqual(before);
  await later.recs.restore!(first); expect((await later.recs.getRecommendations({ categoryId:'coffee' })).hiddenCount).toBe(0);
  await later.recs.dismiss!(first); await later.recs.resetHidden!();
  expect((await later.recs.getRecommendations()).hiddenCount).toBe(0);
});
it('records actual impressions separately and idempotently, then relates saves and reversals', async () => {
  const s=storage(); const api=await make(s); const saved=new Set((await api.wantToTry.list()).items.map((i)=>i.bev.id));
  const request=await api.recs.getRecommendations(); const bevId=request.items.find((i)=>!saved.has(i.bev.id))!.bev.id;
  const db=()=>JSON.parse(s.getItem(STORAGE_KEY)!) as FakeDb;
  expect(db().recommendationImpressions??[]).toEqual([]);
  await api.recs.recordImpressions!(request.requestId!,[{ bevId,position:0 }]);
  await api.recs.recordImpressions!(request.requestId!,[{ bevId,position:0 }]);
  expect(db().recommendationImpressions).toHaveLength(1);
  await api.wantToTry.add(bevId); await api.wantToTry.add(bevId); await api.wantToTry.remove(bevId);
  expect(db().recommendationOutcomes?.filter((o)=>o.bevId===bevId).map((o)=>[o.kind,o.requestId])).toEqual([
    ['saved',request.requestId],['unsaved',request.requestId],
  ]);
  api.signInAs(FRIEND.handle);
  await expect(api.recs.recordImpressions!(request.requestId!,[{ bevId,position:0 }])).rejects.toMatchObject({ code:'not_found' });
});
it('removes the account’s feedback and observations on deletion', async () => {
  const s=storage(); const api=await make(s); const me=await api.profile.getMe();
  const request=await api.recs.getRecommendations(); await api.recs.dismiss!(request.items[0]!.bev.id);
  await api.deleteAccount(); const db=JSON.parse(s.getItem(STORAGE_KEY)!) as FakeDb;
  expect(db.hiddenRecommendations?.[me.id]).toBeUndefined();
  expect(Object.values(db.recommendationRequests??{}).some((r)=>r.userId===me.id)).toBe(false);
});
