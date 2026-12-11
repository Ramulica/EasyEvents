import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useI18n } from '@/contexts/I18nContext';
import { colors, fonts, spacing } from '@/lib/theme';

export default function NotFoundScreen() {
  const { t } = useI18n();

  return (
    <>
      <Stack.Screen options={{ title: 'Oops' }} />
      <View style={styles.container}>
        <Text style={styles.title}>{t('common.notFoundTitle')}</Text>
        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>{t('common.goHome')}</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.mist,
  },
  title: {
    fontFamily: fonts.displayMedium,
    fontSize: 24,
    color: colors.oceanDeep,
  },
  link: {
    marginTop: spacing.md,
  },
  linkText: {
    fontFamily: fonts.bodyBold,
    color: colors.coral,
  },
});
