import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, ErrorText, Hint, Label, ModalSheet } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { errorMessage, showMessage } from '@/lib/confirm';
import { pickCsv, readPickedText } from '@/lib/files';
import {
  fieldsFromPerson,
  GUEST_COLUMNS,
  planGuestImport,
  readGuestFile,
  type GuestColumn,
  type GuestFields,
  type GuestImportRow,
} from '@/lib/guestImport';
import type { TranslationKey } from '@/lib/i18n';
import { fonts, radii, spacing } from '@/lib/theme';
import type { Participant } from '@/lib/types';

const MAX_BYTES = 2 * 1024 * 1024;
const COL_WIDTH: Partial<Record<GuestColumn, number>> = {
  name: 140,
  dietary: 150,
  medical: 150,
  notes: 160,
  emergencyName: 140,
};

function colWidth(column: GuestColumn) {
  return COL_WIDTH[column] ?? 112;
}

function reasonKey(reason: GuestImportRow['reason']): TranslationKey | null {
  if (reason === 'ambiguous') return 'people.importAmbiguous';
  if (reason === 'duplicate') return 'people.importDuplicate';
  if (reason === 'noName') return 'people.importNoName';
  if (reason === 'limit') return 'people.importLimit';
  return null;
}

function actionKey(action: GuestImportRow['action']): TranslationKey {
  if (action === 'add') return 'people.importNew';
  if (action === 'update') return 'people.importUpdated';
  if (action === 'same') return 'people.importSame';
  return 'people.importSkipped';
}

export function GuestImportSheet({
  visible,
  onClose,
  eventId,
  people,
  maxPeople,
}: {
  visible: boolean;
  onClose: () => void;
  eventId: string;
  people: Participant[];
  maxPeople: number | null;
}) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const { applyGuestImport } = useApp();

  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<GuestImportRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setFileName(null);
    setRows(null);
    setError(null);
    setPicking(false);
    setSaving(false);
  };

  const close = () => {
    if (saving) return;
    reset();
    onClose();
  };

  const currentRows = useMemo(
    () =>
      [...people]
        .sort((a, b) => a.displayName.localeCompare(b.displayName))
        .map((person) => ({
          id: person.id,
          fields: fieldsFromPerson(
            person,
            t(`roles.${person.role}` as TranslationKey),
            t('common.yes'),
            t('common.no')
          ),
        })),
    [people, t]
  );

  const counts = useMemo(() => {
    const list = rows ?? [];
    return {
      added: list.filter((row) => row.action === 'add').length,
      updated: list.filter((row) => row.action === 'update').length,
      same: list.filter((row) => row.action === 'same').length,
      skipped: list.filter((row) => row.action === 'skip').length,
    };
  }, [rows]);

  const changeCount = counts.added + counts.updated;

  const chooseFile = async () => {
    try {
      setPicking(true);
      setError(null);
      const file = await pickCsv();
      if (!file) return;
      if (file.size != null && file.size > MAX_BYTES) throw new Error(t('people.importTooBig'));
      if (/\.(xlsx|xls|ods)$/i.test(file.name)) throw new Error(t('people.importBadFile'));
      const text = await readPickedText(file);
      let fileRows: GuestFields[];
      try {
        fileRows = readGuestFile(text);
      } catch (parseError) {
        const code = parseError instanceof Error ? parseError.message : '';
        throw new Error(code === 'empty' ? t('people.importEmpty') : t('people.importBadFile'));
      }
      if (!fileRows.length) throw new Error(t('people.importEmpty'));
      setFileName(file.name);
      setRows(
        planGuestImport(fileRows, people, {
          roleLabel: (person) => t(`roles.${person.role}` as TranslationKey),
          yes: t('common.yes'),
          no: t('common.no'),
          maxPeople,
        })
      );
    } catch (e) {
      setRows(null);
      setFileName(null);
      setError(errorMessage(e, t('common.error')));
    } finally {
      setPicking(false);
    }
  };

  const apply = async () => {
    if (!rows || changeCount === 0) return;
    try {
      setSaving(true);
      setError(null);
      const result = await applyGuestImport(eventId, rows);
      reset();
      onClose();
      showMessage(t('people.importTitle'), t('people.importDone', result));
    } catch (e) {
      setError(errorMessage(e, t('common.error')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet visible={visible} title={t('people.importTitle')} onClose={close} wide>
      <Hint>{t('people.importHint')}</Hint>
      <View style={{ height: spacing.sm }} />
      <Button
        label={rows ? t('people.importAgain') : t('people.importPick')}
        icon="cloud-upload-outline"
        variant={rows ? 'secondary' : 'primary'}
        loading={picking}
        disabled={saving}
        onPress={chooseFile}
      />
      {fileName ? (
        <Text style={[styles.fileName, { color: colors.inkSoft }]} numberOfLines={1}>
          {fileName}
        </Text>
      ) : null}
      <ErrorText>{error}</ErrorText>

      {rows ? (
        <>
          <Text style={[styles.summary, { color: colors.ink }]}>
            {t('people.importSummary', counts)}
          </Text>
          <Hint>{t('people.importNote')}</Hint>
          <View style={{ height: spacing.sm }} />
          <Button
            label={changeCount ? t('people.importApply', { count: changeCount }) : t('people.importNothing')}
            icon="checkmark-outline"
            loading={saving}
            disabled={changeCount === 0 || picking}
            onPress={apply}
          />

          <Label>{t('people.importNow')}</Label>
          <GuestTable
            headers={GUEST_COLUMNS.map((column) => t(`report.${column}` as TranslationKey))}
            rows={currentRows.map(({ id, fields }) => ({
              key: id,
              cells: GUEST_COLUMNS.map((column) => fields[column]),
            }))}
          />

          <Label>{t('people.importFile')}</Label>
          <GuestTable
            headers={[t('report.status'), ...GUEST_COLUMNS.map((column) => t(`report.${column}` as TranslationKey))]}
            rows={rows.map((row) => {
              const reason = reasonKey(row.reason);
              const status = reason ? `${t(actionKey(row.action))} · ${t(reason)}` : t(actionKey(row.action));
              return {
                key: `${row.line}-${row.incoming.name}`,
                cells: [status, ...GUEST_COLUMNS.map((column) => row.incoming[column])],
                highlight: [false, ...GUEST_COLUMNS.map((column) => row.changed.includes(column))],
              };
            })}
            statusWide
          />
        </>
      ) : null}
    </ModalSheet>
  );
}

function GuestTable({
  headers,
  rows,
  statusWide,
}: {
  headers: string[];
  rows: { key: string; cells: string[]; highlight?: boolean[] }[];
  statusWide?: boolean;
}) {
  const { colors } = useTheme();
  const widths = headers.map((_, index) => {
    if (statusWide && index === 0) return 220;
    const column = GUEST_COLUMNS[statusWide ? index - 1 : index];
    return column ? colWidth(column) : 112;
  });

  return (
    <ScrollView
      horizontal
      nestedScrollEnabled
      showsHorizontalScrollIndicator
      style={[styles.tableWrap, { borderColor: colors.line, backgroundColor: colors.white }]}>
      <View>
        <View style={[styles.tr, { backgroundColor: colors.aquaSoft, borderBottomColor: colors.line }]}>
          {headers.map((header, index) => (
            <Text
              key={`${header}-${index}`}
              style={[styles.th, { width: widths[index], color: colors.oceanDeep }]}
              numberOfLines={2}>
              {header}
            </Text>
          ))}
        </View>
        {rows.map((row) => (
          <View key={row.key} style={[styles.tr, { borderBottomColor: colors.line }]}>
            {row.cells.map((cell, index) => (
              <Text
                key={`${row.key}-${index}`}
                style={[
                  styles.td,
                  {
                    width: widths[index],
                    color: colors.ink,
                    backgroundColor: row.highlight?.[index] ? colors.coralSoft : 'transparent',
                  },
                ]}
                numberOfLines={statusWide && index === 0 ? 3 : 2}>
                {cell || '—'}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fileName: {
    fontFamily: fonts.body,
    fontSize: 13,
    marginTop: spacing.sm,
  },
  summary: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  tableWrap: {
    borderWidth: 1,
    borderRadius: radii.md,
    marginBottom: spacing.md,
  },
  tr: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  th: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  td: {
    fontFamily: fonts.body,
    fontSize: 12,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
});
