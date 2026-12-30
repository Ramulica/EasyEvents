import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { pageScrollStyle } from '@/components/ContentColumn';
import { Button, EmptyState, ScreenHeader } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { toneColor, toneSoft, type IconName, type Tone } from '@/lib/categories';
import { useFormat } from '@/lib/format';
import type { TranslationKey } from '@/lib/i18n';
import { fonts, radii, spacing } from '@/lib/theme';
import type { AppNotification } from '@/lib/types';
import { useEventId } from '@/lib/useEventId';

const KINDS: Record<string, { icon: IconName; tone: Tone }> = {
  message: { icon: 'chatbubble-outline', tone: 'ocean' },
  group_add: { icon: 'people-outline', tone: 'ocean' },
  invite: { icon: 'person-add-outline', tone: 'aqua' },
  news: { icon: 'megaphone-outline', tone: 'coral' },
  activity: { icon: 'calendar-outline', tone: 'aqua' },
  activity_update: { icon: 'time-outline', tone: 'warning' },
  activity_cancelled: { icon: 'close-circle-outline', tone: 'danger' },
  booking: { icon: 'ticket-outline', tone: 'success' },
};

/** The database writes these headings in English; show them in the app's language. */
const TITLES: Record<string, TranslationKey> = {
  'New activity': 'alerts.newActivity',
  'Activity changed': 'alerts.activityChanged',
  'Activity cancelled': 'alerts.activityCancelled',
  'Activity is back on': 'alerts.activityBack',
  'New update': 'alerts.newUpdate',
  'You got a spot': 'alerts.gotSpot',
  'Added to group': 'alerts.addedToGroup',
  'Chat invite': 'alerts.chatInvite',
};
const WANTS_TO_CHAT = / wants to chat$/;

export default function NotificationsScreen() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const fmt = useFormat();
  const router = useRouter();
  const eventId = useEventId();
  const { currentParticipant, data, markNotificationRead, markAllNotificationsRead } = useApp();

  // Chat messages have their own badge on the Chat tab, so they are not repeated here
  const items = useMemo(
    () =>
      data.notifications
        .filter((n) => n.eventId === eventId && n.participantId === currentParticipant?.id && n.kind !== 'message')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [currentParticipant?.id, data.notifications, eventId]
  );
  const unreadCount = items.filter((n) => !n.readAt).length;

  const open = (item: AppNotification) => {
    if (!item.readAt) markNotificationRead(item.id).catch(() => undefined);
    if (item.kind === 'group_add' && item.refId) {
      router.push({
        pathname: '/event/[eventId]/conversation/[conversationId]',
        params: { eventId, conversationId: item.refId },
      });
    } else if (item.kind === 'invite') {
      router.push(`/event/${eventId}/contacts`);
    } else if (item.kind === 'news') {
      router.push({ pathname: '/event/[eventId]/info', params: { eventId, tab: 'updates' } });
    } else if (item.refId && (item.kind.startsWith('activity') || item.kind === 'booking')) {
      router.push({ pathname: '/event/[eventId]/activity/[activityId]', params: { eventId, activityId: item.refId } });
    } else if (item.kind.startsWith('activity')) {
      router.push(`/event/${eventId}/calendar`);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.mist }}>
      <ScreenHeader
        title={t('alerts.title')}
        subtitle={unreadCount > 0 ? t('alerts.unread', { count: unreadCount }) : undefined}
        fallback={`/event/${eventId}`}
      />
      <FlatList
        data={items}
        keyExtractor={(n) => n.id}
        contentContainerStyle={styles.scroll}
        initialNumToRender={14}
        ListHeaderComponent={
          unreadCount > 0 ? (
            <Button
              small
              variant="ghost"
              icon="checkmark-done-outline"
              label={t('alerts.markAllRead')}
              onPress={() => markAllNotificationsRead().catch(() => undefined)}
              style={{ alignSelf: 'flex-end', marginBottom: spacing.sm }}
            />
          ) : undefined
        }
        ListEmptyComponent={
          <EmptyState icon="notifications-outline" title={t('alerts.emptyTitle')} body={t('alerts.emptyBody')} />
        }
        renderItem={({ item }) => {
          const unread = !item.readAt;
          const kind = KINDS[item.kind] ?? { icon: 'notifications-outline' as IconName, tone: 'ocean' as Tone };
          return (
            <Pressable
              onPress={() => open(item)}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: unread ? colors.white : 'transparent',
                  borderColor: unread ? colors.aqua : colors.line,
                },
                pressed && { opacity: 0.85 },
              ]}>
              <View style={[styles.icon, { backgroundColor: toneSoft(colors, kind.tone) }]}>
                <Ionicons name={kind.icon} size={18} color={toneColor(colors, kind.tone)} />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.title, { color: colors.ink }, unread && { fontFamily: fonts.bodyBold }]}
                  numberOfLines={2}>
                  {TITLES[item.title] ? t(TITLES[item.title]) : item.title}
                </Text>
                {item.body ? (
                  <Text style={[styles.body, { color: colors.inkSoft }]} numberOfLines={3}>
                    {item.kind === 'invite' && WANTS_TO_CHAT.test(item.body)
                      ? t('alerts.wantsToChat', { name: item.body.replace(WANTS_TO_CHAT, '') })
                      : item.body}
                  </Text>
                ) : null}
                <Text style={[styles.meta, { color: colors.inkSoft }]}>{fmt.dayTime(item.createdAt)}</Text>
              </View>
              {unread ? <View style={[styles.dot, { backgroundColor: colors.coral }]} /> : null}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { ...pageScrollStyle, paddingTop: spacing.md },
  card: {
    borderRadius: radii.md,
    borderWidth: 1,
    padding: 12,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bodyMedium, fontSize: 15 },
  body: { marginTop: 2, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  meta: { marginTop: 4, fontFamily: fonts.body, fontSize: 12 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
});
