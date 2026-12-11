import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/ui';
import { useI18n } from '@/contexts/I18nContext';
import { fonts, radii, spacing } from '@/lib/theme';

export function LanguageToggle({ onDark }: { onDark?: boolean }) {
  const { locale, setLocale, t } = useI18n();

  if (onDark) {
    return (
      <View style={styles.row}>
        {(['en', 'ro'] as const).map((code) => {
          const active = locale === code;
          return (
            <Pressable
              key={code}
              onPress={() => setLocale(code)}
              style={[styles.darkChip, active && styles.darkChipActive]}>
              <Text style={[styles.darkChipText, active && styles.darkChipTextActive]}>
                {code === 'en' ? t('common.english') : t('common.romanian')}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  return (
    <View style={styles.row}>
      <Chip label={t('common.english')} active={locale === 'en'} onPress={() => setLocale('en')} />
      <Chip label={t('common.romanian')} active={locale === 'ro'} onPress={() => setLocale('ro')} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  darkChip: {
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radii.md,
  },
  darkChipActive: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderColor: '#fff',
  },
  darkChipText: {
    fontFamily: fonts.bodyBold,
    color: 'rgba(255,255,255,0.75)',
    fontSize: 13,
  },
  darkChipTextActive: { color: '#fff' },
});
