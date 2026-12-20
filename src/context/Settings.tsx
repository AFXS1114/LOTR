import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppSettings } from '../types';
import { repo, errorMessage } from '../data';
import { formatMoney } from '../domain/money';
import { ErrorView, LoadingView } from '../components/Layout';

interface Value {
  settings: AppSettings;
  reload: () => Promise<void>;
  /** Formats minor units using the configured currency. */
  money: (minor: number) => string;
}

const SettingsContext = createContext<Value | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setError(null);
      setSettings(await repo.settings.getAll());
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const value = useMemo<Value | null>(
    () =>
      settings
        ? { settings, reload, money: (minor: number) => formatMoney(minor, settings.currencySymbol) }
        : null,
    [settings, reload],
  );

  if (error) return <ErrorView message={error} onRetry={reload} />;
  if (!value) return <LoadingView label="Loading settings…" />;
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): Value {
  const v = useContext(SettingsContext);
  if (!v) throw new Error('useSettings must be used inside SettingsProvider');
  return v;
}
