import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { pageScrollStyle } from '@/components/ContentColumn';
import { Avatar, EmptyState, ErrorText, Field, IconButton } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { errorMessage } from '@/lib/confirm';
import { useFormat } from '@/lib/format';
import type { TranslationKey } from '@/lib/i18n';
import { fonts, radii, spacing } from '@/lib/theme';
import type { Conversation, Participant } from '@/lib/types';
import { useEventId } from '@/lib/useEventId';

type Row =
  | { kind: 'conversation'; key: string; conversation: Conversation; title: string; preview: string; other?: Participant }
  | { kind: 'label'; key: string; text: string }
  | { kind: 'person'; key: string; person: Participant };

export default function ChatScreen() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const fmt = useFormat();
  const router = useRouter();
  const eventId = useEventId();
  const {
    currentEvent,
    currentParticipant,
    data,
    participantsForEvent,
    canOrganizeCurrentEvent,
    getOrCreateDirectConversation,
    unreadInviteCount,
  } = useApp();

  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mode = currentEvent?.chatMode ?? 'off';
  const me = currentParticipant;
  const people = useMemo(() => participantsForEvent(eventId), [participantsForEvent, eventId]);

  const rows = useMemo(() => {
    if (!me) return [] as Row[];
    const q = search.trim().toLowerCase();
    const byId = new Map(people.map((p) => [p.id, p]));
    const result: Row[] = [];
    const inDirectChat = new Set<string>();

    const connected = new Set<string>();
    for (const invite of data.invites) {
      if (invite.eventId !== eventId || invite.status !== 'accepted') continue;
      if (invite.fromParticipantId === me.id) connected.add(invite.toParticipantId);
      if (invite.toParticipantId === me.id) connected.add(invite.fromParticipantId);
    }

    const mine = data.conversations
      .filter((c) => c.eventId === eventId && c.participantIds.includes(me.id))
      .sort((a, b) => {
        // The event-wide chat stays on top, then the most recent conversation
        if (a.isMain !== b.isMain) return a.isMain ? -1 : 1;
        return (b.lastMessage?.createdAt ?? b.createdAt).localeCompare(a.lastMessage?.createdAt ?? a.createdAt);
      });

    for (const conversation of mine) {
      let title = conversation.isMain ? t('chat.everyone') : (conversation.title ?? t('conversation.group'));
      let other: Participant | undefined;
      if (!conversation.isGroup) {
        const otherId = conversation.participantIds.find((id) => id !== me.id);
        other = otherId ? byId.get(otherId) : undefined;
        if (otherId) inDirectChat.add(otherId);
        title = other?.displayName ?? t('chat.title');
      }

      const last = conversation.lastMessage;
      let preview = conversation.isGroup
        ? t('chat.members', { count: conversation.participantIds.length })
        : t('chat.tapToMessage');
      if (last) {
        const text = last.deleted
          ? t('chat.messageDeleted')
          : last.body || (last.fileCount > 0 ? t('chat.attachment') : '');
        const who =
          last.senderParticipantId === me.id
            ? `${t('common.you')}: `
            : conversation.isGroup
              ? `${byId.get(last.senderParticipantId)?.displayName.split(' ')[0] ?? t('conversation.someone')}: `
              : '';
        preview = `${who}${text}`;
      }
      if (q && !title.toLowerCase().includes(q) && !preview.toLowerCase().includes(q)) continue;
      result.push({ kind: 'conversation', key: conversation.id, conversation, title, preview, other });
    }

    const others = people.filter((p) => {
      if (p.id === me.id || inDirectChat.has(p.id)) return false;
      if (mode === 'private' && !connected.has(p.id)) return false;
      if (q && !p.displayName.toLowerCase().includes(q) && !p.groupName.toLowerCase().includes(q)) return false;
      return true;
    });
    if (others.length > 0) {
      result.push({ kind: 'label', key: 'people', text: t('chat.startWith') });
      for (const person of others) result.push({ kind: 'person', key: `p-${person.id}`, person });
    }
    return result;
  }, [data.conversations, data.invites, eventId, me, mode, people, search, t]);

  if (mode === 'off') {
    return (
      <View style={[styles.centered, { backgroundColor: colors.mist }]}>
        <EmptyState icon="chatbubble-ellipses-outline" title={t('chat.offTitle')} body={t('chat.offBody')} />
      </View>
    );
  }

  const open = (conversationId: string) =>
    router.push({
      pathname: '/event/[eventId]/conversation/[conversationId]',
      params: { eventId, conversationId },
    });

  return (
    <View style={{ flex: 1, backgroundColor: colors.mist }}>
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={14}
        ListHeaderComponent={
          <View style={{ marginBottom: spacing.md }}>
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: colors.oceanDeep }]}>{t('chat.title')}</Text>
                <Text style={[styles.sub, { color: colors.inkSoft }]}>
                  {mode === 'open' ? t('chat.openHint') : t('chat.privateHint', { id: me?.chatId ?? '—' })}
                </Text>
              </View>
              {mode === 'private' ? (
                <IconButton
                  icon="person-add-outline"
                  tone="coral"
                  label={t('contacts.title')}
                  badge={unreadInviteCount > 0}
                  onPress={() => router.push(`/event/${eventId}/contacts`)}
                />
              ) : null}
              {canOrganizeCurrentEvent ? (
                <IconButton
                  icon="people-outline"
                  tone="ocean"
                  filled
                  label={t('newGroup.title')}
                  onPress={() => router.push(`/event/${eventId}/new-group`)}
                />
              ) : null}
            </View>
            <Field value={search} onChangeText={setSearch} placeholder={t('chat.search')} />
            <ErrorText>{error}</ErrorText>
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon="chatbubbles-outline"
            title={search ? t('manageEvent.noMatches') : mode === 'private' ? t('chat.noContacts') : t('chat.noChats')}
            body={search ? t('chat.noMatchesBody') : mode === 'private' ? t('chat.privateEmpty') : t('chat.noPeopleBody')}
          />
        }
        renderItem={({ item: row }) => {
          if (row.kind === 'label') {
            return <Text style={[styles.label, { color: colors.inkSoft }]}>{row.text}</Text>;
          }

          if (row.kind === 'conversation') {
            const { conversation, title, preview, other } = row;
            const unread = conversation.unreadCount;
            return (
              <Pressable
                onPress={() => open(conversation.id)}
                style={({ pressed }) => [
                  styles.row,
                  { backgroundColor: colors.white, borderColor: unread > 0 ? colors.aqua : colors.line },
                  pressed && { opacity: 0.85 },
                ]}>
                {conversation.isGroup ? (
                  <View style={[styles.groupIcon, { backgroundColor: conversation.isMain ? colors.ocean : colors.aquaSoft }]}>
                    <Ionicons
                      name={conversation.isMain ? 'megaphone-outline' : 'people-outline'}
                      size={20}
                      color={conversation.isMain ? '#fff' : colors.ocean}
                    />
                  </View>
                ) : (
                  <Avatar name={title} uri={other?.avatarUri} size={46} />
                )}
                <View style={{ flex: 1 }}>
                  <View style={styles.rowTop}>
                    <Text style={[styles.rowTitle, { color: colors.ink }]} numberOfLines={1}>
                      {title}
                    </Text>
                    {conversation.lastMessage ? (
                      <Text style={[styles.time, { color: unread > 0 ? colors.coral : colors.inkSoft }]}>
                        {fmt.recent(conversation.lastMessage.createdAt)}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.rowTop}>
                    <Text
                      style={[
                        styles.preview,
                        { color: unread > 0 ? colors.ink : colors.inkSoft },
                        unread > 0 && { fontFamily: fonts.bodyMedium },
                      ]}
                      numberOfLines={1}>
                      {preview}
                    </Text>
                    {unread > 0 ? (
                      <View style={[styles.badge, { backgroundColor: colors.coral }]}>
                        <Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          }

          const { person } = row;
          return (
            <Pressable
              disabled={busyId === person.id}
              onPress={async () => {
                try {
                  setError(null);
                  setBusyId(person.id);
                  open(await getOrCreateDirectConversation(person.id));
                } catch (e) {
                  setError(errorMessage(e, t('conversation.couldNotOpen')));
                } finally {
                  setBusyId(null);
                }
              }}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: 'transparent', borderColor: colors.line, opacity: busyId === person.id ? 0.5 : 1 },
                pressed && { opacity: 0.8 },
              ]}>
              <Avatar name={person.displayName} uri={person.avatarUri} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.ink }]} numberOfLines={1}>
                  {person.displayName}
                </Text>
                <Text style={[styles.preview, { color: colors.inkSoft }]} numberOfLines={1}>
                  {[person.role !== 'member' ? t(`roles.${person.role}` as TranslationKey) : '', person.groupName]
                    .filter(Boolean)
                    .join(' · ') || t('chat.tapToMessage')}
                </Text>
              </View>
              <Ionicons name="chatbubble-outline" size={18} color={colors.inkSoft} />
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  scroll: { ...pageScrollStyle },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.md },
  title: { fontFamily: fonts.displayMedium, fontSize: 28 },
  sub: { fontFamily: fonts.body, marginTop: 4, lineHeight: 20 },
  label: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  row: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: 12,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  groupIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowTitle: { fontFamily: fonts.bodyBold, fontSize: 16, flex: 1 },
  time: { fontFamily: fonts.bodyMedium, fontSize: 12 },
  preview: { fontFamily: fonts.body, fontSize: 13, marginTop: 2, flex: 1 },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: { color: '#fff', fontFamily: fonts.bodyBold, fontSize: 11 },
});
