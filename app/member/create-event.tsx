import { Redirect, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { pageScrollStyle } from '@/components/ContentColumn';
import { DateField } from '@/components/DateField';
import { Button, Chip, ErrorText, Field, Hint, Label, ScreenHeader } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { errorMessage } from '@/lib/confirm';
import { parseDateInput, toDateInputValue } from '@/lib/dates';
import type { TranslationKey } from '@/lib/i18n';
import type { ChatMode } from '@/lib/types';
import { fonts, spacing } from '@/lib/theme';

const CHAT_MODE_IDS: ChatMode[] = ['open', 'private', 'off'];
const CHAT_MODE_LABEL: Record<ChatMode, TranslationKey> = {
  open: 'roles.Allowed',
  private: 'roles.Private',
  off: 'roles.Not allowed',
};
const CHAT_MODE_HINT: Record<ChatMode, TranslationKey> = {
  open: 'createEvent.hintAllowed',
  private: 'createEvent.hintPrivate',
  off: 'createEvent.hintOff',
};

export default function CreateEventScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const { session, currentAccount, createEvent, enterEventAsHost } = useApp();
  const today = useMemo(() => new Date(), []);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [password, setPassword] = useState('');
  const [startsOn, setStartsOn] = useState(toDateInputValue(today));
  const [endsOn, setEndsOn] = useState(
    toDateInputValue(new Date(today.getTime() + 3 * 24 * 60 * 60 * 1000))
  );
  const [chatMode, setChatMode] = useState<ChatMode>('open');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!session || session.kind !== 'member' || !currentAccount) {
    return <Redirect href="/" />;
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.mist }]}>
    <ScreenHeader title={t('createEvent.title')} fallback="/member" />
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <Label>{t('createEvent.name')}</Label>
      <Field value={name} onChangeText={setName} placeholder={t('createEvent.namePlaceholder')} maxLength={120} />
      <Label>{t('createEvent.description')}</Label>
      <Field
        multiline
        value={description}
        onChangeText={setDescription}
        placeholder={t('manage.descriptionHint')}
      />
      <View style={styles.dates}>
        <View style={{ flex: 1 }}>
          <Label>{t('createEvent.startDate')}</Label>
          <DateField value={startsOn} onChange={setStartsOn} />
        </View>
        <View style={{ flex: 1 }}>
          <Label>{t('createEvent.endDate')}</Label>
          <DateField value={endsOn} onChange={setEndsOn} />
        </View>
      </View>
      <Label>{t('createEvent.password')}</Label>
      <Field
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        placeholder={t('createEvent.passwordHint')}
      />

      <Label>{t('createEvent.chat')}</Label>
      <View style={styles.row}>
        {CHAT_MODE_IDS.map((id) => (
          <Chip
            key={id}
            label={t(CHAT_MODE_LABEL[id])}
            active={chatMode === id}
            onPress={() => setChatMode(id)}
          />
        ))}
      </View>
      <Text style={[styles.hint, { color: colors.inkSoft }]}>{t(CHAT_MODE_HINT[chatMode])}</Text>

      <ErrorText>{error}</ErrorText>
      <Button
        label={t('createEvent.create')}
        loading={loading}
        onPress={async () => {
          try {
            setLoading(true);
            setError(null);
            if (!name.trim()) throw new Error(t('createEvent.nameRequired'));
            const starts = parseDateInput(startsOn, false);
            const ends = parseDateInput(endsOn, true);
            if (!starts || !ends) throw new Error(t('createEvent.dateFormat'));
            if (ends < starts) throw new Error(t('createEvent.endAfterStart'));
            const event = await createEvent({
              name,
              description,
              password: password || undefined,
              chatMode,
              startsAt: starts.toISOString(),
              endsAt: ends.toISOString(),
            });
            await enterEventAsHost(event.id);
            router.replace(`/event/${event.id}`);
          } catch (e) {
            setError(errorMessage(e, t('common.error')));
          } finally {
            setLoading(false);
          }
        }}
      />
      <Hint>{t('createEvent.afterHint')}</Hint>
    </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { ...pageScrollStyle, paddingTop: spacing.md },
  dates: { flexDirection: 'row', gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.xs },
  hint: { fontFamily: fonts.body, marginTop: spacing.xs, marginBottom: spacing.md },
});
