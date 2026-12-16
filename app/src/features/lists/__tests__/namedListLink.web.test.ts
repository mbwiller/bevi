import { namedListUrl } from '../namedListLink.web';
import { WEB_ORIGIN } from '@/lib/webOrigin';
const g=globalThis as unknown as {window?:{location?:{origin?:string}}};const before=g.window;
afterEach(()=>{g.window=before;});
it('uses the current web origin and preserves the encoded share token',()=>{
 g.window={location:{origin:'http://localhost:8081'}};
 expect(namedListUrl('a/b','secret link')).toBe('http://localhost:8081/list/a%2Fb?token=secret%20link');
});
it('uses the existing Bevi web origin without a browser',()=>{
 g.window=undefined;expect(namedListUrl('list','token')).toBe(`${WEB_ORIGIN}/list/list?token=token`);
});
