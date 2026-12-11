import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { scrollContentStyle } from '@/components/ContentColumn';
import {
  Avatar,
  Button,
  Chip,
  EmptyState,
  ErrorText,
  Field,
  Label,
  ModalSheet,
  Title,
} from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import type { TranslationKey } from '@/lib/i18n';
import { assignableRoles } from '@/lib/roles';
import { paramId } from '@/lib/routeParams';
import type { ChatMode, ParticipantRole } from '@/lib/types';
import { fonts, radii, spacing } from '@/lib/theme';

const CHAT_MODE_LABEL: Record<ChatMode, TranslationKey> = {
  open: 'roles.Allowed',
  private: 'roles.Private',
  off: 'roles.Not allowed',
};

export default function ManageEventScreen() {
  const router = useRouter();
  const raw = useLocalSearchParams<{ eventId: string }>();
  const eventId = paramId(raw.eventId);
  const { t } = useI18n();
  const { colors } = useTheme();
  const {
    session,
    currentAccount,
    data,
    participantsForEvent,
    addParticipant,
    updateParticipantRole,
    removeParticipant,
    setChatMode,
    enterEventAsHost,
    reloadEventPeople,
    refresh,
  } = useApp();

  const [showAdd, setShowAdd] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<ParticipantRole>('member');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | ParticipantRole>('all');
  const roleOptions = assignableRoles('admin');

  const event = useMemo(() => data.events.find((e) => e.id === eventId), [data.events, eventId]);

  useEffect(() => {
    if (!eventId) return;
    reloadEventPeople(eventId).catch(() => undefined);
    refresh().catch(() => undefined);
  }, [eventId, reloadEventPeople, refresh]);

  const participants = participantsForEvent(eventId);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return participants.filter((p) => {
      if (roleFilter !== 'all' && p.role !== roleFilter) return false;
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.chatId.toLowerCase().includes(q)
      );
    });
  }, [participants, roleFilter, search]);

  if (!session || session.kind !== 'member' || !currentAccount) {
    return <Redirect href="/" />;
  }

  if (!event || event.hostId !== currentAccount.id) {
    return <Redirect href="/member" />;
  }

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: colors.mist }]}
      contentContainerStyle={styles.scroll}>
      <Title>{event.name}</Title>
      <Text style={[styles.code, { color: colors.aqua }]}>
        {t('manageEvent.codePrefix', { code: event.code })}
      </Text>
      <Text style={[styles.dates, { color: colors.inkSoft }]}>
        {format(new Date(event.startsAt), 'MMM d, yyyy')} –{' '}
        {format(new Date(event.endsAt), 'MMM d, yyyy')}
      </Text>
      <Text style={[styles.body, { color: colors.inkSoft }]}>{event.description}</Text>

      <View style={styles.sectionBlock}>
        <Label>{t('manageEvent.chatMode')}</Label>
        <View style={styles.chipRow}>
          {(Object.keys(CHAT_MODE_LABEL) as ChatMode[]).map((id) => (
            <Chip
              key={id}
              label={t(CHAT_MODE_LABEL[id])}
              active={event.chatMode === id}
              onPress={() => setChatMode(event.id, id)}
            />
          ))}
        </View>
      </View>

      <View style={styles.sectionBlock}>
        <Text style={[styles.section, { color: colors.ink }]}>{t('manageEvent.peopleRoles')}</Text>
        <Pressable
          onPress={() => setShowAdd(true)}
          style={({ pressed }) => [
            styles.addPersonBtn,
            { backgroundColor: colors.coral, opacity: pressed ? 0.9 : 1 },
          ]}>
          <Ionicons name="person-add-outline" size={18} color="#fff" />
          <Text style={styles.addPersonBtnText}>
            {t('manageEvent.addPerson').replace(/^\+\s*/, '')}
          </Text>
        </Pressable>

        <Field value={search} onChangeText={setSearch} placeholder={t('manageEvent.search')} />
        <View style={styles.chipRow}>
          {(['all', 'admin', 'host', 'organizer', 'member'] as const).map((option) => (
            <Chip
              key={option}
              label={option === 'all' ? t('roles.all') : t(`roles.${option}` as TranslationKey)}
              active={roleFilter === option}
              onPress={() => setRoleFilter(option)}
            />
          ))}
        </View>

        <View style={styles.peopleList}>
      {participants.length === 0 ? (
        <EmptyState title={t('manageEvent.noPeople')} body={t('manageEvent.noPeopleBody')} />
      ) : filtered.length === 0 ? (
        <EmptyState title={t('manageEvent.noMatches')} body={t('manageEvent.noMatchesBody')} />
      ) : (
        filtered.map((p) => (
          <View
            key={p.id}
            style={[styles.person, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Avatar name={p.displayName} uri={p.avatarUri} size={40} />
            <View style={{ flex: 1 }}>
              <View style={styles.personHeader}>
                <Text style={[styles.personName, { color: colors.ink }]}>{p.displayName}</Text>
                {p.role !== 'admin' ? (
                  <Pressable
                    onPress={async () => {
                      try {
                        setError(null);
                        await removeParticipant(p.id);
                      } catch (e) {
                        setError(e instanceof Error ? e.message : 'Could not remove person');
                      }
                    }}>
                    <Text style={[styles.removeText, { color: colors.danger }]}>{t('common.remove')}</Text>
                  </Pressable>
                ) : null}
              </View>
              <Text style={[styles.personMeta, { color: colors.inkSoft }]}>
                {t(`roles.${p.role}` as TranslationKey)} · {t('manageEvent.chatId')} {p.chatId}
                {p.passwordHash ? ` · ${t('manageEvent.passwordOn')}` : ''}
              </Text>
              {p.role !== 'admin' ? (
                <View style={styles.chipRow}>
                  {roleOptions.map((option) => (
                    <Chip
                      key={option}
                      label={t(`roles.${option}` as TranslationKey)}
                      active={p.role === option}
                      onPress={() => updateParticipantRole(p.id, option)}
                    />
                  ))}
                </View>
              ) : null}
            </View>
          </View>
        ))
      )}
        </View>
      </View>

      <Button
        label={t('manageEvent.openApp')}
        loading={opening}
        onPress={async () => {
          try {
            setOpening(true);
            await enterEventAsHost(event.id);
            router.push(`/event/${event.id}`);
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not open event');
          } finally {
            setOpening(false);
          }
        }}
      />
      <ErrorText>{error}</ErrorText>
      <Button
        label={t('manageEvent.backEvents')}
        variant="ghost"
        onPress={() => router.replace('/member')}
      />

      <ModalSheet
        visible={showAdd}
        title={t('manageEvent.addTitle')}
        onClose={() => {
          setShowAdd(false);
          setError(null);
        }}>
        <Label>{t('auth.name')}</Label>
        <Field value={displayName} onChangeText={setDisplayName} placeholder={t('auth.name')} />
        <Label>
          {role === 'host' ? t('manageEvent.hostPassword') : t('manageEvent.optionalPassword')}
        </Label>
        <Field
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          placeholder={
            role === 'host' ? t('manageEvent.required') : t('manageEvent.passwordBlankParties')
          }
        />
        <Label>{t('manageEvent.role')}</Label>
        <View style={styles.row}>
          {roleOptions.map((option) => (
            <Chip
              key={option}
              label={t(`roles.${option}` as TranslationKey)}
              active={role === option}
              onPress={() => setRole(option)}
            />
          ))}
        </View>
        <ErrorText>{error}</ErrorText>
        <Button
          label={t('manageEvent.addCta')}
          loading={loading}
          onPress={async () => {
            try {
              setLoading(true);
              setError(null);
              if (!displayName.trim()) throw new Error(t('manageEvent.enterName'));
              if (role === 'host' && !password.trim()) {
                throw new Error(t('manageEvent.hostsNeedPassword'));
              }
              await addParticipant({
                eventId: event.id,
                displayName,
                password: password || undefined,
                role,
              });
              setDisplayName('');
              setPassword('');
              setRole('member');
              setShowAdd(false);
              await reloadEventPeople(event.id);
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Could not add participant');
            } finally {
              setLoading(false);
            }
          }}
        />
      </ModalSheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    ...scrollContentStyle,
    gap: spacing.lg,
  },
  code: {
    fontFamily: fonts.bodyBold,
  },
  dates: {
    fontFamily: fonts.bodyMedium,
  },
  body: {
    fontFamily: fonts.body,
    lineHeight: 22,
  },
  sectionBlock: {
    gap: spacing.md,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  peopleList: {
    gap: spacing.md,
  },
  section: {
    fontFamily: fonts.bodyBold,
    fontSize: 18,
  },
  addPersonBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    minHeight: 48,
    borderRadius: radii.md,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
  },
  addPersonBtnText: {
    fontFamily: fonts.bodyBold,
    color: '#fff',
    fontSize: 16,
  },
  person: {
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md,
    flexDirection: 'row',
    gap: spacing.md,
  },
  personHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  personName: {
    fontFamily: fonts.bodyBold,
    flex: 1,
  },
  removeText: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
  },
  personMeta: {
    marginTop: 4,
    fontFamily: fonts.body,
    fontSize: 13,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
