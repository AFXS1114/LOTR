import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { repo, errorMessage } from '../data';
import { RootStackParamList } from '../navigation/types';
import { useToast } from '../context/Toast';
import { Button } from '../components/Button';
import { TextField } from '../components/Fields';
import { ErrorBanner, FormScreen, LoadingView } from '../components/Layout';
import { T } from '../components/Text';
import { colors, radius, space } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'TenantForm'>;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function TenantFormScreen({ route, navigation }: Props) {
  const tenantId = route.params?.tenantId;
  const toast = useToast();
  const [loading, setLoading] = useState(!!tenantId);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [emergency, setEmergency] = useState('');
  const [notes, setNotes] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ fullName?: string; email?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!tenantId) return;
    repo.tenants
      .get(tenantId)
      .then((t) => {
        if (!t) return setFormError('This tenant no longer exists.');
        setFullName(t.fullName);
        setPhone(t.phone);
        setEmail(t.email);
        setEmergency(t.emergencyContact);
        setNotes(t.notes);
        setPhotoUri(t.photoUri);
      })
      .catch((e) => setFormError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [tenantId]);

  const pickImage = async (source: 'camera' | 'library') => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          toast('Camera permission is required to take a photo.', 'error');
          return;
        }
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.6,
        });
        if (!res.canceled && res.assets[0]) {
          setPhotoUri(res.assets[0].uri);
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          toast('Photo library permission is required to upload a photo.', 'error');
          return;
        }
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.6,
        });
        if (!res.canceled && res.assets[0]) {
          setPhotoUri(res.assets[0].uri);
        }
      }
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const save = async () => {
    const next: typeof errors = {};
    if (!fullName.trim()) next.fullName = 'Enter the tenant’s full name.';
    if (email.trim() && !EMAIL.test(email.trim())) next.email = 'Enter a valid email, or leave it empty.';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const input = { fullName, phone, email, emergencyContact: emergency, notes, photoUri };
      if (tenantId) await repo.tenants.update(tenantId, input);
      else await repo.tenants.create(input);
      toast(tenantId ? 'Tenant updated' : `${fullName.trim()} added`);
      navigation.goBack();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingView />;

  return (
    <FormScreen footer={<Button title={tenantId ? 'Save changes' : 'Add tenant'} onPress={save} loading={saving} />}>
      <ErrorBanner message={formError} />
      <View style={styles.photoSection}>
        <View style={styles.avatar}>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.avatarImg} />
          ) : (
            <Ionicons name="person-outline" size={32} color={colors.muted} />
          )}
        </View>
        <View style={styles.photoActions}>
          <T variant="caption" tone="muted" style={{ fontWeight: '600', marginBottom: space.xs }}>
            Tenant photo (optional)
          </T>
          <View style={styles.photoButtons}>
            <Pressable
              onPress={() => pickImage('camera')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.photoBtn, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name="camera-outline" size={16} color={colors.ink} />
              <T variant="caption" style={styles.photoBtnText}>
                Capture
              </T>
            </Pressable>
            <Pressable
              onPress={() => pickImage('library')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.photoBtn, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name="image-outline" size={16} color={colors.ink} />
              <T variant="caption" style={styles.photoBtnText}>
                Upload
              </T>
            </Pressable>
            {photoUri ? (
              <Pressable
                onPress={() => setPhotoUri(null)}
                accessibilityRole="button"
                accessibilityLabel="Remove photo"
                style={({ pressed }) => [styles.photoBtn, styles.removeBtn, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name="trash-outline" size={16} color={colors.danger} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>

      <TextField label="Full name" value={fullName} onChangeText={setFullName} error={errors.fullName} autoCapitalize="words" />
      <TextField label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Optional" />
      <TextField label="Email" value={email} onChangeText={setEmail} error={errors.email} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} placeholder="Optional" />
      <TextField label="Emergency contact" value={emergency} onChangeText={setEmergency} placeholder="Name and number (optional)" />
      <TextField label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Occupation, house rules agreed, etc." />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  photoSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.md,
    padding: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.neutralTint,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  photoActions: {
    flex: 1,
  },
  photoButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  photoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.neutralTint,
  },
  photoBtnText: {
    fontWeight: '600',
    color: colors.ink,
  },
  removeBtn: {
    backgroundColor: colors.dangerTint,
  },
});
