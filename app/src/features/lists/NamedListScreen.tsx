import { isApiError } from '@bevi/shared';
import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query';
import { useIsFocused,useLocalSearchParams,useRouter } from 'expo-router';
import { useEffect,useRef,useState } from 'react';
import { StyleSheet,Text,View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAddWantToTry,useRemoveWantToTry } from '@/api/hooks';
import { api } from '@/api/client';
import { BevRow } from '@/components/BevRow';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Header } from '@/components/Header';
import { SearchBar } from '@/components/SearchBar';
import { Sheet } from '@/components/Sheet';
import { Skeleton } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { useDebouncedValue } from '@/features/add-bev/useDebouncedValue';
import { useBack } from '@/lib/useBack';
import { spacing,type,useTheme } from '@/theme';
import { BevList } from './BevList';
import { namedListsApi,NAMED_LISTS_KEY,namedStyles } from './NamedListsScreen';
import { namedListUrl,shareNamedListLink } from './namedListLink';
import { captureUsage } from '@/features/usage/events';
export function NamedListScreen() {
 const focused=useIsFocused();
 const {id='',token}=useLocalSearchParams<{id:string;token?:string}>();const {colors}=useTheme();const router=useRouter();const back=useBack();const qc=useQueryClient();
 const query=useQuery({queryKey:[...NAMED_LISTS_KEY,id,token??null],queryFn:()=>namedListsApi().get(id,token),staleTime:0,refetchInterval:60_000});
 const inaccessible=query.isError&&isApiError(query.error)&&['not_found','unauthorized','age_restricted'].includes(query.error.code);
 const list=inaccessible?undefined:query.data?.list;const items=inaccessible?[]:query.data?.items??[];
 const measuredList=useRef<string | null>(null);
 useEffect(()=>{ if(focused && list && measuredList.current!==id) { measuredList.current=id; captureUsage('action',{action:'list_view',ok:true,durationMs:0}); } },[focused,list,id]);
 const [name,setName]=useState('');const [search,setSearch]=useState('');const [notice,setNotice]=useState<string|null>(null);const [confirm,setConfirm]=useState(false);const deleted=useRef(false);
 useEffect(()=>{if(list?.name!==undefined)setName(list.name);},[list?.name]);
 const searchText=useDebouncedValue(search.trim());
 const found=useQuery({queryKey:['bevi','bevs','namedSearch',searchText],queryFn:()=>api.bevs.search({q:searchText,limit:10}),enabled:!!list?.canEdit&&!!searchText});
 const edit=useMutation({mutationFn:(work:()=>Promise<unknown>)=>work(),onSuccess:()=>qc.invalidateQueries({queryKey:NAMED_LISTS_KEY})});
 const add=useAddWantToTry();const remove=useRemoveWantToTry();
 const refreshSaved={onSuccess:()=>{void qc.invalidateQueries({queryKey:NAMED_LISTS_KEY});}};
 const header=list?<View>
  {list.canEdit?<View style={namedStyles.summary}>
   <TextField label="List name" value={name} onChange={setName} maxLength={80}/>
   <Button disabled={!name.trim()||name.trim()===list.name||edit.isPending} onPress={()=>edit.mutate(()=>namedListsApi().rename(id,name))}>Save name</Button>
   <Text style={[type.body,{color:colors.textSecondary}]}>{list.shared?'Anyone signed in with your link can view this list.':'Private. Enable sharing to make a link for signed-in Bevi users.'}</Text>
   <Button variant="outlined" disabled={edit.isPending} onPress={()=>edit.mutate(()=>namedListsApi().setSharing(id,!list.shared))}>{list.shared?'Make private':'Enable sharing'}</Button>
   {list.shareToken?<Button variant="outlined" onPress={async()=>setNotice(await shareNamedListLink(namedListUrl(id,list.shareToken!)))}>Share link</Button>:null}
   {notice?<Text style={[type.body,{color:colors.textSecondary}]} accessibilityLiveRegion="polite">{notice}</Text>:null}
   <Button variant="ghost" disabled={edit.isPending} onPress={()=>{edit.reset();setConfirm(true);}}>Delete list</Button>
   <SearchBar placeholder="Find a Bev to add" value={search} onChange={setSearch}/>
   {found.isError?<ErrorState error={found.error} onRetry={()=>void found.refetch()}/>:null}
   {searchText&&found.isFetching?<Skeleton variant="row"/>:null}
   {searchText&&!found.isFetching&&found.data?.items.length===0?<Text style={[type.body,{color:colors.textSecondary}]}>No Bevs match your search.</Text>:null}
   {searchText?found.data?.items.map((bev)=><View key={bev.id}>
    <BevRow bev={bev} showImage actions={false} meta={bev.flavor??undefined} onPress={()=>router.push({pathname:'/bev/[id]',params:{id:bev.id}})}/>
    <Button variant="outlined" disabled={edit.isPending||items.some((i)=>i.bev.id===bev.id)}
     accessibilityLabel={`Add ${[bev.name,bev.brand,bev.flavor].filter(Boolean).join(' · ')} to this list`}
     onPress={()=>edit.mutate(async()=>{await namedListsApi().addBev(id,bev.id);setSearch('');})}>Add to list</Button>
   </View>):null}
  </View>:null}
  {edit.isError?<ErrorState error={edit.error} onRetry={()=>edit.variables&&edit.mutate(edit.variables)}/>:null}
 </View>:null;
 return <SafeAreaView edges={['top','left','right','bottom']} style={[styles.fill,{backgroundColor:colors.surface}]}>
  <Header title={list?.name??'List'} onBack={back}/>
  <BevList data={items} query={query} header={header} keyExtractor={(r)=>r.bev.id}
   empty={<EmptyState icon="list" title="No Bevs in this list" body="Add drinks to collect them here. Unavailable drinks stay hidden."/>}
   renderItem={({item,index})=><View>
    <BevRow bev={item.bev} showImage score={item.bev.bayesScore} saved={item.saved??false}
     onPress={()=>router.push({pathname:'/bev/[id]',params:{id:item.bev.id}})}
     onRank={item.ranked?undefined:()=>router.push({pathname:'/rank/[bevId]',params:{bevId:item.bev.id}})}
     onSave={item.saved===undefined?undefined:()=>item.saved?remove.mutate(item.bev.id,refreshSaved):add.mutate({bevId:item.bev.id},refreshSaved)}/>
    {list?.canEdit?<View style={namedStyles.actions}>
     <Button variant="ghost" disabled={index===0||edit.isPending} accessibilityLabel={`Move ${item.bev.name} up`}
      onPress={()=>edit.mutate(()=>namedListsApi().moveBev(id,item.bev.id,items[index-1]!.bev.id))}>Up</Button>
     <Button variant="ghost" disabled={index===items.length-1||edit.isPending} accessibilityLabel={`Move ${item.bev.name} down`}
      onPress={()=>edit.mutate(()=>namedListsApi().moveBev(id,item.bev.id,items[index+2]?.bev.id??null))}>Down</Button>
     <Button variant="ghost" disabled={edit.isPending} accessibilityLabel={`Remove ${item.bev.name} from this list`}
      onPress={()=>edit.mutate(()=>namedListsApi().removeBev(id,item.bev.id))}>Remove</Button>
    </View>:null}
   </View>}/>
  <Sheet open={confirm} title="Delete this list?" onClose={()=>setConfirm(false)} onClosed={()=>{if(deleted.current){deleted.current=false;back();}}}>
   <View style={namedStyles.summary}><Text style={[type.body,{color:colors.text}]}>Your drinks, rankings and Want to Try stay.</Text>
    <Button disabled={edit.isPending} onPress={()=>edit.mutate(async()=>{await namedListsApi().remove(id);deleted.current=true;setConfirm(false);})}>Delete list</Button>
    {edit.isError?<ErrorState error={edit.error} onRetry={()=>edit.variables&&edit.mutate(edit.variables)}/>:null}
    <Button variant="ghost" onPress={()=>setConfirm(false)}>Cancel</Button>
   </View>
  </Sheet>
 </SafeAreaView>;
}
const styles=StyleSheet.create({fill:{flex:1}});
