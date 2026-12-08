import { WEB_ORIGIN } from '@/lib/webOrigin';
export { shareProfileLink as shareNamedListLink } from '@/features/profile/profileLink';
export function namedListUrl(id:string,token:string) { return `${WEB_ORIGIN}/list/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`; }
