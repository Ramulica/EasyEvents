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

/** Constrains auth/guest forms so they stay a readable column on desktop. */
export function FormColumn({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.formColumn, style]}>{children}</View>;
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

/** Scroll content that sits under a header bar (event tabs and pages with a back arrow). */
export const pageScrollStyle = {
  width: '100%' as const,
  maxWidth: layout.maxContentWidth,
  alignSelf: 'center' as const,
  paddingHorizontal: spacing.lg,
  paddingTop: spacing.lg,
  paddingBottom: 96,
  flexGrow: 1,
};

/** Full-width scroll area; pair with FormColumn so the inner form stays narrow. */
export const formScrollStyle = {
  width: '100%' as const,
  alignItems: 'center' as const,
  paddingHorizontal: spacing.lg,
  paddingTop: 64,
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
  formColumn: {
    width: '100%',
    maxWidth: layout.formMaxWidth,
  },
});
