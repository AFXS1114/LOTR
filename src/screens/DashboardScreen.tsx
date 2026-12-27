import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { repo } from '../data';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettings } from '../context/Settings';
import { useRootNav } from '../navigation/types';
import { daysBetween, formatDate, today } from '../domain/dates';
import { Card, EmptyState, ErrorView, InfoBanner, LoadingView, Screen, SectionTitle } from '../components/Layout';
import { T } from '../components/Text';
import { colors, radius, space } from '../theme/theme';

export default function DashboardScreen() {
  const nav = useRootNav();
  const { money, settings } = useSettings();
  const { data, loading, error, refreshing, retry, refresh } = useFocusQuery(() => repo.overview.dashboardSummary());

  if (loading && !data) return <LoadingView label="Loading your dashboard…" />;
  if (error && !data) return <ErrorView message={error} onRetry={retry} />;
  if (!data) return null;

  if (data.totalRooms === 0) {
    return (
      <Screen onRefresh={refresh} refreshing={refreshing}>
        <Card>
          <EmptyState
            icon="home-outline"
            title="Welcome to RentApp"
            message="Start by adding the rooms you rent out. Then add tenants and move them in to start tracking rent."
            actionLabel="Add your first room"
            onAction={() => nav.navigate('RoomForm')}
          />
        </Card>
      </Screen>
    );
  }

  const ratesMissing = settings.waterRateMinor === 0 || settings.powerRateMinor === 0;

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      {/* Hero: the one number a landlord checks first */}
      <View style={styles.hero}>
        <T tone="white" style={{ opacity: 0.75 }}>
          Still to collect
        </T>
        <T variant="display" tone="white" style={{ marginTop: 2 }}>
          {money(data.outstandingMinor)}
        </T>
        <View style={styles.heroRow}>
          <View style={styles.heroCol}>
            <T variant="caption" tone="white" style={{ opacity: 0.75 }}>
              Overdue
            </T>
            <T variant="title" tone={data.overdueMinor > 0 ? 'dangerOnInk' : 'white'}>
              {money(data.overdueMinor)}
            </T>
          </View>
          <Pressable
            onPress={() => nav.navigate('Collections')}
            accessibilityRole="button"
            accessibilityLabel="Collected this month, tap to view collection records"
            style={({ pressed }) => [styles.heroCol, pressed && { opacity: 0.75 }]}
          >
            <T variant="caption" tone="white" style={{ opacity: 0.75 }}>
              Collected this month ›
            </T>
            <T variant="title" tone="white">
              {money(data.collectedThisMonthMinor)}
            </T>
          </Pressable>
        </View>
      </View>

      {ratesMissing ? (
        <Pressable onPress={() => nav.navigate('Tabs', { screen: 'Settings' })}>
          <InfoBanner message="Set your water and power rates in Settings so meter readings can be billed. Tap to open." />
        </Pressable>
      ) : null}

      <SectionTitle title="Your rooms" actionLabel="All rooms" onAction={() => nav.navigate('Tabs', { screen: 'Rooms' })} />
      <Card>
        <T tone="muted" style={{ marginBottom: space.md }}>
          {data.occupied} of {data.totalRooms} occupied · {data.available} available
        </T>
        <View style={styles.strip}>
          {data.rooms.map((r) => {
            const state = !r.lease ? 'vacant' : r.overdueMinor > 0 ? 'overdue' : 'paid';
            const tile = tileColors[state];
            return (
              <Pressable
                key={r.room.id}
                onPress={() => nav.navigate('RoomDetail', { roomId: r.room.id })}
                accessibilityRole="button"
                accessibilityLabel={`${r.room.name}, ${tile.label}`}
                style={[styles.tile, { backgroundColor: tile.bg }]}
              >
                <T variant="caption" numberOfLines={1} style={{ color: tile.fg, fontWeight: '800' }}>
                  {r.room.name}
                </T>
                <T variant="caption" numberOfLines={1} style={{ color: tile.fg, fontSize: 11 }}>
                  {r.lease ? r.lease.tenantName.split(' ')[0] : 'Vacant'}
                </T>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.legend}>
          {(['vacant', 'paid', 'overdue'] as const).map((k) => (
            <View key={k} style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: tileColors[k].fg }]} />
              <T variant="caption" tone="muted">
                {tileColors[k].label}
              </T>
            </View>
          ))}
        </View>
      </Card>

      <SectionTitle title="Needs attention" actionLabel="All dues" onAction={() => nav.navigate('Tabs', { screen: 'Dues' })} />
      {data.topOverdue.length === 0 ? (
        <Card>
          <T tone="muted">Nobody is overdue. Nice work.</T>
        </Card>
      ) : (
        data.topOverdue.map((d) => (
          <Card key={d.lease.id} onPress={() => nav.navigate('Ledger', { leaseId: d.lease.id })}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1, paddingRight: space.md }}>
                <T variant="title">{d.lease.tenantName}</T>
                <T variant="caption" tone="muted">
                  {d.lease.roomName}
                  {d.oldestOverdueDate
                    ? ` · ${daysBetween(d.oldestOverdueDate, today())} days late (since ${formatDate(d.oldestOverdueDate)})`
                    : ''}
                </T>
              </View>
              <T variant="title" tone="danger">
                {money(d.overdueMinor)}
              </T>
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}

const tileColors = {
  vacant: { bg: colors.neutralTint, fg: colors.muted, label: 'Vacant' },
  paid: { bg: colors.successTint, fg: colors.success, label: 'Occupied, up to date' },
  overdue: { bg: colors.dangerTint, fg: colors.danger, label: 'Overdue' },
};

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.ink, borderRadius: radius.md, padding: space.xl, marginBottom: space.md },
  heroRow: { flexDirection: 'row', marginTop: space.lg, gap: space.xl },
  heroCol: { flex: 1 },
  strip: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: { width: 78, height: 54, borderRadius: radius.sm, padding: 8, justifyContent: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, marginTop: space.md },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 6 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
