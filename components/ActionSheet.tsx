import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { alpha, colors, fontSizes, radius, spacing } from '@/constants/theme';
import { hapticTap } from '@/lib/haptics';

export type SheetAction = {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  actions: SheetAction[];
};

export const ActionSheet = ({ visible, onClose, actions }: Props) => (
  <Modal
    visible={visible}
    transparent
    animationType="fade"
    onRequestClose={onClose}
  >
    <Pressable style={styles.backdrop} onPress={onClose}>
      <SafeAreaView edges={['bottom']} style={styles.safeArea}>
        <Pressable style={styles.card} onPress={() => {}}>
          {actions.map((action, i) => (
            <Pressable
              key={action.label}
              disabled={action.disabled}
              onPress={() => {
                if (action.disabled) return;
                hapticTap();
                action.onPress();
              }}
              style={({ pressed }) => [
                styles.row,
                i > 0 && styles.rowDivider,
                pressed && !action.disabled && styles.rowPressed,
                action.disabled && styles.rowDisabled,
              ]}
            >
              {action.icon ? (
                <Ionicons
                  name={action.icon}
                  size={20}
                  color={colors.text}
                  style={styles.icon}
                />
              ) : null}
              <Text style={styles.label}>{action.label}</Text>
            </Pressable>
          ))}
        </Pressable>

        <Pressable
          style={[styles.card, styles.cancelCard]}
          onPress={() => {
            hapticTap();
            onClose();
          }}
        >
          <View style={styles.row}>
            <Text style={[styles.label, styles.cancelLabel]}>Cancel</Text>
          </View>
        </Pressable>
      </SafeAreaView>
    </Pressable>
  </Modal>
);

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: alpha('#000000', 0.55),
    justifyContent: 'flex-end',
  },
  safeArea: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  card: {
    backgroundColor: colors.background,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: alpha(colors.text, 0.12),
    overflow: 'hidden',
  },
  cancelCard: {
    marginTop: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: alpha(colors.text, 0.1),
  },
  rowPressed: {
    backgroundColor: alpha(colors.text, 0.08),
  },
  rowDisabled: {
    opacity: 0.4,
  },
  icon: {
    marginRight: spacing.md,
  },
  label: {
    color: colors.text,
    fontSize: fontSizes.xs,
    fontWeight: '600',
  },
  cancelLabel: {
    fontWeight: '700',
    textAlign: 'center',
    flex: 1,
  },
});
