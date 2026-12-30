import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { pageScrollStyle } from '@/components/ContentColumn';
import {
  EmptyState,
  ErrorText,
  FadeIn,
  ListRow,
  Notice,
  SectionHeader,
  StatTile,
} from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { confirmAction, errorMessage } from '@/lib/confirm';
import { useFormat } from '@/lib/format';
import type { TranslationKey } from '@/lib/i18n';
import { exportGuestList, exportRoomingList, exportSignUps } from '@/lib/reports';
import { shareInvite } from '@/lib/shareInvite';
import { formatStay } from '@/lib/stay';
import { fonts, spacing } from '@/lib/theme';
import type { ChatMode } from '@/lib/types';
import { useEventId } from '@/lib/useEventId';

const CHAT_MODE_LABEL: Record<ChatMode, TranslationKey> = {
  open: 'createEvent.allowed',
  private: 'createEvent.private',
  off: 'createEvent.off',
};

type Report = 'guests' | 'rooms' | 'signups';

/** The organiser's desk: a few numbers, then one row per job. Details live on their own pages. */
export default function ManageScreen() {
  const eventId = useEventId();
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const fmt = useFormat();
  const {
    canManageCurrentEvent,
    canOrganizeCurrentEvent,
    isOwnerOfCurrentEvent,
    currentEvent,
    participantsForEvent,
    activitiesForEvent,
    infoCardsForEvent,
    data,
    planUsage,
    leaveEvent,
    deleteEvent,
    session,
  } = useApp();

  const [busy, setBusy] = useState<Report | 'delete' | 'leave' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const people = useMemo(() => participantsForEvent(eventId), [participantsForEvent, eventId]);
  const activities = useMemo(() => activitiesForEvent(eventId), [activitiesForEvent, eventId]);
  const guideCount = infoCardsForEvent(eventId).length;

  const stats = useMemo(
    () => ({
      people: people.length,
      joined: people.filter((p) => p.joined).length,
      checkedIn: people.filter((p) => p.checkedInAt).length,
      noRoom: people.filter((p) => p.role === 'member' && !formatStay(p)).length,
    }),
    [people]
  );

  if (!currentEvent) return null;

  if (!canOrganizeCurrentEvent) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.mist }]}>
        <EmptyState icon="lock-closed-outline" title={t('host.title')} body={t('host.noAccess')} />
      </View>
    );
  }

  const go = (path: string) => router.push(`/event/${eventId}/${path}` as never);

  const run = async (report: Report) => {
    try {
      setBusy(report);
      setError(null);
      setNotice(null);
      if (report === 'guests') await exportGuestList(currentEvent, people, t);
      if (report === 'rooms') await exportRoomingList(currentEvent, people, t);
      if (report === 'signups') {
        const ids = new Set(activities.map((a) => a.id));
        await exportSignUps(
          currentEvent,
          activities,
          data.bookings.filter((b) => ids.has(b.activityId)),
          people,
          t
        );
      }
      setNotice(t('manage.exported'));
    } catch (e) {
      setError(errorMessage(e, t('common.error')));
    } finally {
      setBusy(null);
    }
  };

  const isHostAccount = session?.kind === 'guest' && Boolean(session.hostAccountId);
  const peopleLimit = planUsage?.maxPeoplePerEvent ?? null;
  const peopleHints = [
    stats.noRoom > 0 ? t('manage.noRoomCount', { count: stats.noRoom }) : '',
    stats.people - stats.joined > 0 ? t('manage.notJoinedCount', { count: stats.people - stats.joined }) : '',
  ].filter(Boolean);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.mist }} contentContainerStyle={styles.scroll}>
      <Text style={[styles.title, { color: colors.oceanDeep }]}>{t('host.title')}</Text>
      <Text style={[styles.sub, { color: colors.inkSoft }]}>
        {currentEvent.name} · {fmt.dateRange(currentEvent.startsAt, currentEvent.endsAt)}
      </Text>

      <FadeIn>
        <View style={styles.stats}>
          <StatTile value={stats.people} label={t('manage.statPeople')} icon="people-outline" onPress={() => go('roster')} />
          <StatTile
            value={stats.joined}
            label={t('manage.statJoined')}
            icon="phone-portrait-outline"
            tone="aqua"
            onPress={() => go('roster')}
          />
          <StatTile
            value={stats.checkedIn}
            label={t('manage.statCheckedIn')}
            icon="checkmark-circle-outline"
            tone="success"
            onPress={() => go('roster')}
          />
          <StatTile
            value={activities.length}
            label={t('manage.statActivities')}
            icon="calendar-outline"
            tone="coral"
            onPress={() => go('calendar')}
          />
        </View>
      </FadeIn>

      <ErrorText>{error}</ErrorText>
      <Notice>{notice}</Notice>

      <SectionHeader title={t('manage.sectionPeople')} />
      <ListRow
        icon="people-outline"
        title={t('manage.people')}
        subtitle={peopleHints.join(' · ') || t('manage.peopleSub')}
        onPress={() => go('roster')}
      />
      {peopleLimit !== null && isOwnerOfCurrentEvent ? (
        <Text style={[styles.plan, { color: stats.people >= peopleLimit ? colors.danger : colors.inkSoft }]}>
          {t('manage.planPeople', { used: stats.people, max: peopleLimit })}
        </Text>
      ) : null}

      <SectionHeader title={t('manage.sectionAdd')} />
      <ListRow
        icon="calendar-outline"
        tone="coral"
        title={t('host.addActivity')}
        subtitle={t('host.addActivitySub')}
        onPress={() => router.push({ pathname: '/event/[eventId]/add-activity', params: { eventId } })}
      />
      <ListRow
        icon="megaphone-outline"
        tone="coral"
        title={t('news.post')}
        subtitle={t('manage.postUpdateSub')}
        onPress={() => router.push({ pathname: '/event/[eventId]/add-news', params: { eventId } })}
      />
      <ListRow
        icon="book-outline"
        tone="coral"
        title={t('info.addCard')}
        subtitle={guideCount > 0 ? t('manage.guideCount', { count: guideCount }) : t('manage.guideSub')}
        onPress={() => router.push({ pathname: '/event/[eventId]/info-card', params: { eventId } })}
      />

      <SectionHeader title={t('manage.sectionEvent')} />
      {canManageCurrentEvent ? (
        <>
          <ListRow
            icon="create-outline"
            tone="aqua"
            title={t('manage.details')}
            subtitle={t('manage.detailsSub')}
            onPress={() => go('manage-details')}
          />
          <ListRow
            icon="key-outline"
            tone="aqua"
            title={t('manage.access')}
            subtitle={[
              t('manageEvent.codePrefix', { code: currentEvent.code }),
              currentEvent.passwordHash ? t('manage.passwordOn') : t('manage.passwordOff'),
              `${t('createEvent.chat')}: ${t(CHAT_MODE_LABEL[currentEvent.chatMode])}`,
            ].join(' · ')}
            onPress={() => go('manage-access')}
          />
        </>
      ) : (
        <ListRow
          icon="share-social-outline"
          tone="aqua"
          title={t('invite.share')}
          subtitle={t('manageEvent.codePrefix', { code: currentEvent.code })}
          onPress={async () => {
            const result = await shareInvite(t('invite.message', { name: currentEvent.name, code: currentEvent.code }));
            setNotice(result === 'copied' ? t('invite.copiedMessage') : t('invite.shared'));
          }}
        />
      )}

      <SectionHeader title={t('manage.sectionReports')} />
      <ListRow
        icon="download-outline"
        tone="success"
        title={t('manage.exportGuests')}
        subtitle={t('manage.exportGuestsSub')}
        loading={busy === 'guests'}
        onPress={() => run('guests')}
      />
      <ListRow
        icon="bed-outline"
        tone="success"
        title={t('manage.exportRooms')}
        subtitle={t('manage.exportRoomsSub')}
        loading={busy === 'rooms'}
        onPress={() => run('rooms')}
      />
      <ListRow
        icon="list-outline"
        tone="success"
        title={t('manage.exportSignUps')}
        subtitle={t('manage.exportSignUpsSub')}
        loading={busy === 'signups'}
        onPress={() => run('signups')}
      />

      <SectionHeader title={t('manage.sectionMore')} />
      <ListRow
        icon={isHostAccount ? 'albums-outline' : 'log-out-outline'}
        title={isHostAccount ? t('host.backToEvents') : t('host.danger')}
        loading={busy === 'leave'}
        onPress={async () => {
          try {
            setBusy('leave');
            const where = await leaveEvent();
            router.replace(where === 'member' ? '/member' : '/');
          } catch (e) {
            setError(errorMessage(e, t('common.error')));
            setBusy(null);
          }
        }}
      />
      {isOwnerOfCurrentEvent ? (
        <ListRow
          icon="trash-outline"
          danger
          title={t('manage.deleteEvent')}
          subtitle={t('manage.deleteEventSub')}
          loading={busy === 'delete'}
          onPress={async () => {
            const ok = await confirmAction({
              title: t('manage.deleteConfirm', { name: currentEvent.name }),
              message: t('manage.deleteConfirmBody'),
              confirmLabel: t('manage.deleteEvent'),
              cancelLabel: t('common.cancel'),
              destructive: true,
            });
            if (!ok) return;
            try {
              setBusy('delete');
              await deleteEvent(currentEvent.id);
              router.replace('/member');
            } catch (e) {
              setError(errorMessage(e, t('common.error')));
              setBusy(null);
            }
          }}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  scroll: { ...pageScrollStyle },
  title: { fontFamily: fonts.displayMedium, fontSize: 28 },
  sub: { fontFamily: fonts.body, marginTop: 4, marginBottom: spacing.md },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm },
  plan: { fontFamily: fonts.bodyMedium, fontSize: 13, marginTop: -2, marginBottom: spacing.sm, marginLeft: 4 },
});
