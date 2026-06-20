import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { alpha, colors, fontSizes, radius, spacing } from '@/constants/theme';
import { formatHoursMinutes } from '@/lib/time';
import { ProgressBar } from './ProgressBar';

export type SessionTimes = {
  totalSeconds: number;
  elapsedSeconds: number;
  remainingSeconds: number;
};

type Props = {
  title: string;
  progress: number;
  times?: SessionTimes | null;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

export const TemplateCard = ({
  title,
  progress,
  times,
  onPress,
  onEdit,
  onDelete,
}: Props) => (
  <Pressable
    onPress={onPress}
    style={({ pressed }) => [styles.card, pressed && styles.pressed]}
  >
    <View style={styles.headerRow}>
      <Text numberOfLines={1} style={styles.title}>
        {title}
      </Text>
      <Pressable hitSlop={10} onPress={onEdit} style={styles.iconBtn}>
        <Ionicons name="pencil" size={19} color={alpha(colors.text, 0.55)} />
      </Pressable>
      <Pressable hitSlop={10} onPress={onDelete} style={styles.iconBtn}>
        <Ionicons name="close-circle" size={22} color={alpha(colors.text, 0.55)} />
      </Pressable>
    </View>
    <ProgressBar progress={progress} height={10} />
    {times ? (
      <View style={styles.stats}>
        <StatRow label="Total Expected" value={formatHoursMinutes(times.totalSeconds)} />
        <StatRow label="Time Elapsed" value={formatHoursMinutes(times.elapsedSeconds)} />
        <StatRow label="Time Left" value={formatHoursMinutes(times.remainingSeconds)} />
      </View>
    ) : null}
  </Pressable>
);

const StatRow = ({ label, value }: { label: string; value: string }) => (
  <View style={styles.statRow}>
    <Text style={styles.statLabel}>{label}</Text>
    <Text style={styles.statValue}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: alpha(colors.text, 0.08),
    backgroundColor: alpha(colors.text, 0.04),
    gap: spacing.sm + 2,
  },
  pressed: {
    opacity: 0.85,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: colors.text,
    fontSize: fontSizes.sm,
    fontWeight: '700',
    flex: 1,
    marginRight: spacing.sm,
  },
  iconBtn: {
    padding: 2,
    marginLeft: spacing.sm,
  },
  stats: {
    marginTop: spacing.xs,
    gap: 2,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  statLabel: {
    color: alpha(colors.text, 0.5),
    fontSize: 13,
    fontWeight: '500',
  },
  statValue: {
    color: alpha(colors.text, 0.85),
    fontSize: 13,
    fontWeight: '700',
  },
});
