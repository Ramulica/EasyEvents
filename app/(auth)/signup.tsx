import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';

import { FormColumn, formScrollStyle } from '@/components/ContentColumn';
import { BrandMark, Button, ErrorText, Field, Label, Title } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';

export default function SignupScreen() {
  const router = useRouter();
  const { signUpMember } = useApp();
  const { t } = useI18n();
  const { colors } = useTheme();
  const [name, setName] = useState('');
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
          <Title>{t('auth.signupTitle')}</Title>
          <Label>{t('auth.name')}</Label>
          <Field value={name} onChangeText={setName} placeholder={t('auth.namePlaceholder')} />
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
            placeholder={t('auth.createPasswordPlaceholder')}
          />
          <ErrorText>{error}</ErrorText>
          <Button
            label={t('auth.signupCta')}
            loading={loading}
            onPress={async () => {
              try {
                setLoading(true);
                setError(null);
                await signUpMember({ name, email, password });
                router.replace('/member');
              } catch (e) {
                setError(e instanceof Error ? e.message : t('auth.signupError'));
              } finally {
                setLoading(false);
              }
            }}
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
