import React, { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { errorMessage, initDatabase, repo } from './src/data';
import { SettingsProvider } from './src/context/Settings';
import { ToastProvider } from './src/context/Toast';
import { ErrorView, LoadingView } from './src/components/Layout';
import AppNavigator from './src/navigation/AppNavigator';

/** Opens the database (creating and migrating it on first launch) before showing any screen. */
function Boot({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const boot = useCallback(async () => {
    try {
      setError(null);
      await initDatabase();
      await repo.ledger.ensureRentCharges();
      setReady(true);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    boot();
  }, [boot]);

  // Bring rent up to date whenever the app returns to the foreground (e.g. a new month started).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && ready) repo.ledger.ensureRentCharges().catch(() => {});
    });
    return () => sub.remove();
  }, [ready]);

  if (error) return <ErrorView message={error} onRetry={boot} />;
  if (!ready) return <LoadingView label="Opening your records…" />;
  return <>{children}</>;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <ToastProvider>
        <Boot>
          <SettingsProvider>
            <AppNavigator />
          </SettingsProvider>
        </Boot>
      </ToastProvider>
    </SafeAreaProvider>
  );
}
