import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { alpha, colors, fontSizes, radius, spacing } from '@/constants/theme';
import { formatClockTime, formatDuration } from '@/lib/time';
import type { SessionRun } from '@/types';

type Props = {
  run: SessionRun;
  onDelete: () => void;
};

const formatDateLabel = (ms: number) => {
  const d = new Date(ms);
  const today = new Date();
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();
  if (sameDay) return `Today, ${formatClockTime(ms)}`;
  const monthDay = d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
  return `${monthDay}, ${formatClockTime(ms)}`;
};

export const RunCard = ({ run, onDelete }: Props) => {
  const completedCount = run.tasks.filter((t) => t.completed).length;
  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text numberOfLines={1} style={styles.title}>
          {run.templateName}
        </Text>
        <Pressable hitSlop={12} onPress={onDelete} style={styles.deleteBtn}>
          <Ionicons
            name="close-circle"
            size={22}
            color={alpha(colors.text, 0.55)}
          />
        </Pressable>
      </View>
      <View style={styles.metaRow}>
        <Text style={styles.meta}>{formatDateLabel(run.endedAt)}</Text>
        <Text style={styles.dot}>·</Text>
        <Text style={styles.meta}>{formatDuration(run.totalActiveSeconds)}</Text>
      </View>
      <View style={styles.footerRow}>
        <Text style={styles.subMeta}>
          {completedCount}/{run.tasks.length} tasks
        </Text>
        <View
          style={[
            styles.chip,
            run.outcome === 'completed' ? styles.chipDone : styles.chipPartial,
          ]}
        >
          <Text style={styles.chipText}>
            {run.outcome === 'completed' ? 'Completed' : 'Partial'}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: alpha(colors.text, 0.08),
    backgroundColor: alpha(colors.text, 0.04),
    gap: spacing.xs + 2,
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
    marginRight: spacing.md,
  },
  deleteBtn: { padding: 2 },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  meta: {
    color: alpha(colors.text, 0.7),
    fontSize: 13,
    fontWeight: '500',
  },
  dot: {
    color: alpha(colors.text, 0.5),
    fontSize: 13,
  },
  footerRow: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subMeta: {
    color: alpha(colors.text, 0.55),
    fontSize: 12,
    fontWeight: '500',
  },
  chip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  chipDone: {
    borderColor: alpha(colors.text, 0.35),
    backgroundColor: alpha(colors.text, 0.12),
  },
  chipPartial: {
    borderColor: alpha(colors.text, 0.2),
    backgroundColor: 'transparent',
  },
  chipText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
});
