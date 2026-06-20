import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import DraggableFlatList, {
  type RenderItemParams,
  ScaleDecorator,
} from 'react-native-draggable-flatlist';
import { alpha, colors, fontSizes, radius, spacing } from '@/constants/theme';
import { PillButton } from '@/components/PillButton';
import {
  getActiveSession,
  saveActiveSession,
  updateTemplateProgress,
} from '@/services/storage';
import { reorderSessionTasks, sessionOverallProgress } from '@/lib/session';
import type { ActiveSession, SessionTask } from '@/types';
import { hapticTap } from '@/lib/haptics';

export default function ReorderScreen() {
  const router = useRouter();
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [order, setOrder] = useState<SessionTask[]>([]);
  const [loaded, setLoaded] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const load = async () => {
        const s = await getActiveSession();
        if (!active) return;
        // Reordering is only valid while running or paused.
        if (!s || (s.status !== 'running' && s.status !== 'paused')) {
          router.back();
          return;
        }
        setSession(s);
        setOrder(s.tasks.filter((t) => !t.completed));
        setLoaded(true);
      };
      load();
      return () => {
        active = false;
      };
    }, [router]),
  );

  const completed = session ? session.tasks.filter((t) => t.completed) : [];
  const activeId = session
    ? session.tasks[session.currentTaskIndex]?.id
    : undefined;

  const handleDone = async () => {
    if (!session) {
      router.back();
      return;
    }
    const next = reorderSessionTasks(
      session,
      order.map((t) => t.id),
      Date.now(),
    );
    await saveActiveSession(next);
    await updateTemplateProgress(
      next.templateId,
      sessionOverallProgress(next, Date.now()),
    );
    router.back();
  };

  const renderItem = ({
    item,
    drag,
    isActive,
  }: RenderItemParams<SessionTask>) => {
    const isCurrent = item.id === activeId;
    const isPartial = !isCurrent && item.completedSeconds > 0;
    return (
      <ScaleDecorator>
        <Pressable
          onLongPress={drag}
          delayLongPress={160}
          disabled={isActive}
          style={[styles.row, isActive && styles.rowActive]}
        >
          <Ionicons
            name="reorder-three"
            size={26}
            color={alpha(colors.text, 0.5)}
          />
          <View style={styles.rowText}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {item.title}
            </Text>
            {isCurrent ? (
              <Text style={styles.rowMeta}>In progress</Text>
            ) : isPartial ? (
              <Text style={styles.rowMeta}>Partially done</Text>
            ) : null}
          </View>
        </Pressable>
      </ScaleDecorator>
    );
  };

  if (!loaded) {
    return <SafeAreaView style={styles.container} edges={['top', 'bottom']} />;
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Reorder Tasks</Text>
        <Pressable
          hitSlop={14}
          onPress={() => router.back()}
          style={styles.closeBtn}
        >
          <Ionicons name="close" size={20} color={alpha(colors.text, 0.55)} />
        </Pressable>
      </View>

      <Text style={styles.hint}>Hold and drag to reorder.</Text>

      <View style={styles.listWrap}>
        <DraggableFlatList
          data={order}
          keyExtractor={(t) => t.id}
          onDragEnd={({ data }) => {
            hapticTap();
            setOrder(data);
          }}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          ListHeaderComponent={
            completed.length ? (
              <View style={styles.completedWrap}>
                {completed.map((t) => (
                  <View key={t.id} style={[styles.row, styles.rowLocked]}>
                    <Ionicons
                      name="checkmark-circle"
                      size={24}
                      color={alpha(colors.text, 0.4)}
                    />
                    <View style={styles.rowText}>
                      <Text
                        style={[styles.rowTitle, styles.rowTitleLocked]}
                        numberOfLines={1}
                      >
                        {t.title}
                      </Text>
                      <Text style={styles.rowMeta}>Completed</Text>
                    </View>
                    <Ionicons
                      name="lock-closed"
                      size={16}
                      color={alpha(colors.text, 0.3)}
                    />
                  </View>
                ))}
                <View style={{ height: spacing.sm }} />
              </View>
            ) : null
          }
        />
      </View>

      <View style={styles.bottomBar}>
        <PillButton label="Done" variant="filled" onPress={handleDone} fullWidth />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  headerRow: {
    paddingHorizontal: spacing.pagePadding,
    paddingTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: colors.text,
    fontSize: fontSizes.sm,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  closeBtn: {
    padding: 4,
  },
  hint: {
    color: alpha(colors.text, 0.5),
    fontSize: fontSizes.xs,
    fontWeight: '500',
    paddingHorizontal: spacing.pagePadding,
    marginTop: spacing.xs,
  },
  listWrap: {
    flex: 1,
    marginTop: spacing.md,
  },
  listContent: {
    paddingHorizontal: spacing.pagePadding,
    paddingBottom: spacing.md,
  },
  completedWrap: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: alpha(colors.text, 0.06),
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: alpha(colors.text, 0.08),
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  rowActive: {
    backgroundColor: alpha(colors.text, 0.14),
    borderColor: alpha(colors.text, 0.25),
  },
  rowLocked: {
    backgroundColor: alpha(colors.text, 0.03),
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    color: colors.text,
    fontSize: fontSizes.xs,
    fontWeight: '700',
  },
  rowTitleLocked: {
    color: alpha(colors.text, 0.55),
    textDecorationLine: 'line-through',
  },
  rowMeta: {
    color: alpha(colors.text, 0.5),
    fontSize: 13,
    fontWeight: '500',
    marginTop: 2,
  },
  bottomBar: {
    paddingHorizontal: spacing.pagePadding,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
});
