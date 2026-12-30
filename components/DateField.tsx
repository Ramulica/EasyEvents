import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ModalSheet } from '@/components/ui';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import {
  combineDateAndTime,
  formatDisplayDate,
  parseDateInput,
  toDateInputValue,
  toTimeInputValue,
} from '@/lib/dates';
import { useFormat } from '@/lib/format';
import { fonts, radii, spacing } from '@/lib/theme';

export function DateField({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const fmt = useFormat();
  const [open, setOpen] = useState(false);
  const selected = parseDateInput(value) ?? new Date();
  const [cursor, setCursor] = useState(() => startOfMonth(selected));
  const dateLocale = locale === 'ro' ? 'ro-RO' : 'en-GB';

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [cursor]);

  return (
    <>
      <Pressable
        onPress={() => {
          setCursor(startOfMonth(selected));
          setOpen(true);
        }}
        style={[styles.trigger, { backgroundColor: colors.white, borderColor: colors.line }]}>
        <Text style={[styles.triggerText, { color: colors.ink }]}>
          {value ? formatDisplayDate(value, dateLocale) : t('createEvent.pickDate')}
        </Text>
      </Pressable>
      <ModalSheet visible={open} title={t('createEvent.pickDate')} onClose={() => setOpen(false)}>
        <View style={styles.monthRow}>
          <Pressable onPress={() => setCursor((d) => addMonths(d, -1))}>
            <Text style={[styles.nav, { color: colors.ocean }]}>‹</Text>
          </Pressable>
          <Text style={[styles.month, { color: colors.ink }]}>{fmt.monthYear(cursor)}</Text>
          <Pressable onPress={() => setCursor((d) => addMonths(d, 1))}>
            <Text style={[styles.nav, { color: colors.ocean }]}>›</Text>
          </Pressable>
        </View>
        <View style={styles.weekRow}>
          {days.slice(0, 7).map((day) => (
            <Text key={`dow-${day.toISOString()}`} style={[styles.dow, { color: colors.inkSoft }]}>
              {fmt.weekday(day).slice(0, 2)}
            </Text>
          ))}
        </View>
        <View style={styles.grid}>
          {days.map((day) => {
            const active = isSameDay(day, selected);
            const muted = !isSameMonth(day, cursor);
            return (
              <Pressable
                key={day.toISOString()}
                onPress={() => {
                  onChange(toDateInputValue(day));
                  setOpen(false);
                }}
                style={[
                  styles.day,
                  active && { backgroundColor: colors.ocean },
                ]}>
                <Text
                  style={{
                    color: active ? '#fff' : muted ? colors.inkSoft : colors.ink,
                    fontFamily: fonts.bodyMedium,
                  }}>
                  {format(day, 'd')}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ModalSheet>
    </>
  );
}

export function TimeField({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const hours = Array.from({ length: 24 }, (_, i) => `${i}`.padStart(2, '0'));
  const minutes = ['00', '15', '30', '45'];
  const [hh, mm] = (value || '10:00').split(':');

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={[styles.trigger, { backgroundColor: colors.white, borderColor: colors.line }]}>
        <Text style={[styles.triggerText, { color: colors.ink }]}>{value || t('addActivity.pickTime')}</Text>
      </Pressable>
      <ModalSheet visible={open} title={t('addActivity.pickTime')} onClose={() => setOpen(false)}>
        <Text style={[styles.section, { color: colors.inkSoft }]}>{t('addActivity.hour')}</Text>
        <View style={styles.chips}>
          {hours.map((hour) => (
            <Pressable
              key={hour}
              onPress={() => onChange(`${hour}:${mm || '00'}`)}
              style={[
                styles.chip,
                {
                  backgroundColor: hour === hh ? colors.ocean : colors.white,
                  borderColor: colors.line,
                },
              ]}>
              <Text style={{ color: hour === hh ? '#fff' : colors.ink, fontFamily: fonts.bodyMedium }}>{hour}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={[styles.section, { color: colors.inkSoft }]}>{t('addActivity.minute')}</Text>
        <View style={styles.chips}>
          {minutes.map((minute) => (
            <Pressable
              key={minute}
              onPress={() => {
                onChange(`${hh || '10'}:${minute}`);
                setOpen(false);
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: minute === mm ? colors.ocean : colors.white,
                  borderColor: colors.line,
                },
              ]}>
              <Text style={{ color: minute === mm ? '#fff' : colors.ink, fontFamily: fonts.bodyMedium }}>
                {minute}
              </Text>
            </Pressable>
          ))}
        </View>
      </ModalSheet>
    </>
  );
}

/** An optional day + time (e.g. arrival). `value` is an ISO date or null. */
export function DateTimeField({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (next: string | null) => void;
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const current = value ? new Date(value) : null;
  const date = current ? toDateInputValue(current) : '';
  const time = current ? toTimeInputValue(current) : '';

  return (
    <View style={styles.dateTime}>
      <View style={{ flex: 3 }}>
        <DateField
          value={date}
          onChange={(next) => onChange(combineDateAndTime(next, time || '12:00')?.toISOString() ?? null)}
        />
      </View>
      {current ? (
        <>
          <View style={{ flex: 2 }}>
            <TimeField
              value={time}
              onChange={(next) => onChange(combineDateAndTime(date, next)?.toISOString() ?? value)}
            />
          </View>
          <Pressable onPress={() => onChange(null)} hitSlop={8} accessibilityLabel={t('common.clear')}>
            <Ionicons name="close-circle" size={22} color={colors.inkSoft} />
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dateTime: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  trigger: {
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
  },
  triggerText: {
    fontFamily: fonts.body,
    fontSize: 16,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  month: { fontFamily: fonts.bodyBold, fontSize: 16 },
  nav: { fontFamily: fonts.display, fontSize: 28, paddingHorizontal: 8 },
  weekRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.xs },
  dow: { width: 44, textAlign: 'center', fontFamily: fonts.bodyMedium, fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  day: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
  },
  section: { fontFamily: fonts.bodyMedium, marginBottom: spacing.sm, marginTop: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
});
