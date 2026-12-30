import { addDays, eachDayOfInterval, isSameDay, max as maxDate, min as minDate, startOfDay } from 'date-fns';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';

import { ActivityCard } from '@/components/ActivityCard';
import { pageScrollStyle } from '@/components/ContentColumn';
import { Chip, EmptyState, Fab, FadeIn, IconButton, Segmented } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { ACTIVITY_CATEGORIES } from '@/lib/categories';
import { toDateInputValue } from '@/lib/dates';
import { useFormat } from '@/lib/format';
import { fonts, radii, spacing } from '@/lib/theme';
import { useEventId } from '@/lib/useEventId';

const DAY_WIDTH = 58;

export default function CalendarScreen() {
  const { t } = useI18n();
  const { colors, mode } = useTheme();
  const fmt = useFormat();
  const router = useRouter();
  const eventId = useEventId();
  const { currentEvent, activitiesForEvent, currentParticipant, canOrganizeCurrentEvent, data } = useApp();

  const [show, setShow] = useState<'all' | 'mine'>('all');
  const [category, setCategory] = useState<string | null>(null);
  const strip = useRef<ScrollViewInstance>(null);

  const all = useMemo(() => activitiesForEvent(eventId), [activitiesForEvent, eventId]);
  const eventStartsAt = currentEvent?.startsAt;
  const eventEndsAt = currentEvent?.endsAt;
  const myActivityIds = useMemo(
    () =>
      new Set(
        currentParticipant
          ? data.bookings.filter((b) => b.participantId === currentParticipant.id).map((b) => b.activityId)
          : []
      ),
    [currentParticipant, data.bookings]
  );

  // The strip covers the event dates, stretched to include any activity outside them
  const days = useMemo(() => {
    const today = startOfDay(new Date());
    const bounds = [
      eventStartsAt ? startOfDay(new Date(eventStartsAt)) : today,
      eventEndsAt ? startOfDay(new Date(eventEndsAt)) : today,
      ...all.map((a) => startOfDay(new Date(a.startsAt))),
    ];
    const start = minDate(bounds);
    const end = maxDate(bounds);
    // Guard against a very long range making thousands of chips
    return eachDayOfInterval({ start, end: end > addDays(start, 120) ? addDays(start, 120) : end });
  }, [all, eventEndsAt, eventStartsAt]);

  const [selectedKey, setSelectedKey] = useState(() => toDateInputValue(new Date()));
  const selectedDay = days.find((day) => toDateInputValue(day) === selectedKey) ?? days[0];
  const selectedIndex = days.indexOf(selectedDay);
  const todayIndex = days.findIndex((day) => isSameDay(day, new Date()));

  useEffect(() => {
    strip.current?.scrollTo({ x: Math.max(0, selectedIndex * (DAY_WIDTH + spacing.sm) - 120), animated: true });
  }, [selectedIndex]);

  const usedCategories = ACTIVITY_CATEGORIES.filter((c) => all.some((a) => a.category === c.id));
  const visible = all.filter(
    (a) =>
      isSameDay(new Date(a.startsAt), selectedDay) &&
      (show === 'all' || myActivityIds.has(a.id)) &&
      (!category || a.category === category)
  );

  const select = (day: Date) => setSelectedKey(toDateInputValue(day));
  const activeText = mode === 'dark' ? colors.mist : '#FFFFFF';

  return (
    <View style={{ flex: 1, backgroundColor: colors.mist }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll}>
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.oceanDeep }]}>{fmt.weekdayLong(selectedDay)}</Text>
            <Text style={[styles.sub, { color: colors.inkSoft }]}>{fmt.dateLong(selectedDay)}</Text>
          </View>
          {todayIndex >= 0 && todayIndex !== selectedIndex ? (
            <Chip label={t('common.today')} icon="today-outline" onPress={() => select(days[todayIndex])} />
          ) : null}
          <IconButton
            icon="chevron-back"
            label={t('calendar.prevDay')}
            disabled={selectedIndex <= 0}
            onPress={() => select(days[selectedIndex - 1])}
          />
          <IconButton
            icon="chevron-forward"
            label={t('calendar.nextDay')}
            disabled={selectedIndex >= days.length - 1}
            onPress={() => select(days[selectedIndex + 1])}
          />
        </View>

        <ScrollView
          ref={strip}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.stripScroll}
          contentContainerStyle={styles.strip}>
          {days.map((day) => {
            const active = day === selectedDay;
            const onDay = all.filter((a) => isSameDay(new Date(a.startsAt), day));
            const mine = onDay.some((a) => myActivityIds.has(a.id));
            return (
              <Pressable
                key={day.toISOString()}
                onPress={() => select(day)}
                style={[
                  styles.day,
                  {
                    backgroundColor: active ? colors.ocean : colors.white,
                    borderColor: active ? colors.ocean : isSameDay(day, new Date()) ? colors.aqua : colors.line,
                  },
                ]}>
                <Text style={[styles.dayName, { color: active ? activeText : colors.inkSoft }]}>
                  {fmt.weekday(day)}
                </Text>
                <Text style={[styles.dayNumber, { color: active ? activeText : colors.ink }]}>
                  {fmt.dayNumber(day)}
                </Text>
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor:
                        onDay.length === 0 ? 'transparent' : mine ? colors.coral : active ? activeText : colors.aqua,
                    },
                  ]}
                />
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={{ marginTop: spacing.md }}>
          <Segmented
            value={show}
            onChange={setShow}
            options={[
              { value: 'all', label: t('calendar.everything') },
              { value: 'mine', label: t('calendar.mine'), badge: myActivityIds.size || undefined },
            ]}
          />
        </View>

        {usedCategories.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterScroll}
            contentContainerStyle={styles.filters}>
            <Chip label={t('calendar.allTypes')} active={!category} onPress={() => setCategory(null)} />
            {usedCategories.map((c) => (
              <Chip
                key={c.id}
                label={t(c.label)}
                icon={c.icon}
                active={category === c.id}
                onPress={() => setCategory(category === c.id ? null : c.id)}
              />
            ))}
          </ScrollView>
        ) : (
          <View style={{ height: spacing.md }} />
        )}

        {visible.length === 0 ? (
          <EmptyState
            icon={show === 'mine' ? 'bookmark-outline' : 'calendar-clear-outline'}
            title={show === 'mine' ? t('calendar.nothingMineTitle') : t('calendar.nothingTitle')}
            body={
              show === 'mine'
                ? t('calendar.nothingMineBody')
                : canOrganizeCurrentEvent
                  ? t('calendar.nothingHostBody')
                  : t('calendar.nothingBody')
            }
          />
        ) : (
          <FadeIn key={`${selectedKey}-${show}-${category ?? ''}`}>
            {visible.map((activity) => (
              <ActivityCard
                key={activity.id}
                activity={activity}
                bookable
                onPress={() => router.push(`/event/${eventId}/activity/${activity.id}`)}
              />
            ))}
          </FadeIn>
        )}
      </ScrollView>

      {canOrganizeCurrentEvent ? (
        <Fab
          label={t('calendar.addActivityCta')}
          onPress={() =>
            router.push({
              pathname: '/event/[eventId]/add-activity',
              params: { eventId, day: toDateInputValue(selectedDay) },
            })
          }
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { ...pageScrollStyle },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { fontFamily: fonts.displayMedium, fontSize: 28, textTransform: 'capitalize' },
  sub: { fontFamily: fonts.bodyMedium, marginTop: 2 },
  stripScroll: { flexGrow: 0, flexShrink: 0, marginTop: spacing.md, height: 74, maxHeight: 74 },
  strip: { gap: spacing.sm, alignItems: 'center', paddingRight: spacing.md },
  day: {
    width: DAY_WIDTH,
    height: 70,
    flexShrink: 0,
    borderRadius: radii.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  dayName: { fontFamily: fonts.bodyMedium, fontSize: 11, textTransform: 'capitalize' },
  dayNumber: { fontFamily: fonts.bodyBold, fontSize: 18 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 2 },
  filterScroll: { flexGrow: 0, flexShrink: 0, marginTop: spacing.md, marginBottom: spacing.sm },
  filters: { alignItems: 'center' },
});
