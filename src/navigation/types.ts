import { NavigatorScreenParams, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';

export type TabParamList = {
  Dashboard: undefined;
  Rooms: undefined;
  Tenants: undefined;
  Dues: undefined;
  Settings: undefined;
};

export type RootStackParamList = {
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  RoomDetail: { roomId: string };
  RoomForm: { roomId?: string } | undefined;
  MeterReading: { roomId: string };
  TenantDetail: { tenantId: string };
  TenantForm: { tenantId?: string } | undefined;
  MoveIn: { tenantId?: string; roomId?: string } | undefined;
  MoveOut: { leaseId: string };
  Ledger: { leaseId: string };
  Collections: { period?: string } | undefined;
  PaymentForm: { leaseId: string };
  ChargeForm: { leaseId: string };
};

export type RootNav = NativeStackNavigationProp<RootStackParamList>;

/** Navigation to any root-stack screen, usable from tab screens too. */
export const useRootNav = () => useNavigation<RootNav>();
