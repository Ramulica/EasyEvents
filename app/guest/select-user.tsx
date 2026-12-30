import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FormColumn, formScrollStyle } from '@/components/ContentColumn';
import { Avatar, Button, EmptyState, ErrorText, Field, Label, Title } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { errorMessage } from '@/lib/confirm';
import type { TranslationKey } from '@/lib/i18n';
import { eventPasswordFor, forgetEventPassword } from '@/lib/pendingJoin';
import { paramId } from '@/lib/routeParams';
import { fonts, radii, spacing } from '@/lib/theme';
import type { Participant } from '@/lib/types';

export default function SelectUserScreen() {
  const router = useRouter();
  const raw = useLocalSearchParams<{ code: string; eventName?: string }>();
  const code = paramId(raw.code);
  const eventName = paramId(raw.eventName);
  // Typed on the previous screen and kept in memory, never in the link
  const [eventPassword] = useState(() => eventPasswordFor(code));
  const { listJoinParticipants, joinAsGuest, findEventByCode } = useApp();
  const { t } = useI18n();
  const { colors } = useTheme();
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const rows = await listJoinParticipants(code, eventPassword);
      if (rows.length === 0 && !eventPassword) {
        // After a page reload the event password is gone: ask for it again
        const event = await findEventByCode(code).catch(() => null);
        if (cancelled) return;
        if (!event || event.requiresPassword) {
          router.replace({ pathname: '/guest/join', params: { code } });
          return;
        }
      }
      if (cancelled) return;
      setParticipants(rows.sort((a, b) => a.displayName.localeCompare(b.displayName)));
      setBooting(false);
    };
    load().catch((e) => {
      if (cancelled) return;
      setError(errorMessage(e, t('guest.loadError')));
      setBooting(false);
    });
    return () => {
      cancelled = true;
    };
  }, [code, eventPassword, findEventByCode, listJoinParticipants, router, t]);

  const selected = participants.find((p) => p.id === selectedId);
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? participants.filter((p) => p.displayName.toLowerCase().includes(q)) : participants;
  }, [participants, search]);

  if (booting) {
    return (
      <View style={[styles.center, { backgroundColor: colors.mist }]}>
        <ActivityIndicator color={colors.ocean} size="large" />
      </View>
    );
  }

  const isStaff = selected ? selected.role === 'host' || selected.role === 'organizer' : false;
  const needsPassword = Boolean(selected?.passwordHash);
  // Hosts and helpers can see private details, so their seat must have a password
  const blocked = isStaff && !needsPassword;

  const enter = async () => {
    if (!selected || blocked) return;
    try {
      setLoading(true);
      setError(null);
      if (needsPassword && !password) throw new Error(t('guest.enterYourPassword'));
      const joined = await joinAsGuest({
        code,
        eventPassword,
        participantId: selected.id,
        participantPassword: password,
      });
      forgetEventPassword();
      router.replace(`/event/${joined.eventId}`);
    } catch (e) {
      const message = errorMessage(e, t('guest.enterError'));
      setError(message === 'Incorrect password' ? t('guest.wrongPassword') : message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: colors.mist }]}
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled">
      <FormColumn>
        <Title>{t('guest.selectTitle')}</Title>
        <Text style={[styles.meta, { color: colors.inkSoft }]}>
          {eventName ? `${eventName} · ` : ''}
          {t('guest.selectHint')}
        </Text>

        {participants.length === 0 ? (
          <EmptyState icon="people-outline" title={t('guest.nobodyTitle')} body={t('guest.nobodyBody')} />
        ) : (
          <>
            {participants.length > 8 ? (
              <Field value={search} onChangeText={setSearch} placeholder={t('guest.searchName')} />
            ) : null}
            <View style={styles.list}>
              {visible.map((p) => {
                const active = p.id === selectedId;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      setSelectedId(p.id);
                      setPassword('');
                      setError(null);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.person,
                      { backgroundColor: colors.white, borderColor: active ? colors.ocean : colors.line },
                    ]}>
                    <Avatar name={p.displayName} size={38} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.personName, { color: colors.ink }]} numberOfLines={1}>
                        {p.displayName}
                      </Text>
                      {p.role !== 'member' ? (
                        <Text style={[styles.personHint, { color: colors.inkSoft }]}>
                          {t(`roles.${p.role}` as TranslationKey)}
                        </Text>
                      ) : null}
                    </View>
                    {p.passwordHash ? <Ionicons name="lock-closed" size={16} color={colors.inkSoft} /> : null}
                    <Ionicons
                      name={active ? 'radio-button-on' : 'radio-button-off'}
                      size={22}
                      color={active ? colors.ocean : colors.line}
                    />
                  </Pressable>
                );
              })}
              {visible.length === 0 ? (
                <Text style={[styles.meta, { color: colors.inkSoft }]}>{t('guest.noNameMatch')}</Text>
              ) : null}
            </View>
          </>
        )}

        {blocked ? (
          <Text style={[styles.meta, { color: colors.danger }]}>{t('guest.staffNeedsPassword')}</Text>
        ) : needsPassword ? (
          <>
            <Label>{t('guest.yourPassword')}</Label>
            <Field
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={enter}
              returnKeyType="go"
              autoCapitalize="none"
              placeholder={t('guest.userPasswordPlaceholder')}
            />
          </>
        ) : null}

        <ErrorText>{error}</ErrorText>
        <Button
          label={selected ? t('guest.enterAs', { name: selected.displayName.split(' ')[0] }) : t('guest.enter')}
          loading={loading}
          disabled={!selected || blocked}
          onPress={enter}
        />
        <Button
          label={t('common.back')}
          variant="ghost"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/guest/join'))}
        />
      </FormColumn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { ...formScrollStyle },
  meta: { fontFamily: fonts.body, marginBottom: spacing.md, lineHeight: 20 },
  list: { gap: spacing.sm, marginBottom: spacing.md },
  person: {
    borderRadius: radii.md,
    borderWidth: 1.5,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  personName: { fontFamily: fonts.bodyBold, fontSize: 16 },
  personHint: { marginTop: 2, fontFamily: fonts.body, fontSize: 13 },
});
