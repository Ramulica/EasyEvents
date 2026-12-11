import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/contexts/ThemeContext';

function DriftOrb({
  size,
  color,
  top,
  left,
  delay,
  driftX,
  driftY,
  duration = 14000,
}: {
  size: number;
  color: string;
  top: number;
  left: number;
  delay: number;
  driftX: number;
  driftY: number;
  duration?: number;
}) {
  const t = useSharedValue(0);

  useEffect(() => {
    t.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      )
    );
  }, [delay, duration, t]);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(t.value, [0, 1], [0, driftX]) },
      { translateY: interpolate(t.value, [0, 1], [0, driftY]) },
      { scale: interpolate(t.value, [0, 0.5, 1], [1, 1.06, 1]) },
    ],
    opacity: interpolate(t.value, [0, 0.5, 1], [0.18, 0.32, 0.18]),
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          top,
          left,
        },
        style,
      ]}
    />
  );
}

/** Soft drifting wash — sits on top of the solid mist base color. */
export function AnimatedAtmosphere() {
  const { colors, mode } = useTheme();
  const { width, height } = useWindowDimensions();
  const wash = useSharedValue(0);

  useEffect(() => {
    wash.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 16000, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 16000, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      false
    );
  }, [wash]);

  const washStyle = useAnimatedStyle(() => ({
    opacity: interpolate(wash.value, [0, 1], [0.35, 0.7]),
    transform: [{ translateY: interpolate(wash.value, [0, 1], [0, -14]) }],
  }));

  const orbA = mode === 'dark' ? 'rgba(143, 168, 138, 0.22)' : 'rgba(111, 139, 128, 0.28)';
  const orbB = mode === 'dark' ? 'rgba(196, 162, 134, 0.16)' : 'rgba(184, 136, 120, 0.22)';
  const orbC = mode === 'dark' ? 'rgba(58, 79, 68, 0.35)' : 'rgba(226, 223, 214, 0.55)';

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.mist }]} />
      <LinearGradient
        colors={[colors.mist, colors.sand, colors.aquaSoft, colors.mist]}
        start={{ x: 0.15, y: 0 }}
        end={{ x: 0.85, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View style={[StyleSheet.absoluteFill, washStyle]}>
        <LinearGradient
          colors={['transparent', colors.coralSoft, 'transparent']}
          start={{ x: 0.25, y: 0 }}
          end={{ x: 0.75, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <DriftOrb size={Math.min(320, width * 0.55)} color={orbA} top={-40} left={-60} delay={0} driftX={36} driftY={48} />
      <DriftOrb
        size={Math.min(260, width * 0.42)}
        color={orbB}
        top={height * 0.28}
        left={width * 0.55}
        delay={900}
        driftX={-28}
        driftY={-36}
        duration={16000}
      />
      <DriftOrb
        size={Math.min(220, width * 0.38)}
        color={orbC}
        top={height * 0.62}
        left={width * 0.08}
        delay={1800}
        driftX={24}
        driftY={-22}
        duration={18000}
      />
    </View>
  );
}
