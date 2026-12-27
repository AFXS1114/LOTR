import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/theme';
import { RootStackParamList, TabParamList } from './types';
import DashboardScreen from '../screens/DashboardScreen';
import RoomsScreen from '../screens/RoomsScreen';
import TenantsScreen from '../screens/TenantsScreen';
import DuesScreen from '../screens/DuesScreen';
import SettingsScreen from '../screens/SettingsScreen';
import RoomDetailScreen from '../screens/RoomDetailScreen';
import RoomFormScreen from '../screens/RoomFormScreen';
import MeterReadingScreen from '../screens/MeterReadingScreen';
import TenantDetailScreen from '../screens/TenantDetailScreen';
import TenantFormScreen from '../screens/TenantFormScreen';
import MoveInScreen from '../screens/MoveInScreen';
import MoveOutScreen from '../screens/MoveOutScreen';
import LedgerScreen from '../screens/LedgerScreen';
import CollectionsScreen from '../screens/CollectionsScreen';
import PaymentFormScreen from '../screens/PaymentFormScreen';
import ChargeFormScreen from '../screens/ChargeFormScreen';

const Tab = createBottomTabNavigator<TabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

type IconName = React.ComponentProps<typeof Ionicons>['name'];
const TAB_ICONS: Record<keyof TabParamList, { on: IconName; off: IconName }> = {
  Dashboard: { on: 'grid', off: 'grid-outline' },
  Rooms: { on: 'bed', off: 'bed-outline' },
  Tenants: { on: 'people', off: 'people-outline' },
  Dues: { on: 'cash', off: 'cash-outline' },
  Settings: { on: 'settings', off: 'settings-outline' },
};

function Tabs() {
  return (
    <Tab.Navigator
      safeAreaInsets={{ bottom: 0 }}
      screenOptions={({ route }) => ({
        headerStyle: { backgroundColor: colors.ink },
        headerTintColor: colors.white,
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.faint,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarIcon: ({ focused, color, size }) => (
          <Ionicons name={focused ? TAB_ICONS[route.name].on : TAB_ICONS[route.name].off} size={size} color={color} />
        ),
      })}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ title: 'RentApp', tabBarLabel: 'Home' }} />
      <Tab.Screen name="Rooms" component={RoomsScreen} />
      <Tab.Screen name="Tenants" component={TenantsScreen} />
      <Tab.Screen name="Dues" component={DuesScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: colors.bg, primary: colors.ink, card: colors.ink, text: colors.white, border: colors.border },
};

export default function AppNavigator() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.white, paddingBottom: insets.bottom }}>
      <NavigationContainer theme={navTheme}>
        <Stack.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: colors.ink },
            headerTintColor: colors.white,
            headerTitleStyle: { fontWeight: '700' },
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
          <Stack.Screen name="RoomDetail" component={RoomDetailScreen} options={{ title: 'Room' }} />
          <Stack.Screen name="RoomForm" component={RoomFormScreen} options={({ route }) => ({ title: route.params?.roomId ? 'Edit room' : 'Add room' })} />
          <Stack.Screen name="MeterReading" component={MeterReadingScreen} options={{ title: 'Meter readings' }} />
          <Stack.Screen name="TenantDetail" component={TenantDetailScreen} options={{ title: 'Tenant' }} />
          <Stack.Screen name="TenantForm" component={TenantFormScreen} options={({ route }) => ({ title: route.params?.tenantId ? 'Edit tenant' : 'Add tenant' })} />
          <Stack.Screen name="MoveIn" component={MoveInScreen} options={{ title: 'Move in' }} />
          <Stack.Screen name="MoveOut" component={MoveOutScreen} options={{ title: 'Move out' }} />
          <Stack.Screen name="Ledger" component={LedgerScreen} options={{ title: 'Dues and payments' }} />
          <Stack.Screen name="Collections" component={CollectionsScreen} options={{ title: 'Collection records' }} />
          <Stack.Screen name="PaymentForm" component={PaymentFormScreen} options={{ title: 'Record payment' }} />
          <Stack.Screen name="ChargeForm" component={ChargeFormScreen} options={{ title: 'Add charge' }} />
        </Stack.Navigator>
      </NavigationContainer>
    </View>
  );
}
