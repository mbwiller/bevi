import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { fireEvent,render,screen,waitFor } from '@testing-library/react-native';
import { api } from '@/api/client';
import { controls,ME } from '@/testing/fakeApi';
import { RecoveryCodeScreen,RecoverAccountScreen } from '../RecoveryScreen';
import { scrubText } from '@/lib/crashScrub';
const mockBack=jest.fn(),mockReplace=jest.fn();
jest.mock('expo-router',()=>({useRouter:()=>({back:mockBack,canGoBack:()=>true,replace:mockReplace})}));
let client:QueryClient;
beforeEach(()=>{controls.setLatency(0);controls.resetToFixtures();controls.signInAs(ME.handle);client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity},mutations:{retry:false,gcTime:Infinity}}});});
afterEach(()=>{client.clear();jest.restoreAllMocks();mockBack.mockClear();mockReplace.mockClear();});
async function open(code=false){await render(<QueryClientProvider client={client}>{code?<RecoveryCodeScreen/>:<RecoverAccountScreen/>}</QueryClientProvider>);}
it('verifies the current password and shows a selectable code only until the saved acknowledgement',async()=>{
 await open(true);await screen.findByLabelText('Current password');await fireEvent.changeText(screen.getByLabelText('Current password'),'wrong');
 await waitFor(()=>expect(screen.getByLabelText('Generate recovery code').props.accessibilityState?.disabled).toBeFalsy());
 await fireEvent.press(screen.getByLabelText('Generate recovery code'));await screen.findByText('Could not verify your current password. Try again.');
 await fireEvent.changeText(screen.getByLabelText('Current password'),ME.password);await fireEvent.press(screen.getByLabelText('Generate recovery code'));
 const code=await screen.findByLabelText('Your recovery code');expect(code.props.selectable).toBe(true);expect(code.props.children).toMatch(/^BEVI-/);
 await fireEvent.press(screen.getByLabelText('I saved my code'));expect(mockBack).toHaveBeenCalledTimes(1);expect(screen.queryByLabelText('Your recovery code')).toBeNull();
});
it('recovers the same identity without email, retries the same request and clears secret inputs',async()=>{
 const before=await api.profile.getMe(),rankings=(await api.rankings.listMine()).items;const saved=await api.recovery!.createCode(ME.password);await api.signOut();
 const reset=jest.spyOn(api.recovery!,'resetPassword');controls.failNext('network','recovery.resetPassword');await open();
 await fireEvent.changeText(screen.getByLabelText('Username'),ME.handle);await fireEvent.changeText(screen.getByLabelText('Saved recovery code'),saved.code);
 await fireEvent.changeText(screen.getByLabelText('New password'),'new-example-password');await fireEvent.changeText(screen.getByLabelText('Confirm new password'),'new-example-password');
 await fireEvent.press(screen.getByLabelText('Reset password'));await fireEvent.press(await screen.findByLabelText('Retry recovery'));await screen.findByText(/Password updated/);
 expect(reset).toHaveBeenCalledTimes(2);expect(reset.mock.calls[0]![0]).toEqual(reset.mock.calls[1]![0]);expect(screen.queryByLabelText('Saved recovery code')).toBeNull();
 await api.signIn({username:ME.handle,password:'new-example-password'});expect((await api.profile.getMe()).id).toBe(before.id);expect((await api.rankings.listMine()).items).toEqual(rankings);
 await fireEvent.press(screen.getByLabelText('Sign in'));expect(mockReplace).toHaveBeenCalledWith('/sign-in');
});
it('excludes both displayed and normalized recovery credentials from diagnostics',()=>{
 const raw='a'.repeat(64),display=`BEVI-${raw.match(/.{8}/g)!.join('-')}`;expect(scrubText(`code ${display} and ${raw}`)).toBe('code [redacted] and [redacted]');
});
