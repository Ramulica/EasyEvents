import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';

import { BrandMark, Button, ErrorText, Field, Label, Title } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { colors, fonts, spacing } from '@/lib/theme';

export default function GuestJoinScreen() {
  const router = useRouter();
  const { findEventByCode, listJoinParticipants } = useApp();
  const { t } = useI18n();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <BrandMark size="sm" />
        <Title>{t('guest.joinTitle')}</Title>
        <Text style={styles.note}>{t('guest.joinNote')}</Text>
        <Label>{t('guest.code')}</Label>
        <Field
          autoCapitalize="characters"
          value={code}
          onChangeText={setCode}
          placeholder={t('guest.codePlaceholder')}
        />
        <Label>{t('guest.eventPassword')}</Label>
        <Field
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          placeholder={t('guest.eventPasswordPlaceholder')}
        />
        <ErrorText>{error}</ErrorText>
        <Button
          label={t('guest.continue')}
          loading={loading}
          onPress={async () => {
            try {
              setLoading(true);
              setError(null);
              const event = await findEventByCode(code);
              if (!event) throw new Error(t('guest.notFound'));
              await listJoinParticipants(event.code, password);
              router.push({
                pathname: '/guest/select-user',
                params: {
                  code: event.code,
                  eventPassword: password,
                  eventName: event.name,
                },
              });
            } catch (e) {
              setError(e instanceof Error ? e.message : t('guest.joinError'));
            } finally {
              setLoading(false);
            }
          }}
        />
        <Button label={t('common.back')} variant="ghost" onPress={() => router.back()} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.mist },
  scroll: { padding: spacing.lg, paddingTop: 64, paddingBottom: 40 },
  note: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    marginBottom: spacing.md,
    lineHeight: 20,
  },
});
