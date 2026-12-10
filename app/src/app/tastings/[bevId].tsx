import { useLocalSearchParams } from 'expo-router';
import { TastingScreen } from '@/features/tastings/TastingScreen';
export default function TastingRoute(){const {bevId,mode}=useLocalSearchParams<{bevId:string;mode?:string}>();return <TastingScreen bevId={bevId} startLogging={mode==='log'}/>;}
