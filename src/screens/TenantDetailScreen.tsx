import React from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { repo, errorMessage } from '../data';
import { RootStackParamList } from '../navigation/types';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettings } from '../context/Settings';
import { useToast } from '../context/Toast';
import { formatDate } from '../domain/dates';
import { Button } from '../components/Button';
import { confirm } from '../components/confirm';
import { Badge, Card, ErrorView, KeyValue, LoadingView, Screen, SectionTitle } from '../components/Layout';
import { T } from '../components/Text';
import { colors, space } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'TenantDetail'>;

export default function TenantDetailScreen({ route, navigation }: Props) {
  const { tenantId } = route.params;
  const { money } = useSettings();
  const toast = useToast();
  const { data, loading, error, retry } = useFocusQuery(async () => {
    const [tenant, leases, dues] = await Promise.all([
      repo.tenants.get(tenantId),
      repo.leases.listForTenant(tenantId),
      repo.ledger.listDues(),
    ]);
    return { tenant, leases, dues: dues.filter((d) => d.lease.tenantId === tenantId) };
  });

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={retry} />;
  if (!data) return null;
  if (!data.tenant) return <ErrorView message="This tenant no longer exists." onRetry={() => navigation.goBack()} />;

  const { tenant, leases, dues } = data;
  const active = leases.filter((l) => l.status === 'active');
  const past = leases.filter((l) => l.status === 'ended');
  const dueFor = (leaseId: string) => dues.find((d) => d.lease.id === leaseId);

  const open = (url: string) =>
    Linking.openURL(url).catch(() => toast('Couldn’t open that on this device.', 'error'));

  const deleteTenant = () =>
    confirm({
      title: `Delete ${tenant.fullName}?`,
      message: 'They will be removed from your tenant list. Past payment history stays in your records.',
      confirmLabel: 'Delete tenant',
      destructive: true,
      onConfirm: async () => {
        try {
          await repo.tenants.remove(tenant.id);
          toast(`${tenant.fullName} deleted`);
          navigation.goBack();
        } catch (e) {
          toast(errorMessage(e), 'error');
        }
      },
    });

  return (
    <Screen>
      <Card>
        <View style={styles.headerRow}>
          <View style={styles.avatar}>
            {tenant.photoUri ? (
              <Image source={{ uri: tenant.photoUri }} style={styles.avatarImg} />
            ) : (
              <Ionicons name="person-outline" size={26} color={colors.muted} />
            )}
          </View>
          <T variant="h1" style={{ flex: 1 }}>
            {tenant.fullName}
          </T>
        </View>
        {tenant.phone ? <KeyValue label="Phone" value={tenant.phone} /> : null}
        {tenant.email ? <KeyValue label="Email" value={tenant.email} /> : null}
        {tenant.emergencyContact ? <KeyValue label="Emergency contact" value={tenant.emergencyContact} /> : null}
        {tenant.notes ? <T style={{ marginTop: 8 }}>{tenant.notes}</T> : null}
        {!tenant.phone && !tenant.email && !tenant.emergencyContact && !tenant.notes ? (
          <T tone="muted" style={{ marginTop: 4 }}>
            No contact details yet. Tap Edit to add some.
          </T>
        ) : null}
      </Card>
      {tenant.phone || tenant.email ? (
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
          {tenant.phone ? <Button title="Call" icon="call-outline" variant="secondary" style={{ flex: 1 }} onPress={() => open(`tel:${tenant.phone}`)} /> : null}
          {tenant.email ? <Button title="Email" icon="mail-outline" variant="secondary" style={{ flex: 1 }} onPress={() => open(`mailto:${tenant.email}`)} /> : null}
        </View>
      ) : null}

      <SectionTitle title="Current room" />
      {active.length === 0 ? (
        <Card>
          <T tone="muted" style={{ marginBottom: 12 }}>
            {tenant.fullName} isn’t assigned to a room right now.
          </T>
          <Button title="Assign a room" icon="key-outline" onPress={() => navigation.navigate('MoveIn', { tenantId: tenant.id })} />
        </Card>
      ) : (
        active.map((l) => {
          const d = dueFor(l.id);
          return (
            <Card key={l.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <T variant="h2">{l.roomName}</T>
                {d && d.overdueMinor > 0 ? (
                  <Badge label="Overdue" tone="danger" />
                ) : d && d.balanceMinor > 0 ? (
                  <Badge label="Owes" tone="warn" />
                ) : (
                  <Badge label="Paid up" tone="success" />
                )}
              </View>
              <KeyValue label="Since" value={formatDate(l.startDate)} />
              <KeyValue label="Rent" value={`${money(l.monthlyRentMinor)} / month, due day ${l.dueDay}`} />
              <KeyValue label="Balance" value={money(d?.balanceMinor ?? 0)} valueTone={d && d.balanceMinor > 0 ? 'danger' : 'success'} />
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <Button title="Dues" variant="secondary" style={{ flex: 1 }} onPress={() => navigation.navigate('Ledger', { leaseId: l.id })} />
                <Button title="Move out" variant="danger" style={{ flex: 1 }} onPress={() => navigation.navigate('MoveOut', { leaseId: l.id })} />
              </View>
            </Card>
          );
        })
      )}

      {past.length > 0 ? (
        <>
          <SectionTitle title="Past rooms" />
          {past.map((l) => (
            <Card key={l.id} onPress={() => navigation.navigate('Ledger', { leaseId: l.id })}>
              <T variant="title">{l.roomName}</T>
              <T variant="caption" tone="muted">
                {formatDate(l.startDate)} to {l.endDate ? formatDate(l.endDate) : '—'}
              </T>
            </Card>
          ))}
        </>
      ) : null}

      <View style={{ gap: 8, marginTop: 16 }}>
        <Button title="Edit tenant" variant="secondary" icon="create-outline" onPress={() => navigation.navigate('TenantForm', { tenantId: tenant.id })} />
        <Button title="Delete tenant" variant="danger" icon="trash-outline" onPress={deleteTenant} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.xs,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.neutralTint,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
});
