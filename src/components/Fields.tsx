import React, { useState } from 'react';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, space } from '../theme/theme';
import { formatDate, parseISODate, toISODate } from '../domain/dates';
import { Button } from './Button';
import { T } from './Text';

function FieldShell({
  label,
  error,
  helper,
  children,
}: {
  label: string;
  error?: string | null;
  helper?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.field}>
      <T variant="caption" tone="muted" style={styles.label}>
        {label}
      </T>
      {children}
      {error ? (
        <T variant="caption" tone="danger" style={styles.msg}>
          {error}
        </T>
      ) : helper ? (
        <T variant="caption" tone="muted" style={styles.msg}>
          {helper}
        </T>
      ) : null}
    </View>
  );
}

interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string | null;
  helper?: string;
  prefix?: string;
  suffix?: string;
}

export function TextField({ label, error, helper, prefix, suffix, style, ...rest }: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <FieldShell label={label} error={error} helper={helper}>
      <View style={[styles.inputWrap, focused && styles.focused, !!error && styles.errored]}>
        {prefix ? (
          <T tone="muted" style={styles.affix}>
            {prefix}
          </T>
        ) : null}
        <TextInput
          {...rest}
          accessibilityLabel={label}
          placeholderTextColor={colors.faint}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={[styles.input, rest.multiline && styles.multiline, style]}
        />
        {suffix ? (
          <T tone="muted" style={styles.affix}>
            {suffix}
          </T>
        ) : null}
      </View>
    </FieldShell>
  );
}

/** Text field for amounts. The caller stores the raw text and parses it with parseFixed2 on save. */
export function MoneyField(props: Omit<TextFieldProps, 'keyboardType'>) {
  return <TextField {...props} keyboardType="decimal-pad" placeholder={props.placeholder ?? '0.00'} />;
}

export function DateField({
  label,
  value,
  onChange,
  error,
  helper,
  minimumDate,
  maximumDate,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  error?: string | null;
  helper?: string;
  minimumDate?: Date;
  maximumDate?: Date;
}) {
  const [open, setOpen] = useState(false);
  const handle = (e: DateTimePickerEvent, d?: Date) => {
    if (Platform.OS === 'android') setOpen(false);
    if (e.type === 'set' && d) onChange(toISODate(d));
  };
  return (
    <FieldShell label={label} error={error} helper={helper}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatDate(value)}`}
        style={[styles.inputWrap, styles.pressField, !!error && styles.errored]}
      >
        <T style={{ flex: 1 }}>{formatDate(value)}</T>
        <Ionicons name="calendar-outline" size={20} color={colors.muted} />
      </Pressable>
      {open ? (
        <>
          <DateTimePicker
            value={parseISODate(value)}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            onChange={handle}
            minimumDate={minimumDate}
            maximumDate={maximumDate}
          />
          {Platform.OS === 'ios' ? <Button title="Done" variant="secondary" onPress={() => setOpen(false)} /> : null}
        </>
      ) : null}
    </FieldShell>
  );
}

export interface Option<V extends string> {
  value: V;
  label: string;
  sublabel?: string;
}

export function SelectField<V extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select…',
  error,
  helper,
  disabled,
  emptyText = 'Nothing to choose from yet.',
}: {
  label: string;
  value: V | null;
  options: Option<V>[];
  onChange: (v: V) => void;
  placeholder?: string;
  error?: string | null;
  helper?: string;
  disabled?: boolean;
  emptyText?: string;
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const selected = options.find((o) => o.value === value);
  return (
    <FieldShell label={label} error={error} helper={helper}>
      <Pressable
        disabled={disabled}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`}
        style={[styles.inputWrap, styles.pressField, !!error && styles.errored, disabled && { opacity: 0.6 }]}
      >
        <T style={{ flex: 1 }} tone={selected ? 'text' : 'faint'}>
          {selected?.label ?? placeholder}
        </T>
        {!disabled ? <Ionicons name="chevron-down" size={20} color={colors.muted} /> : null}
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: space.xl + insets.bottom }]}>
          <T variant="h2" style={{ marginBottom: space.md }}>
            {label}
          </T>
          {options.length === 0 ? (
            <T tone="muted" style={{ paddingVertical: space.lg }}>
              {emptyText}
            </T>
          ) : (
            <FlatList
              data={options}
              keyExtractor={(o) => o.value}
              style={{ maxHeight: 380 }}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    onChange(item.value);
                    setOpen(false);
                  }}
                  style={styles.option}
                  accessibilityRole="button"
                >
                  <View style={{ flex: 1 }}>
                    <T variant="title">{item.label}</T>
                    {item.sublabel ? (
                      <T variant="caption" tone="muted">
                        {item.sublabel}
                      </T>
                    ) : null}
                  </View>
                  {item.value === value ? <Ionicons name="checkmark-circle" size={22} color={colors.success} /> : null}
                </Pressable>
              )}
            />
          )}
          <Button title="Cancel" variant="secondary" onPress={() => setOpen(false)} style={{ marginTop: space.md }} />
        </View>
      </Modal>
    </FieldShell>
  );
}

export function Segmented<V extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.segment, active && styles.segmentActive]}
          >
            <T variant="caption" style={{ fontWeight: '700', color: active ? colors.white : colors.muted }}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: space.lg },
  label: { marginBottom: 6, fontWeight: '600' },
  msg: { marginTop: 4 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.md,
  },
  pressField: { paddingVertical: 12 },
  focused: { borderColor: colors.ink, borderWidth: 2 },
  errored: { borderColor: colors.danger },
  input: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: 10 },
  multiline: { minHeight: 84, textAlignVertical: 'top' },
  affix: { marginHorizontal: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(10,20,40,0.45)' },
  sheet: {
    backgroundColor: colors.surface,
    padding: space.lg,
    paddingBottom: space.xl,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.neutralTint,
    borderRadius: radius.sm,
    padding: 3,
    marginBottom: space.md,
  },
  segment: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 6 },
  segmentActive: { backgroundColor: colors.ink },
});
