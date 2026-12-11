import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { scrollContentStyle } from '@/components/ContentColumn';
import { MultiSelectField, SelectField } from '@/components/SelectControls';
import {
  ActionRow,
  Avatar,
  Button,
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
import type { ChatMode, ParticipantRole } from '@/lib/types';
import { fonts, radii, spacing } from '@/lib/theme';
import { useEventId } from '@/lib/useEventId';

const ROLE_OPTIONS: ParticipantRole[] = ['admin', 'host', 'organizer', 'member'];

const CHAT_MODE_LABEL: Record<ChatMode, TranslationKey> = {
  open: 'roles.Allowed',
  private: 'roles.Private',
  off: 'roles.Not allowed',
};

export default function HostScreen() {
  const eventId = useEventId();
  const router = useRouter();
  const { t } = useI18n();
  const { colors, mode, setMode } = useTheme();
  const {
    canManageCurrentEvent,
    canOrganizeCurrentEvent,
    currentEvent,
    participantsForEvent,
    setChatMode,
    addParticipant,
    updateParticipantRole,
    removeParticipant,
    currentParticipant,
    reloadEventPeople,
    refresh,
  } = useApp();

  const [showAddMember, setShowAddMember] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const roleOptions = assignableRoles(currentParticipant?.role);
  const [role, setRole] = useState<ParticipantRole>('member');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  // empty = all roles
  const [roleFilter, setRoleFilter] = useState<ParticipantRole[]>([]);

  useEffect(() => {
    if (!eventId || !canManageCurrentEvent) return;
    reloadEventPeople(eventId).catch(() => undefined);
    refresh().catch(() => undefined);
  }, [canManageCurrentEvent, eventId, reloadEventPeople, refresh]);

  const participants = participantsForEvent(eventId);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return participants.filter((p) => {
      if (roleFilter.length > 0 && !roleFilter.includes(p.role)) return false;
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.chatId.toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q)
      );
    });
  }, [participants, roleFilter, search]);

  if (!currentEvent) {
    return null;
  }

  if (!canOrganizeCurrentEvent) {
    return (
      <ScrollView
        style={[styles.root, { backgroundColor: colors.mist }]}
        contentContainerStyle={styles.scroll}>
        <Title>{t('host.title')}</Title>
        <Text style={[styles.hint, { color: colors.inkSoft }]}>{t('host.noAccess')}</Text>
      </ScrollView>
    );
  }

  const addPersonLabel = t('host.addPerson').replace(/^\+\s*/, '');
  const cardStyle = {
    backgroundColor: colors.white,
    borderColor: colors.line,
  };

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: colors.mist }]}
      contentContainerStyle={styles.scroll}>
      <View style={styles.header}>
        <Title>{t('host.title')}</Title>
        <Text style={[styles.code, { color: colors.aqua }]}>
          {t('manageEvent.codePrefix', { code: currentEvent.code })}
        </Text>
        <Text style={[styles.hint, { color: colors.inkSoft }]}>{t('host.hint')}</Text>
      </View>

      <View style={[styles.card, cardStyle]}>
        <Text style={[styles.section, { color: colors.ink }]}>{t('host.theme')}</Text>
        <SelectField
          value={mode}
          options={[
            { value: 'light', label: t('common.light') },
            { value: 'dark', label: t('common.dark') },
          ]}
          onChange={setMode}
        />
      </View>

      <View style={[styles.card, cardStyle]}>
        <Text style={[styles.section, { color: colors.ink }]}>{t('host.quick')}</Text>
        <View style={styles.stack}>
          <ActionRow
            title={t('host.addActivity')}
            subtitle={t('host.addActivitySub')}
            onPress={() =>
              router.push({ pathname: '/event/[eventId]/add-activity', params: { eventId } })
            }
          />
          <ActionRow
            title={t('host.postNews')}
            subtitle={t('host.postNewsSub')}
            onPress={() =>
              router.push({ pathname: '/event/[eventId]/add-news', params: { eventId } })
            }
          />
        </View>
      </View>

      {canManageCurrentEvent ? (
        <>
          <View style={[styles.card, cardStyle]}>
            <Text style={[styles.section, { color: colors.ink }]}>{t('host.chat')}</Text>
            <SelectField
              label={t('host.chatMode')}
              value={currentEvent.chatMode}
              options={(Object.keys(CHAT_MODE_LABEL) as ChatMode[]).map((id) => ({
                value: id,
                label: t(CHAT_MODE_LABEL[id]),
              }))}
              onChange={(next) => setChatMode(currentEvent.id, next)}
            />
          </View>

          <View style={[styles.card, cardStyle]}>
            <Text style={[styles.section, { color: colors.ink }]}>{t('host.people')}</Text>
            <Text style={[styles.peopleHint, { color: colors.inkSoft }]}>{t('host.peopleHint')}</Text>

            <Pressable
              onPress={() => setShowAddMember(true)}
              style={({ pressed }) => [
                styles.addPersonBtn,
                {
                  backgroundColor: colors.coral,
                  opacity: pressed ? 0.9 : 1,
                },
              ]}>
              <Ionicons name="person-add-outline" size={18} color="#fff" />
              <Text style={styles.addPersonBtnText}>{addPersonLabel}</Text>
            </Pressable>

            <Field value={search} onChangeText={setSearch} placeholder={t('host.search')} />

            <MultiSelectField
              label={t('host.filterRoles')}
              values={roleFilter}
              options={ROLE_OPTIONS.map((option) => ({
                value: option,
                label: t(`roles.${option}` as TranslationKey),
              }))}
              onChange={setRoleFilter}
              emptyLabel={t('host.allRoles')}
              summaryLabel={(count) => t('host.rolesSelected', { count })}
              applyLabel={t('host.applyFilter')}
            />

            <View style={styles.peopleList}>
              {participants.length === 0 ? (
                <EmptyState title={t('host.noLoaded')} body={t('host.noLoadedBody')} />
              ) : filtered.length === 0 ? (
                <EmptyState title={t('manageEvent.noMatches')} body={t('manageEvent.noMatchesBody')} />
              ) : (
                filtered.map((p) => (
                  <View
                    key={p.id}
                    style={[
                      styles.person,
                      { backgroundColor: colors.mist, borderColor: colors.line },
                    ]}>
                    <Avatar name={p.displayName} uri={p.avatarUri} size={42} />
                    <View style={{ flex: 1, gap: spacing.sm }}>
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
                            <Text style={[styles.removeText, { color: colors.danger }]}>
                              {t('common.remove')}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                      <Text style={[styles.personMeta, { color: colors.inkSoft }]}>
                        {t('manageEvent.chatId')} {p.chatId}
                        {p.passwordHash ? ` · ${t('manageEvent.passwordOn')}` : ''}
                      </Text>
                      {p.role === 'admin' ? (
                        <Text style={[styles.personMeta, { color: colors.aqua }]}>
                          {t('roles.admin')}
                        </Text>
                      ) : (
                        <SelectField
                          label={t('host.changeRole')}
                          value={p.role}
                          options={roleOptions.map((option) => ({
                            value: option,
                            label: t(`roles.${option}` as TranslationKey),
                          }))}
                          onChange={(next) => updateParticipantRole(p.id, next)}
                        />
                      )}
                    </View>
                  </View>
                ))
              )}
            </View>

            <Button
              label={t('host.refreshPeople')}
              variant="secondary"
              onPress={async () => {
                try {
                  setError(null);
                  await reloadEventPeople(eventId);
                  await refresh();
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Could not refresh');
                }
              }}
            />
          </View>
        </>
      ) : null}

      <ErrorText>{error}</ErrorText>

      <ModalSheet
        visible={showAddMember}
        title={t('host.addTitle')}
        onClose={() => {
          setShowAddMember(false);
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
          placeholder={role === 'host' ? t('manageEvent.required') : t('manageEvent.passwordBlank')}
        />
        <SelectField
          label={t('manageEvent.role')}
          value={role}
          options={roleOptions.map((option) => ({
            value: option,
            label: t(`roles.${option}` as TranslationKey),
          }))}
          onChange={setRole}
        />
        <ErrorText>{error}</ErrorText>
        <Button
          label={addPersonLabel}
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
                eventId,
                displayName,
                password: password || undefined,
                role,
              });
              setDisplayName('');
              setPassword('');
              setRole('member');
              setShowAddMember(false);
              await reloadEventPeople(eventId);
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
    gap: spacing.md,
  },
  header: { gap: 6, marginBottom: spacing.xs },
  code: { fontFamily: fonts.bodyBold },
  hint: {
    fontFamily: fonts.body,
    lineHeight: 20,
  },
  card: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  section: {
    fontFamily: fonts.bodyBold,
    fontSize: 18,
  },
  stack: {
    gap: spacing.md,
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
  peopleHint: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    marginTop: -spacing.xs,
  },
  peopleList: {
    gap: spacing.md,
  },
  person: {
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md,
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  personHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  personName: { fontFamily: fonts.bodyBold, flex: 1 },
  removeText: { fontFamily: fonts.bodyBold, fontSize: 13 },
  personMeta: { fontFamily: fonts.body, fontSize: 13 },
});
