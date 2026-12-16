import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import type { Recommendation } from '@bevi/shared';
import type { FlashListProps } from '@shopify/flash-list';
import { api } from '@/api/client';
import { controls } from '@/testing/fakeApi';
import { visibleCategories } from '@/lib/categories';
import { RecommendedTab } from '../RecommendedTab';
let mockProps: FlashListProps<Recommendation>;
jest.mock('@shopify/flash-list',()=>{
  const React=require('react'); const { View }=require('react-native');
  function FlashList(props: FlashListProps<Recommendation>) {
    mockProps=props;
    return <View>{props.ListHeaderComponent}{props.data?.map((item,index)=><View key={item.bev.id}>
      {props.renderItem?.({ item,index,target:'Cell',extraData:undefined })}
    </View>)}</View>;
  }
  return { FlashList };
});
jest.mock('expo-router',()=>({ useRouter:()=>({ push:jest.fn() }) }));
let qc: QueryClient;
beforeEach(()=>{
  controls.setLatency(0); controls.resetToFixtures(); controls.signInAs('tester');
  qc=new QueryClient({ defaultOptions:{ queries:{ retry:false,gcTime:Infinity },mutations:{ retry:false } } });
});
afterEach(()=>{ qc.clear(); jest.restoreAllMocks(); });
async function start() {
  await render(<QueryClientProvider client={qc}><RecommendedTab categoryId={undefined} categories={visibleCategories(true)}
    onCategory={()=>{}} onCategoryPress={()=>{}} /></QueryClientProvider>);
  await screen.findByText(/Based on 12 Bevs/);
}
function visible(index=0) {
  const item=mockProps.data![index]!;
  mockProps.onViewableItemsChanged?.({ viewableItems:[{ item,index,key:item.bev.id,isViewable:true,timestamp:Date.now() }],changed:[] });
}
it('records a qualifying visible row separately from serving and ignores repeated callbacks',async()=>{
  const record=jest.spyOn(api.recs,'recordImpressions'); await start();
  expect(record).not.toHaveBeenCalled();
  expect(mockProps.viewabilityConfig).toEqual({ itemVisiblePercentThreshold:50,minimumViewTime:500 });
  await act(async()=>visible());
  await waitFor(()=>expect(record).toHaveBeenCalledTimes(1));
  expect(record.mock.calls[0]![1]).toEqual([{ bevId:mockProps.data![0]!.bev.id,position:0 }]);
  await act(async()=>visible()); expect(record).toHaveBeenCalledTimes(1);
});
it('keeps rows and product actions usable if impression delivery fails',async()=>{
  jest.spyOn(api.recs,'recordImpressions').mockRejectedValue(new Error('Logging down'));
  await start(); const name=mockProps.data![0]!.bev.name;
  await act(async()=>visible());
  expect(screen.getByRole('button',{ name })).toBeTruthy();
  expect(screen.getByRole('button',{ name:`Not interested in ${name}` })).toBeTruthy();
  expect(screen.queryByText('Logging down')).toBeNull();
});
