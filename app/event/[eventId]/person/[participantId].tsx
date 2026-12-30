import { Ionicons } from '@expo/vector-icons';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { pageScrollStyle } from '@/components/ContentColumn';
import { DateTimeField } from '@/components/DateField';
import { SelectField } from '@/components/SelectControls';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Field,
  Hint,
  IconButton,
  Label,
  ListRow,
  ModalSheet,
  Notice,
  ScreenHeader,
  SectionHeader,
  ToggleRow,
} from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import type { ParticipantPatch } from '@/lib/api';
import { activityCategory } from '@/lib/categories';
import { confirmAction, errorMessage } from '@/lib/confirm';
import { useFormat } from '@/lib/format';
import type { TranslationKey } from '@/lib/i18n';
import { openLink, telHref } from '@/lib/links';
import { assignableRoles } from '@/lib/roles';
import { paramId } from '@/lib/routeParams';
import { formatStay } from '@/lib/stay';
import { fonts, spacing } from '@/lib/theme';
import type { ParticipantRole } from '@/lib/types';
import { useEventId } from '@/lib/useEventId';

type Sheet = 'room' | 'details' | 'notes' | 'access' | null;

function Fact({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  const { colors } = useTheme();
  if (!value) return null;
  return (
    <View style={styles.fact}>
      <Ionicons name={icon} size={16} color={colors.inkSoft} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.factLabel, { color: colors.inkSoft }]}>{label}</Text>
        <Text style={[styles.factValue, { color: colors.ink }]} selectable>
          {value}
        </Text>
      </View>
    </View>
  );
}

export default function PersonScreen() {
  const eventId = useEventId();
  const raw = useLocalSearchParams<{ participantId: string }>();
  const participantId = paramId(raw.participantId);
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const fmt = useFormat();
  const {
    canManageCurrentEvent,
    canOrganizeCurrentEvent,
    isOwnerOfCurrentEvent,
    currentEvent,
    currentParticipant,
    participantsForEvent,
    activitiesForEvent,
    data,
    updateParticipantRole,
    updateParticipantProfile,
    setParticipantPassword,
    setCheckedIn,
    removeParticipant,
    getOrCreateDirectConversation,
    sendChatInvite,
  } = useApp();

  const person = participantsForEvent(eventId).find((p) => p.id === participantId);
  const me = currentParticipant;
  const staff = canOrganizeCurrentEvent;

  const [sheet, setSheet] = useState<Sheet>(null);
  const [form, setForm] = useState<ParticipantPatch>({});
  const [role, setRole] = useState<ParticipantRole>('member');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [chatBusy, setChatBusy] = useState(false);

  const bookings = useMemo(() => {
    if (!person || !staff) return [];
    const mine = new Map(data.bookings.filter((b) => b.participantId === person.id).map((b) => [b.activityId, b]));
    return activitiesForEvent(eventId)
      .filter((a) => mine.has(a.id))
      .map((activity) => ({ activity, booking: mine.get(activity.id)! }));
  }, [activitiesForEvent, data.bookings, eventId, person, staff]);

  const inviteState = useMemo(() => {
    if (!person || !me) return 'none' as const;
    const between = data.invites.filter(
      (i) =>
        i.eventId === eventId &&
        ((i.fromParticipantId === me.id && i.toParticipantId === person.id) ||
          (i.fromParticipantId === person.id && i.toParticipantId === me.id))
    );
    if (between.some((i) => i.status === 'accepted')) return 'connected' as const;
    if (between.some((i) => i.status === 'pending' && i.fromParticipantId === me.id)) return 'sent' as const;
    if (between.some((i) => i.status === 'pending')) return 'received' as const;
    return 'none' as const;
  }, [data.invites, eventId, me, person]);

  if (person && me && person.id === me.id && !staff) {
    return <Redirect href={`/event/${eventId}/profile`} />;
  }

  if (!person) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.mist }}>
        <ScreenHeader title={t('people.title')} fallback={`/event/${eventId}/roster`} />
        <EmptyState icon="person-outline" title={t('people.goneTitle')} body={t('people.goneBody')} />
      </View>
    );
  }

  const isMe = person.id === me?.id;
  const stay = formatStay(person);
  const chatMode = currentEvent?.chatMode ?? 'off';
  const canChat = !isMe && chatMode !== 'off';
  const canMessageNow = chatMode === 'open' || staff || inviteState === 'connected';
  const canEdit = canManageCurrentEvent;
  const canChangeAccess =
    canManageCurrentEvent && person.role !== 'admin' && !isMe && (person.role !== 'host' || isOwnerOfCurrentEvent);
  const roleOptions = assignableRoles(isOwnerOfCurrentEvent ? 'admin' : me?.role);
  const hasPassword = Boolean(person.passwordHash);

  const openSheet = (next: Exclude<Sheet, null>) => {
    setSheetError(null);
    setPassword('');
    setRole(person.role);
    if (next === 'room') {
      setForm({
        stayPlace: person.stayPlace,
        stayArea: person.stayArea,
        stayRoom: person.stayRoom,
        stayNotes: person.stayNotes,
      });
    } else if (next === 'details') {
      setForm({
        displayName: person.displayName,
        groupName: person.groupName,
        phone: person.phone,
        email: person.email,
        dietary: person.dietary,
        medicalNotes: person.medicalNotes,
        emergencyName: person.emergencyName,
        emergencyPhone: person.emergencyPhone,
        arrivalAt: person.arrivalAt,
        departureAt: person.departureAt,
      });
    } else if (next === 'notes') {
      setForm({ hostNotes: person.hostNotes });
    }
    setSheet(next);
  };

  const field = (key: keyof ParticipantPatch) => ({
    value: (form[key] as string | undefined) ?? '',
    onChangeText: (text: string) => setForm((prev) => ({ ...prev, [key]: text })),
  });

  const saveForm = async () => {
    try {
      setSaving(true);
      setSheetError(null);
      await updateParticipantProfile(person.id, form);
      setSheet(null);
    } catch (e) {
      setSheetError(errorMessage(e, t('common.error')));
    } finally {
      setSaving(false);
    }
  };

  const saveAccess = async () => {
    try {
      setSaving(true);
      setSheetError(null);
      const staffRole = role === 'host' || role === 'organizer';
      if (password && password.length < 4) throw new Error(t('people.passwordMin'));
      if (staffRole && !hasPassword && !password) throw new Error(t('people.staffNeedPassword'));
      // Password first: the database refuses to promote someone who has none
      if (password) await setParticipantPassword(person.id, password);
      if (role !== person.role) await updateParticipantRole(person.id, role);
      setSheet(null);
      setNotice(t('people.accessSaved'));
    } catch (e) {
      setSheetError(errorMessage(e, t('common.error')));
    } finally {
      setSaving(false);
    }
  };

  const message = async () => {
    try {
      setChatBusy(true);
      setError(null);
      const conversationId = await getOrCreateDirectConversation(person.id);
      router.push({ pathname: '/event/[eventId]/conversation/[conversationId]', params: { eventId, conversationId } });
    } catch (e) {
      setError(errorMessage(e, t('conversation.couldNotOpen')));
    } finally {
      setChatBusy(false);
    }
  };

  const invite = async () => {
    try {
      setChatBusy(true);
      setError(null);
      await sendChatInvite(person.id);
      setNotice(t('contacts.sent'));
    } catch (e) {
      setError(errorMessage(e, t('common.error')));
    } finally {
      setChatBusy(false);
    }
  };

  const status = !staff
    ? ''
    : person.joined === false
      ? t('people.notJoined')
      : person.lastSeenAt
        ? t('people.lastSeen', { when: fmt.dayTime(person.lastSeenAt) })
        : person.joined
          ? t('people.joined')
          : '';

  return (
    <View style={{ flex: 1, backgroundColor: colors.mist }}>
      <ScreenHeader title={person.displayName} fallback={`/event/${eventId}/roster`} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.hero}>
          <Avatar name={person.displayName} uri={person.avatarUri} size={84} />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.name, { color: colors.oceanDeep }]}>{person.displayName}</Text>
            <View style={styles.badges}>
              <Badge
                label={t(`roles.${person.role}` as TranslationKey)}
                tone={person.role === 'member' ? 'ocean' : person.role === 'organizer' ? 'aqua' : 'coral'}
              />
              {person.groupName ? <Badge label={person.groupName} tone="aqua" icon="pricetag-outline" /> : null}
              {staff && person.checkedInAt ? (
                <Badge label={t('people.checkedIn')} tone="success" icon="checkmark-circle" />
              ) : null}
            </View>
            {status ? <Text style={[styles.meta, { color: colors.inkSoft }]}>{status}</Text> : null}
          </View>
        </View>

        {person.about ? <Text style={[styles.about, { color: colors.ink }]}>{person.about}</Text> : null}

        {canChat ? (
          <View style={styles.actions}>
            {canMessageNow ? (
              <Button
                icon="chatbubble-outline"
                label={t('people.message')}
                loading={chatBusy}
                onPress={message}
                style={{ flex: 1 }}
              />
            ) : inviteState === 'sent' ? (
              <Button icon="time-outline" variant="secondary" label={t('contacts.waiting')} disabled onPress={() => undefined} style={{ flex: 1 }} />
            ) : inviteState === 'received' ? (
              <Button
                icon="mail-unread-outline"
                label={t('people.answerInvite')}
                onPress={() => router.push(`/event/${eventId}/contacts`)}
                style={{ flex: 1 }}
              />
            ) : (
              <Button
                icon="person-add-outline"
                variant="secondary"
                label={t('people.askToChat')}
                loading={chatBusy}
                onPress={invite}
                style={{ flex: 1 }}
              />
            )}
            {person.phone ? (
              <IconButton
                icon="call-outline"
                tone="ocean"
                label={t('info.call')}
                size={48}
                onPress={() => openLink(telHref(person.phone))}
              />
            ) : null}
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>
        <Notice>{notice}</Notice>

        {!staff ? (
          person.phone || person.email ? (
            <Card>
              <Fact icon="call-outline" label={t('profile.phone')} value={person.phone} />
              <Fact icon="mail-outline" label={t('auth.email')} value={person.email} />
            </Card>
          ) : null
        ) : (
          <>
            <ToggleRow
              title={t('people.checkIn')}
              subtitle={
                person.checkedInAt
                  ? t('people.checkedInAt', { when: fmt.dayTime(person.checkedInAt) })
                  : t('people.checkInHint')
              }
              value={Boolean(person.checkedInAt)}
              onChange={(next) =>
                setCheckedIn(person.id, next).catch((e) => setError(errorMessage(e, t('common.error'))))
              }
            />

            <SectionHeader
              title={t('people.room')}
              action={canEdit ? t('common.edit') : undefined}
              onAction={() => openSheet('room')}
            />
            <Card onPress={canEdit ? () => openSheet('room') : undefined}>
              {stay || person.stayNotes ? (
                <>
                  <Text style={[styles.cardValue, { color: colors.ink }]}>{stay || '—'}</Text>
                  {person.stayNotes ? (
                    <Text style={[styles.meta, { color: colors.inkSoft }]}>{person.stayNotes}</Text>
                  ) : null}
                </>
              ) : (
                <Text style={[styles.meta, { color: colors.inkSoft }]}>
                  {canEdit ? t('people.roomEmptyEdit') : t('people.roomEmpty')}
                </Text>
              )}
            </Card>

            <SectionHeader
              title={t('people.details')}
              action={canEdit ? t('common.edit') : undefined}
              onAction={() => openSheet('details')}
            />
            <Card>
              <Fact icon="call-outline" label={t('profile.phone')} value={person.phone} />
              <Fact icon="mail-outline" label={t('auth.email')} value={person.email} />
              <Fact
                icon="airplane-outline"
                label={t('profile.arrival')}
                value={person.arrivalAt ? fmt.dayTime(person.arrivalAt) : ''}
              />
              <Fact
                icon="exit-outline"
                label={t('profile.departure')}
                value={person.departureAt ? fmt.dayTime(person.departureAt) : ''}
              />
              <Fact icon="restaurant-outline" label={t('profile.dietary')} value={person.dietary} />
              <Fact icon="medkit-outline" label={t('profile.medical')} value={person.medicalNotes} />
              <Fact
                icon="alert-circle-outline"
                label={t('profile.emergencyContact')}
                value={[person.emergencyName, person.emergencyPhone].filter(Boolean).join(' · ')}
              />
              {!(
                person.phone ||
                person.email ||
                person.arrivalAt ||
                person.departureAt ||
                person.dietary ||
                person.medicalNotes ||
                person.emergencyName ||
                person.emergencyPhone
              ) ? (
                <Text style={[styles.meta, { color: colors.inkSoft }]}>{t('people.detailsEmpty')}</Text>
              ) : null}
              {person.emergencyPhone ? (
                <Button
                  small
                  variant="secondary"
                  icon="call-outline"
                  label={t('people.callEmergency')}
                  onPress={() => openLink(telHref(person.emergencyPhone))}
                  style={{ marginTop: spacing.sm }}
                />
              ) : null}
            </Card>

            <SectionHeader
              title={t('people.hostNotes')}
              action={canEdit ? t('common.edit') : undefined}
              onAction={() => openSheet('notes')}
            />
            <Card onPress={canEdit ? () => openSheet('notes') : undefined}>
              <Text style={[person.hostNotes ? styles.body : styles.meta, { color: person.hostNotes ? colors.ink : colors.inkSoft }]}>
                {person.hostNotes || t('people.hostNotesEmpty')}
              </Text>
            </Card>

            <SectionHeader title={t('people.bookings', { count: bookings.length })} />
            {bookings.length === 0 ? (
              <Text style={[styles.meta, { color: colors.inkSoft, marginBottom: spacing.md }]}>
                {t('host.noPersonBookings')}
              </Text>
            ) : (
              bookings.map(({ activity, booking }) => {
                const category = activityCategory(activity.category);
                return (
                  <ListRow
                    key={activity.id}
                    icon={category.icon}
                    tone={category.tone}
                    title={activity.title}
                    subtitle={`${fmt.dayTime(activity.startsAt)}${activity.location ? ` · ${activity.location}` : ''}`}
                    right={
                      booking.status === 'waitlist' ? <Badge label={t('report.waitlist')} tone="warning" /> : undefined
                    }
                    onPress={() =>
                      router.push({
                        pathname: '/event/[eventId]/activity/[activityId]',
                        params: { eventId, activityId: activity.id },
                      })
                    }
                  />
                );
              })
            )}

            {canChangeAccess ? (
              <>
                <SectionHeader title={t('people.access')} />
                <ListRow
                  icon="key-outline"
                  tone="coral"
                  title={t('people.roleAndPassword')}
                  subtitle={`${t(`roles.${person.role}` as TranslationKey)} · ${
                    hasPassword ? t('manageEvent.passwordOn') : t('people.noPassword')
                  }`}
                  onPress={() => openSheet('access')}
                />
                {currentEvent?.chatMode === 'private' ? (
                  <Text style={[styles.meta, { color: colors.inkSoft }]}>
                    {t('manageEvent.chatId')} {person.chatId}
                  </Text>
                ) : null}
                <View style={{ height: spacing.md }} />
                <ListRow
                  icon="person-remove-outline"
                  danger
                  title={t('people.remove')}
                  subtitle={t('people.removeHint')}
                  onPress={async () => {
                    const ok = await confirmAction({
                      title: t('host.confirmRemove', { name: person.displayName }),
                      message: t('host.confirmRemoveBody', { name: person.displayName }),
                      confirmLabel: t('common.remove'),
                      cancelLabel: t('common.cancel'),
                      destructive: true,
                    });
                    if (!ok) return;
                    try {
                      await removeParticipant(person.id);
                      router.replace(`/event/${eventId}/roster`);
                    } catch (e) {
                      setError(errorMessage(e, t('common.error')));
                    }
                  }}
                />
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      <ModalSheet visible={sheet === 'room'} title={t('people.room')} onClose={() => setSheet(null)}>
        <Label>{t('host.stayPlace')}</Label>
        <Field {...field('stayPlace')} placeholder={t('host.stayPlaceHint')} maxLength={120} />
        <Label>{t('host.stayArea')}</Label>
        <Field {...field('stayArea')} placeholder={t('host.stayAreaHint')} maxLength={120} />
        <Label>{t('host.stayRoom')}</Label>
        <Field {...field('stayRoom')} placeholder={t('host.stayRoomHint')} maxLength={60} />
        <Label>{t('host.stayNotes')}</Label>
        <Field {...field('stayNotes')} placeholder={t('host.stayNotesHint')} maxLength={500} multiline />
        <Hint>{t('people.roomVisibleHint')}</Hint>
        <ErrorText>{sheetError}</ErrorText>
        <Button label={t('common.save')} loading={saving} onPress={saveForm} />
      </ModalSheet>

      <ModalSheet visible={sheet === 'details'} title={t('people.details')} onClose={() => setSheet(null)}>
        <Label>{t('auth.name')}</Label>
        <Field {...field('displayName')} maxLength={80} />
        <Label>{t('people.group')}</Label>
        <Field {...field('groupName')} placeholder={t('people.groupHint')} maxLength={80} />
        <Label>{t('profile.phone')}</Label>
        <Field {...field('phone')} keyboardType="phone-pad" maxLength={40} />
        <Label>{t('auth.email')}</Label>
        <Field {...field('email')} keyboardType="email-address" autoCapitalize="none" maxLength={200} />
        <Label>{t('profile.arrival')}</Label>
        <DateTimeField
          value={form.arrivalAt ?? null}
          onChange={(next) => setForm((prev) => ({ ...prev, arrivalAt: next }))}
        />
        <Label>{t('profile.departure')}</Label>
        <DateTimeField
          value={form.departureAt ?? null}
          onChange={(next) => setForm((prev) => ({ ...prev, departureAt: next }))}
        />
        <Label>{t('profile.dietary')}</Label>
        <Field {...field('dietary')} placeholder={t('profile.dietaryHint')} maxLength={500} />
        <Label>{t('profile.medical')}</Label>
        <Field {...field('medicalNotes')} multiline maxLength={1000} />
        <Label>{t('profile.emergencyName')}</Label>
        <Field {...field('emergencyName')} maxLength={120} />
        <Label>{t('profile.emergencyPhone')}</Label>
        <Field {...field('emergencyPhone')} keyboardType="phone-pad" maxLength={40} />
        <ErrorText>{sheetError}</ErrorText>
        <Button label={t('common.save')} loading={saving} onPress={saveForm} />
      </ModalSheet>

      <ModalSheet visible={sheet === 'notes'} title={t('people.hostNotes')} onClose={() => setSheet(null)}>
        <Hint>{t('people.hostNotesHint')}</Hint>
        <Field {...field('hostNotes')} multiline maxLength={1000} style={{ minHeight: 140 }} />
        <ErrorText>{sheetError}</ErrorText>
        <Button label={t('common.save')} loading={saving} onPress={saveForm} />
      </ModalSheet>

      <ModalSheet visible={sheet === 'access'} title={t('people.roleAndPassword')} onClose={() => setSheet(null)}>
        <SelectField
          label={t('manageEvent.role')}
          value={role}
          options={(['member', ...roleOptions.filter((r) => r !== 'member')] as ParticipantRole[]).map((option) => ({
            value: option,
            label: t(`roles.${option}` as TranslationKey),
          }))}
          onChange={setRole}
        />
        <Hint>
          {role === 'member'
            ? t('people.roleHintMember')
            : role === 'organizer'
              ? t('people.roleHintOrganizer')
              : t('people.roleHintHost')}
        </Hint>
        <Label>{hasPassword ? t('profile.newPassword') : t('people.passwordLabel')}</Label>
        <Field
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          autoCapitalize="none"
          placeholder={hasPassword ? t('people.passwordKeep') : t('people.passwordMin')}
        />
        <Hint>{role === 'member' ? t('people.guestPasswordHint') : t('people.staffPasswordHint')}</Hint>
        <ErrorText>{sheetError}</ErrorText>
        <Button label={t('common.save')} loading={saving} onPress={saveAccess} />
        {hasPassword && role === 'member' && person.role === 'member' ? (
          <Pressable
            onPress={async () => {
              try {
                setSaving(true);
                await setParticipantPassword(person.id, '');
                setSheet(null);
                setNotice(t('profile.passwordRemoved'));
              } catch (e) {
                setSheetError(errorMessage(e, t('common.error')));
              } finally {
                setSaving(false);
              }
            }}
            style={{ alignSelf: 'center', padding: spacing.sm }}>
            <Text style={{ color: colors.danger, fontFamily: fonts.bodyMedium }}>{t('profile.removePassword')}</Text>
          </Pressable>
        ) : null}
      </ModalSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { ...pageScrollStyle, paddingTop: spacing.md },
  hero: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', marginBottom: spacing.md },
  name: { fontFamily: fonts.displayMedium, fontSize: 26 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  meta: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  about: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, marginBottom: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', marginBottom: spacing.sm },
  cardValue: { fontFamily: fonts.bodyBold, fontSize: 17 },
  fact: { flexDirection: 'row', gap: spacing.sm, paddingVertical: 6 },
  factLabel: { fontFamily: fonts.bodyMedium, fontSize: 12 },
  factValue: { fontFamily: fonts.body, fontSize: 15, marginTop: 1 },
});
