import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { Slot } from 'expo-router';
import { act,fireEvent,renderRouter,screen,waitFor } from 'expo-router/testing-library';
import { api } from '@/api/client';
import { controls } from '@/testing/fakeApi';
import { NamedListsScreen,NAMED_LISTS_KEY } from '../NamedListsScreen';
import { NamedListScreen } from '../NamedListScreen';
let qc:QueryClient;
function Layout(){return <QueryClientProvider client={qc}><Slot/></QueryClientProvider>;}
const Stub=()=>null;
async function start(url='/lists/named'){
 const result=renderRouter({_layout:Layout,'lists/named':NamedListsScreen,'list/[id]':NamedListScreen,'bev/[id]':Stub,'rank/[bevId]':Stub},{initialUrl:url});
 await result;return {path:()=>result.getPathnameWithParams()};
}
beforeEach(()=>{controls.setLatency(0);controls.resetToFixtures();controls.signInAs('tester');qc=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity},mutations:{retry:false}}});});
afterEach(()=>{qc.clear();jest.restoreAllMocks();});
it('creates a private list, finds/adds a drink, renames it and explicitly enables sharing',async()=>{
 const bev=(await api.bevs.search({q:'cold brew',limit:10})).items[0]!;
 const route=await start();await screen.findByText('No lists yet');
 await fireEvent.changeText(screen.getByLabelText('List name'),'Weekend');await fireEvent.press(screen.getByRole('button',{name:'Create list'}));
 await waitFor(()=>expect(route.path()).toContain('/list/'));
 await screen.findByText('Private. Enable sharing to make a link for signed-in Bevi users.');
 await fireEvent.changeText(screen.getByLabelText('Find a Bev to add'),'cold brew');
 await fireEvent.press(await screen.findByRole('button',{name:`Add ${[bev.name,bev.brand,bev.flavor].filter(Boolean).join(' · ')} to this list`}));
 await waitFor(async()=>expect((await api.lists!.get((await api.lists!.listMine())[0]!.id)).items.map(i=>i.bev.id)).toContain(bev.id));
 expect(await screen.findByRole('button',{name:bev.name})).toBeTruthy();
 await fireEvent.changeText(screen.getByLabelText('List name'),'Cold picks');await fireEvent.press(screen.getByRole('button',{name:'Save name'}));
 expect(await screen.findByText('Cold picks')).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Enable sharing'}));
 expect(await screen.findByRole('button',{name:'Share link'})).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Make private'}));
 expect(await screen.findByRole('button',{name:'Enable sharing'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:'Share link'})).toBeNull();
});
it('moves and removes rows while preserving the drinks and personal rankings',async()=>{
 const list=await api.lists!.create('Order');await api.lists!.addBev(list.id,'diet-coke');await api.lists!.addBev(list.id,'pepsi');
 const before=(await api.rankings.listMine()).items;await start(`/list/${list.id}`);
 await fireEvent.press(await screen.findByRole('button',{name:'Move Pepsi up'}));
 await waitFor(async()=>expect((await api.lists!.get(list.id)).items[0]?.bev.id).toBe('pepsi'));
 await fireEvent.press(screen.getByRole('button',{name:'Remove Pepsi from this list'}));
 await waitFor(()=>expect(screen.queryByRole('button',{name:'Pepsi'})).toBeNull());
 expect((await api.rankings.listMine()).items).toEqual(before);expect((await api.bevs.get('pepsi')).id).toBe('pepsi');
});
it('shows a shared view without owner controls and hides cached rows after revocation',async()=>{
 const list=await api.lists!.create('Shared');await api.lists!.addBev(list.id,'diet-coke');const shared=await api.lists!.setSharing(list.id,true);
 controls.signInAs('friend_a');await start(`/list/${list.id}?token=${shared.shareToken}`);await screen.findByRole('button',{name:'Diet Coke'});
 expect(screen.queryByRole('button',{name:'Delete list'})).toBeNull();expect(screen.queryByLabelText('Find a Bev to add')).toBeNull();
 const get=jest.spyOn(api.lists!,'get').mockRejectedValue(new (require('@bevi/shared').ApiError)('not_found','Unavailable'));
 await act(async()=>{await qc.invalidateQueries({queryKey:NAMED_LISTS_KEY});});
 await waitFor(()=>expect(screen.queryByRole('button',{name:'Diet Coke'})).toBeNull());get.mockRestore();
});
