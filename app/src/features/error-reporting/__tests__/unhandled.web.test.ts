import { setCrashSink } from '@/lib/crashReporting';
import { installUnhandledReporting } from '../unhandled.web';
it('observes and removes browser error/rejection listeners without preventing default handling',()=>{
 const original=globalThis.window;
 const handlers=new Map<string,(event:unknown)=>void>();
 Object.defineProperty(globalThis,'window',{configurable:true,value:{addEventListener:(name:string,handler:(event:unknown)=>void)=>handlers.set(name,handler),removeEventListener:(name:string)=>handlers.delete(name)}});
 const sink=jest.fn();setCrashSink(sink);const stop=installUnhandledReporting();
 try { const preventDefault=jest.fn(); handlers.get('error')!({error:new Error('browser failure'),preventDefault});handlers.get('unhandledrejection')!({reason:new Error('rejected'),preventDefault});
  expect(sink.mock.calls.map(([r])=>r.source)).toEqual(['unhandled','rejection']);expect(preventDefault).not.toHaveBeenCalled();stop();expect(handlers.size).toBe(0);
 }finally{Object.defineProperty(globalThis,'window',{configurable:true,value:original});setCrashSink(null);}
});
