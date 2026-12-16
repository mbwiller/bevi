import { ApiError, type NamedListsApi } from '@bevi/shared';
import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView,StyleSheet,Text,View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/api/client';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Header } from '@/components/Header';
import { Skeleton } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { useBack } from '@/lib/useBack';
import { spacing,type,useTheme } from '@/theme';
export const NAMED_LISTS_KEY=['bevi','namedLists'] as const;
export function namedListsApi():NamedListsApi {
 if(!api.lists) throw new ApiError('unknown','Named lists are unavailable. Try again after updating Bevi.'); return api.lists;
}
export function NamedListsScreen() {
 const {colors}=useTheme();const router=useRouter();const back=useBack();const qc=useQueryClient();const [name,setName]=useState('');
 const query=useQuery({queryKey:NAMED_LISTS_KEY,queryFn:()=>namedListsApi().listMine()});
 const create=useMutation({mutationFn:()=>namedListsApi().create(name.trim()),onSuccess:(list)=>{
  setName('');void qc.invalidateQueries({queryKey:NAMED_LISTS_KEY});router.push({pathname:'/list/[id]',params:{id:list.id}});
 }});
 return <SafeAreaView edges={['top','left','right','bottom']} style={[styles.fill,{backgroundColor:colors.surface}]}>
  <Header title="My lists" onBack={back}/><ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
   <TextField label="List name" value={name} onChange={setName} maxLength={80}/>
   <Button disabled={!name.trim()||create.isPending||(query.data?.length??0)>=20} loading={create.isPending} onPress={()=>create.mutate()}>Create list</Button>
   {(query.data?.length??0)>=20?<Text style={[type.body,{color:colors.textSecondary}]}>You can keep up to 20 lists. Delete a list to make room.</Text>:null}
   {create.isError?<ErrorState error={create.error} onRetry={()=>create.mutate()}/>:null}
   {query.isPending?<Skeleton variant="row"/>:query.isError?<ErrorState error={query.error} onRetry={()=>void query.refetch()}/>:
    query.data.length===0?<EmptyState icon="list" title="No lists yet" body="Collect Bevs for a weekend, a category or your favourites."/>:
    query.data.map((list)=><Button key={list.id} variant="outlined" block onPress={()=>router.push({pathname:'/list/[id]',params:{id:list.id}})}>{list.name}</Button>)}
  </ScrollView>
 </SafeAreaView>;
}
export const namedStyles=StyleSheet.create({summary:{padding:spacing.gutter,gap:spacing.sm},actions:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm,paddingHorizontal:spacing.gutter}});
const styles=StyleSheet.create({fill:{flex:1},body:{padding:spacing.gutter,gap:spacing.md}});
