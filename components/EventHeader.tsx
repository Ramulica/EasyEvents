import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LanguageToggle } from '@/components/LanguageToggle';
import { Avatar, Chip, IconButton, Label, ListRow, ModalSheet } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import type { TranslationKey } from '@/lib/i18n';
import { copyText, shareInvite } from '@/lib/shareInvite';
import { fonts, layout, spacing } from '@/lib/theme';

/** Top bar inside an event: who you are, which event, alerts, and a menu. */
export function EventHeader() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, mode, setMode, toggleTheme } = useTheme();
  const { t } = useI18n();
  const {
    currentEvent,
    currentParticipant,
    session,
    currentAccount,
    eventsForHost,
    unreadNotificationCount,
    leaveEvent,
    enterEventAsHost,
  } = useApp();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const isHostSession = session?.kind === 'guest' && Boolean(session.hostAccountId);
  const hostId = session?.kind === 'guest' ? session.hostAccountId : currentAccount?.id;
  const hostEvents = hostId ? eventsForHost(hostId) : [];

  if (!currentEvent) return null;

  const close = () => {
    setOpen(false);
    setCopied(false);
  };

  const goHome = async () => {
    close();
    const dest = await leaveEvent();
    router.replace(dest === 'member' ? '/member' : '/');
  };

  const go = (path: 'profile' | 'roster') => {
    close();
    router.push(`/event/${currentEvent.id}/${path}`);
  };

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.mist,
          borderBottomColor: colors.line,
          paddingTop: insets.top + spacing.sm,
        },
      ]}>
      <View style={styles.inner}>
        <Pressable onPress={() => setOpen(true)} style={styles.titleBtn} accessibilityRole="button">
          <Avatar
            name={currentParticipant?.displayName || currentEvent.name}
            uri={currentParticipant?.avatarUri}
            size={38}
          />
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.oceanDeep }]} numberOfLines={1}>
              {currentEvent.name}
            </Text>
            <Text style={[styles.sub, { color: colors.inkSoft }]} numberOfLines={1}>
              {currentParticipant?.displayName
                ? `${currentParticipant.displayName} · ${t(`roles.${currentParticipant.role}` as TranslationKey)}`
                : currentEvent.code}
              {'  '}
              <Ionicons name="chevron-down" size={11} color={colors.inkSoft} />
            </Text>
          </View>
        </Pressable>
        <IconButton
          icon={mode === 'dark' ? 'sunny-outline' : 'moon-outline'}
          label={t('eventHeader.theme')}
          onPress={toggleTheme}
          size={38}
        />
        <IconButton
          icon="notifications-outline"
          label={t('alerts.title')}
          onPress={() => router.push(`/event/${currentEvent.id}/notifications`)}
          badge={unreadNotificationCount > 0}
          size={38}
        />
      </View>

      <ModalSheet visible={open} title={currentEvent.name} onClose={close}>
        <ListRow
          icon="person-circle-outline"
          title={t('profile.mine')}
          subtitle={t('profile.mineSub')}
          onPress={() => go('profile')}
        />
        <ListRow
          icon="people-outline"
          tone="aqua"
          title={t('people.title')}
          subtitle={t('people.menuSub')}
          onPress={() => go('roster')}
        />
        <ListRow
          icon="copy-outline"
          tone="coral"
          title={copied ? t('invite.copied') : t('invite.copy')}
          subtitle={currentEvent.code}
          onPress={async () => {
            await copyText(currentEvent.code);
            setCopied(true);
          }}
        />
        <ListRow
          icon="share-outline"
          tone="coral"
          title={t('invite.share')}
          onPress={async () => {
            await shareInvite(t('invite.message', { name: currentEvent.name, code: currentEvent.code }));
            close();
          }}
        />

        <Label>{t('eventHeader.theme')}</Label>
        <View style={styles.chipRow}>
          <Chip label={t('common.light')} active={mode === 'light'} onPress={() => setMode('light')} />
          <Chip label={t('common.dark')} active={mode === 'dark'} onPress={() => setMode('dark')} />
        </View>
        <Label>{t('common.language')}</Label>
        <LanguageToggle />

        {isHostSession && hostEvents.length > 1 ? (
          <>
            <Label>{t('eventHeader.switch')}</Label>
            {hostEvents
              .filter((event) => event.id !== currentEvent.id)
              .map((event) => (
                <ListRow
                  key={event.id}
                  icon="swap-horizontal-outline"
                  title={event.name}
                  subtitle={event.code}
                  loading={busy}
                  onPress={async () => {
                    try {
                      setBusy(true);
                      await enterEventAsHost(event.id);
                      close();
                      router.replace(`/event/${event.id}`);
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              ))}
          </>
        ) : null}

        <View style={{ height: spacing.md }} />
        <ListRow
          icon={isHostSession ? 'albums-outline' : 'log-out-outline'}
          title={isHostSession ? t('eventHeader.myEvents') : t('eventHome.leave')}
          danger={!isHostSession}
          onPress={goHome}
        />
      </ModalSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
  },
  inner: {
    width: '100%',
    maxWidth: layout.maxContentWidth - spacing.lg * 2,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  titleBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { fontFamily: fonts.bodyBold, fontSize: 16 },
  sub: { fontFamily: fonts.bodyMedium, fontSize: 12, marginTop: 1 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap' },
});
