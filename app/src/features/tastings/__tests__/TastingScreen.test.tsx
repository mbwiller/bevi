import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { fireEvent,render,screen,waitFor } from '@testing-library/react-native';
import { api } from '@/api/client';
import { controls } from '@/testing/fakeApi';
import { TastingScreen } from '../TastingScreen';
jest.mock('expo-router',()=>({useRouter:()=>({back:jest.fn(),canGoBack:()=>true})}));
let client:QueryClient;
beforeEach(()=>{controls.setLatency(0);controls.resetToFixtures();controls.signInAs('tester');client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity},mutations:{retry:false,gcTime:Infinity}}});});
afterEach(()=>{client.clear();jest.restoreAllMocks();});
async function open(startLogging=false){const [r]=(await api.rankings.listMine()).items;await render(<QueryClientProvider client={client}><TastingScreen bevId={r!.bev.id} startLogging={startLogging}/></QueryClientProvider>);return r!;}
it('logs a separate caption, preserves the ranking and deletes only the selected post',async()=>{
 const ranked=await open(true);const original=(await api.bevs.get(ranked.bev.id)).myRanking;
 await fireEvent.changeText(await screen.findByLabelText('Caption'),'Another tasting');await fireEvent.press(screen.getByLabelText('Save tasting'));
 await screen.findByText('Another tasting');expect((await api.bevs.get(ranked.bev.id)).myRanking).toEqual(original);
 const post=(await api.tastings!.list(ranked.bev.id)).items.find(p=>p.note==='Another tasting')!;
 await fireEvent.press(screen.getByLabelText(`Delete tasting ${post.id}`));await fireEvent.press(screen.getByLabelText('Confirm delete post'));
 await waitFor(()=>expect(screen.queryByText('Another tasting')).toBeNull());expect((await api.bevs.get(ranked.bev.id)).myRanking).toEqual(original);
});
it('retries the same request after an uncertain write and never submits twice automatically',async()=>{
 const log=jest.spyOn(api.tastings!,'log');controls.failNext('network','tastings.log');await open(true);
 await fireEvent.changeText(await screen.findByLabelText('Caption'),'Keep this');await fireEvent.press(screen.getByLabelText('Save tasting'));
 await fireEvent.press(await screen.findByLabelText('Retry'));await screen.findByText('Keep this');
 expect(log).toHaveBeenCalledTimes(2);expect(log.mock.calls[0]![0].requestId).toBe(log.mock.calls[1]![0].requestId);
});
