import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { alpha, colors, fontSizes, radius, spacing } from '@/constants/theme';
import { PillButton } from './PillButton';

type Props = {
  visible: boolean;
  message: string;
  cancelLabel?: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export const ConfirmModal = ({
  visible,
  message,
  cancelLabel = 'No',
  confirmLabel = 'Yes',
  onCancel,
  onConfirm,
}: Props) => (
  <Modal
    visible={visible}
    transparent
    animationType="fade"
    onRequestClose={onCancel}
  >
    <Pressable style={styles.backdrop} onPress={onCancel}>
      <Pressable style={styles.card} onPress={() => {}}>
        <Text style={styles.message}>{message}</Text>
        <View style={styles.buttons}>
          <View style={styles.btnSlot}>
            <PillButton
              label={confirmLabel}
              variant="filled"
              onPress={onConfirm}
              fullWidth
            />
          </View>
          <View style={styles.btnSlot}>
            <PillButton
              label={cancelLabel}
              variant="outlined"
              onPress={onCancel}
              fullWidth
            />
          </View>
        </View>
      </Pressable>
    </Pressable>
  </Modal>
);

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: alpha('#000000', 0.55),
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.background,
    borderRadius: radius.xl,
    padding: spacing.xl - spacing.xs,
    borderWidth: 1,
    borderColor: alpha(colors.text, 0.12),
  },
  message: {
    color: colors.text,
    fontSize: fontSizes.sm,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: spacing.xl - spacing.sm,
  },
  buttons: {
    flexDirection: 'column',
    gap: spacing.sm,
  },
  btnSlot: {
    width: '100%',
  },
});
