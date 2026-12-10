import { AppState } from 'react-native';
export function watchUsageVisibility(listener: (visible: boolean) => void): () => void {
  listener(AppState.currentState==='active');
  const sub=AppState.addEventListener('change',state => listener(state==='active'));
  return () => sub.remove();
}
