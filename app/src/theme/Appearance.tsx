import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import tokens from './gather.json';

export const GATHER_PALETTES = tokens.palettes;
export const gatherMetrics = tokens.metrics;
export const APPEARANCE_KEY = 'bevi.appearance.v1';
export const DEFAULT_APPEARANCE = 'automatic';

type Preference = {
  choice: string;
  choose: (id: string) => void;
  saveFailed: boolean;
};

const Appearance = createContext<Preference | null>(null);

export function useAppearance() {
  return useContext(Appearance);
}

function isChoice(id: string | null): id is string {
  return id === 'classic' || id === 'automatic' || GATHER_PALETTES.some((p) => p.id === id);
}

/** One preference per device. It contains only a palette ID and never gates session bootstrap. */
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<string>(DEFAULT_APPEARANCE);
  const [saveFailed, setSaveFailed] = useState(false);
  const changed = useRef(false);
  const writes = useRef(Promise.resolve());

  useEffect(() => {
    let mounted = true;
    void AsyncStorage.getItem(APPEARANCE_KEY).then((saved) => {
      if (mounted && !changed.current && isChoice(saved)) setChoice(saved);
    }).catch(() => { /* Storage can be disabled. The in-memory preference still works. */ });
    return () => { mounted = false; };
  }, []);

  const choose = useCallback((id: string) => {
    if (!isChoice(id)) return;
    changed.current = true;
    setChoice(id);
    setSaveFailed(false);
    // Serialize rapid taps. A late read or an older failed write cannot revert a newer choice.
    const next: Promise<void> = writes.current.then(() => AsyncStorage.setItem(APPEARANCE_KEY, id))
      .catch(() => { if (writes.current === next) setSaveFailed(true); });
    writes.current = next;
  }, []);
  const value = useMemo(() => ({ choice, choose, saveFailed }), [choice, choose, saveFailed]);
  return <Appearance.Provider value={value}>{children}</Appearance.Provider>;
}
