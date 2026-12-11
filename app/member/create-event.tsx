import { Redirect, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { scrollContentStyle } from '@/components/ContentColumn';
import { Button, Chip, ErrorText, Field, Label, Title } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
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

function toDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateInput(value: string, endOfDay = false) {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return null;
  const date = new Date(
    year,
    month - 1,
    day,
    endOfDay ? 23 : 9,
    endOfDay ? 59 : 0,
    endOfDay ? 59 : 0
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

export default function CreateEventScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const { session, currentAccount, createEvent } = useApp();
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
    <ScrollView
      style={[styles.root, { backgroundColor: colors.mist }]}
      contentContainerStyle={styles.scroll}>
      <Title>{t('createEvent.title')}</Title>
      <Label>{t('createEvent.name')}</Label>
      <Field value={name} onChangeText={setName} placeholder="Summer Trail Camp" />
      <Label>{t('createEvent.description')}</Label>
      <Field
        multiline
        value={description}
        onChangeText={setDescription}
        placeholder="What is this event about?"
      />
      <Label>{t('createEvent.startDate')}</Label>
      <Field value={startsOn} onChangeText={setStartsOn} placeholder="YYYY-MM-DD" />
      <Label>{t('createEvent.endDate')}</Label>
      <Field value={endsOn} onChangeText={setEndsOn} placeholder="YYYY-MM-DD" />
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
            router.replace(`/member/event/${event.id}`);
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not create event');
          } finally {
            setLoading(false);
          }
        }}
      />
      <Button label={t('common.back')} variant="ghost" onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { ...scrollContentStyle },
  row: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.xs },
  hint: {
    fontFamily: fonts.body,
    marginBottom: spacing.sm,
  },
});
