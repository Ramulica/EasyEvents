import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { pageScrollStyle } from '@/components/ContentColumn';
import { GuestImportSheet } from '@/components/GuestImportSheet';
import { SelectField } from '@/components/SelectControls';
import {
  Avatar,
  Badge,
  Button,
  Chip,
  EmptyState,
  ErrorText,
  Field,
  Hint,
  IconButton,
  Label,
  ModalSheet,
  ScreenHeader,
  Segmented,
} from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { errorMessage, showMessage } from '@/lib/confirm';
import type { TranslationKey } from '@/lib/i18n';
import { exportGuestList } from '@/lib/reports';
import { assignableRoles } from '@/lib/roles';
import { formatStay } from '@/lib/stay';
import { fonts, radii, spacing } from '@/lib/theme';
import type { Participant, ParticipantRole } from '@/lib/types';
import { useEventId } from '@/lib/useEventId';

type Filter = 'all' | 'joined' | 'notJoined' | 'checkedIn' | 'notCheckedIn' | 'noRoom' | 'staff';

const ROLE_ORDER: Record<ParticipantRole, number> = { admin: 0, host: 1, organizer: 2, member: 3 };

/** Everyone in the event. Guests see a simple directory; hosts and helpers get the working list. */
export default function RosterScreen() {
  const eventId = useEventId();
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const {
    canManageCurrentEvent,
    canOrganizeCurrentEvent,
    currentEvent,
    currentParticipant,
    participantsForEvent,
    setCheckedIn,
    addParticipant,
    bulkAddParticipants,
    planUsage,
  } = useApp();

  const [importing, setImporting] = useState(false);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [group, setGroup] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [adding, setAdding] = useState(false);
  const [addMode, setAddMode] = useState<'one' | 'many'>('one');
  const [name, setName] = useState('');
  const [names, setNames] = useState('');
  const [newGroup, setNewGroup] = useState('');
  const [role, setRole] = useState<ParticipantRole>('member');
  const [password, setPassword] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const staff = canOrganizeCurrentEvent;
  const people = useMemo(() => participantsForEvent(eventId), [participantsForEvent, eventId]);
  const groups = useMemo(() => [...new Set(people.map((p) => p.groupName).filter(Boolean))].sort(), [people]);

  const stats = useMemo(
    () => ({
      total: people.length,
      joined: people.filter((p) => p.joined).length,
      checkedIn: people.filter((p) => p.checkedInAt).length,
    }),
    [people]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return people
      .filter((p) => {
        if (group && p.groupName !== group) return false;
        if (filter === 'joined' && !p.joined) return false;
        if (filter === 'notJoined' && p.joined !== false) return false;
        if (filter === 'checkedIn' && !p.checkedInAt) return false;
        if (filter === 'notCheckedIn' && p.checkedInAt) return false;
        if (filter === 'noRoom' && formatStay(p)) return false;
        if (filter === 'staff' && p.role === 'member') return false;
        if (!q) return true;
        const hay = staff
          ? `${p.displayName} ${p.groupName} ${formatStay(p)} ${p.phone} ${p.chatId}`
          : `${p.displayName} ${p.groupName}`;
        return hay.toLowerCase().includes(q);
      })
      .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.displayName.localeCompare(b.displayName));
  }, [filter, group, people, search, staff]);

  const filters: { id: Filter; label: string }[] = staff
    ? [
        { id: 'all', label: t('people.filterAll') },
        { id: 'notJoined', label: t('people.filterNotJoined') },
        { id: 'notCheckedIn', label: t('people.filterNotCheckedIn') },
        { id: 'checkedIn', label: t('people.filterCheckedIn') },
        { id: 'noRoom', label: t('people.filterNoRoom') },
        { id: 'staff', label: t('people.filterStaff') },
      ]
    : [];

  const limit = planUsage?.maxPeoplePerEvent ?? null;
  const roleOptions = assignableRoles(currentParticipant?.role);
  const needsPassword = role !== 'member';

  const closeAdd = () => {
    setAdding(false);
    setAddError(null);
    setName('');
    setNames('');
    setPassword('');
    setRole('member');
  };

  const saveNew = async () => {
    try {
      setSaving(true);
      setAddError(null);
      if (addMode === 'many') {
        const list = names
          .split(/[\n,;]+/)
          .map((n) => n.trim())
          .filter(Boolean);
        if (list.length === 0) throw new Error(t('people.namesRequired'));
        const added = await bulkAddParticipants(eventId, list, newGroup.trim() || undefined);
        closeAdd();
        showMessage(
          t('people.addedCount', { count: added }),
          added < list.length ? t('people.addedSkipped', { count: list.length - added }) : undefined
        );
        return;
      }
      if (!name.trim()) throw new Error(t('manageEvent.enterName'));
      if (needsPassword && password.trim().length < 4) throw new Error(t('people.staffNeedPassword'));
      await addParticipant({
        eventId,
        displayName: name.trim(),
        password: password.trim() || undefined,
        role,
        group: newGroup.trim() || undefined,
      });
      closeAdd();
    } catch (e) {
      setAddError(errorMessage(e, t('common.error')));
    } finally {
      setSaving(false);
    }
  };

  const open = (person: Participant) =>
    person.id === currentParticipant?.id && !staff
      ? router.push(`/event/${eventId}/profile`)
      : router.push({
          pathname: '/event/[eventId]/person/[participantId]',
          params: { eventId, participantId: person.id },
        });

  return (
    <View style={{ flex: 1, backgroundColor: colors.mist }}>
      <ScreenHeader
        title={t('people.title')}
        subtitle={
          staff
            ? t('people.summary', { count: stats.total, joined: stats.joined, checkedIn: stats.checkedIn })
            : t('people.count', { count: stats.total })
        }
        fallback={`/event/${eventId}`}
        right={
          staff ? (
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <IconButton
                icon="download-outline"
                label={t('manage.exportGuests')}
                disabled={exporting || !currentEvent}
                onPress={async () => {
                  if (!currentEvent) return;
                  try {
                    setExporting(true);
                    setError(null);
                    await exportGuestList(currentEvent, people, t);
                  } catch (e) {
                    setError(errorMessage(e, t('common.error')));
                  } finally {
                    setExporting(false);
                  }
                }}
              />
              {canManageCurrentEvent ? (
                <>
                  <IconButton
                    icon="cloud-upload-outline"
                    label={t('people.import')}
                    onPress={() => setImporting(true)}
                  />
                  <IconButton
                    icon="person-add"
                    tone="coral"
                    filled
                    label={t('people.add')}
                    onPress={() => setAdding(true)}
                  />
                </>
              ) : null}
            </View>
          ) : undefined
        }
      />

      <FlatList
        data={filtered}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={16}
        windowSize={9}
        ListHeaderComponent={
          <View style={{ marginBottom: spacing.sm }}>
            <Field
              value={search}
              onChangeText={setSearch}
              placeholder={staff ? t('people.searchStaff') : t('people.search')}
            />
            {filters.length > 0 || groups.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {filters.map((f) => (
                  <Chip key={f.id} label={f.label} active={filter === f.id} onPress={() => setFilter(f.id)} />
                ))}
                {groups.map((g) => (
                  <Chip
                    key={`g-${g}`}
                    icon="pricetag-outline"
                    label={g}
                    active={group === g}
                    onPress={() => setGroup(group === g ? null : g)}
                  />
                ))}
              </ScrollView>
            ) : null}
            <ErrorText>{error}</ErrorText>
          </View>
        }
        ListEmptyComponent={
          people.length <= 1 && canManageCurrentEvent ? (
            <EmptyState icon="people-outline" title={t('people.emptyTitle')} body={t('people.emptyBody')}>
              <Button
                small
                icon="person-add-outline"
                label={t('people.add')}
                onPress={() => setAdding(true)}
                style={{ marginTop: spacing.md }}
              />
            </EmptyState>
          ) : (
            <EmptyState icon="search-outline" title={t('manageEvent.noMatches')} body={t('people.noMatchesBody')} />
          )
        }
        renderItem={({ item: p }) => {
          const stay = formatStay(p);
          const isMe = p.id === currentParticipant?.id;
          const details = staff
            ? [p.groupName, stay || t('people.noRoom'), p.joined === false ? t('people.notJoined') : '']
            : [p.groupName, p.about];
          return (
            <Pressable
              onPress={() => open(p)}
              accessibilityRole="button"
              accessibilityLabel={p.displayName}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: colors.white, borderColor: colors.line },
                pressed && { opacity: 0.85 },
              ]}>
              <Avatar name={p.displayName} uri={p.avatarUri} size={44} />
              <View style={{ flex: 1 }}>
                <View style={styles.nameRow}>
                  <Text style={[styles.name, { color: colors.ink }]} numberOfLines={1}>
                    {p.displayName}
                    {isMe ? ` (${t('common.you')})` : ''}
                  </Text>
                  {p.role !== 'member' ? (
                    <Badge label={t(`roles.${p.role}` as TranslationKey)} tone={p.role === 'organizer' ? 'aqua' : 'coral'} />
                  ) : null}
                </View>
                <Text style={[styles.meta, { color: colors.inkSoft }]} numberOfLines={1}>
                  {details.filter(Boolean).join(' · ') || (p.role === 'member' ? t('roles.member') : t('people.filterStaff'))}
                </Text>
              </View>
              {staff ? (
                <Pressable
                  onPress={() =>
                    setCheckedIn(p.id, !p.checkedInAt).catch((e) => setError(errorMessage(e, t('common.error'))))
                  }
                  hitSlop={8}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: Boolean(p.checkedInAt) }}
                  accessibilityLabel={t('people.checkIn')}
                  style={[
                    styles.check,
                    {
                      backgroundColor: p.checkedInAt ? colors.success : 'transparent',
                      borderColor: p.checkedInAt ? colors.success : colors.line,
                    },
                  ]}>
                  <Ionicons name="checkmark" size={18} color={p.checkedInAt ? '#fff' : colors.line} />
                </Pressable>
              ) : (
                <Ionicons name="chevron-forward" size={18} color={colors.inkSoft} />
              )}
            </Pressable>
          );
        }}
      />

      <GuestImportSheet
        visible={importing}
        onClose={() => setImporting(false)}
        eventId={eventId}
        people={people}
        maxPeople={limit}
      />

      <ModalSheet visible={adding} title={t('people.add')} onClose={closeAdd}>
        <Segmented
          value={addMode}
          onChange={(next) => {
            setAddMode(next);
            setAddError(null);
          }}
          options={[
            { value: 'one', label: t('people.addOne') },
            { value: 'many', label: t('people.addMany') },
          ]}
        />
        {limit !== null ? (
          <Hint>{t('people.planLimit', { used: people.length, max: limit })}</Hint>
        ) : (
          <View style={{ height: spacing.sm }} />
        )}

        {addMode === 'one' ? (
          <>
            <Label>{t('auth.name')}</Label>
            <Field value={name} onChangeText={setName} placeholder={t('people.namePlaceholder')} maxLength={80} />
            <Label>{t('people.group')}</Label>
            <Field value={newGroup} onChangeText={setNewGroup} placeholder={t('people.groupHint')} maxLength={80} />
            <SelectField
              label={t('manageEvent.role')}
              value={role}
              options={(['member', ...roleOptions.filter((r) => r !== 'member')] as ParticipantRole[]).map((option) => ({
                value: option,
                label: t(`roles.${option}` as TranslationKey),
              }))}
              onChange={setRole}
            />
            <Label>{needsPassword ? t('people.passwordRequired') : t('manageEvent.optionalPassword')}</Label>
            <Field
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              placeholder={needsPassword ? t('people.passwordMin') : t('manageEvent.passwordBlank')}
            />
            <Hint>{needsPassword ? t('people.staffPasswordHint') : t('people.guestPasswordHint')}</Hint>
          </>
        ) : (
          <>
            <Label>{t('people.names')}</Label>
            <Field
              multiline
              value={names}
              onChangeText={setNames}
              placeholder={t('people.namesPlaceholder')}
              style={{ minHeight: 150 }}
            />
            <Hint>{t('people.namesHint')}</Hint>
            <Label>{t('people.group')}</Label>
            <Field value={newGroup} onChangeText={setNewGroup} placeholder={t('people.groupHint')} maxLength={80} />
          </>
        )}
        <ErrorText>{addError}</ErrorText>
        <Button label={t('people.add')} icon="person-add-outline" loading={saving} onPress={saveNew} />
      </ModalSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { ...pageScrollStyle, paddingTop: spacing.md },
  chips: { paddingTop: spacing.sm, paddingRight: spacing.md },
  row: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: 12,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { fontFamily: fonts.bodyBold, fontSize: 16, flexShrink: 1 },
  meta: { fontFamily: fonts.body, fontSize: 13, marginTop: 2 },
  check: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
