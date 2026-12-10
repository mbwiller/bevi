import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import ErrorReportingScreen from '@/app/settings/error-reporting';
import { controls } from '@/testing/fakeApi';
import { sendTestErrorReport } from '../reporter';
jest.mock('expo-router',()=>({useRouter:()=>({back:jest.fn(),canGoBack:()=>true})}));
jest.mock('../reporter',()=>({errorReportingEnabled:async()=>true,setErrorReportingEnabled:jest.fn().mockResolvedValue(undefined),sendTestErrorReport:jest.fn()}));
let client:QueryClient;
beforeEach(()=>{controls.setLatency(0);controls.resetToFixtures();controls.signInAs('tester');client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}});});
afterEach(()=>{client.clear();jest.clearAllMocks();});
async function open(){await render(<QueryClientProvider client={client}><ErrorReportingScreen/></QueryClientProvider>);}
it('shows the collection disclosure and only lets internal testers send a test report',async()=>{
 await open(); expect(await screen.findByLabelText('Send unexpected errors')).toBeTruthy();
 expect(screen.queryByLabelText('Send test report')).toBeNull();
 expect(screen.getByText(/Form inputs and browsing history are excluded/)).toBeTruthy();
});
it('shows confirmed receipts and honest failures',async()=>{
 controls.setInternalReporter(true); (sendTestErrorReport as jest.Mock).mockResolvedValueOnce('confirmed-123'); await open();
 await fireEvent.press(await screen.findByLabelText('Send test report')); expect(await screen.findByText('Test report received: confirmed-123')).toBeTruthy();
 (sendTestErrorReport as jest.Mock).mockRejectedValueOnce(new Error('offline')); await fireEvent.press(screen.getByLabelText('Send test report'));
 expect(await screen.findByText('The test report was not confirmed. Check your connection and try again.')).toBeTruthy();
});
