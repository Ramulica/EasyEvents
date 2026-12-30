import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BookButton, useActivityState } from '@/components/ActivityCard';
import { AttachmentList } from '@/components/Attachments';
import { pageScrollStyle } from '@/components/ContentColumn';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorText,
  FadeIn,
  Field,
  IconButton,
  ListRow,
  ModalSheet,
  ScreenHeader,
  SectionHeader,
} from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { activityCategory, toneColor, toneSoft, type IconName } from '@/lib/categories';
import { confirmAction, errorMessage } from '@/lib/confirm';
import { useFormat } from '@/lib/format';
import { paramId } from '@/lib/routeParams';
import { fonts, spacing } from '@/lib/theme';
import type { Booking, Participant } from '@/lib/types';
import { useEventId } from '@/lib/useEventId';

export default function ActivityScreen() {
  const eventId = useEventId();
  const raw = useLocalSearchParams<{ activityId: string }>();
  const activityId = paramId(raw.activityId);
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const fmt = useFormat();
  const {
    data,
    participantsForEvent,
    attachmentsFor,
    canOrganizeCurrentEvent,
    setActivityCancelled,
    deleteActivity,
    setBooking,
  } = useApp();

  const activity = data.activities.find((a) => a.id === activityId);
  const state = useActivityState(activity);
  const people = participantsForEvent(eventId);
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const calendar = `/event/${eventId}/calendar` as const;

  if (!activity) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.mist }}>
        <ScreenHeader title={t('activity.title')} fallback={calendar} />
        <EmptyState icon="calendar-clear-outline" title={t('activity.goneTitle')} body={t('activity.goneBody')} />
      </View>
    );
  }

  const category = activityCategory(activity.category);
  const accent = toneColor(colors, category.tone);
  const files = attachmentsFor('activity', activity.id);
  const bookedIds = new Set([...state.confirmed, ...state.waitlist].map((b) => b.participantId));
  const q = search.trim().toLowerCase();
  const candidates = people.filter(
    (p) => !bookedIds.has(p.id) && (!q || p.displayName.toLowerCase().includes(q))
  );

  const run = async (key: string, action: () => Promise<void>) => {
    try {
      setBusy(key);
      setError(null);
      await action();
    } catch (e) {
      setError(errorMessage(e, t('common.error')));
    } finally {
      setBusy(null);
    }
  };

  const facts: { icon: IconName; label: string; value: string }[] = [
    {
      icon: 'time-outline',
      label: t('activity.when'),
      value: `${fmt.day(activity.startsAt)} · ${fmt.timeRange(activity.startsAt, activity.endsAt)}`,
    },
    { icon: 'location-outline', label: t('addActivity.location'), value: activity.location },
    { icon: 'flag-outline', label: t('activity.meetingPoint'), value: activity.meetingPoint },
    { icon: 'person-outline', label: t('activity.leader'), value: activity.leader },
    { icon: 'briefcase-outline', label: t('activity.bring'), value: activity.bring },
  ].filter((fact) => fact.value) as { icon: IconName; label: string; value: string }[];

  const personRow = (booking: Booking, index: number, waiting: boolean) => {
    const person: Participant | undefined = byId.get(booking.participantId);
    return (
      <Pressable
        key={booking.id}
        onPress={() => router.push(`/event/${eventId}/person/${booking.participantId}`)}
        style={[styles.person, { borderBottomColor: colors.line }]}>
        {waiting ? <Text style={[styles.position, { color: colors.inkSoft }]}>{index + 1}</Text> : null}
        <Avatar name={person?.displayName ?? '?'} uri={person?.avatarUri} size={34} />
        <Text style={[styles.personName, { color: colors.ink }]} numberOfLines={1}>
          {person?.displayName ?? t('conversation.someone')}
        </Text>
        {canOrganizeCurrentEvent ? (
          <IconButton
            icon="close"
            size={30}
            label={t('common.remove')}
            disabled={busy === booking.id}
            onPress={() => run(booking.id, () => setBooking(activity.id, booking.participantId, false))}
          />
        ) : null}
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.mist }}>
      <ScreenHeader
        title={t(category.label)}
        fallback={calendar}
        right={
          canOrganizeCurrentEvent ? (
            <IconButton
              icon="create-outline"
              label={t('common.edit')}
              onPress={() =>
                router.push({
                  pathname: '/event/[eventId]/add-activity',
                  params: { eventId, activityId: activity.id },
                })
              }
            />
          ) : undefined
        }
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <FadeIn>
          <View style={styles.head}>
            <View style={[styles.icon, { backgroundColor: toneSoft(colors, category.tone) }]}>
              <Ionicons name={category.icon} size={24} color={accent} />
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={[styles.title, { color: colors.oceanDeep }]}>{activity.title}</Text>
              {state.cancelled ? (
                <Badge label={t('activity.cancelled')} tone="danger" icon="close-circle-outline" />
              ) : state.ended ? (
                <Badge label={t('activity.ended')} tone="ocean" />
              ) : state.mine?.status === 'confirmed' ? (
                <Badge label={t('activity.youAreGoing')} tone="success" icon="checkmark-circle-outline" />
              ) : state.mine?.status === 'waitlist' ? (
                <Badge
                  label={t('activity.waitlistPosition', { n: state.waitlistPosition })}
                  tone="warning"
                  icon="hourglass-outline"
                />
              ) : null}
            </View>
          </View>

          <Card style={{ marginTop: spacing.md }}>
            {facts.map((fact) => (
              <View key={fact.label} style={styles.fact}>
                <Ionicons name={fact.icon} size={18} color={colors.aqua} style={{ marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.factLabel, { color: colors.inkSoft }]}>{fact.label}</Text>
                  <Text style={[styles.factValue, { color: colors.ink }]}>{fact.value}</Text>
                </View>
              </View>
            ))}
            {activity.description ? (
              <Text style={[styles.description, { color: colors.ink }]}>{activity.description}</Text>
            ) : null}
            <AttachmentList attachments={files} />
          </Card>

          {activity.requiresBooking ? (
            <Card>
              <View style={styles.spots}>
                <Text style={[styles.spotsValue, { color: colors.ink }]}>
                  {activity.capacity != null
                    ? `${state.confirmed.length} / ${activity.capacity}`
                    : state.confirmed.length}
                </Text>
                <Text style={[styles.spotsLabel, { color: colors.inkSoft }]}>
                  {state.spotsLeft == null || state.cancelled || state.ended
                    ? t('activity.goingLabel')
                    : state.spotsLeft === 0
                      ? state.mine
                        ? t('activity.full')
                        : t('activity.fullHint')
                      : state.spotsLeft === 1
                        ? t('activity.spotLeft')
                        : t('activity.spotsLeft', { count: state.spotsLeft })}
                </Text>
              </View>
              <BookButton activity={activity} />
            </Card>
          ) : (
            <ListRow icon="happy-outline" tone="aqua" title={t('activity.openToAll')} subtitle={t('activity.openToAllBody')} />
          )}
          <ErrorText>{error}</ErrorText>
        </FadeIn>

        {activity.requiresBooking ? (
          <>
            <SectionHeader
              title={t('activity.whoIsGoing', { count: state.confirmed.length })}
              action={canOrganizeCurrentEvent && !state.cancelled ? t('activity.addSomeone') : undefined}
              onAction={() => setAdding(true)}
            />
            {state.confirmed.length === 0 ? (
              <Text style={[styles.muted, { color: colors.inkSoft }]}>{t('going.nobodyBooked')}</Text>
            ) : (
              <Card style={styles.listCard}>{state.confirmed.map((b, i) => personRow(b, i, false))}</Card>
            )}
            {state.waitlist.length > 0 ? (
              <>
                <SectionHeader title={t('activity.waitlistTitle', { count: state.waitlist.length })} />
                <Card style={styles.listCard}>{state.waitlist.map((b, i) => personRow(b, i, true))}</Card>
              </>
            ) : null}
          </>
        ) : null}

        {canOrganizeCurrentEvent ? (
          <>
            <SectionHeader title={t('tabs.manage')} />
            <ListRow
              icon="create-outline"
              title={t('activity.edit')}
              onPress={() =>
                router.push({
                  pathname: '/event/[eventId]/add-activity',
                  params: { eventId, activityId: activity.id },
                })
              }
            />
            <ListRow
              icon={state.cancelled ? 'refresh-outline' : 'close-circle-outline'}
              tone="warning"
              title={state.cancelled ? t('activity.restore') : t('activity.cancel')}
              subtitle={state.cancelled ? undefined : t('activity.cancelHint')}
              loading={busy === 'cancel'}
              onPress={() => run('cancel', () => setActivityCancelled(activity.id, !state.cancelled))}
            />
            <ListRow
              icon="trash-outline"
              danger
              title={t('activity.delete')}
              loading={busy === 'delete'}
              onPress={async () => {
                const ok = await confirmAction({
                  title: t('activity.deleteConfirm', { name: activity.title }),
                  message: t('activity.deleteConfirmBody'),
                  confirmLabel: t('common.delete'),
                  cancelLabel: t('common.cancel'),
                  destructive: true,
                });
                if (!ok) return;
                await run('delete', async () => {
                  await deleteActivity(activity.id);
                  router.replace(calendar);
                });
              }}
            />
          </>
        ) : null}
      </ScrollView>

      <ModalSheet
        visible={adding}
        title={t('activity.addSomeone')}
        onClose={() => {
          setAdding(false);
          setSearch('');
        }}>
        <Field value={search} onChangeText={setSearch} placeholder={t('host.search')} />
        <View style={{ height: spacing.sm }} />
        {candidates.length === 0 ? (
          <Text style={[styles.muted, { color: colors.inkSoft }]}>{t('manageEvent.noMatches')}</Text>
        ) : (
          candidates.slice(0, 40).map((person) => (
            <Pressable
              key={person.id}
              disabled={busy === person.id}
              onPress={() => run(person.id, () => setBooking(activity.id, person.id, true))}
              style={[styles.person, { borderBottomColor: colors.line }]}>
              <Avatar name={person.displayName} uri={person.avatarUri} size={34} />
              <Text style={[styles.personName, { color: colors.ink }]} numberOfLines={1}>
                {person.displayName}
              </Text>
              <Ionicons name="add-circle-outline" size={22} color={colors.coral} />
            </Pressable>
          ))
        )}
        <ErrorText>{error}</ErrorText>
        <Button label={t('common.done')} variant="secondary" onPress={() => setAdding(false)} />
      </ModalSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { ...pageScrollStyle },
  head: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  icon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.displayMedium, fontSize: 28, letterSpacing: -0.4 },
  fact: { flexDirection: 'row', gap: spacing.md, paddingVertical: 6 },
  factLabel: { fontFamily: fonts.bodyMedium, fontSize: 12 },
  factValue: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, marginTop: 1 },
  description: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, marginTop: spacing.sm },
  spots: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  spotsValue: { fontFamily: fonts.display, fontSize: 26 },
  spotsLabel: { fontFamily: fonts.bodyMedium, flex: 1 },
  muted: { fontFamily: fonts.body, lineHeight: 20 },
  listCard: { paddingVertical: 4, marginBottom: 0 },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  position: { fontFamily: fonts.bodyBold, width: 18, textAlign: 'center' },
  personName: { fontFamily: fonts.bodyMedium, fontSize: 15, flex: 1 },
});
