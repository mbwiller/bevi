import { setCrashSink } from '@/lib/crashReporting';
import { installUnhandledReporting } from '../unhandled';
it('reports native global JS errors while preserving and restoring the platform handler',()=>{
 const previous=jest.fn(); let handler=previous;
 type Handler=(error:Error,fatal?:boolean)=>void;
 const globals=globalThis as unknown as {ErrorUtils?:{getGlobalHandler():Handler;setGlobalHandler(next:Handler):void}};
 const original=globals.ErrorUtils;
 globals.ErrorUtils={getGlobalHandler:()=>handler,setGlobalHandler:(next)=>{handler=next as typeof previous;}};
 const sink=jest.fn(); setCrashSink(sink); const stop=installUnhandledReporting(); const error=new Error('fatal');
 try { handler(error,true); expect(sink).toHaveBeenCalledWith(expect.objectContaining({message:'fatal',source:'unhandled'})); expect(previous).toHaveBeenCalledWith(error,true);
  stop(); expect(handler).toBe(previous);
 } finally { globals.ErrorUtils=original; setCrashSink(null); }
});
