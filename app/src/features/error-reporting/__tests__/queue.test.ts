import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError } from '@bevi/shared';
import { captureError, setCrashSink } from '@/lib/crashReporting';
import { createErrorQueue } from '../queue';
const context = { appVersion:'1.0',build:'13',runtimeVersion:'v1',platform:'ios' as const };
const settle = async () => { for(let i=0;i<50;i++) await Promise.resolve(); };
let queues: ReturnType<typeof createErrorQueue>[];
function make(send = jest.fn().mockResolvedValue('receipt')) {
  const queue = createErrorQueue(send, context); queues.push(queue); return {queue,send};
}
beforeEach(async()=>{ queues=[]; await AsyncStorage.clear(); await AsyncStorage.setItem('bevi.errors.enabled','true'); jest.useFakeTimers(); });
afterEach(()=>{ queues.forEach(q=>q.dispose()); setCrashSink(null); jest.useRealTimers(); jest.restoreAllMocks(); });
it('receives the existing seam, excludes expected errors and input details, and delivers scrubbed context',async()=>{
  const {queue,send}=make(); await queue.setOwner('alice'); setCrashSink(queue.capture);
  captureError(new ApiError('validation','typed password', {password:'never send'}));
  captureError(new ApiError('unknown','password=sample https://example.com/a?token=example', {note:'never send'}),{source:'mutation',extra:{note:'never send'}});
  await settle();
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]![0]).toMatchObject({...context,source:'mutation',message:'password=[redacted] https://example.com/a'});
  expect(JSON.stringify(send.mock.calls)).not.toContain('never send');
});
it('holds initial-render errors only until the session is known and drops signed-out errors',async()=>{
  const {queue,send}=make(); queue.capture({name:'Error',message:'startup',source:'render'});
  await queue.setOwner('alice'); await settle(); expect(send).toHaveBeenCalledTimes(1);
  await queue.setOwner(null); queue.capture({name:'Error',message:'signed out'}); await settle(); expect(send).toHaveBeenCalledTimes(1);
});
it('deduplicates bursts and stops retrying after five attempts',async()=>{
  const send=jest.fn().mockRejectedValue(new ApiError('network','offline')); const {queue}=make(send); await queue.setOwner('alice');
  for(let i=0;i<30;i++) queue.capture({name:'Error',message:'same error'});
  await settle(); expect(send).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(100000); await settle(); expect(send).toHaveBeenCalledTimes(5);
  await jest.advanceTimersByTimeAsync(100000); expect(send).toHaveBeenCalledTimes(5);
});
it('bounds storage, resumes queued delivery after relaunch, and removes it on opt-out or user switching',async()=>{
  const {queue}=make(jest.fn().mockRejectedValue(new ApiError('network','offline'))); await queue.setOwner('alice');
  for(let i=0;i<30;i++) queue.capture({name:'Error',message:`error ${i}`}); await queue.drainWrites(); await settle(); await queue.drainWrites();
  expect(JSON.parse((await AsyncStorage.getItem('bevi.errors.v1.alice'))!)).toHaveLength(20);
  queue.dispose(); const restored=make(); await restored.queue.setOwner('alice');
  await jest.advanceTimersByTimeAsync(1000); await settle(); expect(restored.send).toHaveBeenCalled();
  await restored.queue.setEnabled(false); expect(await AsyncStorage.getItem('bevi.errors.v1.alice')).toBeNull();
  await restored.queue.setEnabled(true); await restored.queue.setOwner('bob');
  expect(await AsyncStorage.getItem('bevi.errors.v1.alice')).toBeNull();
});
it('delivery and storage failures never recurse into error capture',async()=>{
  const {queue,send}=make(jest.fn().mockRejectedValue(new Error('reporter failed'))); await queue.setOwner('alice');
  jest.spyOn(AsyncStorage,'setItem').mockRejectedValueOnce(new Error('full'));
  expect(()=>queue.capture({name:'Error',message:'original'})).not.toThrow(); await settle(); expect(send).toHaveBeenCalledTimes(1);
});
it('honours a saved opt-out before any startup report can be delivered',async()=>{
  await AsyncStorage.setItem('bevi.errors.enabled','false');const {queue,send}=make();
  queue.capture({name:'Error',message:'startup'});await queue.setOwner('alice');await settle();expect(send).not.toHaveBeenCalled();
});

it.each([null, 'false', '', 'TRUE', 'garbage'])('defaults off and drops startup reports without opt-in (%s)', async value => {
  if (value === null) await AsyncStorage.removeItem('bevi.errors.enabled');
  else await AsyncStorage.setItem('bevi.errors.enabled', value);
  const { queue, send } = make();
  queue.capture({ name: 'Error', message: 'startup', source: 'render' });
  await queue.setOwner('alice'); await settle();
  expect(await queue.loadEnabled()).toBe(false);
  queue.capture({ name: 'Error', message: 'later' }); await queue.flush();
  expect(send).not.toHaveBeenCalled();
});
it('does not retry reports on an unsupported backend', async () => {
  const send = jest.fn().mockRejectedValue(new ApiError('unsupported', 'old backend'));
  const { queue } = make(send); await queue.setOwner('alice');
  queue.capture({ name: 'Error', message: 'one' }); await settle();
  await jest.advanceTimersByTimeAsync(100000);
  expect(send).toHaveBeenCalledTimes(1);
});
