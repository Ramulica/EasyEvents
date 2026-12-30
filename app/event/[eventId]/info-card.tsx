import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { AttachmentList, FilePickerField } from '@/components/Attachments';
import { pageScrollStyle } from '@/components/ContentColumn';
import {
  Button,
  Chip,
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
import { INFO_CATEGORIES } from '@/lib/categories';
import { confirmAction, errorMessage, showMessage } from '@/lib/confirm';
import type { PickedFile } from '@/lib/files';
import { paramId } from '@/lib/routeParams';
import { spacing } from '@/lib/theme';
import { useEventId } from '@/lib/useEventId';

/** Add or edit a guide card: a topic, some text, an optional link, and photos or files. */
export default function InfoCardFormScreen() {
  const eventId = useEventId();
  const raw = useLocalSearchParams<{ cardId?: string }>();
  const cardId = paramId(raw.cardId) || null;
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const {
    canOrganizeCurrentEvent,
    data,
    saveInfoCard,
    deleteInfoCard,
    attachmentsFor,
    addAttachment,
    deleteAttachment,
  } = useApp();

  const existing = cardId ? data.infoCards.find((c) => c.id === cardId) : undefined;
  const [category, setCategory] = useState('general');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [pinned, setPinned] = useState(false);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [seededId, setSeededId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (existing && seededId !== existing.id) {
    setSeededId(existing.id);
    setCategory(existing.category);
    setTitle(existing.title);
    setBody(existing.body);
    setLinkUrl(existing.linkUrl);
    setPinned(existing.pinned);
  }

  const back = `/event/${eventId}/info` as const;
  const leave = () => (router.canGoBack() ? router.back() : router.replace(back));

  if (!canOrganizeCurrentEvent || (cardId && !existing)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.mist }}>
        <ScreenHeader title={t('info.addCard')} fallback={back} />
        <EmptyState icon="lock-closed-outline" title={t('info.addCard')} body={t('addNews.denied')} />
      </View>
    );
  }

  const saved = existing ? attachmentsFor('info_card', existing.id) : [];

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.mist }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader title={cardId ? t('info.editCard') : t('info.addCard')} fallback={back} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Label>{t('info.topic')}</Label>
        <View style={styles.chips}>
          {INFO_CATEGORIES.map((c) => (
            <Chip key={c.id} label={t(c.label)} icon={c.icon} active={category === c.id} onPress={() => setCategory(c.id)} />
          ))}
        </View>

        <Label>{t('addNews.titleLabel')}</Label>
        <Field value={title} onChangeText={setTitle} placeholder={t('info.cardTitleHint')} maxLength={160} />
        <Label>{t('info.cardBody')}</Label>
        <Field
          multiline
          value={body}
          onChangeText={setBody}
          placeholder={t('info.cardBodyHint')}
          style={{ minHeight: 140 }}
        />
        <Label>{t('info.link')}</Label>
        <Field
          value={linkUrl}
          onChangeText={setLinkUrl}
          placeholder="https://"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <Hint>{t('info.linkHint')}</Hint>

        <Label>{t('files.title')}</Label>
        <Hint>{t('files.hint')}</Hint>
        <AttachmentList
          attachments={saved}
          onRemove={(attachment) =>
            deleteAttachment(attachment.id).catch((e) => setError(errorMessage(e, t('common.error'))))
          }
        />
        <View style={{ height: spacing.sm }} />
        <FilePickerField files={files} onChange={setFiles} disabled={loading} />

        <View style={{ height: spacing.md }} />
        <ToggleRow title={t('info.pinCard')} subtitle={t('info.pinCardHint')} value={pinned} onChange={setPinned} />

        <ErrorText>{error}</ErrorText>
        <Button
          label={cardId ? t('common.save') : t('info.saveCard')}
          loading={loading}
          onPress={async () => {
            try {
              setLoading(true);
              setError(null);
              if (!title.trim()) throw new Error(t('info.titleRequired'));
              const card = await saveInfoCard({
                eventId,
                cardId,
                category,
                title: title.trim(),
                body: body.trim(),
                linkUrl: linkUrl.trim(),
                pinned,
              });
              let failed = 0;
              for (const file of files) {
                try {
                  await addAttachment({ eventId, ownerType: 'info_card', ownerId: card.id, file });
                } catch (e) {
                  failed += 1;
                  if (failed === 1) setError(errorMessage(e, t('common.error')));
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
            label={t('info.deleteCard')}
            variant="ghost"
            icon="trash-outline"
            onPress={async () => {
              const ok = await confirmAction({
                title: t('info.deleteCardConfirm', { name: existing.title }),
                confirmLabel: t('common.delete'),
                cancelLabel: t('common.cancel'),
                destructive: true,
              });
              if (!ok) return;
              try {
                await deleteInfoCard(existing.id);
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
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
});
