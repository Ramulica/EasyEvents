import { differenceInCalendarDays, format, isSameDay, isToday, isTomorrow, isYesterday } from 'date-fns';
import { enGB, ro } from 'date-fns/locale';
import { useMemo } from 'react';

import { useI18n } from '@/contexts/I18nContext';

type DateLike = string | Date;

/** Dates and times in the app's language (24-hour clock). */
export function useFormat() {
  const { locale, t } = useI18n();
  return useMemo(() => {
    const dateLocale = locale === 'ro' ? ro : enGB;
    const f = (value: DateLike, pattern: string) => format(new Date(value), pattern, { locale: dateLocale });

    const dayName = (value: DateLike) => {
      const date = new Date(value);
      if (isToday(date)) return t('common.today');
      if (isTomorrow(date)) return t('common.tomorrow');
      if (isYesterday(date)) return t('common.yesterday');
      return f(date, 'EEE d MMM');
    };

    return {
      time: (value: DateLike) => f(value, 'HH:mm'),
      timeRange: (start: DateLike, end: DateLike) => `${f(start, 'HH:mm')} – ${f(end, 'HH:mm')}`,
      /** "Today", "Tomorrow" or "Sat 4 Jul". */
      day: dayName,
      /** "Sat 4 Jul · 14:30" */
      dayTime: (value: DateLike) => `${dayName(value)} · ${f(value, 'HH:mm')}`,
      weekday: (value: DateLike) => f(value, 'EEE'),
      weekdayLong: (value: DateLike) => f(value, 'EEEE'),
      dayNumber: (value: DateLike) => f(value, 'd'),
      dateLong: (value: DateLike) => f(value, 'd MMMM yyyy'),
      dateShort: (value: DateLike) => f(value, 'd MMM'),
      monthYear: (value: DateLike) => f(value, 'LLLL yyyy'),
      /** "4 – 10 Jul 2026" */
      dateRange: (start: DateLike, end: DateLike) => {
        const a = new Date(start);
        const b = new Date(end);
        if (isSameDay(a, b)) return f(a, 'd MMM yyyy');
        if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
          return `${f(a, 'd')} – ${f(b, 'd MMM yyyy')}`;
        }
        return `${f(a, 'd MMM')} – ${f(b, 'd MMM yyyy')}`;
      },
      /** Short "when" for chat lists: time today, otherwise the day. */
      recent: (value: DateLike) => {
        const date = new Date(value);
        if (isToday(date)) return f(date, 'HH:mm');
        if (isYesterday(date)) return t('common.yesterday');
        if (Math.abs(differenceInCalendarDays(new Date(), date)) < 7) return f(date, 'EEE');
        return f(date, 'd MMM');
      },
    };
  }, [locale, t]);
}
