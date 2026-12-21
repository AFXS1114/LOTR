import React, { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { errorMessage, initDatabase, repo } from './src/data';
import { SettingsProvider } from './src/context/Settings';
import { ToastProvider } from './src/context/Toast';
import BootScreen from './src/components/BootScreen';
import { ErrorView } from './src/components/Layout';
import AppNavigator from './src/navigation/AppNavigator';

/**
 * Gate that boots the data layer and shows the animated BootScreen while it works.
 * Each real step reports itself: opening + migrating the database, generating the
 * month's rent charges, then preloading settings (which the SettingsProvider would
 * otherwise do itself, so screens never see a bare spinner).
 */
function Boot({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const boot = useCallback(async () => {
    setExiting(false);
    setStep(0);
    setError(null);
    try {
      await initDatabase();
      setStep(1);
      await repo.ledger.ensureRentCharges();
      setStep(2);
      await repo.settings.getAll(); // warm the SettingsProvider's load
      setStep(3);
      setExiting(true);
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
  if (!ready) return <BootScreen step={step} exiting={exiting} onExited={() => setReady(true)} />;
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
