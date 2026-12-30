import { Redirect } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { pageScrollStyle } from '@/components/ContentColumn';
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Field,
  Hint,
  IconButton,
  Label,
  Notice,
  ScreenHeader,
  Segmented,
} from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { errorMessage } from '@/lib/confirm';
import { fonts, spacing } from '@/lib/theme';
import { useEventId } from '@/lib/useEventId';

type Tab = 'add' | 'requests' | 'incoming';

/** Private chat mode: people connect by sharing their chat ID before they can message. */
export default function ContactsScreen() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const eventId = useEventId();
  const {
    currentEvent,
    currentParticipant,
    data,
    participantsForEvent,
    sendChatInviteByCode,
    respondToInvite,
  } = useApp();

  const [tab, setTab] = useState<Tab>('incoming');
  const [chatId, setChatId] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const people = useMemo(() => participantsForEvent(eventId), [participantsForEvent, eventId]);
  const me = currentParticipant;

  const outgoing = useMemo(
    () =>
      data.invites.filter(
        (i) => i.eventId === eventId && i.fromParticipantId === me?.id && i.status === 'pending'
      ),
    [data.invites, eventId, me?.id]
  );
  const incoming = useMemo(
    () =>
      data.invites.filter(
        (i) => i.eventId === eventId && i.toParticipantId === me?.id && i.status === 'pending'
      ),
    [data.invites, eventId, me?.id]
  );

  if (!currentEvent || currentEvent.chatMode !== 'private') {
    return <Redirect href={`/event/${eventId}/chat`} />;
  }

  const respond = async (inviteId: string, accept: boolean) => {
    try {
      setError(null);
      setBusyId(inviteId);
      await respondToInvite(inviteId, accept);
    } catch (e) {
      setError(errorMessage(e, t('common.error')));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.mist }}>
      <ScreenHeader title={t('contacts.title')} fallback={`/event/${eventId}/chat`} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Segmented
          value={tab}
          onChange={(next) => {
            setTab(next);
            setError(null);
            setNotice(null);
          }}
          options={[
            { value: 'incoming', label: t('contacts.tabIncoming'), badge: incoming.length || undefined },
            { value: 'requests', label: t('contacts.tabRequests'), badge: outgoing.length || undefined },
            { value: 'add', label: t('contacts.tabAdd') },
          ]}
        />
        <View style={{ height: spacing.md }} />

        {tab === 'add' ? (
          <View>
            <Hint>{t('contacts.hint', { id: me?.chatId ?? '' })}</Hint>
            <Label>{t('contacts.theirId')}</Label>
            <Field
              value={chatId}
              onChangeText={setChatId}
              placeholder="587835"
              keyboardType="number-pad"
              autoCapitalize="none"
              maxLength={12}
            />
            <ErrorText>{error}</ErrorText>
            <Notice>{notice}</Notice>
            <Button
              label={t('contacts.sendInvite')}
              icon="paper-plane-outline"
              loading={loading}
              onPress={async () => {
                try {
                  setLoading(true);
                  setError(null);
                  setNotice(null);
                  if (!chatId.trim()) throw new Error(t('contacts.enterId'));
                  await sendChatInviteByCode(chatId.trim());
                  setChatId('');
                  setNotice(t('contacts.sent'));
                } catch (e) {
                  setError(errorMessage(e, t('common.error')));
                } finally {
                  setLoading(false);
                }
              }}
            />
          </View>
        ) : null}

        {tab === 'requests' ? (
          outgoing.length === 0 ? (
            <EmptyState icon="time-outline" title={t('contacts.noPending')} body={t('contacts.noPendingBody')} />
          ) : (
            outgoing.map((invite) => {
              const person = people.find((p) => p.id === invite.toParticipantId);
              return (
                <Card key={invite.id} style={styles.card}>
                  <Avatar name={person?.displayName ?? '?'} uri={person?.avatarUri} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.name, { color: colors.ink }]}>
                      {person?.displayName ?? t('contacts.unknown')}
                    </Text>
                    <Text style={[styles.meta, { color: colors.inkSoft }]}>{t('contacts.waiting')}</Text>
                  </View>
                </Card>
              );
            })
          )
        ) : null}

        {tab === 'incoming' ? (
          <>
            <ErrorText>{error}</ErrorText>
            {incoming.length === 0 ? (
              <EmptyState
                icon="mail-open-outline"
                title={t('contacts.noApplications')}
                body={t('contacts.noApplicationsBody')}
              />
            ) : (
              incoming.map((invite) => {
                const person = people.find((p) => p.id === invite.fromParticipantId);
                return (
                  <Card key={invite.id} style={styles.card}>
                    <Avatar name={person?.displayName ?? '?'} uri={person?.avatarUri} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.name, { color: colors.ink }]}>
                        {person?.displayName ?? t('contacts.unknown')}
                      </Text>
                      <Text style={[styles.meta, { color: colors.inkSoft }]}>
                        {t('contacts.wantsToChat', { id: person?.chatId ?? '' })}
                      </Text>
                    </View>
                    <IconButton
                      icon="checkmark"
                      tone="success"
                      filled
                      label={t('contacts.accept')}
                      disabled={busyId === invite.id}
                      onPress={() => respond(invite.id, true)}
                    />
                    <IconButton
                      icon="close"
                      tone="danger"
                      label={t('contacts.decline')}
                      disabled={busyId === invite.id}
                      onPress={() => respond(invite.id, false)}
                    />
                  </Card>
                );
              })
            )}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { ...pageScrollStyle, paddingTop: spacing.md },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { fontFamily: fonts.bodyBold, fontSize: 15 },
  meta: { fontFamily: fonts.body, fontSize: 13, marginTop: 2 },
});
