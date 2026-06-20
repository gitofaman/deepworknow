import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { alpha, colors, radius } from '@/constants/theme';
import { hapticSuccess } from '@/lib/haptics';

type Props = {
  checked: boolean;
  onToggle: () => void;
  size?: number;
  color?: string;
};

export const Checkbox = ({ checked, onToggle, size = 56, color }: Props) => {
  const scale = useSharedValue(1);
  const c = color ?? colors.text;
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePress = () => {
    scale.value = withTiming(0.88, { duration: 90 }, () => {
      scale.value = withTiming(1, { duration: 160 });
    });
    if (!checked) hapticSuccess();
    onToggle();
  };

  return (
    <Pressable hitSlop={12} onPress={handlePress}>
      <Animated.View
        style={[
          styles.box,
          {
            width: size,
            height: size,
            borderRadius: radius.md,
            borderColor: alpha(c, 0.85),
            backgroundColor: checked ? alpha(c, 0.18) : 'transparent',
          },
          animatedStyle,
        ]}
      >
        {checked ? (
          <Ionicons name="checkmark" size={size * 0.6} color={c} />
        ) : (
          <View />
        )}
      </Animated.View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  box: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
