import { useEffect } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { alpha, colors, radius, timing } from '@/constants/theme';

type Props = {
  // 0..1
  progress: number;
  height?: number;
  trackColor?: string;
  fillColor?: string;
  style?: ViewStyle;
  animate?: boolean;
};

export const ProgressBar = ({
  progress,
  height = 60,
  trackColor,
  fillColor,
  style,
  animate = true,
}: Props) => {
  const clamped = Math.max(0, Math.min(1, progress));
  const sv = useSharedValue(clamped);

  useEffect(() => {
    if (animate) {
      sv.value = withTiming(clamped, {
        duration: timing.base,
        easing: Easing.out(Easing.cubic),
      });
    } else {
      sv.value = clamped;
    }
  }, [clamped, animate, sv]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${sv.value * 100}%`,
  }));

  return (
    <View
      style={[
        styles.track,
        {
          height,
          backgroundColor: trackColor ?? alpha(colors.text, 0.12),
          borderRadius: Math.min(radius.lg, height / 2),
        },
        style,
      ]}
    >
      <Animated.View
        style={[
          styles.fill,
          fillStyle,
          {
            backgroundColor: fillColor ?? alpha(colors.text, 0.55),
            borderRadius: Math.min(radius.lg, height / 2),
          },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  track: {
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
});
