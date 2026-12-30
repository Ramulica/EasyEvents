import { addDays, differenceInCalendarDays, isSameDay } from 'date-fns';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { AttachmentList, FilePickerField } from '@/components/Attachments';
import { pageScrollStyle } from '@/components/ContentColumn';
import { DateField, TimeField } from '@/components/DateField';
import {
  Button,
  Chip,
  EmptyState,
  ErrorText,
  Field,
  Hint,
  Label,
  ScreenHeader,
  ToggleRow,
} from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { ACTIVITY_CATEGORIES } from '@/lib/categories';
import { errorMessage, showMessage } from '@/lib/confirm';
import { combineDateAndTime, parseDateInput, toDateInputValue, toTimeInputValue } from '@/lib/dates';
import type { PickedFile } from '@/lib/files';
import { paramId } from '@/lib/routeParams';
import { spacing } from '@/lib/theme';
import { useEventId } from '@/lib/useEventId';

const MAX_REPEATS = 31;

export default function ActivityFormScreen() {
  const eventId = useEventId();
  const raw = useLocalSearchParams<{ activityId?: string; day?: string }>();
  const activityId = paramId(raw.activityId) || null;
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const {
    canOrganizeCurrentEvent,
    currentEvent,
    data,
    saveActivity,
    reload,
    attachmentsFor,
    addAttachment,
    deleteAttachment,
  } = useApp();

  const existing = activityId ? data.activities.find((a) => a.id === activityId) : undefined;

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('general');
  const [location, setLocation] = useState('');
  const [meetingPoint, setMeetingPoint] = useState('');
  const [description, setDescription] = useState('');
  const [bring, setBring] = useState('');
  const [leader, setLeader] = useState('');
  const [capacity, setCapacity] = useState('');
  const [requiresBooking, setRequiresBooking] = useState(true);
  const [date, setDate] = useState(() => {
    const day = paramId(raw.day);
    if (day && parseDateInput(day)) return day;
    const today = new Date();
    const start = currentEvent ? new Date(currentEvent.startsAt) : today;
    return toDateInputValue(start > today ? start : today);
  });
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [otherEndDay, setOtherEndDay] = useState(false);
  const [endDate, setEndDate] = useState(date);
  const [repeat, setRepeat] = useState(false);
  const [notify, setNotify] = useState(!activityId);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [seededId, setSeededId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (existing && seededId !== existing.id) {
    const start = new Date(existing.startsAt);
    const end = new Date(existing.endsAt);
    setSeededId(existing.id);
    setTitle(existing.title);
    setCategory(existing.category);
    setLocation(existing.location);
    setMeetingPoint(existing.meetingPoint);
    setDescription(existing.description);
    setBring(existing.bring);
    setLeader(existing.leader);
    setCapacity(existing.capacity != null ? String(existing.capacity) : '');
    setRequiresBooking(existing.requiresBooking);
    setDate(toDateInputValue(start));
    setStartTime(toTimeInputValue(start));
    setEndTime(toTimeInputValue(end));
    setEndDate(toDateInputValue(end));
    // Ending after midnight is handled automatically; anything longer needs its own end date
    setOtherEndDay(differenceInCalendarDays(end, start) > 1 || (!isSameDay(start, end) && end.getHours() >= start.getHours()));
  }

  const back = `/event/${eventId}/calendar` as const;

  if (!canOrganizeCurrentEvent || (activityId && !existing)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.mist }}>
        <ScreenHeader title={t('host.addActivity')} fallback={back} />
        <EmptyState
          icon="lock-closed-outline"
          title={t('host.addActivity')}
          body={canOrganizeCurrentEvent ? t('activity.goneBody') : t('addActivity.denied')}
        />
      </View>
    );
  }

  const times = () => {
    const starts = combineDateAndTime(date, startTime);
    let ends = combineDateAndTime(otherEndDay ? endDate : date, endTime);
    if (!starts || !ends) return null;
    // 22:00 – 01:00 means it ends the next day
    if (!otherEndDay && ends <= starts) ends = addDays(ends, 1);
    return { starts, ends };
  };
  const preview = times();
  const endsNextDay = Boolean(preview && !otherEndDay && !isSameDay(preview.starts, preview.ends));
  const eventEnd = currentEvent ? new Date(currentEvent.endsAt) : null;
  const repeatDays =
    preview && eventEnd
      ? Math.min(MAX_REPEATS, Math.max(0, differenceInCalendarDays(eventEnd, preview.starts)))
      : 0;
  const saved = existing ? attachmentsFor('activity', existing.id) : [];

  const submit = async () => {
    try {
      setLoading(true);
      setError(null);
      if (!title.trim()) throw new Error(t('addActivity.titleRequired'));
      const range = times();
      if (!range) throw new Error(t('addActivity.timeFormat'));
      if (range.ends <= range.starts) throw new Error(t('addActivity.endAfterStart'));
      const limit = capacity.trim() ? Number(capacity) : null;
      if (limit != null && (!Number.isInteger(limit) || limit < 1)) throw new Error(t('addActivity.capacityInvalid'));

      const input = {
        title: title.trim(),
        description: description.trim(),
        location: location.trim(),
        startsAt: range.starts.toISOString(),
        endsAt: range.ends.toISOString(),
        capacity: requiresBooking ? limit : null,
        category,
        meetingPoint: meetingPoint.trim(),
        bring: bring.trim(),
        leader: leader.trim(),
        requiresBooking,
      };
      const activity = await saveActivity(eventId, activityId, input, { notify, skipReload: true });

      if (!activityId && repeat) {
        for (let offset = 1; offset <= repeatDays; offset += 1) {
          await saveActivity(
            eventId,
            null,
            {
              ...input,
              startsAt: addDays(range.starts, offset).toISOString(),
              endsAt: addDays(range.ends, offset).toISOString(),
            },
            { notify: false, skipReload: true }
          );
        }
      }

      let failed = 0;
      for (const file of files) {
        try {
          await addAttachment({ eventId, ownerType: 'activity', ownerId: activity.id, file });
        } catch {
          failed += 1;
        }
      }
      await reload(['activities', 'bookings']);
      if (failed > 0) showMessage(t('files.someFailed', { count: failed }));
      if (router.canGoBack()) router.back();
      else router.replace(back);
    } catch (e) {
      setError(errorMessage(e, t('common.error')));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.mist }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader
        title={activityId ? t('activity.edit') : t('host.addActivity')}
        subtitle={currentEvent?.name}
        fallback={back}
      />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Label>{t('addActivity.titleLabel')}</Label>
        <Field value={title} onChangeText={setTitle} placeholder={t('addActivity.titleHint')} maxLength={120} />

        <Label>{t('addActivity.type')}</Label>
        <View style={styles.chips}>
          {ACTIVITY_CATEGORIES.map((c) => (
            <Chip key={c.id} label={t(c.label)} icon={c.icon} active={category === c.id} onPress={() => setCategory(c.id)} />
          ))}
        </View>

        <Label>{t('addActivity.date')}</Label>
        <DateField value={date} onChange={setDate} />
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Label>{t('addActivity.starts')}</Label>
            <TimeField value={startTime} onChange={setStartTime} />
          </View>
          <View style={{ flex: 1 }}>
            <Label>{t('addActivity.ends')}</Label>
            <TimeField value={endTime} onChange={setEndTime} />
          </View>
        </View>
        {endsNextDay ? <Hint>{t('addActivity.endsNextDay')}</Hint> : null}
        {otherEndDay ? (
          <>
            <Label>{t('addActivity.endDate')}</Label>
            <DateField value={endDate} onChange={setEndDate} />
          </>
        ) : null}

        <Label>{t('addActivity.location')}</Label>
        <Field value={location} onChangeText={setLocation} placeholder={t('addActivity.locationHint')} maxLength={160} />
        <Label>{t('activity.meetingPoint')}</Label>
        <Field
          value={meetingPoint}
          onChangeText={setMeetingPoint}
          placeholder={t('addActivity.meetingHint')}
          maxLength={160}
        />
        <Label>{t('addActivity.description')}</Label>
        <Field multiline value={description} onChangeText={setDescription} placeholder={t('addActivity.descriptionHint')} />
        <Label>{t('activity.bring')}</Label>
        <Field value={bring} onChangeText={setBring} placeholder={t('addActivity.bringHint')} maxLength={300} />
        <Label>{t('activity.leader')}</Label>
        <Field value={leader} onChangeText={setLeader} placeholder={t('addActivity.leaderHint')} maxLength={120} />

        <View style={{ height: spacing.md }} />
        <ToggleRow
          title={t('addActivity.needsBooking')}
          subtitle={requiresBooking ? t('addActivity.needsBookingOn') : t('addActivity.needsBookingOff')}
          value={requiresBooking}
          onChange={setRequiresBooking}
        />
        {requiresBooking ? (
          <>
            <Label>{t('addActivity.capacity')}</Label>
            <Field
              keyboardType="number-pad"
              value={capacity}
              onChangeText={(value) => setCapacity(value.replace(/[^0-9]/g, ''))}
              placeholder={t('addActivity.capacityHint')}
              maxLength={4}
            />
            <Hint>{t('addActivity.capacityNote')}</Hint>
            <View style={{ height: spacing.md }} />
          </>
        ) : null}
        {!activityId && repeatDays > 0 ? (
          <ToggleRow
            title={t('addActivity.repeat')}
            subtitle={t('addActivity.repeatHint', { count: repeatDays + 1 })}
            value={repeat}
            onChange={setRepeat}
          />
        ) : null}
        <ToggleRow
          title={activityId ? t('addActivity.notifyChange') : t('addActivity.notify')}
          subtitle={activityId ? t('addActivity.notifyChangeHint') : t('addActivity.notifyHint')}
          value={notify}
          onChange={setNotify}
        />

        <Label>{t('files.title')}</Label>
        <AttachmentList
          attachments={saved}
          onRemove={(attachment) => deleteAttachment(attachment.id).catch((e) => setError(errorMessage(e, t('common.error'))))}
        />
        <FilePickerField files={files} onChange={setFiles} disabled={loading} />

        <ErrorText>{error}</ErrorText>
        <Button
          label={activityId ? t('common.save') : t('addActivity.publish')}
          loading={loading}
          onPress={submit}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { ...pageScrollStyle, paddingTop: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  row: { flexDirection: 'row', gap: spacing.md },
});
