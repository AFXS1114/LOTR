import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, space } from '../theme/theme';
import { Button } from './Button';
import { T } from './Text';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

interface ScreenProps {
  children: React.ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Extra bottom padding so floating buttons don't cover the last item. */
  withFab?: boolean;
}

/** Standard scrolling screen with consistent padding and optional pull-to-refresh. */
export function Screen({ children, onRefresh, refreshing, withFab }: ScreenProps) {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.screenContent, withFab && { paddingBottom: 110 }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.ink} /> : undefined
      }
    >
      {children}
    </ScrollView>
  );
}

/** Screen for forms: scrolls, avoids the keyboard, and pins the action area at the bottom. */
export function FormScreen({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.screenContent}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      <View style={styles.footer}>{footer}</View>
    </KeyboardAvoidingView>
  );
}

export function Card({
  children,
  style,
  onPress,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        android_ripple={{ color: 'rgba(0,0,0,0.06)' }}
        style={({ pressed }) => [styles.card, style, pressed && { opacity: 0.85 }]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionRow}>
      <T variant="h2">{title}</T>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button">
          <T variant="title" tone="brass">
            {actionLabel}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

type Tone = 'success' | 'danger' | 'warn' | 'neutral' | 'ink';
const badgeColors: Record<Tone, { bg: string; fg: string }> = {
  success: { bg: colors.successTint, fg: colors.success },
  danger: { bg: colors.dangerTint, fg: colors.danger },
  warn: { bg: colors.warnTint, fg: colors.warn },
  neutral: { bg: colors.neutralTint, fg: colors.muted },
  ink: { bg: colors.ink, fg: colors.white },
};

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const c = badgeColors[tone];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <T variant="caption" style={{ color: c.fg, fontWeight: '700' }}>
        {label}
      </T>
    </View>
  );
}

/** Label on the left, value on the right. */
export function KeyValue({ label, value, valueTone }: { label: string; value: string; valueTone?: React.ComponentProps<typeof T>['tone'] }) {
  return (
    <View style={styles.kv}>
      <T tone="muted" style={styles.kvLabel}>
        {label}
      </T>
      <T tone={valueTone} style={styles.kvValue}>
        {value}
      </T>
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon: IconName;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={30} color={colors.ink} />
      </View>
      <T variant="h2" style={styles.center}>
        {title}
      </T>
      <T tone="muted" style={[styles.center, { marginTop: 6 }]}>
        {message}
      </T>
      {actionLabel && onAction ? <Button title={actionLabel} onPress={onAction} style={{ marginTop: 20, alignSelf: 'stretch' }} /> : null}
    </View>
  );
}

export function LoadingView({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.centered}>
      <ActivityIndicator size="large" color={colors.ink} />
      <T tone="muted" style={{ marginTop: 12 }}>
        {label}
      </T>
    </View>
  );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.centered}>
      <Ionicons name="alert-circle-outline" size={40} color={colors.danger} />
      <T variant="h2" style={{ marginTop: 8 }}>
        Couldn’t load this
      </T>
      <T tone="muted" style={[styles.center, { marginTop: 4, marginBottom: 16 }]}>
        {message}
      </T>
      <Button title="Try again" onPress={onRetry} variant="secondary" />
    </View>
  );
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Ionicons name="alert-circle" size={18} color={colors.danger} style={{ marginRight: 8, marginTop: 1 }} />
      <T tone="danger" style={{ flex: 1 }}>
        {message}
      </T>
    </View>
  );
}

export function InfoBanner({ message, tone = 'warn' }: { message: string; tone?: 'warn' | 'neutral' }) {
  const bg = tone === 'warn' ? colors.warnTint : colors.neutralTint;
  const fg = tone === 'warn' ? 'warn' : 'muted';
  return (
    <View style={[styles.banner, { backgroundColor: bg, borderColor: bg }]}>
      <Ionicons
        name="information-circle"
        size={18}
        color={tone === 'warn' ? colors.warn : colors.muted}
        style={{ marginRight: 8, marginTop: 1 }}
      />
      <T tone={fg} style={{ flex: 1 }}>
        {message}
      </T>
    </View>
  );
}

export function Fab({ onPress, label }: { onPress: () => void; label: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.fab, pressed && { opacity: 0.85 }]}
    >
      <Ionicons name="add" size={30} color={colors.white} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.bg },
  screenContent: { padding: space.lg, paddingBottom: space.xxl },
  footer: {
    padding: space.lg,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    gap: space.sm,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: space.lg,
    marginBottom: space.md,
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: space.md,
    marginBottom: space.md,
  },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' },
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  kvLabel: { flexShrink: 0, marginRight: space.md },
  kvValue: { flex: 1, textAlign: 'right', fontWeight: '600' },
  empty: { alignItems: 'center', paddingVertical: space.xxl, paddingHorizontal: space.lg },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.brassTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.md,
  },
  center: { textAlign: 'center' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, backgroundColor: colors.bg },
  banner: {
    flexDirection: 'row',
    backgroundColor: colors.dangerTint,
    borderColor: colors.dangerTint,
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: space.md,
    marginBottom: space.md,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.brass,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
});
