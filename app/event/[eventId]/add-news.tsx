import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { AttachmentList, FilePickerField } from '@/components/Attachments';
import { pageScrollStyle } from '@/components/ContentColumn';
import {
  Button,
  EmptyState,
  ErrorText,
  Field,
  Hint,
  Label,
  ScreenHeader,
  ToggleRow,
} from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { confirmAction, errorMessage, showMessage } from '@/lib/confirm';
import type { PickedFile } from '@/lib/files';
import { paramId } from '@/lib/routeParams';
import { spacing } from '@/lib/theme';
import { useEventId } from '@/lib/useEventId';

/** Post or edit an update that everyone in the event sees (and gets an alert for). */
export default function UpdateFormScreen() {
  const eventId = useEventId();
  const raw = useLocalSearchParams<{ announcementId?: string }>();
  const announcementId = paramId(raw.announcementId) || null;
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const {
    canOrganizeCurrentEvent,
    currentEvent,
    data,
    saveAnnouncement,
    deleteAnnouncement,
    attachmentsFor,
    addAttachment,
    deleteAttachment,
  } = useApp();

  const existing = announcementId ? data.announcements.find((a) => a.id === announcementId) : undefined;
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pinned, setPinned] = useState(false);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [seededId, setSeededId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (existing && seededId !== existing.id) {
    setSeededId(existing.id);
    setTitle(existing.title);
    setBody(existing.body);
    setPinned(existing.pinned);
  }

  const back = { pathname: '/event/[eventId]/info', params: { eventId, tab: 'updates' } } as const;
  const leave = () => (router.canGoBack() ? router.back() : router.replace(back));

  if (!canOrganizeCurrentEvent || (announcementId && !existing)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.mist }}>
        <ScreenHeader title={t('news.post')} fallback={back} />
        <EmptyState icon="lock-closed-outline" title={t('news.post')} body={t('addNews.denied')} />
      </View>
    );
  }

  const saved = existing ? attachmentsFor('announcement', existing.id) : [];

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.mist }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader
        title={announcementId ? t('news.edit') : t('news.post')}
        subtitle={currentEvent?.name}
        fallback={back}
      />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {announcementId ? null : <Hint>{t('news.postHint')}</Hint>}
        <Label>{t('addNews.titleLabel')}</Label>
        <Field value={title} onChangeText={setTitle} placeholder={t('news.titleHint')} maxLength={160} />
        <Label>{t('addNews.message')}</Label>
        <Field
          multiline
          value={body}
          onChangeText={setBody}
          placeholder={t('news.bodyHint')}
          style={{ minHeight: 140 }}
        />

        <Label>{t('files.title')}</Label>
        <AttachmentList
          attachments={saved}
          onRemove={(attachment) =>
            deleteAttachment(attachment.id).catch((e) => setError(errorMessage(e, t('common.error'))))
          }
        />
        <View style={{ height: spacing.sm }} />
        <FilePickerField files={files} onChange={setFiles} disabled={loading} />

        <View style={{ height: spacing.md }} />
        <ToggleRow title={t('news.pin')} subtitle={t('news.pinHint')} value={pinned} onChange={setPinned} />

        <ErrorText>{error}</ErrorText>
        <Button
          label={announcementId ? t('common.save') : t('addNews.publish')}
          loading={loading}
          onPress={async () => {
            try {
              setLoading(true);
              setError(null);
              if (!title.trim() || !body.trim()) throw new Error(t('addNews.required'));
              const announcement = await saveAnnouncement({
                eventId,
                announcementId,
                title: title.trim(),
                body: body.trim(),
                pinned,
              });
              let failed = 0;
              for (const file of files) {
                try {
                  await addAttachment({ eventId, ownerType: 'announcement', ownerId: announcement.id, file });
                } catch {
                  failed += 1;
                }
              }
              if (failed > 0) showMessage(t('files.someFailed', { count: failed }));
              leave();
            } catch (e) {
              setError(errorMessage(e, t('common.error')));
            } finally {
              setLoading(false);
            }
          }}
        />
        {existing ? (
          <Button
            label={t('news.delete')}
            variant="ghost"
            icon="trash-outline"
            onPress={async () => {
              const ok = await confirmAction({
                title: t('news.deleteConfirm', { name: existing.title }),
                confirmLabel: t('common.delete'),
                cancelLabel: t('common.cancel'),
                destructive: true,
              });
              if (!ok) return;
              try {
                await deleteAnnouncement(existing.id);
                leave();
              } catch (e) {
                setError(errorMessage(e, t('common.error')));
              }
            }}
          />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { ...pageScrollStyle, paddingTop: spacing.sm },
});
