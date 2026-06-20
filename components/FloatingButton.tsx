import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, sizing, spacing } from '@/constants/theme';
import { hapticTap } from '@/lib/haptics';

type Props = {
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
};

export const FloatingButton = ({ onPress, icon = 'add' }: Props) => {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePress = () => {
    scale.value = withTiming(0.92, { duration: 90 }, () => {
      scale.value = withTiming(1, { duration: 160 });
    });
    hapticTap();
    onPress();
  };

  return (
    <Pressable onPress={handlePress} style={styles.wrapper} hitSlop={8}>
      <Animated.View style={[styles.button, animated]}>
        <Ionicons name={icon} size={28} color={colors.background} />
      </Animated.View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    right: spacing.pagePadding,
    bottom: spacing.pagePadding + spacing.sm,
  },
  button: {
    width: sizing.floatingButtonSize,
    height: sizing.floatingButtonSize,
    borderRadius: radius.lg,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
});
