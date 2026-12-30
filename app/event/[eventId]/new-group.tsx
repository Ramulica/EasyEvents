import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { pageScrollStyle } from '@/components/ContentColumn';
import { Avatar, Button, Chip, EmptyState, ErrorText, Field, Label, ScreenHeader } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { confirmAction, errorMessage } from '@/lib/confirm';
import type { TranslationKey } from '@/lib/i18n';
import { paramId } from '@/lib/routeParams';
import { fonts, layout, radii, spacing } from '@/lib/theme';
import { useEventId } from '@/lib/useEventId';

/** Create a group chat, or change the name and members of an existing one. */
export default function GroupFormScreen() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const router = useRouter();
  const eventId = useEventId();
  const raw = useLocalSearchParams<{ conversationId?: string }>();
  const conversationId = paramId(raw.conversationId) || null;
  const {
    canOrganizeCurrentEvent,
    currentParticipant,
    data,
    participantsForEvent,
    createGroupChat,
    updateGroupChat,
    deleteGroupChat,
  } = useApp();

  const existing = conversationId ? data.conversations.find((c) => c.id === conversationId) : undefined;
  const myId = currentParticipant?.id ?? '';

  const [title, setTitle] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [seededId, setSeededId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (existing && seededId !== existing.id) {
    setSeededId(existing.id);
    setTitle(existing.title ?? '');
    setSelected(new Set(existing.participantIds.filter((id) => id !== myId)));
  }

  const everyone = useMemo(
    () => participantsForEvent(eventId).filter((p) => p.id !== myId),
    [eventId, myId, participantsForEvent]
  );
  const groups = useMemo(
    () => [...new Set(everyone.map((p) => p.groupName).filter(Boolean))].sort(),
    [everyone]
  );
  const people = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return everyone;
    return everyone.filter(
      (p) => p.displayName.toLowerCase().includes(q) || p.groupName.toLowerCase().includes(q)
    );
  }, [everyone, search]);

  const back = `/event/${eventId}/chat` as const;
  const allowed = existing
    ? existing.isGroup &&
      !existing.isMain &&
      (canOrganizeCurrentEvent || existing.createdByParticipantId === myId)
    : canOrganizeCurrentEvent && !conversationId;

  if (!allowed) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.mist }}>
        <ScreenHeader title={t('newGroup.title')} fallback={back} />
        <EmptyState icon="lock-closed-outline" title={t('newGroup.title')} body={t('newGroup.denied')} />
      </View>
    );
  }

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const save = async () => {
    try {
      setLoading(true);
      setError(null);
      if (!title.trim()) throw new Error(t('newGroup.nameRequired'));
      if (selected.size === 0) throw new Error(t('newGroup.selectOne'));
      if (existing) {
        // Stay in the group myself when I was already in it
        const members = existing.participantIds.includes(myId) ? [...selected, myId] : [...selected];
        await updateGroupChat(existing.id, title.trim(), members);
        if (router.canGoBack()) router.back();
        else router.replace(back);
        return;
      }
      const id = await createGroupChat(title.trim(), [...selected]);
      router.replace({
        pathname: '/event/[eventId]/conversation/[conversationId]',
        params: { eventId, conversationId: id },
      });
    } catch (e) {
      setError(errorMessage(e, t('common.error')));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.mist }}>
      <ScreenHeader title={existing ? t('newGroup.editTitle') : t('newGroup.title')} fallback={back} />
      <FlatList
        data={people}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={16}
        ListHeaderComponent={
          <View>
            <Label>{t('newGroup.name')}</Label>
            <Field value={title} onChangeText={setTitle} placeholder={t('newGroup.namePlaceholder')} maxLength={80} />
            <Label>{t('newGroup.members')}</Label>
            <Field value={search} onChangeText={setSearch} placeholder={t('newGroup.searchPeople')} />
            <View style={styles.chips}>
              <Chip
                icon="people-outline"
                label={t('newGroup.everyone')}
                active={everyone.length > 0 && selected.size === everyone.length}
                onPress={() =>
                  setSelected(selected.size === everyone.length ? new Set() : new Set(everyone.map((p) => p.id)))
                }
              />
              {groups.map((group) => {
                const ids = everyone.filter((p) => p.groupName === group).map((p) => p.id);
                const all = ids.every((id) => selected.has(id));
                return (
                  <Chip
                    key={group}
                    label={group}
                    active={all}
                    onPress={() =>
                      setSelected((prev) => {
                        const next = new Set(prev);
                        for (const id of ids) {
                          if (all) next.delete(id);
                          else next.add(id);
                        }
                        return next;
                      })
                    }
                  />
                );
              })}
            </View>
          </View>
        }
        ListEmptyComponent={
          <EmptyState icon="search-outline" title={t('manageEvent.noMatches')} body={t('chat.noMatchesBody')} />
        }
        renderItem={({ item: person }) => {
          const active = selected.has(person.id);
          return (
            <Pressable
              onPress={() => toggle(person.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: active }}
              style={[
                styles.row,
                { backgroundColor: colors.white, borderColor: active ? colors.ocean : colors.line },
              ]}>
              <Avatar name={person.displayName} uri={person.avatarUri} size={38} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: colors.ink }]} numberOfLines={1}>
                  {person.displayName}
                </Text>
                <Text style={[styles.meta, { color: colors.inkSoft }]} numberOfLines={1}>
                  {[t(`roles.${person.role}` as TranslationKey), person.groupName].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Ionicons
                name={active ? 'checkmark-circle' : 'ellipse-outline'}
                size={24}
                color={active ? colors.ocean : colors.line}
              />
            </Pressable>
          );
        }}
        ListFooterComponent={
          existing ? (
            <Button
              label={t('newGroup.delete')}
              variant="ghost"
              icon="trash-outline"
              onPress={async () => {
                const ok = await confirmAction({
                  title: t('newGroup.deleteConfirm', { name: existing.title ?? '' }),
                  message: t('newGroup.deleteConfirmBody'),
                  confirmLabel: t('common.delete'),
                  cancelLabel: t('common.cancel'),
                  destructive: true,
                });
                if (!ok) return;
                try {
                  await deleteGroupChat(existing.id);
                  router.replace(back);
                } catch (e) {
                  setError(errorMessage(e, t('common.error')));
                }
              }}
            />
          ) : undefined
        }
      />
      <View style={[styles.footer, { backgroundColor: colors.white, borderTopColor: colors.line }]}>
        <View style={styles.footerInner}>
          <ErrorText>{error}</ErrorText>
          <Button
            label={
              existing
                ? t('newGroup.save', { count: selected.size })
                : t('newGroup.createCount', { count: selected.size })
            }
            loading={loading}
            onPress={save}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { ...pageScrollStyle, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.sm },
  row: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: 12,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  name: { fontFamily: fonts.bodyBold, fontSize: 15 },
  meta: { fontFamily: fonts.body, fontSize: 13, marginTop: 2 },
  footer: { borderTopWidth: 1, padding: spacing.md },
  footerInner: { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' },
});
