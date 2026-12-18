import { ApiError } from '@bevi/shared';
import { observed } from '@/api/observe';
import { setUsageCapture } from '../events';
import { measured } from '../measure';
const bevId='00000000-0000-4000-8000-000000003931';
afterEach(() => setUsageCapture(null));

it('lets the async account check return the wrapped My usuals service without reading missing properties as cached', async () => {
  const list = jest.fn(async () => []);
  const begin = jest.fn(() => jest.fn());
  setUsageCapture(begin);
  const api = observed(measured({ usuals: { list } }));
  // Resolving an async return value probes its optional "then" property.
  const forOwner = async () => api.usuals;
  const service = await forOwner();
  expect(service).toBe(api.usuals);
  await expect(service.list()).resolves.toEqual([]);
  expect(list).toHaveBeenCalledTimes(1);
  expect(Reflect.get(api, 'absentCapability')).toBeUndefined();
  expect(begin).not.toHaveBeenCalled();
});
it('returns the original promise and projects only allowed action fields', async () => {
  const emit=jest.fn(); setUsageCapture(() => emit);
  const promise=Promise.resolve({ caption:'PRIVATE',photo:'PRIVATE' });
  const api=measured({ rankings:{ submitRanking:jest.fn((_input: unknown) => promise) } });
  expect(api.rankings).toBe(api.rankings);
  expect(api.rankings.submitRanking).toBe(api.rankings.submitRanking);
  expect(api.rankings.submitRanking({ bevId,note:'PRIVATE',gps:'PRIVATE' } as never)).toBe(promise);
  await promise;
  expect(emit).toHaveBeenCalledWith('action',expect.objectContaining({ action:'ranking_submit',ok:true,bevId }));
  expect(JSON.stringify(emit.mock.calls)).not.toContain('PRIVATE');
});
it('preserves failures and rejects unexpected error-code text', async () => {
  const emit=jest.fn(); setUsageCapture(() => emit);
  const error=Object.assign(new Error('PRIVATE'),{ code:'password=PRIVATE' });
  const promise=Promise.reject(error);
  const api=measured({ wantToTry:{ add:(_id:string) => promise } });
  expect(api.wantToTry.add(bevId)).toBe(promise);
  await expect(promise).rejects.toBe(error);
  expect(emit).toHaveBeenCalledWith('action',expect.objectContaining({ action:'save',ok:false,errorCode:'unknown' }));
  expect(JSON.stringify(emit.mock.calls)).not.toContain('PRIVATE');
});
it('does not measure auth, background reads or its own delivery', async () => {
  const begin=jest.fn(() => jest.fn()); setUsageCapture(begin);
  const api=measured({ getSession:() => Promise.resolve(null),signIn:() => Promise.resolve(),
    analytics:{ record:() => Promise.resolve() },profile:{ getMe:() => Promise.resolve() } });
  await api.getSession(); await api.signIn(); await api.analytics.record(); await api.profile.getMe();
  expect(begin).not.toHaveBeenCalled();
});
it('retains receiver behavior and tolerates a throwing measurement callback', async () => {
  setUsageCapture(() => () => { throw new Error('sink failed'); });
  const error=new ApiError('conflict','retry');
  const api=measured({ wantToTry:{ n:3,add(){ return Promise.resolve(this.n); },remove(){ throw error; } } });
  await expect(api.wantToTry.add()).resolves.toBe(3);
  expect(() => api.wantToTry.remove()).toThrow(error);
});
it('attaches release context only to a real served request ID', async () => {
  const emit=jest.fn(); setUsageCapture(() => emit);
  const api=measured({ recs:{ getRecommendations:() => Promise.resolve({ requestId:bevId,items:[{ note:'PRIVATE' }] }) } });
  await api.recs.getRecommendations();
  expect(emit).toHaveBeenCalledWith('recommendation_context',{ requestId:bevId });
});
