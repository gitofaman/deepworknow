import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { alpha, colors, fontSizes, spacing } from '@/constants/theme';
import { FloatingButton } from '@/components/FloatingButton';
import { TemplateCard } from '@/components/TemplateCard';
import { RunCard } from '@/components/RunCard';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { ConfirmModal } from '@/components/ConfirmModal';
import { repo } from '@/services/repository';
import type { ActiveSession, SessionRun, Template } from '@/types';
import { newId } from '@/lib/id';
import {
  sessionElapsedSeconds,
  sessionRemainingSeconds,
  sessionTotalSeconds,
  templateLiveProgress,
} from '@/lib/session';

type Tab = 'active' | 'completed';
type PendingDelete =
  | { kind: 'template'; item: Template }
  | { kind: 'run'; item: SessionRun }
  | null;

export default function HomeScreen() {
  const router = useRouter();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [runs, setRuns] = useState<SessionRun[]>([]);
  const [active, setActive] = useState<ActiveSession | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [now, setNow] = useState(Date.now());
  const [tab, setTab] = useState<Tab>('active');

  const refresh = useCallback(async () => {
    const [list, runList, session] = await Promise.all([
      repo.listTemplates(),
      repo.listRuns(),
      repo.getActiveSession(),
    ]);
    setTemplates(list);
    setRuns(runList);
    setActive(session);
    setNow(Date.now());

    // Auto-resume: if a session was left mid-run (e.g. app was killed), jump
    // straight back in. A postponed session ("Continue Later") is intentionally
    // skipped — the user resumes it by tapping its template card.
    if (
      session &&
      session.status !== 'completed' &&
      session.status !== 'postponed'
    ) {
      router.push(`/session/${session.templateId}`);
    }
  }, [router]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const handleNew = () => {
    const id = newId();
    router.push(`/template/${id}?new=1`);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    if (pendingDelete.kind === 'template') {
      await repo.softDeleteTemplate(pendingDelete.item.id);
    } else {
      await repo.softDeleteRun(pendingDelete.item.id);
    }
    setPendingDelete(null);
    refresh();
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.title}>Deep Work</Text>
        <Pressable
          onPress={() => router.push('/trash')}
          hitSlop={12}
          style={styles.trashBtn}
        >
          <Ionicons name="trash-outline" size={22} color={colors.text} />
        </Pressable>
      </View>

      <View style={styles.tabsWrap}>
        <SegmentedTabs<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { label: 'Active', value: 'active' },
            { label: 'Completed', value: 'completed' },
          ]}
        />
      </View>

      {tab === 'active' ? (
        templates.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No DWs Yet</Text>
          </View>
        ) : (
          <FlatList
            data={templates}
            keyExtractor={(t) => t.id}
            contentContainerStyle={styles.listContent}
            ItemSeparatorComponent={() => (
              <View style={{ height: spacing.md - 4 }} />
            )}
            renderItem={({ item }) => {
              const liveSession =
                active &&
                active.templateId === item.id &&
                active.status !== 'completed'
                  ? active
                  : null;
              return (
              <TemplateCard
                title={item.name}
                progress={templateLiveProgress(item, active, now)}
                times={
                  liveSession
                    ? {
                        totalSeconds: sessionTotalSeconds(liveSession),
                        elapsedSeconds: sessionElapsedSeconds(liveSession, now),
                        remainingSeconds: sessionRemainingSeconds(
                          liveSession,
                          now,
                        ),
                      }
                    : null
                }
                onPress={() => {
                  // Resume an in-progress (e.g. postponed) session instead of
                  // opening the editor when one exists for this template.
                  if (
                    active &&
                    active.templateId === item.id &&
                    active.status !== 'completed'
                  ) {
                    router.push(`/session/${item.id}`);
                  } else {
                    router.push(`/template/${item.id}`);
                  }
                }}
                onEdit={() => router.push(`/template/${item.id}`)}
                onDelete={() =>
                  setPendingDelete({ kind: 'template', item })
                }
              />
              );
            }}
          />
        )
      ) : runs.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No Completed Runs Yet</Text>
        </View>
      ) : (
        <FlatList
          data={runs}
          keyExtractor={(r) => r.id}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => (
            <View style={{ height: spacing.md - 4 }} />
          )}
          renderItem={({ item }) => (
            <RunCard
              run={item}
              onDelete={() => setPendingDelete({ kind: 'run', item })}
            />
          )}
        />
      )}

      {tab === 'active' ? <FloatingButton onPress={handleNew} /> : null}

      <ConfirmModal
        visible={!!pendingDelete}
        message={
          pendingDelete?.kind === 'run'
            ? 'Move this run to Trash?'
            : 'Move this DW to Trash?'
        }
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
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
    fontSize: fontSizes.lg,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  trashBtn: {
    padding: 4,
  },
  tabsWrap: {
    paddingHorizontal: spacing.pagePadding,
    paddingBottom: spacing.lg,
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
  listContent: {
    paddingHorizontal: spacing.pagePadding,
    paddingBottom: spacing.xl * 3,
  },
});
