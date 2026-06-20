import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { alpha, colors, fontSizes, radius, spacing } from '@/constants/theme';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { ConfirmModal } from '@/components/ConfirmModal';
import { repo } from '@/services/repository';
import type { SessionRun, Template } from '@/types';
import { formatClockTime, formatDuration } from '@/lib/time';

type Tab = 'templates' | 'runs';

type PendingHardDelete =
  | { kind: 'template'; id: string }
  | { kind: 'run'; id: string }
  | null;

const formatDate = (ms: number) => {
  const d = new Date(ms);
  const today = new Date();
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();
  const time = formatClockTime(ms);
  if (sameDay) return `Today, ${time}`;
  return `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${time}`;
};

export default function TrashScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('templates');
  const [templates, setTemplates] = useState<Template[]>([]);
  const [runs, setRuns] = useState<SessionRun[]>([]);
  const [pending, setPending] = useState<PendingHardDelete>(null);

  const refresh = useCallback(async () => {
    const [ts, rs] = await Promise.all([
      repo.listTrashedTemplates(),
      repo.listTrashedRuns(),
    ]);
    setTemplates(ts);
    setRuns(rs);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const handleRestoreTemplate = async (id: string) => {
    await repo.restoreTemplate(id);
    refresh();
  };
  const handleRestoreRun = async (id: string) => {
    await repo.restoreRun(id);
    refresh();
  };
  const handleConfirmHardDelete = async () => {
    if (!pending) return;
    if (pending.kind === 'template') await repo.hardDeleteTemplate(pending.id);
    else await repo.hardDeleteRun(pending.id);
    setPending(null);
    refresh();
  };

  const list =
    tab === 'templates' ? (
      templates.length === 0 ? (
        <Empty label="Trash is empty" />
      ) : (
        <FlatList
          data={templates}
          keyExtractor={(t) => t.id}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          renderItem={({ item }) => (
            <TrashRow
              title={item.name}
              subtitle={
                item.deletedAt
                  ? `Deleted ${formatDate(item.deletedAt)}`
                  : 'Deleted'
              }
              onRestore={() => handleRestoreTemplate(item.id)}
              onHardDelete={() =>
                setPending({ kind: 'template', id: item.id })
              }
            />
          )}
        />
      )
    ) : runs.length === 0 ? (
      <Empty label="Trash is empty" />
    ) : (
      <FlatList
        data={runs}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        renderItem={({ item }) => (
          <TrashRow
            title={item.templateName}
            subtitle={`${formatDate(item.endedAt)} · ${formatDuration(item.totalActiveSeconds)}`}
            onRestore={() => handleRestoreRun(item.id)}
            onHardDelete={() => setPending({ kind: 'run', id: item.id })}
          />
        )}
      />
    );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Trash</Text>
        <View style={{ width: 26 }} />
      </View>
      <View style={styles.tabsWrap}>
        <SegmentedTabs<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { label: 'DWs', value: 'templates' },
            { label: 'Runs', value: 'runs' },
          ]}
        />
      </View>
      {list}
      <ConfirmModal
        visible={!!pending}
        message="Delete forever? This can't be undone."
        onCancel={() => setPending(null)}
        onConfirm={handleConfirmHardDelete}
      />
    </SafeAreaView>
  );
}

const Empty = ({ label }: { label: string }) => (
  <View style={styles.empty}>
    <Text style={styles.emptyText}>{label}</Text>
  </View>
);

type RowProps = {
  title: string;
  subtitle: string;
  onRestore: () => void;
  onHardDelete: () => void;
};

const TrashRow = ({ title, subtitle, onRestore, onHardDelete }: RowProps) => (
  <View style={styles.row}>
    <View style={styles.rowText}>
      <Text numberOfLines={1} style={styles.rowTitle}>
        {title}
      </Text>
      <Text style={styles.rowSubtitle}>{subtitle}</Text>
    </View>
    <View style={styles.rowActions}>
      <Pressable onPress={onRestore} hitSlop={8} style={styles.actionBtn}>
        <Ionicons name="arrow-undo" size={18} color={colors.text} />
      </Pressable>
      <Pressable onPress={onHardDelete} hitSlop={8} style={styles.actionBtn}>
        <Ionicons name="trash" size={18} color={colors.text} />
      </Pressable>
    </View>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: spacing.pagePadding,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: colors.text,
    fontSize: fontSizes.sm,
    fontWeight: '700',
  },
  tabsWrap: {
    paddingHorizontal: spacing.pagePadding,
    paddingBottom: spacing.md,
  },
  listContent: {
    paddingHorizontal: spacing.pagePadding,
    paddingBottom: spacing.xl * 2,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: spacing.xl * 3,
  },
  emptyText: {
    color: alpha(colors.text, 0.5),
    fontSize: fontSizes.sm,
    fontWeight: '500',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: alpha(colors.text, 0.04),
    borderWidth: 1,
    borderColor: alpha(colors.text, 0.08),
    gap: spacing.md,
  },
  rowText: { flex: 1 },
  rowTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  rowSubtitle: {
    color: alpha(colors.text, 0.6),
    fontSize: 12,
    marginTop: 2,
  },
  rowActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionBtn: {
    padding: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: alpha(colors.text, 0.2),
  },
});
