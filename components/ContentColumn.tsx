import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { layout, spacing } from '@/lib/theme';

/** Centers a phone-width column with side gutters on large screens. */
export function ContentColumn({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.column, style]}>{children}</View>;
}

export const scrollContentStyle = {
  width: '100%' as const,
  maxWidth: layout.maxContentWidth,
  alignSelf: 'center' as const,
  paddingHorizontal: spacing.lg,
  paddingTop: 56,
  paddingBottom: 48,
  flexGrow: 1,
};

const styles = StyleSheet.create({
  column: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
  },
});
