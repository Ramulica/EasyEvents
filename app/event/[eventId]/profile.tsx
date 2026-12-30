import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { pageScrollStyle } from '@/components/ContentColumn';
import { DateTimeField } from '@/components/DateField';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Field,
  Hint,
  Label,
  Notice,
  ScreenHeader,
  SectionHeader,
  ToggleRow,
} from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { errorMessage } from '@/lib/confirm';
import { pickImages } from '@/lib/files';
import type { TranslationKey } from '@/lib/i18n';
import { formatStay } from '@/lib/stay';
import { fonts, spacing } from '@/lib/theme';
import { useEventId } from '@/lib/useEventId';

/** What a person tells the organisers about themselves, and what other guests can see. */
export default function MyProfileScreen() {
  const eventId = useEventId();
  const { t } = useI18n();
  const { colors } = useTheme();
  const {
    currentParticipant: me,
    session,
    updateParticipantProfile,
    uploadParticipantAvatar,
    setParticipantPassword,
  } = useApp();

  const [about, setAbout] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [shareContact, setShareContact] = useState(false);
  const [dietary, setDietary] = useState('');
  const [medical, setMedical] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [arrivalAt, setArrivalAt] = useState<string | null>(null);
  const [departureAt, setDepartureAt] = useState<string | null>(null);
  const [seededId, setSeededId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [password, setPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState<string | null>(null);

  // Private details only arrive once the database confirms this is my own record
  if (me && me.privateVisible && seededId !== me.id) {
    setSeededId(me.id);
    setAbout(me.about);
    setPhone(me.phone);
    setEmail(me.email);
    setShareContact(me.shareContact);
    setDietary(me.dietary);
    setMedical(me.medicalNotes);
    setEmergencyName(me.emergencyName);
    setEmergencyPhone(me.emergencyPhone);
    setArrivalAt(me.arrivalAt);
    setDepartureAt(me.departureAt);
  }

  if (!me) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.mist }}>
        <ScreenHeader title={t('profile.mine')} fallback={`/event/${eventId}`} />
        <EmptyState icon="person-outline" title={t('profile.mine')} body={t('common.loading')} />
      </View>
    );
  }

  const stay = formatStay(me);
  const isOwnerSeat = me.role === 'admin' || Boolean(session?.kind === 'guest' && session.hostAccountId);
  const isStaffSeat = me.role === 'host' || me.role === 'organizer';
  const hasPassword = Boolean(me.passwordHash);

  const changePhoto = async () => {
    try {
      setPhotoError(null);
      const [file] = await pickImages({ multiple: false, square: true });
      if (!file) return;
      setPhotoBusy(true);
      await uploadParticipantAvatar(me.id, file);
    } catch (e) {
      setPhotoError(
        e instanceof Error && e.message === 'permission' ? t('files.permission') : errorMessage(e, t('files.pickError'))
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  const save = async () => {
    try {
      setSaving(true);
      setError(null);
      setSaved(null);
      if (arrivalAt && departureAt && departureAt < arrivalAt) throw new Error(t('profile.departureBeforeArrival'));
      await updateParticipantProfile(me.id, {
        about: about.trim(),
        phone: phone.trim(),
        email: email.trim(),
        shareContact,
        dietary: dietary.trim(),
        medicalNotes: medical.trim(),
        emergencyName: emergencyName.trim(),
        emergencyPhone: emergencyPhone.trim(),
        arrivalAt,
        departureAt,
      });
      setSaved(t('profile.saved'));
    } catch (e) {
      setError(errorMessage(e, t('common.error')));
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async (next: string) => {
    try {
      setPasswordBusy(true);
      setPasswordError(null);
      setPasswordSaved(null);
      if (next && next.length < 4) throw new Error(t('people.passwordMin'));
      await setParticipantPassword(me.id, next);
      setPassword('');
      setPasswordSaved(next ? t('profile.passwordSaved') : t('profile.passwordRemoved'));
    } catch (e) {
      setPasswordError(errorMessage(e, t('common.error')));
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.mist }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader title={t('profile.mine')} fallback={`/event/${eventId}`} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Avatar name={me.displayName} uri={me.avatarUri} size={84} />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.name, { color: colors.oceanDeep }]}>{me.displayName}</Text>
            <View style={styles.badges}>
              <Badge label={t(`roles.${me.role}` as TranslationKey)} tone={me.role === 'member' ? 'ocean' : 'coral'} />
              {me.groupName ? <Badge label={me.groupName} tone="aqua" icon="pricetag-outline" /> : null}
            </View>
            <View style={styles.badges}>
              <Button
                small
                variant="secondary"
                icon="camera-outline"
                label={me.avatarUri ? t('profile.changePhoto') : t('profile.addPhoto')}
                loading={photoBusy}
                onPress={changePhoto}
              />
              {me.avatarUri ? (
                <Button
                  small
                  variant="ghost"
                  label={t('common.remove')}
                  disabled={photoBusy}
                  onPress={() =>
                    updateParticipantProfile(me.id, { avatarUri: null }).catch((e) =>
                      setPhotoError(errorMessage(e, t('common.error')))
                    )
                  }
                />
              ) : null}
            </View>
          </View>
        </View>
        <ErrorText>{photoError}</ErrorText>
        {me.role === 'member' || me.role === 'organizer' ? <Hint>{t('profile.nameHint')}</Hint> : null}

        {stay || me.stayNotes ? (
          <Card>
            <Text style={[styles.cardLabel, { color: colors.inkSoft }]}>{t('home.myStay')}</Text>
            <Text style={[styles.cardValue, { color: colors.ink }]}>{stay || '—'}</Text>
            {me.stayNotes ? <Text style={[styles.cardNote, { color: colors.inkSoft }]}>{me.stayNotes}</Text> : null}
          </Card>
        ) : null}

        <SectionHeader title={t('profile.aboutSection')} />
        <Hint>{t('profile.aboutHint')}</Hint>
        <Field
          multiline
          value={about}
          onChangeText={setAbout}
          placeholder={t('profile.aboutPlaceholder')}
          maxLength={500}
        />

        <SectionHeader title={t('profile.contactSection')} />
        <Label>{t('profile.phone')}</Label>
        <Field value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+40 7…" maxLength={40} />
        <Label>{t('auth.email')}</Label>
        <Field
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={200}
        />
        <View style={{ height: spacing.sm }} />
        <ToggleRow
          title={t('profile.shareContact')}
          subtitle={shareContact ? t('profile.shareContactOn') : t('profile.shareContactOff')}
          value={shareContact}
          onChange={setShareContact}
        />

        <SectionHeader title={t('profile.privateSection')} />
        <Hint>{t('profile.privateHint')}</Hint>
        <Label>{t('profile.dietary')}</Label>
        <Field value={dietary} onChangeText={setDietary} placeholder={t('profile.dietaryHint')} maxLength={500} />
        <Label>{t('profile.medical')}</Label>
        <Field
          multiline
          value={medical}
          onChangeText={setMedical}
          placeholder={t('profile.medicalHint')}
          maxLength={1000}
        />
        <Label>{t('profile.emergencyName')}</Label>
        <Field
          value={emergencyName}
          onChangeText={setEmergencyName}
          placeholder={t('profile.emergencyNameHint')}
          maxLength={120}
        />
        <Label>{t('profile.emergencyPhone')}</Label>
        <Field value={emergencyPhone} onChangeText={setEmergencyPhone} keyboardType="phone-pad" maxLength={40} />

        <SectionHeader title={t('profile.travelSection')} />
        <Label>{t('profile.arrival')}</Label>
        <DateTimeField value={arrivalAt} onChange={setArrivalAt} />
        <Label>{t('profile.departure')}</Label>
        <DateTimeField value={departureAt} onChange={setDepartureAt} />

        <ErrorText>{error}</ErrorText>
        <Notice>{saved}</Notice>
        <Button label={t('profile.save')} loading={saving} onPress={save} />

        {isOwnerSeat ? null : (
          <>
            <SectionHeader title={t('profile.securitySection')} />
            <Hint>
              {isStaffSeat
                ? t('profile.passwordStaffHint')
                : hasPassword
                  ? t('profile.passwordOnHint')
                  : t('profile.passwordOffHint')}
            </Hint>
            <Field
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              placeholder={hasPassword ? t('profile.newPassword') : t('profile.choosePassword')}
              autoCapitalize="none"
            />
            <ErrorText>{passwordError}</ErrorText>
            <Notice>{passwordSaved}</Notice>
            <Button
              variant="secondary"
              icon="lock-closed-outline"
              label={hasPassword ? t('profile.changePassword') : t('profile.setPassword')}
              loading={passwordBusy}
              disabled={!password}
              onPress={() => savePassword(password)}
            />
            {hasPassword && !isStaffSeat ? (
              <Button
                variant="ghost"
                label={t('profile.removePassword')}
                disabled={passwordBusy}
                onPress={() => savePassword('')}
              />
            ) : null}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { ...pageScrollStyle, paddingTop: spacing.md },
  hero: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', marginBottom: spacing.sm },
  name: { fontFamily: fonts.displayMedium, fontSize: 26 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  cardLabel: { fontFamily: fonts.bodyMedium, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
  cardValue: { fontFamily: fonts.bodyBold, fontSize: 17, marginTop: 4 },
  cardNote: { fontFamily: fonts.body, marginTop: 4, lineHeight: 20 },
});
