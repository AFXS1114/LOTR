import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import { T } from './Text';

const bootArt = require('../../Assets/loading-screen.jpeg') as ImageSourcePropType;

/** Live status lines, shown in order as the boot gate works. */
export const BOOT_STEPS = [
  'Opening the database…',
  'Updating this month’s rent…',
  'Loading your settings…',
  'Almost ready…',
];

const GOLD = '#F5C451';
const GOLD_DEEP = '#B7862C';
const GOLD_SOFT = '#FFDA79';
const GOLD_TRACK = 'rgba(240, 172, 29, 0.22)';
const LABEL_COLOR = '#F5EFE0';

interface Props {
  /** Index into BOOT_STEPS of the step that is currently running. */
  step: number;
  /** When true the whole screen fades out… */
  exiting: boolean;
  /** …and this is called when the fade finishes. */
  onExited: () => void;
}

export default function BootScreen({ step, exiting, onExited }: Props) {
  const safe = Math.min(Math.max(step, 0), BOOT_STEPS.length - 1);
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Keep native-driver transforms strictly numeric (rotateZ / scale) to avoid Fabric crashes.
    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1200,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    spinLoop.start();
    pulseLoop.start();
    Animated.timing(fade, { toValue: 1, duration: 350, useNativeDriver: true }).start();

    return () => {
      spinLoop.stop();
      pulseLoop.stop();
    };
  }, [spin, pulse, fade]);

  useEffect(() => {
    if (!exiting) return;
    Animated.timing(fade, {
      toValue: 0,
      duration: 450,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) onExited();
    });
  }, [exiting, fade, onExited]);

  const rotation = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const counterRotation = spin.interpolate({ inputRange: [0, 1], outputRange: ['360deg', '0deg'] });
  const haloScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.14] });
  const haloOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.44] });

  return (
    <Animated.View style={[styles.root, { opacity: fade }]}>
      <Image source={bootArt} style={styles.art} resizeMode="cover" />

      {/* Positioned in the clear lower third below the "PROPERTY & TENANT MANAGEMENT SYSTEM" subtitle. */}
      <View style={styles.overlay} pointerEvents="none">
        <View style={styles.spinnerWrap}>
          <Animated.View
            style={[
              styles.halo,
              { opacity: haloOpacity, transform: [{ scale: haloScale }] },
            ]}
          />
          <View style={styles.ringTrack} />
          <Animated.View style={[styles.ringArc, { transform: [{ rotateZ: rotation }] }]} />
          <Animated.View style={[styles.innerArc, { transform: [{ rotateZ: counterRotation }] }]} />
        </View>

        <View style={styles.status}>
          <StepLabel key={safe} text={BOOT_STEPS[safe]} />
          <View style={styles.track}>
            {BOOT_STEPS.map((label, i) => (
              <View key={label} style={[styles.seg, i <= safe && styles.segActive]} />
            ))}
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

/** Fades and rises in; remounted (via key) whenever the initialization step changes. */
function StepLabel({ text }: { text: string }) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 320,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [progress]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [5, 0] });

  return (
    <Animated.View style={{ opacity: progress, transform: [{ translateY }] }}>
      <T variant="title" style={styles.label}>
        {text}
      </T>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#172E4E',
  },
  art: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  overlay: {
    position: 'absolute',
    top: '68%',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingBottom: 24,
  },
  spinnerWrap: {
    width: 68,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: GOLD_SOFT,
    backgroundColor: 'rgba(240, 172, 29, 0.08)',
  },
  ringTrack: {
    position: 'absolute',
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 3.5,
    borderColor: GOLD_TRACK,
  },
  ringArc: {
    position: 'absolute',
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 3.5,
    borderColor: 'transparent',
    borderTopColor: GOLD,
    borderRightColor: GOLD_DEEP,
  },
  innerArc: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderBottomColor: 'rgba(255, 218, 121, 0.6)',
  },
  status: {
    marginTop: 22,
    alignItems: 'center',
  },
  label: {
    color: LABEL_COLOR,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.4,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  track: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  seg: {
    width: 32,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  segActive: {
    backgroundColor: GOLD,
  },
});
