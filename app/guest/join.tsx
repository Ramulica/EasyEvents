import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';

import { FormColumn, formScrollStyle } from '@/components/ContentColumn';
import { BrandMark, Button, Card, ErrorText, Field, Label, Title } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { errorMessage } from '@/lib/confirm';
import { useFormat } from '@/lib/format';
import { rememberEventPassword } from '@/lib/pendingJoin';
import { paramId } from '@/lib/routeParams';
import { fonts, spacing } from '@/lib/theme';

type Found = { code: string; name: string; startsAt: string; endsAt: string; requiresPassword: boolean };

export default function GuestJoinScreen() {
  const router = useRouter();
  const raw = useLocalSearchParams<{ code?: string }>();
  const { findEventByCode, listJoinParticipants } = useApp();
  const { t } = useI18n();
  const { colors } = useTheme();
  const fmt = useFormat();
  // An invite link can carry the code: /guest/join?code=ABC123
  const [code, setCode] = useState(paramId(raw.code).toUpperCase());
  const [password, setPassword] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const next = async () => {
    try {
      setLoading(true);
      setError(null);
      let event = found;
      if (!event) {
        if (!code.trim()) throw new Error(t('guest.codeRequired'));
        const result = await findEventByCode(code.trim());
        if (!result) throw new Error(t('guest.notFound'));
        event = {
          code: result.code,
          name: result.name,
          startsAt: result.startsAt,
          endsAt: result.endsAt,
          requiresPassword: Boolean(result.requiresPassword),
        };
        setFound(event);
        if (event.requiresPassword) return;
      }
      if (event.requiresPassword) {
        if (!password) throw new Error(t('guest.passwordNeeded'));
        // A wrong event password comes back as an empty list
        const people = await listJoinParticipants(event.code, password);
        if (people.length === 0) throw new Error(t('guest.wrongEventPassword'));
      }
      // The password stays in memory; only the code and name travel in the link
      rememberEventPassword(event.code, event.requiresPassword ? password : '');
      router.push({
        pathname: '/guest/select-user',
        params: { code: event.code, eventName: event.name },
      });
    } catch (e) {
      setError(errorMessage(e, t('guest.joinError')));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.mist }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <FormColumn>
          <BrandMark size="sm" />
          <Title>{t('guest.joinTitle')}</Title>
          <Text style={[styles.note, { color: colors.inkSoft }]}>{t('guest.joinNote')}</Text>
          <Label>{t('guest.code')}</Label>
          <Field
            autoCapitalize="characters"
            autoCorrect={false}
            value={code}
            maxLength={12}
            onChangeText={(value) => {
              setCode(value.toUpperCase());
              setFound(null);
              setPassword('');
              setError(null);
            }}
            onSubmitEditing={next}
            returnKeyType="go"
            placeholder={t('guest.codePlaceholder')}
            style={styles.code}
          />
          {found ? (
            <Card>
              <Text style={[styles.eventName, { color: colors.oceanDeep }]}>{found.name}</Text>
              <Text style={[styles.eventMeta, { color: colors.inkSoft }]}>
                {fmt.dateRange(found.startsAt, found.endsAt)}
              </Text>
            </Card>
          ) : null}
          {found?.requiresPassword ? (
            <>
              <Label>{t('guest.eventPassword')}</Label>
              <Field
                secureTextEntry
                autoFocus
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={next}
                returnKeyType="go"
                autoCapitalize="none"
                placeholder={t('guest.eventPasswordPlaceholder')}
              />
            </>
          ) : null}
          <ErrorText>{error}</ErrorText>
          <Button label={t('guest.continue')} loading={loading} onPress={next} />
          <Button
            label={t('common.back')}
            variant="ghost"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
        </FormColumn>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { ...formScrollStyle },
  note: { fontFamily: fonts.body, marginBottom: spacing.md, lineHeight: 20 },
  code: { fontFamily: fonts.bodyBold, fontSize: 22, letterSpacing: 3, textAlign: 'center' },
  eventName: { fontFamily: fonts.displayMedium, fontSize: 22 },
  eventMeta: { fontFamily: fonts.bodyMedium, marginTop: 2 },
});
