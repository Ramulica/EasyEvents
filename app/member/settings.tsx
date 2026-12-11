import * as ImagePicker from 'expo-image-picker';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { scrollContentStyle } from '@/components/ContentColumn';
import { LanguageToggle } from '@/components/LanguageToggle';
import { Avatar, Button, Chip, ErrorText, Field, Label, Title } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { fonts, spacing } from '@/lib/theme';

export default function SettingsScreen() {
  const router = useRouter();
  const { session, currentAccount, updateProfile, signOut } = useApp();
  const { colors, mode, setMode } = useTheme();
  const { t } = useI18n();
  const [name, setName] = useState(currentAccount?.name ?? '');
  const [avatarUri, setAvatarUri] = useState<string | null>(currentAccount?.avatarUri ?? null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!session || session.kind !== 'member' || !currentAccount) {
    return <Redirect href="/" />;
  }

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: colors.mist }]}
      contentContainerStyle={styles.scroll}>
      <Title>{t('settings.title')}</Title>
      <Text style={[styles.sub, { color: colors.inkSoft }]}>{t('settings.sub')}</Text>

      <View style={styles.avatarBlock}>
        <Avatar name={name || currentAccount.name} uri={avatarUri} size={96} />
        <Button
          label={t('settings.photo')}
          variant="secondary"
          onPress={async () => {
            const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!permission.granted) {
              setError(t('settings.photoPermission'));
              return;
            }
            const result = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              quality: 0.8,
              allowsEditing: true,
              aspect: [1, 1],
            });
            if (!result.canceled && result.assets[0]?.uri) {
              setAvatarUri(result.assets[0].uri);
            }
          }}
        />
        {avatarUri ? (
          <Button label={t('settings.removePhoto')} variant="ghost" onPress={() => setAvatarUri(null)} />
        ) : null}
      </View>

      <Label>{t('settings.displayName')}</Label>
      <Field value={name} onChangeText={setName} placeholder={t('auth.namePlaceholder')} />
      <Label>{t('settings.email')}</Label>
      <Field value={currentAccount.email} editable={false} />

      <Label>{t('settings.theme')}</Label>
      <View style={styles.row}>
        <Chip label={t('common.light')} active={mode === 'light'} onPress={() => setMode('light')} />
        <Chip label={t('common.dark')} active={mode === 'dark'} onPress={() => setMode('dark')} />
      </View>

      <Label>{t('common.language')}</Label>
      <LanguageToggle />

      <ErrorText>{error}</ErrorText>
      <Button
        label={t('common.save')}
        loading={loading}
        onPress={async () => {
          try {
            setLoading(true);
            setError(null);
            await updateProfile({ name, avatarUri });
            router.back();
          } catch (e) {
            setError(e instanceof Error ? e.message : t('settings.saveError'));
          } finally {
            setLoading(false);
          }
        }}
      />
      <Button label={t('common.back')} variant="ghost" onPress={() => router.back()} />
      <Button
        label={t('member.signOut')}
        variant="danger"
        onPress={async () => {
          await signOut();
          router.replace('/');
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { ...scrollContentStyle },
  sub: {
    fontFamily: fonts.body,
    marginBottom: spacing.lg,
  },
  avatarBlock: {
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.xs, marginBottom: spacing.md },
});
