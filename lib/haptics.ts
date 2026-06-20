import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const safe = (fn: () => Promise<unknown> | unknown) => {
  if (Platform.OS === 'web') return;
  try {
    void fn();
  } catch {
    // haptics are best-effort
  }
};

export const hapticTap = () =>
  safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));

export const hapticSelect = () => safe(() => Haptics.selectionAsync());

export const hapticSuccess = () =>
  safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
