import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { copyText, shareInvite } from '@/lib/shareInvite';
import { fonts, radii, spacing } from '@/lib/theme';

export function InviteCard({
  eventName,
  code,
  onShared,
}: {
  eventName: string;
  code: string;
  onShared?: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [status, setStatus] = useState<string | null>(null);
  const message = t('invite.message', { name: eventName, code });

  return (
    <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
      <Text style={[styles.label, { color: colors.inkSoft }]}>{t('invite.title')}</Text>
      <Text style={[styles.code, { color: colors.oceanDeep }]}>{code}</Text>
      <Text style={[styles.hint, { color: colors.inkSoft }]}>{t('invite.hint')}</Text>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Button
            label={t('invite.copy')}
            variant="secondary"
            onPress={async () => {
              await copyText(code);
              setStatus(t('invite.copied'));
              onShared?.();
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label={t('invite.share')}
            onPress={async () => {
              const result = await shareInvite(message);
              setStatus(result === 'copied' ? t('invite.copiedMessage') : t('invite.shared'));
              onShared?.();
            }}
          />
        </View>
      </View>
      {status ? <Text style={[styles.status, { color: colors.aqua }]}>{status}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  label: { fontFamily: fonts.bodyMedium, fontSize: 13 },
  code: { fontFamily: fonts.display, fontSize: 36, letterSpacing: 2 },
  hint: { fontFamily: fonts.body, lineHeight: 20 },
  row: { flexDirection: 'row', gap: spacing.sm },
  status: { fontFamily: fonts.bodyMedium, marginTop: 4 },
});
