import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { useTheme } from '@/contexts/ThemeContext';
import { fonts, radii, spacing } from '@/lib/theme';

export type SelectOption<T extends string> = {
  value: T;
  label: string;
};

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder,
}: {
  label?: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);

  return (
    <View style={styles.wrap}>
      {label ? <Text style={[styles.label, { color: colors.inkSoft }]}>{label}</Text> : null}
      <Pressable
        onPress={() => setOpen(true)}
        style={[
          styles.trigger,
          { backgroundColor: colors.white, borderColor: colors.line },
        ]}>
        <Text style={[styles.triggerText, { color: colors.ink }]} numberOfLines={1}>
          {current?.label ?? placeholder ?? '—'}
        </Text>
        <Ionicons name="chevron-down" size={18} color={colors.inkSoft} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
          <View style={[styles.sheet, { backgroundColor: colors.mist, borderColor: colors.line }]}>
            {label ? (
              <Text style={[styles.sheetTitle, { color: colors.oceanDeep }]}>{label}</Text>
            ) : null}
            {options.map((option) => {
              const active = option.value === value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  style={[
                    styles.option,
                    {
                      backgroundColor: active ? colors.ocean : colors.white,
                      borderColor: active ? colors.ocean : colors.line,
                    },
                  ]}>
                  <Text style={[styles.optionText, { color: active ? '#fff' : colors.ink }]}>
                    {option.label}
                  </Text>
                  {active ? <Ionicons name="checkmark" size={18} color="#fff" /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function MultiSelectField<T extends string>({
  label,
  values,
  options,
  onChange,
  emptyLabel,
  summaryLabel,
  applyLabel,
}: {
  label: string;
  values: T[];
  options: SelectOption<T>[];
  onChange: (values: T[]) => void;
  emptyLabel: string;
  summaryLabel: (count: number) => string;
  applyLabel: string;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<T[]>(values);

  const summary =
    values.length === 0 || values.length === options.length
      ? emptyLabel
      : summaryLabel(values.length);

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: colors.inkSoft }]}>{label}</Text>
      <Pressable
        onPress={() => {
          setDraft(values.length === 0 ? options.map((o) => o.value) : values);
          setOpen(true);
        }}
        style={[
          styles.trigger,
          { backgroundColor: colors.white, borderColor: colors.line },
        ]}>
        <Text style={[styles.triggerText, { color: colors.ink }]} numberOfLines={1}>
          {summary}
        </Text>
        <Ionicons name="funnel-outline" size={16} color={colors.inkSoft} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
          <View style={[styles.sheet, { backgroundColor: colors.mist, borderColor: colors.line }]}>
            <Text style={[styles.sheetTitle, { color: colors.oceanDeep }]}>{label}</Text>
            {options.map((option) => {
              const active = draft.includes(option.value);
              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    setDraft((prev) =>
                      prev.includes(option.value)
                        ? prev.filter((v) => v !== option.value)
                        : [...prev, option.value]
                    );
                  }}
                  style={[
                    styles.option,
                    {
                      backgroundColor: active ? colors.ocean : colors.white,
                      borderColor: active ? colors.ocean : colors.line,
                    },
                  ]}>
                  <Text style={[styles.optionText, { color: active ? '#fff' : colors.ink }]}>
                    {option.label}
                  </Text>
                  <Ionicons
                    name={active ? 'checkbox' : 'square-outline'}
                    size={18}
                    color={active ? '#fff' : colors.inkSoft}
                  />
                </Pressable>
              );
            })}
            <View style={styles.sheetActions}>
              <Button
                label={emptyLabel}
                variant="ghost"
                onPress={() => setDraft(options.map((o) => o.value))}
              />
              <Button
                label={applyLabel}
                onPress={() => {
                  const next =
                    draft.length === 0 || draft.length === options.length ? [] : draft;
                  onChange(next);
                  setOpen(false);
                }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
  },
  trigger: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  triggerText: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 18, 22, 0.55)',
    justifyContent: 'flex-end',
    padding: spacing.lg,
  },
  sheet: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm,
    maxHeight: '70%',
  },
  sheetTitle: {
    fontFamily: fonts.displayMedium,
    fontSize: 22,
    marginBottom: spacing.sm,
  },
  option: {
    borderWidth: 1,
    borderRadius: radii.md,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  optionText: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    flex: 1,
  },
  sheetActions: {
    marginTop: spacing.sm,
    gap: 4,
  },
});
