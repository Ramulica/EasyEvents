import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { pageScrollStyle } from '@/components/ContentColumn';
import { DateField } from '@/components/DateField';
import {
  Button,
  EmptyState,
  ErrorText,
  Field,
  Hint,
  Label,
  ScreenHeader,
  SectionHeader,
} from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { errorMessage } from '@/lib/confirm';
import { parseDateInput, toDateInputValue } from '@/lib/dates';
import { pickImages, useSignedUrl } from '@/lib/files';
import { fonts, radii, spacing } from '@/lib/theme';
import { useEventId } from '@/lib/useEventId';

/** Name, dates, cover photo, and where the event takes place. */
export default function ManageDetailsScreen() {
  const eventId = useEventId();
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const { canManageCurrentEvent, currentEvent, updateEventSettings, updateEventDetails, setEventCover } = useApp();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [venueName, setVenueName] = useState('');
  const [address, setAddress] = useState('');
  const [mapUrl, setMapUrl] = useState('');
  const [infoBody, setInfoBody] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [seededId, setSeededId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);

  const coverUrl = useSignedUrl(currentEvent?.coverPath || null);

  if (currentEvent && seededId !== currentEvent.id) {
    setSeededId(currentEvent.id);
    setName(currentEvent.name);
    setDescription(currentEvent.description);
    setStartsOn(toDateInputValue(new Date(currentEvent.startsAt)));
    setEndsOn(toDateInputValue(new Date(currentEvent.endsAt)));
    setVenueName(currentEvent.venueName);
    setAddress(currentEvent.address);
    setMapUrl(currentEvent.mapUrl);
    setInfoBody(currentEvent.infoBody);
    setContactName(currentEvent.contactName);
    setContactPhone(currentEvent.contactPhone);
  }

  const back = `/event/${eventId}/host` as const;

  if (!currentEvent || !canManageCurrentEvent) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.mist }}>
        <ScreenHeader title={t('manage.details')} fallback={back} />
        <EmptyState icon="lock-closed-outline" title={t('manage.details')} body={t('host.noAccess')} />
      </View>
    );
  }

  const changeCover = async () => {
    try {
      setCoverError(null);
      const [file] = await pickImages({ multiple: false });
      if (!file) return;
      setCoverBusy(true);
      await setEventCover(currentEvent.id, file);
    } catch (e) {
      setCoverError(
        e instanceof Error && e.message === 'permission' ? t('files.permission') : errorMessage(e, t('files.pickError'))
      );
    } finally {
      setCoverBusy(false);
    }
  };

  const save = async () => {
    try {
      setSaving(true);
      setError(null);
      const starts = parseDateInput(startsOn, false);
      const ends = parseDateInput(endsOn, true);
      if (!name.trim()) throw new Error(t('createEvent.nameRequired'));
      if (!starts || !ends) throw new Error(t('createEvent.dateFormat'));
      if (ends < starts) throw new Error(t('createEvent.endAfterStart'));
      await updateEventSettings({
        eventId: currentEvent.id,
        name: name.trim(),
        description: description.trim(),
        startsAt: starts.toISOString(),
        endsAt: ends.toISOString(),
        chatMode: currentEvent.chatMode,
      });
      await updateEventDetails(currentEvent.id, {
        venueName: venueName.trim(),
        address: address.trim(),
        mapUrl: mapUrl.trim(),
        infoBody: infoBody.trim(),
        contactName: contactName.trim(),
        contactPhone: contactPhone.trim(),
      });
      if (router.canGoBack()) router.back();
      else router.replace(back);
    } catch (e) {
      setError(errorMessage(e, t('common.error')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.mist }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader title={t('manage.details')} fallback={back} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.cover, { backgroundColor: colors.aquaSoft, borderColor: colors.line }]}>
          {coverUrl ? (
            <Image source={{ uri: coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <Text style={[styles.coverHint, { color: colors.inkSoft }]}>{t('manage.coverHint')}</Text>
          )}
        </View>
        <View style={styles.coverActions}>
          <Button
            small
            variant="secondary"
            icon="image-outline"
            label={currentEvent.coverPath ? t('manage.changeCover') : t('manage.addCover')}
            loading={coverBusy}
            onPress={changeCover}
          />
          {currentEvent.coverPath ? (
            <Button
              small
              variant="ghost"
              label={t('common.remove')}
              disabled={coverBusy}
              onPress={async () => {
                try {
                  setCoverBusy(true);
                  setCoverError(null);
                  await setEventCover(currentEvent.id, null);
                } catch (e) {
                  setCoverError(errorMessage(e, t('common.error')));
                } finally {
                  setCoverBusy(false);
                }
              }}
            />
          ) : null}
        </View>
        <ErrorText>{coverError}</ErrorText>

        <SectionHeader title={t('manage.basics')} />
        <Label>{t('host.eventName')}</Label>
        <Field value={name} onChangeText={setName} maxLength={120} />
        <Label>{t('createEvent.description')}</Label>
        <Field multiline value={description} onChangeText={setDescription} placeholder={t('manage.descriptionHint')} />
        <View style={styles.dates}>
          <View style={{ flex: 1 }}>
            <Label>{t('createEvent.startDate')}</Label>
            <DateField value={startsOn} onChange={setStartsOn} />
          </View>
          <View style={{ flex: 1 }}>
            <Label>{t('createEvent.endDate')}</Label>
            <DateField value={endsOn} onChange={setEndsOn} />
          </View>
        </View>

        <SectionHeader title={t('info.where')} />
        <Label>{t('manage.venue')}</Label>
        <Field value={venueName} onChangeText={setVenueName} placeholder={t('manage.venueHint')} maxLength={160} />
        <Label>{t('info.address')}</Label>
        <Field value={address} onChangeText={setAddress} maxLength={300} />
        <Label>{t('info.mapUrl')}</Label>
        <Field
          value={mapUrl}
          onChangeText={setMapUrl}
          placeholder="https://maps.app.goo.gl/…"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <Hint>{t('info.mapHint')}</Hint>
        <Label>{t('info.details')}</Label>
        <Field
          multiline
          value={infoBody}
          onChangeText={setInfoBody}
          placeholder={t('manage.arrivalHint')}
          style={{ minHeight: 110 }}
        />

        <SectionHeader title={t('info.contact')} />
        <Hint>{t('manage.contactHint')}</Hint>
        <Label>{t('auth.name')}</Label>
        <Field value={contactName} onChangeText={setContactName} maxLength={120} />
        <Label>{t('profile.phone')}</Label>
        <Field value={contactPhone} onChangeText={setContactPhone} keyboardType="phone-pad" maxLength={40} />

        <ErrorText>{error}</ErrorText>
        <Button label={t('common.save')} loading={saving} onPress={save} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { ...pageScrollStyle, paddingTop: spacing.md },
  cover: {
    height: 160,
    borderRadius: radii.lg,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverHint: { fontFamily: fonts.body, textAlign: 'center', paddingHorizontal: spacing.lg },
  coverActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  dates: { flexDirection: 'row', gap: spacing.sm },
});
