import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { scrollContentStyle } from '@/components/ContentColumn';
import { Button, ErrorText, Field, Label, Title } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { fonts, spacing } from '@/lib/theme';
import { useEventId } from '@/lib/useEventId';

export default function AddNewsScreen() {
  const eventId = useEventId();
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const { canOrganizeCurrentEvent, addAnnouncement, currentEvent } = useApp();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!canOrganizeCurrentEvent) {
    return (
      <ScrollView
        style={[styles.root, { backgroundColor: colors.mist }]}
        contentContainerStyle={styles.scroll}>
        <Title>{t('host.postNews')}</Title>
        <Text style={[styles.hint, { color: colors.inkSoft }]}>{t('addNews.denied')}</Text>
        <Button label={t('common.back')} variant="ghost" onPress={() => router.back()} />
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: colors.mist }]}
      contentContainerStyle={styles.scroll}>
      <Title>{t('host.postNews')}</Title>
      <Text style={[styles.hint, { color: colors.inkSoft }]}>
        {currentEvent?.name
          ? t('addNews.hintFor', { name: currentEvent.name })
          : t('addNews.hint')}
      </Text>
      <Label>{t('addNews.titleLabel')}</Label>
      <Field value={title} onChangeText={setTitle} placeholder="Dinner update" />
      <Label>{t('addNews.message')}</Label>
      <Field multiline value={body} onChangeText={setBody} placeholder="Share news with everyone" />
      <ErrorText>{error}</ErrorText>
      <Button
        label={t('addNews.publish')}
        loading={loading}
        onPress={async () => {
          try {
            setLoading(true);
            setError(null);
            if (!title.trim() || !body.trim()) throw new Error(t('addNews.required'));
            await addAnnouncement({ eventId, title, body });
            router.replace(`/event/${eventId}/news`);
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not post news');
          } finally {
            setLoading(false);
          }
        }}
      />
      <Button label={t('common.cancel')} variant="ghost" onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { ...scrollContentStyle },
  hint: { fontFamily: fonts.body, marginBottom: spacing.md },
});
