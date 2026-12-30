import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';

import { FormColumn, formScrollStyle } from '@/components/ContentColumn';
import { BrandMark, Button, ErrorText, Field, Label, Title } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';

export default function LoginScreen() {
  const router = useRouter();
  const { signInMember } = useApp();
  const { t } = useI18n();
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.mist }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <FormColumn>
          <BrandMark size="sm" />
          <Title>{t('auth.loginTitle')}</Title>
          <Label>{t('auth.email')}</Label>
          <Field
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            placeholder={t('auth.emailPlaceholder')}
          />
          <Label>{t('auth.password')}</Label>
          <Field
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            placeholder={t('auth.passwordPlaceholder')}
          />
          <ErrorText>{error}</ErrorText>
          <Button
            label={t('auth.loginCta')}
            loading={loading}
            onPress={async () => {
              try {
                setLoading(true);
                setError(null);
                await signInMember({ email, password });
                router.replace('/member');
              } catch (e) {
                setError(e instanceof Error ? e.message : t('auth.loginError'));
              } finally {
                setLoading(false);
              }
            }}
          />
          <Button
            label={t('auth.signupCta')}
            variant="ghost"
            onPress={() => router.push('/(auth)/signup')}
          />
          <Button label={t('common.back')} variant="ghost" onPress={() => router.back()} />
        </FormColumn>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { ...formScrollStyle },
});
