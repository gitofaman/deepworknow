import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

let configured = false;

const configure = () => {
  if (configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
};

export const ensureNotificationPermission = async () => {
  if (Platform.OS === 'web') return false;
  configure();
  const settings = await Notifications.getPermissionsAsync();
  if (settings.granted) return true;
  if (settings.canAskAgain === false) return false;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
};

export const cancelAllTaskNotifications = async () => {
  if (Platform.OS === 'web') return;
  configure();
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // best-effort
  }
};

export const scheduleTaskEndNotification = async ({
  taskTitle,
  fireAt,
}: {
  taskTitle: string;
  fireAt: number;
}) => {
  if (Platform.OS === 'web') return null;
  configure();
  const granted = await ensureNotificationPermission();
  if (!granted) return null;
  const seconds = Math.max(1, Math.ceil((fireAt - Date.now()) / 1000));
  try {
    return await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Time check',
        body: `"${taskTitle}" timer just ended.`,
        sound: false,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds,
        repeats: false,
      },
    });
  } catch {
    return null;
  }
};
