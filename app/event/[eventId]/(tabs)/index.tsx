import { Ionicons } from '@expo/vector-icons';
import { differenceInCalendarDays } from 'date-fns';
import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ActivityCard } from '@/components/ActivityCard';
import { pageScrollStyle } from '@/components/ContentColumn';
import { Card, FadeIn, ListRow, SectionHeader } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { infoCategory, type IconName } from '@/lib/categories';
import { eventStatus } from '@/lib/eventStatus';
import { useSignedUrl } from '@/lib/files';
import { useFormat } from '@/lib/format';
import { loadSetupFlags, saveSetupFlags } from '@/lib/setupChecklist';
import { shareInvite } from '@/lib/shareInvite';
import { formatStay, mapsHref } from '@/lib/stay';
import { fonts, radii, spacing } from '@/lib/theme';
import { useEventId } from '@/lib/useEventId';
import { useNow } from '@/lib/useNow';

export default function EventHomeScreen() {
  const eventId = useEventId();
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const fmt = useFormat();
  const now = useNow();
  const {
    currentEvent,
    currentParticipant,
    activitiesForEvent,
    announcementsForEvent,
    infoCardsForEvent,
    participantsForEvent,
    canOrganizeCurrentEvent,
    data,
  } = useApp();

  const coverUrl = useSignedUrl(currentEvent?.coverPath || null);
  const [shared, setShared] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [hidePrompt, setHidePrompt] = useState(false);

  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    loadSetupFlags(eventId).then((flags) => {
      if (cancelled) return;
      setShared(flags.shared);
      setDismissed(flags.dismissed);
    });
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  if (!currentEvent) return null;

  const me = currentParticipant;
  const activities = activitiesForEvent(eventId).filter((a) => !a.cancelledAt);
  const happening = activities.filter(
    (a) => new Date(a.startsAt).getTime() <= now && new Date(a.endsAt).getTime() >= now
  );
  const upcoming = activities.filter((a) => new Date(a.startsAt).getTime() > now);
  const next = upcoming[0];
  const myActivityIds = new Set(
    me ? data.bookings.filter((b) => b.participantId === me.id).map((b) => b.activityId) : []
  );
  const myPlan = activities
    .filter((a) => myActivityIds.has(a.id) && new Date(a.endsAt).getTime() >= now)
    .slice(0, 4);
  // Anything already shown under "Now" or "Up next" is not repeated
  const shownAbove = new Set([...happening.slice(0, 3).map((a) => a.id), ...(next ? [next.id] : [])]);
  const planRest = myPlan.filter((a) => !shownAbove.has(a.id));

  const status = eventStatus(currentEvent, new Date(now));
  const startDiff = differenceInCalendarDays(new Date(currentEvent.startsAt), new Date(now));
  const totalDays = differenceInCalendarDays(new Date(currentEvent.endsAt), new Date(currentEvent.startsAt)) + 1;
  const countdown =
    status === 'finished'
      ? t('home.finished')
      : status === 'live'
        ? t('home.dayOf', { day: Math.min(totalDays, Math.max(1, 1 - startDiff)), total: totalDays })
        : startDiff <= 0
          ? t('home.startsToday')
          : startDiff === 1
            ? t('home.startsTomorrow')
            : t('home.startsIn', { count: startDiff });

  const people = participantsForEvent(eventId);
  const cards = infoCardsForEvent(eventId);
  const pinned = cards.filter((c) => c.pinned).slice(0, 3);
  const latest = announcementsForEvent(eventId)[0];
  const stay = me ? formatStay(me) : '';
  const mapLink = mapsHref(currentEvent.mapUrl, currentEvent.address);
  const place = [currentEvent.venueName, currentEvent.address].filter(Boolean).join(' · ');

  const profileIncomplete =
    Boolean(me?.privateVisible) && !me?.avatarUri && !me?.about && !me?.phone && !me?.emergencyPhone;
  // The team already has the setup list; the nudge is for guests
  const showPrompt = profileIncomplete && !hidePrompt && !canOrganizeCurrentEvent;

  const peopleDone = people.length > 1;
  const activityDone = activities.length > 0;
  const guideDone = cards.length > 0 || Boolean(place);
  const showSetup =
    canOrganizeCurrentEvent &&
    status !== 'finished' &&
    !dismissed &&
    !(peopleDone && activityDone && guideDone && shared);

  const updateFlags = async (patch: { shared?: boolean; dismissed?: boolean }) => {
    if (patch.shared) setShared(true);
    if (patch.dismissed) setDismissed(true);
    const flags = await loadSetupFlags(eventId);
    await saveSetupFlags(eventId, { ...flags, ...patch });
  };

  const openActivity = (id: string) => router.push(`/event/${eventId}/activity/${id}`);

  const tiles: { icon: IconName; label: string; onPress: () => void }[] = [
    { icon: 'calendar-outline', label: t('tabs.calendar'), onPress: () => router.push(`/event/${eventId}/calendar`) },
    { icon: 'compass-outline', label: t('info.guide'), onPress: () => router.push(`/event/${eventId}/info`) },
    { icon: 'people-outline', label: t('people.title'), onPress: () => router.push(`/event/${eventId}/roster`) },
    { icon: 'person-circle-outline', label: t('profile.mine'), onPress: () => router.push(`/event/${eventId}/profile`) },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.mist }} contentContainerStyle={styles.scroll}>
      <FadeIn>
        <View style={[styles.hero, { backgroundColor: colors.ocean }]}>
          {coverUrl ? <Image source={{ uri: coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
          <LinearGradient
            colors={coverUrl ? ['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.72)'] : colors.heroGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: coverUrl ? 0 : 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.heroBadge}>
            <View style={[styles.liveDot, { backgroundColor: status === 'live' ? '#9BE3B4' : '#FFFFFF' }]} />
            <Text style={styles.heroBadgeText}>{countdown}</Text>
          </View>
          <View>
            <Text style={styles.heroHello}>
              {t('eventHome.greeting', { name: me?.displayName?.split(' ')[0] ?? '' })}
            </Text>
            <Text style={styles.heroTitle} numberOfLines={2}>
              {currentEvent.name}
            </Text>
            <Text style={styles.heroMeta} numberOfLines={2}>
              {fmt.dateRange(currentEvent.startsAt, currentEvent.endsAt)}
              {currentEvent.venueName ? ` · ${currentEvent.venueName}` : ''}
            </Text>
          </View>
        </View>
      </FadeIn>

      <FadeIn delay={60}>
        <View style={styles.tiles}>
          {tiles.map((tile) => (
            <Pressable
              key={tile.label}
              onPress={tile.onPress}
              style={({ pressed }) => [
                styles.tile,
                { backgroundColor: colors.white, borderColor: colors.line, opacity: pressed ? 0.8 : 1 },
              ]}>
              <View style={[styles.tileIcon, { backgroundColor: colors.aquaSoft }]}>
                <Ionicons name={tile.icon} size={20} color={colors.ocean} />
              </View>
              <Text style={[styles.tileLabel, { color: colors.ink }]} numberOfLines={1}>
                {tile.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </FadeIn>

      {showPrompt ? (
        <FadeIn delay={100}>
          <ListRow
            icon="sparkles-outline"
            tone="coral"
            title={t('home.profilePromptTitle')}
            subtitle={t('home.profilePromptBody')}
            onPress={() => router.push(`/event/${eventId}/profile`)}
            right={
              <Pressable onPress={() => setHidePrompt(true)} hitSlop={10} accessibilityLabel={t('common.close')}>
                <Ionicons name="close" size={18} color={colors.inkSoft} />
              </Pressable>
            }
          />
        </FadeIn>
      ) : null}

      {showSetup ? (
        <FadeIn delay={100}>
          <Card style={{ marginTop: spacing.sm, marginBottom: 0 }}>
            <Text style={[styles.cardHeading, { color: colors.ink }]}>{t('eventHome.setupTitle')}</Text>
            <SetupRow done={peopleDone} label={t('eventHome.setupPeople')} onPress={() => router.push(`/event/${eventId}/roster`)} />
            <SetupRow
              done={activityDone}
              label={t('eventHome.setupActivity')}
              onPress={() => router.push(`/event/${eventId}/add-activity`)}
            />
            <SetupRow done={guideDone} label={t('home.setupGuide')} onPress={() => router.push(`/event/${eventId}/info`)} />
            <SetupRow
              done={shared}
              label={t('eventHome.setupShare')}
              onPress={async () => {
                await shareInvite(t('invite.message', { name: currentEvent.name, code: currentEvent.code }));
                await updateFlags({ shared: true });
              }}
            />
            <Pressable onPress={() => updateFlags({ dismissed: true })} hitSlop={8}>
              <Text style={[styles.link, { color: colors.inkSoft }]}>{t('eventHome.dismissSetup')}</Text>
            </Pressable>
          </Card>
        </FadeIn>
      ) : null}

      <FadeIn delay={140}>
        {happening.length > 0 ? (
          <>
            <SectionHeader title={t('home.now')} />
            {happening.slice(0, 3).map((activity) => (
              <ActivityCard key={activity.id} activity={activity} onPress={() => openActivity(activity.id)} />
            ))}
          </>
        ) : null}

        <SectionHeader
          title={status === 'finished' ? t('eventHome.lastActivity') : t('home.next')}
          action={t('eventHome.seeCalendar')}
          onAction={() => router.push(`/event/${eventId}/calendar`)}
        />
        {next ? (
          <ActivityCard activity={next} showDay bookable onPress={() => openActivity(next.id)} />
        ) : status === 'finished' && activities.length > 0 ? (
          <ActivityCard
            activity={activities[activities.length - 1]}
            showDay
            onPress={() => openActivity(activities[activities.length - 1].id)}
          />
        ) : (
          <Text style={[styles.empty, { color: colors.inkSoft }]}>
            {activities.length === 0 ? t('eventHome.noActivities') : t('home.nothingNext')}
          </Text>
        )}
      </FadeIn>

      {myPlan.length === 0 || planRest.length > 0 ? (
        <FadeIn delay={180}>
          <SectionHeader title={t('home.myPlan')} />
          {myPlan.length === 0 ? (
            <Text style={[styles.empty, { color: colors.inkSoft }]}>{t('eventHome.noBookings')}</Text>
          ) : (
            planRest.map((activity) => (
              <ActivityCard key={activity.id} activity={activity} showDay onPress={() => openActivity(activity.id)} />
            ))
          )}
        </FadeIn>
      ) : null}

      {stay || place || pinned.length > 0 ? (
        <FadeIn delay={220}>
          <SectionHeader
            title={t('home.goodToKnow')}
            action={t('common.seeAll')}
            onAction={() => router.push(`/event/${eventId}/info`)}
          />
          {stay ? (
            <ListRow
              icon="bed-outline"
              title={t('home.myStay')}
              subtitle={[stay, me?.stayNotes].filter(Boolean).join('\n')}
            />
          ) : null}
          {place ? (
            <ListRow
              icon="location-outline"
              tone="coral"
              title={currentEvent.venueName || t('info.address')}
              subtitle={currentEvent.venueName ? currentEvent.address : place}
              onPress={mapLink ? () => Linking.openURL(mapLink).catch(() => undefined) : undefined}
              right={mapLink ? <Ionicons name="navigate-outline" size={18} color={colors.coral} /> : undefined}
            />
          ) : null}
          {pinned.map((card) => {
            const category = infoCategory(card.category);
            return (
              <ListRow
                key={card.id}
                icon={category.icon}
                tone={category.tone}
                title={card.title}
                subtitle={card.body.split('\n')[0]}
                onPress={() => router.push(`/event/${eventId}/info`)}
              />
            );
          })}
        </FadeIn>
      ) : null}

      <FadeIn delay={260}>
        <SectionHeader
          title={t('home.latestUpdate')}
          action={latest ? t('common.seeAll') : undefined}
          onAction={() => router.push({ pathname: '/event/[eventId]/info', params: { eventId, tab: 'updates' } })}
        />
        {latest ? (
          <Card
            style={{ marginBottom: 0 }}
            onPress={() => router.push({ pathname: '/event/[eventId]/info', params: { eventId, tab: 'updates' } })}>
            <View style={styles.updateHead}>
              <Ionicons name={latest.pinned ? 'pin' : 'megaphone-outline'} size={16} color={colors.coral} />
              <Text style={[styles.updateTitle, { color: colors.ink }]} numberOfLines={1}>
                {latest.title}
              </Text>
              <Text style={[styles.updateTime, { color: colors.inkSoft }]}>{fmt.recent(latest.createdAt)}</Text>
            </View>
            <Text style={[styles.updateBody, { color: colors.inkSoft }]} numberOfLines={3}>
              {latest.body}
            </Text>
          </Card>
        ) : (
          <Text style={[styles.empty, { color: colors.inkSoft }]}>{t('eventHome.noNews')}</Text>
        )}
      </FadeIn>
    </ScrollView>
  );
}

function SetupRow({ done, label, onPress }: { done: boolean; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} style={styles.setupRow}>
      <Ionicons
        name={done ? 'checkmark-circle' : 'ellipse-outline'}
        size={22}
        color={done ? colors.success : colors.inkSoft}
      />
      <Text
        style={{
          color: done ? colors.inkSoft : colors.ink,
          fontFamily: done ? fonts.body : fonts.bodyMedium,
          flex: 1,
          textDecorationLine: done ? 'line-through' : 'none',
        }}>
        {label}
      </Text>
      {done ? null : <Ionicons name="chevron-forward" size={16} color={colors.inkSoft} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { ...pageScrollStyle, paddingTop: spacing.md },
  hero: {
    borderRadius: radii.lg,
    overflow: 'hidden',
    minHeight: 190,
    padding: spacing.lg,
    justifyContent: 'space-between',
    gap: spacing.lg,
  },
  heroBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.28)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  heroBadgeText: { color: '#fff', fontFamily: fonts.bodyBold, fontSize: 12 },
  heroHello: { color: 'rgba(255,255,255,0.85)', fontFamily: fonts.bodyMedium, fontSize: 14 },
  heroTitle: { color: '#fff', fontFamily: fonts.display, fontSize: 30, letterSpacing: -0.6, marginTop: 2 },
  heroMeta: { color: 'rgba(255,255,255,0.9)', fontFamily: fonts.bodyMedium, fontSize: 14, marginTop: 6 },
  tiles: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm },
  tile: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 6,
  },
  tileIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { fontFamily: fonts.bodyMedium, fontSize: 12 },
  cardHeading: { fontFamily: fonts.bodyBold, fontSize: 17, marginBottom: spacing.sm },
  empty: { fontFamily: fonts.body, lineHeight: 20 },
  link: { marginTop: spacing.sm, fontFamily: fonts.bodyMedium, fontSize: 13 },
  setupRow: { flexDirection: 'row', gap: spacing.sm, paddingVertical: 8, alignItems: 'center' },
  updateHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  updateTitle: { fontFamily: fonts.bodyBold, fontSize: 16, flex: 1 },
  updateTime: { fontFamily: fonts.body, fontSize: 12 },
  updateBody: { fontFamily: fonts.body, lineHeight: 20, marginTop: 6 },
});
