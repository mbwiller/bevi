import { namedListUrl } from '../namedListLink';
it('encodes the list id and revocable token without creating a profile link',()=>{
 expect(namedListUrl('a/b','token value')).toContain('/list/a%2Fb?token=token%20value');
});
