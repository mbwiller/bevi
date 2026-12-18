import type { UsageAction, UsageProperties } from '@bevi/shared';
import { beginUsage, usageErrorCode, USAGE_UUID } from './events';

const actions: Readonly<Record<string,UsageAction>> = {
  'rankings.submitRanking':'ranking_submit','rankings.rerankBev':'ranking_rerank','rankings.removeRanking':'ranking_remove',
  'wantToTry.add':'save','wantToTry.remove':'unsave','bevs.create':'drink_create','lists.create':'list_create',
  'lists.addBev':'list_add','lists.removeBev':'list_remove','lists.moveBev':'list_reorder',
  'tastings.log':'tasting_log','follows.follow':'follow','follows.unfollow':'unfollow',
  'feed.like':'like','feed.unlike':'unlike','comments.add':'comment','comments.remove':'comment_remove',
  'recs.dismiss':'rec_hide','recs.restore':'rec_undo','recs.resetHidden':'rec_reset',
};
function id(value: unknown): string | undefined { return typeof value==='string' && USAGE_UUID.test(value) ? value : undefined; }
function field(value: unknown,key: string): unknown { return value && typeof value==='object' ? (value as Record<string,unknown>)[key] : undefined; }
const clock = () => typeof performance !== 'undefined' ? performance.now() : Date.now();

/** Only explicit product mutations and served-request context. No read polling,
 * auth, analytics calls, free text, or payload serialization. Original promises
 * and errors are returned unchanged, independent of the measurement listener. */
export function measured<T extends object>(target: T,prefix=''): T {
  const cache=new Map<PropertyKey,{ from: unknown; to: unknown }>();
  const proxy=new Proxy(target,{
    get(obj,prop,receiver) {
      const value: unknown=Reflect.get(obj,prop,receiver===proxy ? obj : receiver);
      if (typeof prop!=='string' || value===null) return value;
      // Promise resolution probes "then" on a returned service. An absent method is a cache miss.
      const cached = cache.get(prop);
      if (cached && cached.from === value) return cached.to;
      let to: unknown=value;
      const method=prefix+prop;
      const eligible=actions[method] || method==='lists.setSharing' || method==='recs.getRecommendations';
      if (typeof value==='function' && eligible) {
        to=function measuredMethod(this: unknown,...args: unknown[]) {
          const emit=beginUsage(method!=='recs.getRecommendations'), start=clock();
          const action=method==='lists.setSharing' ? (args[1]===true ? 'list_share':'list_unshare') : actions[method];
          let bevId: string | undefined;
          if (method==='rankings.submitRanking' || method==='rankings.rerankBev' || method==='tastings.log') bevId=id(field(args[0],'bevId'));
          else if (['rankings.removeRanking','wantToTry.add','wantToTry.remove','recs.dismiss','recs.restore'].includes(method)) bevId=id(args[0]);
          else if (['lists.addBev','lists.removeBev','lists.moveBev'].includes(method)) bevId=id(args[1]);
          function settled(ok: boolean,result?: unknown,error?: unknown) {
            try {
              if (method==='recs.getRecommendations') {
                const requestId=id(field(result,'requestId'));
                if (ok && requestId) emit('recommendation_context',{ requestId });
              } else if (action) {
                const createdId=method==='bevs.create' && ok ? id(field(result,'id')) : undefined;
                const properties: UsageProperties={ action,ok,durationMs: Math.min(120000,Math.max(0,Math.round(clock()-start))),
                  ...(!ok ? { errorCode: usageErrorCode(error) } : {}),...((createdId ?? bevId) ? { bevId: createdId ?? bevId } : {}) };
                emit('action',properties);
              }
            } catch { /* A measurement failure cannot change the product promise. */ }
          }
          let result: unknown;
          try { result=value.apply(this===proxy ? obj : this,args); }
          catch (error) { settled(false,undefined,error); throw error; }
          if (result && typeof (result as Promise<unknown>).then==='function') {
            void Promise.resolve(result).then(v => settled(true,v),e => settled(false,undefined,e));
          } else settled(true,result);
          return result;
        };
      } else if (!prefix && typeof value==='object' && Object.getPrototypeOf(value)===Object.prototype) to=measured(value,`${prop}.`);
      cache.set(prop,{ from:value,to }); return to;
    },
  });
  return proxy;
}
