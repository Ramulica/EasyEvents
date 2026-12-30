import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AttachmentList, PendingFiles } from '@/components/Attachments';
import { Avatar, Button, EmptyState, IconButton, ScreenHeader } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import * as api from '@/lib/api';
import { confirmAction, errorMessage } from '@/lib/confirm';
import { pickDocuments, pickImages, type PickedFile } from '@/lib/files';
import { useFormat } from '@/lib/format';
import { mapMessage } from '@/lib/mappers';
import { paramId } from '@/lib/routeParams';
import { requireSupabase } from '@/lib/supabase';
import { fonts, layout, radii, spacing } from '@/lib/theme';
import type { Attachment, Message } from '@/lib/types';
import { useEventId } from '@/lib/useEventId';

const PAGE = 40;

function mergeMessages(current: Message[], incoming: Message[]) {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function mergeAttachments(current: Attachment[], incoming: Attachment[]) {
  if (incoming.length === 0) return current;
  const byId = new Map(current.map((a) => [a.id, a]));
  for (const attachment of incoming) byId.set(attachment.id, attachment);
  return [...byId.values()];
}

export default function ConversationScreen() {
  const raw = useLocalSearchParams<{ conversationId: string }>();
  // A fresh screen per chat, so one conversation's messages can never show in another
  return <ConversationView key={paramId(raw.conversationId)} />;
}

function ConversationView() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const fmt = useFormat();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const raw = useLocalSearchParams<{ conversationId: string }>();
  const eventId = useEventId();
  const conversationId = paramId(raw.conversationId);
  const {
    currentParticipant,
    currentEvent,
    canOrganizeCurrentEvent,
    data,
    participantsForEvent,
    markConversationRead,
    reload,
  } = useApp();

  const [messages, setMessages] = useState<Message[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingFirst, setLoadingFirst] = useState(true);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [lookedUp, setLookedUp] = useState(false);
  const [draft, setDraft] = useState('');
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [sending, setSending] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const stickToEnd = useRef(true);
  const offsetY = useRef(0);
  const contentHeight = useRef(0);
  const keepPositionFrom = useRef<number | null>(null);

  const conversation = data.conversations.find((c) => c.id === conversationId);
  const hasConversation = Boolean(conversation);
  const people = useMemo(() => participantsForEvent(eventId), [participantsForEvent, eventId]);
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const myId = currentParticipant?.id ?? '';

  // Opened from a link or an alert before the chat list has this conversation
  useEffect(() => {
    if (hasConversation || lookedUp) return;
    let cancelled = false;
    reload(['conversations'])
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLookedUp(true);
      });
    return () => {
      cancelled = true;
    };
  }, [hasConversation, lookedUp, reload]);

  // First page, then live messages for this conversation only
  useEffect(() => {
    if (!conversationId || !hasConversation) return;
    let cancelled = false;
    const supabase = requireSupabase();

    const fetchLatest = () =>
      api.fetchMessages(conversationId, { limit: PAGE }).then((page) => {
        if (cancelled) return page;
        setMessages((prev) => mergeMessages(prev, page.messages));
        setAttachments((prev) => mergeAttachments(prev, page.attachments));
        return page;
      });

    fetchLatest()
      .then((page) => {
        if (!cancelled) setHasMore(page.hasMore);
      })
      .catch((e) => {
        if (!cancelled) setError(errorMessage(e, t('conversation.couldNotLoad')));
      })
      .finally(() => {
        if (!cancelled) setLoadingFirst(false);
      });

    let wasSubscribed = false;
    const channel = supabase
      .channel(`conversation-${conversationId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
        (payload) => {
          if (cancelled) return;
          if (payload.eventType === 'DELETE') {
            const id = (payload.old as { id?: string })?.id;
            if (id) setMessages((prev) => prev.filter((m) => m.id !== id));
            return;
          }
          const message = mapMessage(payload.new);
          setMessages((prev) => mergeMessages(prev, [message]));
          if (message.deletedAt) {
            setAttachments((prev) => prev.filter((a) => a.ownerId !== message.id));
          } else if (payload.eventType === 'INSERT' && message.senderParticipantId !== myId) {
            // Files are saved together with the message, so they are ready to fetch now
            api.fetchMessageAttachments([message.id]).then((found) => {
              if (!cancelled) setAttachments((prev) => mergeAttachments(prev, found));
            });
          }
        }
      )
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        // Reconnected: fetch whatever arrived while offline
        if (wasSubscribed) fetchLatest().catch(() => undefined);
        wasSubscribed = true;
      });

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [conversationId, hasConversation, myId, t]);

  // Opening the chat (and every new message while it is open) counts as read
  const newestId = messages.length ? messages[messages.length - 1].id : '';
  useEffect(() => {
    if (!conversationId || !hasConversation || loadingFirst) return;
    markConversationRead(conversationId).catch(() => undefined);
  }, [conversationId, hasConversation, loadingFirst, markConversationRead, newestId]);

  const attachmentsByMessage = useMemo(() => {
    const map = new Map<string, Attachment[]>();
    for (const attachment of attachments) {
      const list = map.get(attachment.ownerId);
      if (list) list.push(attachment);
      else map.set(attachment.ownerId, [attachment]);
    }
    return map;
  }, [attachments]);

  const other = useMemo(() => {
    if (!conversation || conversation.isGroup) return undefined;
    const otherId = conversation.participantIds.find((id) => id !== myId);
    return otherId ? byId.get(otherId) : undefined;
  }, [byId, conversation, myId]);

  if (!conversation || !currentParticipant) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.mist }}>
        <ScreenHeader title={t('chat.title')} fallback={`/event/${eventId}/chat`} />
        {lookedUp || !currentParticipant ? (
          <EmptyState icon="chatbubble-outline" title={t('conversation.couldNotOpen')} body={t('conversation.goneBody')}>
            <Button
              small
              label={t('conversation.backToChats')}
              onPress={() => router.replace(`/event/${eventId}/chat`)}
              style={{ marginTop: spacing.md }}
            />
          </EmptyState>
        ) : (
          <ActivityIndicator color={colors.ocean} size="large" style={{ marginTop: spacing.xxl }} />
        )}
      </View>
    );
  }

  const title = conversation.isMain
    ? t('chat.everyone')
    : conversation.isGroup
      ? conversation.title || t('conversation.group')
      : (other?.displayName ?? t('chat.title'));
  const subtitle = conversation.isGroup
    ? t('chat.members', { count: conversation.participantIds.length })
    : other?.groupName || undefined;
  const canEditGroup =
    conversation.isGroup &&
    !conversation.isMain &&
    (canOrganizeCurrentEvent || conversation.createdByParticipantId === myId);
  const chatOff = currentEvent?.chatMode === 'off';

  const loadEarlier = async () => {
    const first = messages[0];
    if (!first || loadingEarlier) return;
    try {
      setLoadingEarlier(true);
      const page = await api.fetchMessages(conversationId, { before: first.createdAt, limit: PAGE });
      // Keep the message the person was reading in place once older ones appear above it
      keepPositionFrom.current = contentHeight.current;
      stickToEnd.current = false;
      setHasMore(page.hasMore);
      setMessages((prev) => mergeMessages(prev, page.messages));
      setAttachments((prev) => mergeAttachments(prev, page.attachments));
    } catch (e) {
      setError(errorMessage(e, t('conversation.couldNotLoad')));
    } finally {
      setLoadingEarlier(false);
    }
  };

  const send = async () => {
    const body = draft.trim();
    if ((!body && files.length === 0) || sending) return;
    try {
      setSending(true);
      setError(null);
      const sent = await api.sendMessage(conversationId, body, { eventId, files });
      setDraft('');
      setFiles([]);
      stickToEnd.current = true;
      setMessages((prev) => mergeMessages(prev, [sent.message]));
      setAttachments((prev) => mergeAttachments(prev, sent.attachments));
    } catch (e) {
      setError(errorMessage(e, t('conversation.couldNotSend')));
    } finally {
      setSending(false);
    }
  };

  const attach = async (kind: 'photo' | 'file') => {
    try {
      setError(null);
      const picked = kind === 'photo' ? await pickImages({ multiple: true }) : await pickDocuments(true);
      if (picked.length) setFiles((prev) => [...prev, ...picked].slice(0, 6));
    } catch (e) {
      setError(e instanceof Error && e.message === 'permission' ? t('files.permission') : t('files.pickError'));
    }
  };

  const remove = async (message: Message) => {
    const ok = await confirmAction({
      title: t('conversation.deleteConfirm'),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.deleteMessage(message.id);
      const now = new Date().toISOString();
      setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, body: '', deletedAt: now } : m)));
      setAttachments((prev) => prev.filter((a) => a.ownerId !== message.id));
      setSelectedId(null);
      reload(['conversations']).catch(() => undefined);
    } catch (e) {
      setError(errorMessage(e, t('common.error')));
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.mist }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader
        title={title}
        subtitle={subtitle}
        fallback={`/event/${eventId}/chat`}
        right={
          canEditGroup ? (
            <IconButton
              icon="settings-outline"
              label={t('newGroup.editTitle')}
              onPress={() =>
                router.push({ pathname: '/event/[eventId]/new-group', params: { eventId, conversationId } })
              }
            />
          ) : other ? (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/event/[eventId]/person/[participantId]',
                  params: { eventId, participantId: other.id },
                })
              }
              accessibilityLabel={other.displayName}>
              <Avatar name={other.displayName} uri={other.avatarUri} size={36} />
            </Pressable>
          ) : undefined
        }
      />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={64}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          offsetY.current = contentOffset.y;
          stickToEnd.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 80;
        }}
        onContentSizeChange={(_, height) => {
          const before = keepPositionFrom.current;
          contentHeight.current = height;
          if (before !== null) {
            keepPositionFrom.current = null;
            scrollRef.current?.scrollTo({ y: offsetY.current + (height - before), animated: false });
          } else if (stickToEnd.current) {
            scrollRef.current?.scrollToEnd({ animated: false });
          }
        }}>
        {loadingFirst ? (
          <ActivityIndicator color={colors.ocean} style={{ marginTop: spacing.xl }} />
        ) : messages.length === 0 ? (
          <EmptyState
            icon="chatbubble-ellipses-outline"
            title={t('conversation.emptyTitle')}
            body={conversation.isMain ? t('conversation.emptyMain') : t('conversation.emptyBody')}
          />
        ) : null}

        {hasMore ? (
          <Button
            small
            variant="ghost"
            icon="arrow-up"
            label={t('conversation.loadEarlier')}
            loading={loadingEarlier}
            onPress={loadEarlier}
          />
        ) : null}

        {messages.map((message, index) => {
          const previous = messages[index - 1];
          const mine = message.senderParticipantId === myId;
          const sender = byId.get(message.senderParticipantId);
          const newDay = !previous || previous.createdAt.slice(0, 10) !== message.createdAt.slice(0, 10);
          const sameSender = !newDay && previous?.senderParticipantId === message.senderParticipantId;
          const deleted = Boolean(message.deletedAt);
          const own = attachmentsByMessage.get(message.id) ?? [];
          const canDelete = !deleted && (mine || canOrganizeCurrentEvent);
          const selected = selectedId === message.id;

          return (
            <View key={message.id}>
              {newDay ? (
                <View style={styles.dayRow}>
                  <Text style={[styles.day, { color: colors.inkSoft, backgroundColor: colors.white, borderColor: colors.line }]}>
                    {fmt.day(message.createdAt)}
                  </Text>
                </View>
              ) : null}
              <View style={[styles.line, mine ? styles.mineLine : styles.theirsLine, !sameSender && { marginTop: spacing.sm }]}>
                {!mine && conversation.isGroup ? (
                  <View style={{ width: 30 }}>
                    {!sameSender ? (
                      <Avatar name={sender?.displayName ?? '?'} uri={sender?.avatarUri} size={30} />
                    ) : null}
                  </View>
                ) : null}
                <View style={[styles.bubbleWrap, mine ? { alignItems: 'flex-end' } : { alignItems: 'flex-start' }]}>
                  {!mine && conversation.isGroup && !sameSender ? (
                    <Text style={[styles.sender, { color: colors.aqua }]}>
                      {sender?.displayName ?? t('conversation.someone')}
                    </Text>
                  ) : null}
                  <Pressable
                    disabled={!canDelete}
                    onPress={() => setSelectedId(selected ? null : message.id)}
                    style={[
                      styles.bubble,
                      {
                        backgroundColor: deleted ? 'transparent' : mine ? colors.ocean : colors.white,
                        borderColor: deleted ? colors.line : mine ? colors.ocean : colors.line,
                      },
                      mine ? styles.mineBubble : styles.theirsBubble,
                    ]}>
                    {deleted ? (
                      <Text style={[styles.deleted, { color: colors.inkSoft }]}>{t('chat.messageDeleted')}</Text>
                    ) : (
                      <>
                        {message.body ? (
                          <Text style={[styles.body, { color: mine ? '#fff' : colors.ink }]} selectable>
                            {message.body}
                          </Text>
                        ) : null}
                        <AttachmentList attachments={own} light={mine} />
                      </>
                    )}
                    <Text style={[styles.time, { color: mine && !deleted ? 'rgba(255,255,255,0.75)' : colors.inkSoft }]}>
                      {fmt.time(message.createdAt)}
                    </Text>
                  </Pressable>
                  {selected && canDelete ? (
                    <Pressable onPress={() => remove(message)} hitSlop={8} style={styles.deleteRow}>
                      <Ionicons name="trash-outline" size={14} color={colors.danger} />
                      <Text style={[styles.deleteText, { color: colors.danger }]}>{t('conversation.deleteMessage')}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>

      <View
        style={[
          styles.composerWrap,
          { borderTopColor: colors.line, backgroundColor: colors.white, paddingBottom: insets.bottom + spacing.sm },
        ]}>
        <View style={styles.composerInner}>
          {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
          {chatOff ? (
            <Text style={[styles.off, { color: colors.inkSoft }]}>{t('chat.offBody')}</Text>
          ) : (
            <>
              <PendingFiles files={files} onChange={setFiles} />
              <View style={styles.composer}>
                <IconButton icon="image-outline" label={t('files.addPhoto')} onPress={() => attach('photo')} disabled={sending} />
                <IconButton icon="attach-outline" label={t('files.addFile')} onPress={() => attach('file')} disabled={sending} />
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder={t('chat.message')}
                  placeholderTextColor={colors.inkSoft}
                  multiline
                  maxLength={4000}
                  onKeyPress={(e) => {
                    // Desktop: Enter sends, Shift+Enter starts a new line
                    const native = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
                    if (Platform.OS === 'web' && native.key === 'Enter' && !native.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  style={[
                    styles.input,
                    { backgroundColor: colors.mist, borderColor: colors.line, color: colors.ink },
                  ]}
                />
                {sending ? (
                  <ActivityIndicator color={colors.ocean} style={{ width: 40 }} />
                ) : (
                  <IconButton
                    icon="send"
                    tone="ocean"
                    filled
                    label={t('chat.send')}
                    disabled={!draft.trim() && files.length === 0}
                    onPress={send}
                  />
                )}
              </View>
            </>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    padding: spacing.md,
    paddingBottom: spacing.lg,
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    flexGrow: 1,
  },
  dayRow: { alignItems: 'center', marginVertical: spacing.md },
  day: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    overflow: 'hidden',
  },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginTop: 3 },
  mineLine: { justifyContent: 'flex-end' },
  theirsLine: { justifyContent: 'flex-start' },
  bubbleWrap: { maxWidth: '82%', flexShrink: 1 },
  sender: { fontFamily: fonts.bodyMedium, fontSize: 12, marginBottom: 2, marginLeft: 6 },
  bubble: {
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
    minWidth: 64,
  },
  mineBubble: { borderBottomRightRadius: 4 },
  theirsBubble: { borderBottomLeftRadius: 4 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  deleted: { fontFamily: fonts.body, fontSize: 14, fontStyle: 'italic' },
  time: { fontFamily: fonts.body, fontSize: 11, marginTop: 3, alignSelf: 'flex-end' },
  deleteRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 4 },
  deleteText: { fontFamily: fonts.bodyMedium, fontSize: 13 },
  composerWrap: { borderTopWidth: 1, paddingTop: spacing.sm, paddingHorizontal: spacing.sm },
  composerInner: { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', gap: spacing.sm },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.body,
    fontSize: 15,
    minHeight: 42,
    maxHeight: 130,
  },
  error: { fontFamily: fonts.bodyMedium, fontSize: 13, paddingHorizontal: 4 },
  off: { fontFamily: fonts.body, textAlign: 'center', padding: spacing.sm },
});
