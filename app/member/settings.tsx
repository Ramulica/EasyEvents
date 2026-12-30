import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { pageScrollStyle } from '@/components/ContentColumn';
import { LanguageToggle } from '@/components/LanguageToggle';
import {
  Avatar,
  Button,
  Card,
  Chip,
  ErrorText,
  Field,
  Label,
  Notice,
  ScreenHeader,
  SectionHeader,
} from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { uploadAccountAvatar } from '@/lib/api';
import { confirmAction, errorMessage } from '@/lib/confirm';
import { isStoragePath, pickImages, removeFiles } from '@/lib/files';
import { fonts, spacing } from '@/lib/theme';

export default function SettingsScreen() {
  const router = useRouter();
  const { session, currentAccount, currentTenant, planUsage, updateProfile, signOut } = useApp();
  const { colors, mode, setMode } = useTheme();
  const { t } = useI18n();
  const [name, setName] = useState(currentAccount?.name ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

  if (!session || session.kind !== 'member' || !currentAccount) {
    return <Redirect href="/" />;
  }

  const account = currentAccount;

  const setPhoto = async (pick: boolean) => {
    try {
      setError(null);
      const previous = account.avatarUri;
      let next: string | null = null;
      if (pick) {
        const [file] = await pickImages({ multiple: false, square: true });
        if (!file) return;
        setPhotoBusy(true);
        next = await uploadAccountAvatar(account.id, file);
      }
      setPhotoBusy(true);
      try {
        await updateProfile({ name: account.name, avatarUri: next });
      } catch (e) {
        if (next) await removeFiles([next]);
        throw e;
      }
      if (previous && isStoragePath(previous)) await removeFiles([previous]);
    } catch (e) {
      setError(
        e instanceof Error && e.message === 'permission'
          ? t('settings.photoPermission')
          : errorMessage(e, t('settings.saveError'))
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  const limit = (value: number | null) => (value === null ? t('settings.unlimited') : String(value));

  return (
    <View style={{ flex: 1, backgroundColor: colors.mist }}>
      <ScreenHeader title={t('settings.title')} subtitle={account.email} fallback="/member" />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.avatarBlock}>
          <Avatar name={name || account.name} uri={account.avatarUri} size={96} />
          <View style={styles.row}>
            <Button
              small
              variant="secondary"
              icon="camera-outline"
              label={account.avatarUri ? t('profile.changePhoto') : t('settings.photo')}
              loading={photoBusy}
              onPress={() => setPhoto(true)}
            />
            {account.avatarUri ? (
              <Button
                small
                variant="ghost"
                label={t('settings.removePhoto')}
                disabled={photoBusy}
                onPress={() => setPhoto(false)}
              />
            ) : null}
          </View>
        </View>

        <Label>{t('settings.displayName')}</Label>
        <Field value={name} onChangeText={setName} placeholder={t('auth.namePlaceholder')} maxLength={120} />
        <ErrorText>{error}</ErrorText>
        <Notice>{saved}</Notice>
        <Button
          label={t('common.save')}
          loading={loading}
          disabled={!name.trim() || name.trim() === account.name}
          onPress={async () => {
            try {
              setLoading(true);
              setError(null);
              setSaved(null);
              await updateProfile({ name: name.trim(), avatarUri: account.avatarUri });
              setSaved(t('profile.saved'));
            } catch (e) {
              setError(errorMessage(e, t('settings.saveError')));
            } finally {
              setLoading(false);
            }
          }}
        />

        {planUsage ? (
          <>
            <SectionHeader title={t('settings.plan')} />
            <Card>
              <Text style={[styles.planName, { color: colors.oceanDeep }]}>
                {t('settings.planName', { plan: planUsage.plan.toUpperCase() })}
              </Text>
              {currentTenant ? (
                <Text style={[styles.planLine, { color: colors.inkSoft }]}>{currentTenant.name}</Text>
              ) : null}
              <Text style={[styles.planLine, { color: colors.ink }]}>
                {t('settings.planEvents', { used: planUsage.eventsUsed, max: limit(planUsage.maxEvents) })}
              </Text>
              <Text style={[styles.planLine, { color: colors.ink }]}>
                {t('settings.planPeople', { max: limit(planUsage.maxPeoplePerEvent) })}
              </Text>
              <Text style={[styles.planLine, { color: colors.ink }]}>
                {t('settings.planFiles', { max: planUsage.maxFileMb, total: limit(planUsage.maxStorageMb) })}
              </Text>
              <Text style={[styles.planNote, { color: colors.inkSoft }]}>{t('settings.planNote')}</Text>
            </Card>
          </>
        ) : null}

        <SectionHeader title={t('settings.appearance')} />
        <Label>{t('settings.theme')}</Label>
        <View style={styles.row}>
          <Chip icon="sunny-outline" label={t('common.light')} active={mode === 'light'} onPress={() => setMode('light')} />
          <Chip icon="moon-outline" label={t('common.dark')} active={mode === 'dark'} onPress={() => setMode('dark')} />
        </View>
        <Label>{t('common.language')}</Label>
        <LanguageToggle />

        <View style={{ height: spacing.lg }} />
        <Button
          label={t('member.signOut')}
          variant="danger"
          icon="log-out-outline"
          onPress={async () => {
            const ok = await confirmAction({
              title: t('member.signOut'),
              confirmLabel: t('member.signOut'),
              cancelLabel: t('common.cancel'),
            });
            if (!ok) return;
            await signOut();
            router.replace('/');
          }}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { ...pageScrollStyle, paddingTop: spacing.md },
  avatarBlock: { alignItems: 'center', marginBottom: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  planName: { fontFamily: fonts.bodyBold, fontSize: 18 },
  planLine: { fontFamily: fonts.body, fontSize: 15, marginTop: 4 },
  planNote: { fontFamily: fonts.body, fontSize: 13, marginTop: spacing.sm, lineHeight: 18 },
});
