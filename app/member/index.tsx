import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { scrollContentStyle } from '@/components/ContentColumn';
import { Avatar, Badge, Button, EmptyState, ErrorText, FadeIn, SectionHeader } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { errorMessage, showMessage } from '@/lib/confirm';
import { eventStatus } from '@/lib/eventStatus';
import { useSignedUrl } from '@/lib/files';
import { useFormat } from '@/lib/format';
import { copyText } from '@/lib/shareInvite';
import { fonts, radii, spacing } from '@/lib/theme';
import type { EventRecord } from '@/lib/types';

function EventCard({
  event,
  people,
  opening,
  onOpen,
}: {
  event: EventRecord;
  people: number;
  opening: boolean;
  onOpen: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const fmt = useFormat();
  const [copied, setCopied] = useState(false);
  const coverUrl = useSignedUrl(event.coverPath || null);
  const status = eventStatus(event);

  return (
    <Pressable
      onPress={onOpen}
      disabled={opening}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.white, borderColor: colors.line, opacity: opening ? 0.6 : 1 },
        pressed && { opacity: 0.9 },
      ]}>
      {coverUrl ? <Image source={{ uri: coverUrl }} style={styles.cover} resizeMode="cover" /> : null}
      <View style={styles.cardBody}>
        <View style={styles.cardTop}>
          <Text style={[styles.cardTitle, { color: colors.oceanDeep }]} numberOfLines={2}>
            {event.name}
          </Text>
          <Badge
            label={
              status === 'live'
                ? t('member.statusLive')
                : status === 'finished'
                  ? t('member.statusFinished')
                  : t('member.statusUpcoming')
            }
            tone={status === 'live' ? 'coral' : status === 'finished' ? 'ocean' : 'aqua'}
          />
        </View>
        <Text style={[styles.cardMeta, { color: colors.inkSoft }]}>
          {fmt.dateRange(event.startsAt, event.endsAt)}
          {people
            ? ` · ${people === 1 ? t('member.peopleCountOne') : t('member.peopleCount', { count: people })}`
            : ''}
          {event.venueName ? ` · ${event.venueName}` : ''}
        </Text>
        {event.description ? (
          <Text style={[styles.cardText, { color: colors.inkSoft }]} numberOfLines={2}>
            {event.description}
          </Text>
        ) : null}
        <View style={styles.cardActions}>
          <Pressable
            onPress={async () => {
              await copyText(event.code);
              setCopied(true);
            }}
            hitSlop={8}
            style={styles.codeBtn}>
            <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={14} color={colors.aqua} />
            <Text style={[styles.code, { color: colors.aqua }]}>
              {copied ? t('invite.copied') : t('manageEvent.codePrefix', { code: event.code })}
            </Text>
          </Pressable>
          <View style={styles.openRow}>
            <Text style={[styles.open, { color: colors.coral }]}>
              {opening ? t('common.loading') : t('member.openEvent')}
            </Text>
            <Ionicons name="arrow-forward" size={16} color={colors.coral} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

export default function MemberHomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { t } = useI18n();
  const { session, currentAccount, eventsForHost, enterEventAsHost, loadDemo, eventPeopleCount, planUsage } = useApp();
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [showFinished, setShowFinished] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session || session.kind !== 'member' || !currentAccount) {
    return <Redirect href="/" />;
  }

  const events = eventsForHost(currentAccount.id);
  const liveEvent = events.find((event) => eventStatus(event) === 'live');
  const activeEvents = events.filter((event) => eventStatus(event) !== 'finished');
  const finishedEvents = events.filter((event) => eventStatus(event) === 'finished');

  const maxEvents = planUsage?.maxEvents ?? null;
  const eventsUsed = planUsage?.eventsUsed ?? events.length;
  const atLimit = maxEvents !== null && eventsUsed >= maxEvents;

  const openEvent = async (eventId: string) => {
    try {
      setError(null);
      setOpeningId(eventId);
      await enterEventAsHost(eventId);
      router.replace({ pathname: '/event/[eventId]', params: { eventId } });
    } catch (e) {
      setError(errorMessage(e, t('guest.joinError')));
    } finally {
      setOpeningId(null);
    }
  };

  const createDemo = async () => {
    try {
      setLoadingDemo(true);
      setError(null);
      const demo = await loadDemo();
      showMessage(
        t('member.demoReady'),
        t('member.demoShare', { code: demo.code, password: demo.eventPassword || t('member.demoPasswordNone') })
      );
    } catch (e) {
      setError(errorMessage(e, t('common.error')));
    } finally {
      setLoadingDemo(false);
    }
  };

  const card = (event: EventRecord) => (
    <EventCard
      key={event.id}
      event={event}
      people={eventPeopleCount(event.id)}
      opening={openingId === event.id}
      onOpen={() => openEvent(event.id)}
    />
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.mist }}
      contentContainerStyle={[styles.scroll, { paddingTop: insets.top + spacing.lg }]}>
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.hello, { color: colors.inkSoft }]}>{t('member.hi', { name: currentAccount.name })}</Text>
          <Text style={[styles.title, { color: colors.oceanDeep }]}>{t('member.yourEvents')}</Text>
        </View>
        <Pressable
          onPress={() => router.push('/member/settings')}
          style={styles.accountBtn}
          accessibilityRole="button"
          accessibilityLabel={t('member.account')}>
          <Avatar name={currentAccount.name} uri={currentAccount.avatarUri} size={48} />
          <Text style={[styles.accountLabel, { color: colors.inkSoft }]}>{t('member.account')}</Text>
        </Pressable>
      </View>

      {liveEvent ? (
        <FadeIn>
          <Pressable
            onPress={() => openEvent(liveEvent.id)}
            style={[styles.live, { backgroundColor: colors.ocean }]}
            accessibilityRole="button">
            <View style={styles.liveDot} />
            <Text style={styles.liveText} numberOfLines={1}>
              {t('member.continueEvent', { name: liveEvent.name })}
            </Text>
            <Ionicons name="arrow-forward" size={18} color="#fff" />
          </Pressable>
        </FadeIn>
      ) : null}

      <Button
        label={t('member.createEvent')}
        icon="add"
        disabled={atLimit}
        onPress={() => router.push('/member/create-event')}
      />
      {maxEvents !== null ? (
        <Text style={[styles.plan, { color: atLimit ? colors.danger : colors.inkSoft }]}>
          {atLimit
            ? t('member.planLimitReached', { max: maxEvents })
            : t('member.planEvents', { used: eventsUsed, max: maxEvents })}
        </Text>
      ) : null}
      <ErrorText>{error}</ErrorText>

      {events.length === 0 ? (
        <EmptyState icon="calendar-outline" title={t('member.noEventsTitle')} body={t('member.noEventsBody')}>
          <Button
            small
            variant="secondary"
            icon="sparkles-outline"
            label={loadingDemo ? t('member.creatingDemo') : t('member.trySample')}
            loading={loadingDemo}
            onPress={createDemo}
            style={{ marginTop: spacing.md }}
          />
          <Text style={[styles.sampleHint, { color: colors.inkSoft }]}>{t('member.sampleHint')}</Text>
        </EmptyState>
      ) : (
        <>
          {activeEvents.length > 0 ? <SectionHeader title={t('member.current')} /> : null}
          {activeEvents.map(card)}
          {finishedEvents.length > 0 ? (
            <SectionHeader
              title={t('member.finished')}
              action={
                activeEvents.length === 0
                  ? undefined
                  : showFinished
                    ? t('member.hideFinished')
                    : t('member.showFinished')
              }
              onAction={() => setShowFinished((v) => !v)}
            />
          ) : null}
          {showFinished || activeEvents.length === 0 ? finishedEvents.map(card) : null}
          {atLimit ? null : (
            <Pressable onPress={createDemo} disabled={loadingDemo} style={{ padding: spacing.md }}>
              <Text style={[styles.sampleLink, { color: colors.inkSoft }]}>
                {loadingDemo ? t('member.creatingDemo') : t('member.trySample')}
              </Text>
            </Pressable>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { ...scrollContentStyle, flexGrow: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  hello: { fontFamily: fonts.bodyMedium, marginBottom: 2 },
  title: { fontFamily: fonts.displayMedium, fontSize: 30 },
  accountBtn: { alignItems: 'center', gap: 4 },
  accountLabel: { fontFamily: fonts.bodyMedium, fontSize: 12 },
  live: {
    borderRadius: radii.md,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#FF8A73' },
  liveText: { flex: 1, color: '#fff', fontFamily: fonts.bodyBold, fontSize: 16 },
  plan: { fontFamily: fonts.bodyMedium, fontSize: 13, textAlign: 'center', marginTop: 2 },
  card: { borderRadius: radii.lg, borderWidth: 1, marginBottom: spacing.md, overflow: 'hidden' },
  cover: { width: '100%', height: 110 },
  cardBody: { padding: spacing.md },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm, alignItems: 'flex-start' },
  cardTitle: { fontFamily: fonts.displayMedium, fontSize: 22, flex: 1 },
  cardMeta: { marginTop: 4, fontFamily: fonts.bodyMedium },
  cardText: { marginTop: spacing.sm, fontFamily: fonts.body, lineHeight: 20 },
  cardActions: {
    marginTop: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  codeBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  code: { fontFamily: fonts.bodyBold },
  openRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  open: { fontFamily: fonts.bodyBold },
  sampleHint: { fontFamily: fonts.body, textAlign: 'center', marginTop: spacing.sm },
  sampleLink: { fontFamily: fonts.bodyMedium, textAlign: 'center' },
});
