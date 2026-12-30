import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge, Button } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { activityCategory, toneColor, toneSoft } from '@/lib/categories';
import { confirmAction, errorMessage, showMessage } from '@/lib/confirm';
import { useFormat } from '@/lib/format';
import { fonts, radii, spacing } from '@/lib/theme';
import type { Activity } from '@/lib/types';
import { useNow } from '@/lib/useNow';

/** Who is going, whether it is full, and where the current person stands. */
export function useActivityState(activity: Activity | null | undefined) {
  const { bookingsForActivity, currentParticipant } = useApp();
  const now = useNow();
  const bookings = activity ? bookingsForActivity(activity.id) : [];
  const confirmed = bookings.filter((b) => b.status === 'confirmed');
  const waitlist = bookings.filter((b) => b.status === 'waitlist');
  const mine = bookings.find((b) => b.participantId === currentParticipant?.id) ?? null;
  const capacity = activity?.capacity ?? null;
  const spotsLeft = capacity != null ? Math.max(0, capacity - confirmed.length) : null;
  return {
    confirmed,
    waitlist,
    mine,
    spotsLeft,
    full: spotsLeft === 0,
    waitlistPosition: mine?.status === 'waitlist' ? waitlist.findIndex((b) => b.id === mine.id) + 1 : 0,
    cancelled: Boolean(activity?.cancelledAt),
    ended: activity ? new Date(activity.endsAt).getTime() < now : false,
  };
}

/** One-tap booking: book, join the waitlist, or give the spot back. */
export function BookButton({ activity, small }: { activity: Activity; small?: boolean }) {
  const { t } = useI18n();
  const { toggleBooking } = useApp();
  const state = useActivityState(activity);
  const [busy, setBusy] = useState(false);

  if (state.cancelled || state.ended || !activity.requiresBooking) return null;

  const label = state.mine
    ? state.mine.status === 'waitlist'
      ? t('activity.leaveWaitlist')
      : small
        ? t('activity.booked')
        : t('activity.cancelBooking')
    : state.full
      ? t('activity.joinWaitlist')
      : t('activity.book');

  return (
    <Button
      small={small}
      label={label}
      icon={state.mine?.status === 'confirmed' && small ? 'checkmark' : undefined}
      variant={state.mine ? 'secondary' : 'primary'}
      loading={busy}
      onPress={async () => {
        try {
          if (state.mine?.status === 'confirmed' && state.full) {
            const ok = await confirmAction({
              title: t('activity.confirmCancelTitle'),
              message: t('activity.confirmCancelBody'),
              confirmLabel: t('activity.cancelBooking'),
              cancelLabel: t('common.cancel'),
              destructive: true,
            });
            if (!ok) return;
          }
          setBusy(true);
          const result = await toggleBooking(activity.id);
          if (result === 'waitlist') showMessage(t('activity.waitlistJoined'), t('activity.waitlistJoinedBody'));
        } catch (e) {
          showMessage(t('calendar.bookingAlert'), errorMessage(e, t('common.error')));
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

export function ActivityCard({
  activity,
  onPress,
  showDay,
  bookable,
}: {
  activity: Activity;
  onPress: () => void;
  /** Show the day next to the time (lists that span several days). */
  showDay?: boolean;
  /** Show the one-tap booking button. */
  bookable?: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const fmt = useFormat();
  const state = useActivityState(activity);
  const category = activityCategory(activity.category);
  const accent = toneColor(colors, category.tone);
  const muted = state.cancelled || state.ended;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.white, borderColor: colors.line, opacity: muted ? 0.62 : 1 },
        pressed && { opacity: 0.85 },
      ]}>
      <View style={[styles.bar, { backgroundColor: accent }]} />
      <View style={styles.time}>
        {showDay ? (
          <Text style={[styles.day, { color: colors.inkSoft }]}>{fmt.day(activity.startsAt)}</Text>
        ) : null}
        <Text style={[styles.start, { color: colors.ink }]}>{fmt.time(activity.startsAt)}</Text>
        <Text style={[styles.end, { color: colors.inkSoft }]}>{fmt.time(activity.endsAt)}</Text>
      </View>
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <View style={[styles.icon, { backgroundColor: toneSoft(colors, category.tone) }]}>
            <Ionicons name={category.icon} size={15} color={accent} />
          </View>
          <Text
            style={[
              styles.title,
              { color: colors.ink, textDecorationLine: state.cancelled ? 'line-through' : 'none' },
            ]}
            numberOfLines={2}>
            {activity.title}
          </Text>
        </View>
        {activity.location ? (
          <Text style={[styles.meta, { color: colors.inkSoft }]} numberOfLines={1}>
            <Ionicons name="location-outline" size={12} color={colors.inkSoft} /> {activity.location}
          </Text>
        ) : null}
        <View style={styles.badges}>
          {state.cancelled ? (
            <Badge label={t('activity.cancelled')} tone="danger" icon="close-circle-outline" />
          ) : state.mine?.status === 'confirmed' ? (
            <Badge label={t('activity.booked')} tone="success" icon="checkmark-circle-outline" />
          ) : state.mine?.status === 'waitlist' ? (
            <Badge label={t('activity.waitlistPosition', { n: state.waitlistPosition })} tone="warning" icon="hourglass-outline" />
          ) : !activity.requiresBooking ? (
            <Badge label={t('activity.openToAll')} tone="aqua" />
          ) : state.full ? (
            <Badge label={t('activity.full')} tone="coral" />
          ) : null}
          {activity.requiresBooking && !state.cancelled ? (
            <Text style={[styles.count, { color: colors.inkSoft }]}>
              {activity.capacity != null
                ? `${state.confirmed.length}/${activity.capacity}`
                : t('activity.going', { count: state.confirmed.length })}
              {state.waitlist.length > 0 ? ` · +${state.waitlist.length}` : ''}
            </Text>
          ) : null}
        </View>
      </View>
      {bookable ? (
        <View style={styles.action}>
          <BookButton activity={activity} small />
        </View>
      ) : (
        <Ionicons name="chevron-forward" size={16} color={colors.inkSoft} style={{ alignSelf: 'center' }} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radii.md,
    flexDirection: 'row',
    overflow: 'hidden',
    marginBottom: spacing.sm,
    paddingRight: spacing.md,
    gap: spacing.md,
  },
  bar: { width: 5 },
  time: { paddingVertical: spacing.md, minWidth: 46, alignItems: 'flex-start' },
  day: { fontFamily: fonts.bodyMedium, fontSize: 11, marginBottom: 2 },
  start: { fontFamily: fonts.bodyBold, fontSize: 15 },
  end: { fontFamily: fonts.body, fontSize: 12, marginTop: 2 },
  body: { flex: 1, paddingVertical: spacing.md, gap: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  icon: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bodyBold, fontSize: 16, flex: 1 },
  meta: { fontFamily: fonts.body, fontSize: 13 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap', marginTop: 2 },
  count: { fontFamily: fonts.bodyMedium, fontSize: 12 },
  action: { alignSelf: 'center' },
});
