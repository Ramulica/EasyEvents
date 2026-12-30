import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { pageScrollStyle } from '@/components/ContentColumn';
import { InviteCard } from '@/components/InviteCard';
import {
  Button,
  EmptyState,
  ErrorText,
  Field,
  Hint,
  Notice,
  ScreenHeader,
  SectionHeader,
} from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { confirmAction, errorMessage } from '@/lib/confirm';
import type { TranslationKey } from '@/lib/i18n';
import { fonts, radii, spacing } from '@/lib/theme';
import type { ChatMode } from '@/lib/types';
import { useEventId } from '@/lib/useEventId';

const CHAT_MODES: { id: ChatMode; icon: keyof typeof Ionicons.glyphMap; label: TranslationKey; hint: TranslationKey }[] = [
  { id: 'open', icon: 'chatbubbles-outline', label: 'createEvent.allowed', hint: 'createEvent.hintAllowed' },
  { id: 'private', icon: 'lock-closed-outline', label: 'createEvent.private', hint: 'createEvent.hintPrivate' },
  { id: 'off', icon: 'close-circle-outline', label: 'createEvent.off', hint: 'createEvent.hintOff' },
];

/** Who can get in (code + password) and how people may chat. */
export default function ManageAccessScreen() {
  const eventId = useEventId();
  const { t } = useI18n();
  const { colors } = useTheme();
  const { canManageCurrentEvent, currentEvent, updateEventSettings, setChatMode } = useApp();

  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [chatBusy, setChatBusy] = useState<ChatMode | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  const back = `/event/${eventId}/host` as const;

  if (!currentEvent || !canManageCurrentEvent) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.mist }}>
        <ScreenHeader title={t('manage.access')} fallback={back} />
        <EmptyState icon="lock-closed-outline" title={t('manage.access')} body={t('host.noAccess')} />
      </View>
    );
  }

  const hasPassword = Boolean(currentEvent.passwordHash);

  const savePassword = async (clear: boolean) => {
    try {
      setSaving(true);
      setError(null);
      setNotice(null);
      if (!clear && password.length < 4) throw new Error(t('people.passwordMin'));
      await updateEventSettings({
        eventId: currentEvent.id,
        name: currentEvent.name,
        description: currentEvent.description,
        startsAt: currentEvent.startsAt,
        endsAt: currentEvent.endsAt,
        chatMode: currentEvent.chatMode,
        password: clear ? undefined : password,
        clearPassword: clear,
      });
      setPassword('');
      setNotice(clear ? t('manage.passwordRemoved') : t('manage.passwordSaved'));
    } catch (e) {
      setError(errorMessage(e, t('common.error')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.mist }}>
      <ScreenHeader title={t('manage.access')} subtitle={currentEvent.name} fallback={back} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <InviteCard eventName={currentEvent.name} code={currentEvent.code} />

        <SectionHeader title={t('manage.eventPassword')} />
        <Hint>{hasPassword ? t('manage.passwordOnHint') : t('manage.passwordOffHint')}</Hint>
        <Field
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          autoCapitalize="none"
          placeholder={hasPassword ? t('profile.newPassword') : t('profile.choosePassword')}
        />
        <ErrorText>{error}</ErrorText>
        <Notice>{notice}</Notice>
        <Button
          variant="secondary"
          icon="lock-closed-outline"
          label={hasPassword ? t('profile.changePassword') : t('profile.setPassword')}
          loading={saving}
          disabled={!password}
          onPress={() => savePassword(false)}
        />
        {hasPassword ? (
          <Button
            variant="ghost"
            label={t('host.clearPassword')}
            disabled={saving}
            onPress={async () => {
              const ok = await confirmAction({
                title: t('host.clearPassword'),
                message: t('manage.passwordRemoveBody'),
                confirmLabel: t('common.remove'),
                cancelLabel: t('common.cancel'),
                destructive: true,
              });
              if (ok) savePassword(true);
            }}
          />
        ) : null}

        <SectionHeader title={t('host.chatMode')} />
        {CHAT_MODES.map((option) => {
          const active = currentEvent.chatMode === option.id;
          return (
            <Pressable
              key={option.id}
              disabled={chatBusy !== null}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              onPress={async () => {
                if (active) return;
                try {
                  setChatBusy(option.id);
                  setChatError(null);
                  await setChatMode(currentEvent.id, option.id);
                } catch (e) {
                  setChatError(errorMessage(e, t('common.error')));
                } finally {
                  setChatBusy(null);
                }
              }}
              style={[
                styles.option,
                {
                  backgroundColor: colors.white,
                  borderColor: active ? colors.ocean : colors.line,
                  opacity: chatBusy && chatBusy !== option.id ? 0.6 : 1,
                },
              ]}>
              <Ionicons name={option.icon} size={22} color={active ? colors.ocean : colors.inkSoft} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.optionTitle, { color: colors.ink }]}>{t(option.label)}</Text>
                <Text style={[styles.optionHint, { color: colors.inkSoft }]}>{t(option.hint)}</Text>
              </View>
              <Ionicons
                name={active ? 'radio-button-on' : 'radio-button-off'}
                size={22}
                color={active ? colors.ocean : colors.line}
              />
            </Pressable>
          );
        })}
        <ErrorText>{chatError}</ErrorText>

        <SectionHeader title={t('manage.whoCanJoin')} />
        <Hint>{t('manage.whoCanJoinBody')}</Hint>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { ...pageScrollStyle, paddingTop: spacing.md },
  option: {
    borderWidth: 1.5,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  optionTitle: { fontFamily: fonts.bodyBold, fontSize: 16 },
  optionHint: { fontFamily: fonts.body, fontSize: 13, marginTop: 2 },
});
