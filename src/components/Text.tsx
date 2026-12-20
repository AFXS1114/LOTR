import React from 'react';
import { StyleSheet, Text, TextProps } from 'react-native';
import { colors, ToneKey } from '../theme/theme';

type Variant = 'display' | 'h1' | 'h2' | 'title' | 'body' | 'caption';

interface Props extends TextProps {
  variant?: Variant;
  tone?: ToneKey;
}

export function T({ variant = 'body', tone = 'text', style, ...rest }: Props) {
  return <Text {...rest} style={[styles[variant], { color: colors[tone] }, style]} />;
}

const styles = StyleSheet.create({
  display: { fontSize: 34, fontWeight: '800', letterSpacing: -0.5 },
  h1: { fontSize: 24, fontWeight: '700' },
  h2: { fontSize: 19, fontWeight: '700' },
  title: { fontSize: 16, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 21 },
  caption: { fontSize: 13, lineHeight: 18 },
});
