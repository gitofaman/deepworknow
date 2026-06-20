import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { alpha, colors, fontSizes, radius, spacing } from '@/constants/theme';
import { hapticTap } from '@/lib/haptics';

type Variant = 'filled' | 'outlined' | 'ghost';
type Surface = 'dark' | 'light';

type Props = {
  label?: string;
  children?: ReactNode;
  onPress: () => void;
  variant?: Variant;
  surface?: Surface;
  fullWidth?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  iconOnly?: boolean;
  haptic?: boolean;
};

export const PillButton = ({
  label,
  children,
  onPress,
  variant = 'filled',
  surface = 'dark',
  fullWidth,
  disabled,
  style,
  iconOnly,
  haptic = true,
}: Props) => {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const fg = surface === 'dark' ? colors.text : colors.background;
  const bg = surface === 'dark' ? colors.text : colors.background;

  let backgroundColor: string;
  let borderColor: string;
  let labelColor: string;

  if (variant === 'filled') {
    backgroundColor = bg;
    borderColor = bg;
    labelColor = surface === 'dark' ? colors.background : colors.text;
  } else if (variant === 'outlined') {
    backgroundColor = 'transparent';
    borderColor = alpha(fg, 0.55);
    labelColor = fg;
  } else {
    backgroundColor = 'transparent';
    borderColor = 'transparent';
    labelColor = fg;
  }

  const handlePress = () => {
    if (disabled) return;
    scale.value = withTiming(0.96, { duration: 90 }, () => {
      scale.value = withTiming(1, { duration: 160 });
    });
    if (haptic) hapticTap();
    onPress();
  };

  return (
    <Pressable onPress={handlePress} disabled={disabled} hitSlop={6}>
      <Animated.View
        style={[
          styles.base,
          {
            backgroundColor,
            borderColor,
            opacity: disabled ? 0.4 : 1,
            paddingHorizontal: iconOnly ? spacing.md : spacing.lg + spacing.xs,
            paddingVertical: iconOnly ? spacing.sm + 2 : spacing.md - 2,
            alignSelf: fullWidth ? 'stretch' : 'flex-start',
          },
          animated,
          style,
        ]}
      >
        {label ? (
          <Text style={[styles.label, { color: labelColor }]}>{label}</Text>
        ) : null}
        {children}
      </Animated.View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  label: {
    fontSize: fontSizes.xs,
    fontWeight: '700',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
});
