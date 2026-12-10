import { WEB_ORIGIN } from '@/lib/webOrigin';
export { shareProfileLink as shareNamedListLink } from '@/features/profile/profileLink';
export function namedListUrl(id:string,token:string) {
 const origin=typeof window!=='undefined' && window.location?.origin ? window.location.origin : WEB_ORIGIN;
 return `${origin}/list/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`;
}
