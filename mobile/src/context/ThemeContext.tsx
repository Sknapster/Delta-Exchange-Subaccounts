import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { darkTheme, lightTheme, Theme } from '../theme';

type Pref = 'system' | 'light' | 'dark';
type Ctx = { theme: Theme; pref: Pref; setPref: (p: Pref) => void };

const ThemeContext = createContext<Ctx | undefined>(undefined);
const STORAGE_KEY = 'theme_pref';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [pref, setPrefState] = useState<Pref>('system');
  const [systemScheme, setSystemScheme] = useState(Appearance.getColorScheme());

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((v) => {
      if (v === 'light' || v === 'dark' || v === 'system') setPrefState(v);
    });
    const sub = Appearance.addChangeListener(({ colorScheme }) => setSystemScheme(colorScheme));
    return () => sub.remove();
  }, []);

  const setPref = (p: Pref) => {
    setPrefState(p);
    AsyncStorage.setItem(STORAGE_KEY, p);
  };

  const theme = useMemo(() => {
    const effective = pref === 'system' ? systemScheme : pref;
    return effective === 'dark' ? darkTheme : lightTheme;
  }, [pref, systemScheme]);

  return <ThemeContext.Provider value={{ theme, pref, setPref }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
