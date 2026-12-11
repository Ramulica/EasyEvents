import {
  addDays,
  eachDayOfInterval,
  format,
  isSameDay,
  isWithinInterval,
  startOfDay,
} from 'date-fns';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { scrollContentStyle } from '@/components/ContentColumn';
import { Button, EmptyState, ModalSheet } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { fonts, radii, spacing } from '@/lib/theme';
import { useEventId } from '@/lib/useEventId';

export default function CalendarScreen() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const router = useRouter();
  const eventId = useEventId();
  const {
    currentEvent,
    activitiesForEvent,
    bookingsForActivity,
    participantsForEvent,
    currentParticipant,
    toggleBooking,
    canOrganizeCurrentEvent,
  } = useApp();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const rangeStartMs = currentEvent?.startsAt
    ? startOfDay(new Date(currentEvent.startsAt)).getTime()
    : startOfDay(new Date()).getTime();
  const rangeEndMs = currentEvent?.endsAt
    ? startOfDay(new Date(currentEvent.endsAt)).getTime()
    : startOfDay(new Date()).getTime();
  const rangeStart = useMemo(() => new Date(rangeStartMs), [rangeStartMs]);
  const rangeEnd = useMemo(() => new Date(rangeEndMs), [rangeEndMs]);
  const [selectedDay, setSelectedDay] = useState(() => {
    const today = startOfDay(new Date());
    const start = new Date(rangeStartMs);
    const end = new Date(rangeEndMs);
    if (isWithinInterval(today, { start, end })) return today;
    return start;
  });

  const days = useMemo(
    () => eachDayOfInterval({ start: rangeStart, end: rangeEnd }),
    [rangeStart, rangeEnd]
  );

  const activities = activitiesForEvent(eventId).filter((activity) =>
    isSameDay(new Date(activity.startsAt), selectedDay)
  );
  const participants = participantsForEvent(eventId);

  const canGoPrev = selectedDay > rangeStart;
  const canGoNext = selectedDay < rangeEnd;

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: colors.mist }]}
      contentContainerStyle={styles.scroll}>
      <View style={styles.titleRow}>
        <Text style={[styles.title, { color: colors.oceanDeep }]}>{t('calendar.title')}</Text>
        {canOrganizeCurrentEvent ? (
          <Pressable
            onPress={() =>
              router.push({ pathname: '/event/[eventId]/add-activity', params: { eventId } })
            }>
            <Text style={[styles.addLink, { color: colors.coral }]}>{t('calendar.addActivity')}</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.dayNav}>
        <Pressable
          disabled={!canGoPrev}
          onPress={() => setSelectedDay((d) => addDays(d, -1))}
          style={[
            styles.navBtn,
            {
              backgroundColor: canGoPrev ? colors.ocean : colors.white,
              borderColor: colors.ocean,
              opacity: canGoPrev ? 1 : 0.4,
            },
          ]}>
          <Ionicons name="chevron-back" size={22} color={canGoPrev ? '#fff' : colors.inkSoft} />
        </Pressable>

        <View style={styles.dayCenter}>
          <Text style={[styles.dayLabel, { color: colors.ink }]}>
            {format(selectedDay, 'EEEE')}
          </Text>
          <Text style={[styles.dayDate, { color: colors.aqua }]}>
            {format(selectedDay, 'MMM d, yyyy')}
          </Text>
        </View>

        <Pressable
          onPress={() => setPickerOpen(true)}
          style={[styles.navBtn, { borderColor: colors.line, backgroundColor: colors.white }]}>
          <Ionicons name="calendar" size={20} color={colors.ink} />
        </Pressable>

        <Pressable
          disabled={!canGoNext}
          onPress={() => setSelectedDay((d) => addDays(d, 1))}
          style={[
            styles.navBtn,
            {
              backgroundColor: canGoNext ? colors.ocean : colors.white,
              borderColor: colors.ocean,
              opacity: canGoNext ? 1 : 0.4,
            },
          ]}>
          <Ionicons name="chevron-forward" size={22} color={canGoNext ? '#fff' : colors.inkSoft} />
        </Pressable>
      </View>

      <Text style={[styles.sub, { color: colors.inkSoft }]}>
        {activities.length === 0
          ? t('calendar.noOnDay')
          : activities.length === 1
            ? t('calendar.oneToday')
            : t('calendar.manyToday', { count: activities.length })}
      </Text>

      {activities.length === 0 ? (
        <EmptyState title={t('calendar.nothingTitle')} body={t('calendar.nothingBody')} />
      ) : (
        activities.map((activity) => {
          const bookings = bookingsForActivity(activity.id);
          const mine = bookings.some((b) => b.participantId === currentParticipant?.id);
          const names = bookings
            .map((b) => participants.find((p) => p.id === b.participantId)?.displayName)
            .filter(Boolean);

          return (
            <View
              key={activity.id}
              style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
              <Text style={[styles.cardTitle, { color: colors.ink }]}>{activity.title}</Text>
              <Text style={[styles.meta, { color: colors.inkSoft }]}>
                {format(new Date(activity.startsAt), 'h:mm a')}
                {' – '}
                {format(new Date(activity.endsAt), 'h:mm a')}
              </Text>
              <Text style={[styles.meta, { color: colors.inkSoft }]}>{activity.location}</Text>
              {activity.description ? (
                <Text style={[styles.body, { color: colors.ink }]}>{activity.description}</Text>
              ) : null}
              <Text style={[styles.going, { color: colors.coral }]}>
                {bookings.length}
                {activity.capacity != null ? ` / ${activity.capacity}` : ''} {t('calendar.going')}
                {names.length ? `: ${names.join(', ')}` : ''}
              </Text>
              <Button
                label={mine ? t('calendar.cancelBook') : t('calendar.book')}
                variant={mine ? 'secondary' : 'primary'}
                loading={busyId === activity.id}
                onPress={async () => {
                  try {
                    setBusyId(activity.id);
                    await toggleBooking(activity.id);
                  } catch (e) {
                    Alert.alert(t('calendar.bookingAlert'), e instanceof Error ? e.message : 'Could not update booking');
                  } finally {
                    setBusyId(null);
                  }
                }}
              />
            </View>
          );
        })
      )}

      <ModalSheet visible={pickerOpen} title={t('calendar.pickDay')} onClose={() => setPickerOpen(false)}>
        <ScrollView style={{ maxHeight: 360 }}>
          {days.map((day) => {
            const active = isSameDay(day, selectedDay);
            return (
              <Pressable
                key={day.toISOString()}
                onPress={() => {
                  setSelectedDay(day);
                  setPickerOpen(false);
                }}
                style={[
                  styles.pickRow,
                  {
                    backgroundColor: active ? colors.ocean : colors.white,
                    borderColor: colors.line,
                  },
                ]}>
                <Text style={{ color: active ? '#fff' : colors.ink, fontFamily: fonts.bodyBold }}>
                  {format(day, 'EEE, MMM d')}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </ModalSheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { ...scrollContentStyle },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    fontFamily: fonts.displayMedium,
    fontSize: 30,
  },
  addLink: { fontFamily: fonts.bodyBold, fontSize: 15 },
  dayNav: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  navBtn: {
    width: 46,
    height: 46,
    borderRadius: radii.md,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCenter: { flex: 1, alignItems: 'center' },
  dayLabel: { fontFamily: fonts.bodyBold, fontSize: 16 },
  dayDate: { fontFamily: fonts.bodyMedium, marginTop: 2 },
  sub: {
    fontFamily: fonts.body,
    marginVertical: spacing.md,
  },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  cardTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: 18,
  },
  meta: {
    marginTop: 4,
    fontFamily: fonts.body,
  },
  body: {
    marginTop: spacing.sm,
    fontFamily: fonts.body,
    lineHeight: 20,
  },
  going: {
    marginTop: spacing.sm,
    fontFamily: fonts.bodyMedium,
  },
  pickRow: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
});
