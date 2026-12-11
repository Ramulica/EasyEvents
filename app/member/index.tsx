import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { scrollContentStyle } from '@/components/ContentColumn';
import { Avatar, Button, EmptyState, Title } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { fonts, radii, spacing } from '@/lib/theme';

export default function MemberHomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const {
    session,
    currentAccount,
    currentTenant,
    eventsForHost,
    signOut,
    enterEventAsHost,
    loadDemo,
  } = useApp();
  const [loadingDemo, setLoadingDemo] = useState(false);

  if (!session || session.kind !== 'member' || !currentAccount) {
    return <Redirect href="/" />;
  }

  const events = eventsForHost(currentAccount.id);
  const dateLocale = locale === 'ro' ? 'ro-RO' : 'en-GB';

  return (
    <View style={[styles.shell, { backgroundColor: colors.mist }]}>
    <ScrollView
      style={[styles.root, { backgroundColor: colors.mist }]}
      contentContainerStyle={[styles.scroll, { backgroundColor: colors.mist }]}>
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.hello, { color: colors.inkSoft }]}>
            {t('member.hi', { name: currentAccount.name })}
          </Text>
          <Title>{t('member.yourEvents')}</Title>
          <Text style={[styles.tenantLine, { color: colors.aqua }]}>
            {currentTenant?.name ?? t('member.workspace')}
            {currentTenant
              ? ` · ${currentTenant.plan === 'free' ? t('member.planFree') : currentTenant.plan}`
              : ''}
          </Text>
        </View>
        <Pressable onPress={() => router.push('/member/settings')} style={styles.accountBtn}>
          <Avatar name={currentAccount.name} uri={currentAccount.avatarUri} size={52} />
          <Text style={[styles.accountLabel, { color: colors.inkSoft }]}>{t('member.account')}</Text>
        </Pressable>
      </View>

      <Button label={t('member.createEvent')} onPress={() => router.push('/member/create-event')} />
      <Button
        label={loadingDemo ? t('member.creatingDemo') : t('member.demoCamp')}
        variant="secondary"
        loading={loadingDemo}
        onPress={async () => {
          try {
            setLoadingDemo(true);
            const demo = await loadDemo();
            Alert.alert(
              t('member.demoReady'),
              t('member.demoShare', {
                code: demo.code,
                password: demo.eventPassword || t('member.demoPasswordNone'),
              })
            );
          } catch (e) {
            Alert.alert('Demo', e instanceof Error ? e.message : 'Could not create demo');
          } finally {
            setLoadingDemo(false);
          }
        }}
      />

      <View style={styles.list}>
        {events.length === 0 ? (
          <EmptyState title={t('member.noEventsTitle')} body={t('member.noEventsBody')} />
        ) : (
          events.map((event) => (
            <View
              key={event.id}
              style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
              <Text style={[styles.cardTitle, { color: colors.oceanDeep }]}>{event.name}</Text>
              <Text style={[styles.cardMeta, { color: colors.aqua }]}>
                {t('manageEvent.codePrefix', { code: event.code })}
              </Text>
              <Text style={[styles.cardMeta, { color: colors.aqua }]}>
                {new Date(event.startsAt).toLocaleDateString(dateLocale)} –{' '}
                {new Date(event.endsAt).toLocaleDateString(dateLocale)}
              </Text>
              <Text style={[styles.cardBody, { color: colors.inkSoft }]} numberOfLines={2}>
                {event.description || t('member.noDescription')}
              </Text>
              <Button
                label={t('member.openEvent')}
                onPress={async () => {
                  await enterEventAsHost(event.id);
                  router.replace({
                    pathname: '/event/[eventId]',
                    params: { eventId: event.id },
                  });
                }}
              />
              <Button
                label={t('member.managePeople')}
                variant="ghost"
                onPress={() => router.push(`/member/event/${event.id}`)}
              />
            </View>
          ))
        )}
      </View>

      <Button
        label={t('member.signOut')}
        variant="ghost"
        onPress={async () => {
          await signOut();
          router.replace('/');
        }}
      />
    </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1 },
  root: { flex: 1 },
  scroll: { ...scrollContentStyle, flexGrow: 1 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  hello: {
    fontFamily: fonts.bodyMedium,
    marginBottom: spacing.xs,
  },
  tenantLine: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    marginTop: 4,
  },
  accountBtn: {
    alignItems: 'center',
    gap: 4,
  },
  accountLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
  },
  list: { marginTop: spacing.lg },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  cardTitle: {
    fontFamily: fonts.displayMedium,
    fontSize: 22,
  },
  cardMeta: {
    marginTop: 4,
    fontFamily: fonts.bodyMedium,
  },
  cardBody: {
    marginTop: spacing.sm,
    fontFamily: fonts.body,
    lineHeight: 20,
  },
});
