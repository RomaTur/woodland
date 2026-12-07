import { StyleSheet } from 'react-native';
import { palette } from '../../shared/ui/theme';

export const auth = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.paper,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: palette.white,
  },
  pinField: { flex: 1, gap: 6 },
  form: { width: '100%', maxWidth: 368, alignSelf: 'center', gap: 12 },
  wordmark: {
    color: palette.accent,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 4,
  },
  center: { textAlign: 'center' },
  pinFields: { flexDirection: 'row', gap: 12 },
  unlockPin: { textAlign: 'center', letterSpacing: 7 },
  keypad: {
    width: 168,
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginVertical: 4,
  },
  key: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.paper,
    borderRadius: 24,
  },
  keySpace: { width: 48, height: 48 },
  pressedKey: { backgroundColor: palette.tint },
  keyNumber: {
    color: palette.ink,
    fontSize: 21,
    fontVariant: ['tabular-nums'],
  },
});
