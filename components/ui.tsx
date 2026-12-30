import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import React from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { toneColor, toneSoft, type IconName, type Tone } from '@/lib/categories';
import { useSignedUrl } from '@/lib/files';
import { fonts, layout, radii, shadows, spacing } from '@/lib/theme';

export function Screen({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  scroll?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.flex, { backgroundColor: 'transparent' }]}>
      <View
        style={[
          styles.screen,
          { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.md },
          style,
        ]}>
        {children}
      </View>
    </View>
  );
}

export function BrandMark({ size = 'lg' }: { size?: 'sm' | 'lg' }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={styles.brandWrap}>
      <Text style={[styles.brand, { color: colors.oceanDeep }, size === 'sm' && styles.brandSm]}>
        EasyEvents
      </Text>
      <Text style={[styles.brandSub, { color: colors.inkSoft }]}>{t('auth.brandSub')}</Text>
    </View>
  );
}

export function Title({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <Text style={[styles.title, { color: colors.ink }]}>{children}</Text>;
}

export function Subtitle({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <Text style={[styles.subtitle, { color: colors.inkSoft }]}>{children}</Text>;
}

export function Label({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <Text style={[styles.label, { color: colors.inkSoft }]}>{children}</Text>;
}

/** Small helper line under a field. */
export function Hint({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <Text style={[styles.hint, { color: colors.inkSoft }]}>{children}</Text>;
}

export function Field(props: TextInputProps) {
  const { colors } = useTheme();
  return (
    <TextInput
      placeholderTextColor={colors.inkSoft}
      {...props}
      style={[
        styles.input,
        {
          backgroundColor: colors.white,
          borderColor: colors.line,
          color: colors.ink,
        },
        props.multiline && styles.inputMultiline,
        props.editable === false && { opacity: 0.6 },
        props.style,
      ]}
    />
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  icon,
  small,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, mode } = useTheme();
  const isDarkText = variant === 'secondary' || variant === 'ghost';
  const primaryBg = mode === 'dark' ? colors.ocean : colors.coral;
  const textColor = isDarkText ? colors.oceanDeep : mode === 'dark' && variant === 'primary' ? colors.mist : '#FFFFFF';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: primaryBg },
        variant === 'secondary' && {
          backgroundColor: colors.white,
          borderWidth: 1,
          borderColor: colors.line,
        },
        variant === 'ghost' && { backgroundColor: 'transparent', borderWidth: 0 },
        variant === 'danger' && { backgroundColor: colors.danger },
        (disabled || loading) && styles.buttonDisabled,
        pressed && styles.buttonPressed,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <View style={styles.buttonInner}>
          {icon ? <Ionicons name={icon} size={small ? 16 : 18} color={textColor} /> : null}
          <Text style={[styles.buttonText, small && styles.buttonTextSmall, { color: textColor }]}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export function Card({
  children,
  style,
  onPress,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const base = [styles.card, { backgroundColor: colors.white, borderColor: colors.line }, style];
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => [...base, pressed && styles.pressed]}>
        {children}
      </Pressable>
    );
  }
  return <View style={base}>{children}</View>;
}

export function Chip({
  label,
  active,
  onPress,
  icon,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: IconName;
}) {
  const { colors, mode } = useTheme();
  const activeText = mode === 'dark' ? colors.mist : '#FFFFFF';
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: Boolean(active) }}
      style={[
        styles.chip,
        {
          backgroundColor: active ? colors.ocean : colors.white,
          borderColor: active ? colors.ocean : colors.line,
        },
      ]}>
      {icon ? <Ionicons name={icon} size={14} color={active ? activeText : colors.inkSoft} /> : null}
      <Text style={[styles.chipText, { color: active ? activeText : colors.ink }]}>{label}</Text>
    </Pressable>
  );
}

export function EmptyState({
  title,
  body,
  icon,
  children,
}: {
  title: string;
  body: string;
  icon?: IconName;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      {icon ? (
        <View style={[styles.emptyIcon, { backgroundColor: colors.aquaSoft }]}>
          <Ionicons name={icon} size={26} color={colors.ocean} />
        </View>
      ) : null}
      <Text style={[styles.emptyTitle, { color: colors.ink }]}>{title}</Text>
      <Text style={[styles.emptyBody, { color: colors.inkSoft }]}>{body}</Text>
      {children}
    </View>
  );
}

export function ErrorText({ children }: { children?: string | null }) {
  const { colors } = useTheme();
  if (!children) return null;
  return <Text style={[styles.error, { color: colors.danger }]}>{children}</Text>;
}

/** Quiet confirmation line ("Saved"). */
export function Notice({ children }: { children?: string | null }) {
  const { colors } = useTheme();
  if (!children) return null;
  return (
    <View style={styles.notice}>
      <Ionicons name="checkmark-circle" size={16} color={colors.success} />
      <Text style={[styles.noticeText, { color: colors.success }]}>{children}</Text>
    </View>
  );
}

/** Shows a photo from a storage path or URL, or the person's initials. */
export function Avatar({
  name,
  uri,
  size = 44,
}: {
  name: string;
  uri?: string | null;
  size?: number;
}) {
  const { colors } = useTheme();
  const url = useSignedUrl(uri);
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.aquaSoft,
        },
      ]}>
      {url ? (
        <Image source={{ uri: url }} style={{ width: size, height: size, borderRadius: size / 2 }} />
      ) : (
        <Text style={[styles.avatarText, { fontSize: size * 0.34, color: colors.oceanDeep }]}>
          {initials || '?'}
        </Text>
      )}
    </View>
  );
}

export function ModalSheet({
  visible,
  title,
  onClose,
  wide,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** Wider card, for tables. */
  wide?: boolean;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.modalCard, wide && styles.modalWide, { backgroundColor: colors.mist }]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.oceanDeep }]}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={[styles.modalClose, { color: colors.aqua }]}>{t('common.close')}</Text>
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function ActionRow({
  title,
  subtitle,
  onPress,
}: {
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={[styles.actionRow, { backgroundColor: colors.white, borderColor: colors.line }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.actionTitle, { color: colors.ink }]}>{title}</Text>
        <Text style={[styles.actionSubtitle, { color: colors.inkSoft }]}>{subtitle}</Text>
      </View>
      <Text style={[styles.actionChevron, { color: colors.inkSoft }]}>›</Text>
    </Pressable>
  );
}

/** Top bar for pages opened from a tab: back arrow, title and an optional action. */
export function ScreenHeader({
  title,
  subtitle,
  fallback,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  /** Where "back" goes when the page was opened directly (e.g. a reloaded browser tab). */
  fallback?: Href;
  onBack?: () => void;
  right?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const goBack = () => {
    if (onBack) return onBack();
    if (router.canGoBack()) router.back();
    else if (fallback) router.replace(fallback);
  };
  return (
    <View
      style={[
        styles.header,
        { paddingTop: insets.top + spacing.sm, backgroundColor: colors.mist, borderBottomColor: colors.line },
      ]}>
      <View style={styles.headerInner}>
        <Pressable
          onPress={goBack}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          style={[styles.headerBack, { backgroundColor: colors.white, borderColor: colors.line }]}>
          <Ionicons name="chevron-back" size={20} color={colors.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.ink }]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.headerSub, { color: colors.inkSoft }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
    </View>
  );
}

export function IconButton({
  icon,
  onPress,
  label,
  tone,
  filled,
  badge,
  disabled,
  size = 40,
}: {
  icon: IconName;
  onPress: () => void;
  /** Read by screen readers. */
  label: string;
  tone?: Tone;
  filled?: boolean;
  badge?: boolean;
  disabled?: boolean;
  size?: number;
}) {
  const { colors, mode } = useTheme();
  const accent = tone ? toneColor(colors, tone) : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.iconButton,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: filled ? accent : colors.white,
          borderColor: filled ? accent : colors.line,
          opacity: disabled ? 0.4 : 1,
        },
        pressed && styles.pressed,
      ]}>
      <Ionicons
        name={icon}
        size={Math.round(size * 0.48)}
        color={filled ? (mode === 'dark' ? colors.mist : '#FFFFFF') : accent}
      />
      {badge ? <View style={[styles.iconBadge, { backgroundColor: colors.coral, borderColor: colors.mist }]} /> : null}
    </Pressable>
  );
}

export function Badge({ label, tone = 'ocean', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const { colors } = useTheme();
  const accent = toneColor(colors, tone);
  return (
    <View style={[styles.badge, { backgroundColor: toneSoft(colors, tone) }]}>
      {icon ? <Ionicons name={icon} size={12} color={accent} /> : null}
      <Text style={[styles.badgeText, { color: accent }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, { color: colors.ink }]}>{title}</Text>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={[styles.sectionAction, { color: colors.coral }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A number with a label, e.g. "42 People". */
export function StatTile({
  value,
  label,
  icon,
  tone = 'ocean',
  onPress,
}: {
  value: string | number;
  label: string;
  icon: IconName;
  tone?: Tone;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${value} ${label}`}
      style={({ pressed }) => [
        styles.stat,
        { backgroundColor: colors.white, borderColor: colors.line },
        pressed && styles.pressed,
      ]}>
      <View style={[styles.statIcon, { backgroundColor: toneSoft(colors, tone) }]}>
        <Ionicons name={icon} size={16} color={toneColor(colors, tone)} />
      </View>
      <Text style={[styles.statValue, { color: colors.ink }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.inkSoft }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A tappable row with an icon, used for menus and settings lists. */
export function ListRow({
  icon,
  title,
  subtitle,
  onPress,
  tone = 'ocean',
  right,
  danger,
  loading,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  tone?: Tone;
  right?: React.ReactNode;
  danger?: boolean;
  loading?: boolean;
}) {
  const { colors } = useTheme();
  const accent = danger ? colors.danger : toneColor(colors, tone);
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress || loading}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      style={({ pressed }) => [
        styles.listRow,
        { backgroundColor: colors.white, borderColor: colors.line },
        pressed && styles.pressed,
      ]}>
      <View style={[styles.listIcon, { backgroundColor: danger ? colors.coralSoft : toneSoft(colors, tone) }]}>
        <Ionicons name={icon} size={18} color={accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.listTitle, { color: danger ? colors.danger : colors.ink }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.listSub, { color: colors.inkSoft }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {loading ? (
        <ActivityIndicator color={colors.ocean} />
      ) : (
        (right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={colors.inkSoft} /> : null))
      )}
    </Pressable>
  );
}

export function ToggleRow({
  title,
  subtitle,
  value,
  onChange,
  disabled,
}: {
  title: string;
  subtitle?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => !disabled && onChange(!value)}
      style={[styles.toggleRow, { backgroundColor: colors.white, borderColor: colors.line }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.listTitle, { color: colors.ink }]}>{title}</Text>
        {subtitle ? <Text style={[styles.listSub, { color: colors.inkSoft }]}>{subtitle}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={title}
        trackColor={{ false: colors.line, true: colors.aqua }}
        thumbColor={value ? colors.ocean : colors.white}
      />
    </Pressable>
  );
}

/** Two or three choices side by side, e.g. Guide | Updates. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; badge?: number }[];
  onChange: (value: T) => void;
}) {
  const { colors, mode } = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: colors.white, borderColor: colors.line }]}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="button"
            accessibilityLabel={option.label}
            accessibilityState={{ selected: active }}
            style={[styles.segment, active && { backgroundColor: colors.ocean }]}>
            <Text
              style={[
                styles.segmentText,
                { color: active ? (mode === 'dark' ? colors.mist : '#FFFFFF') : colors.inkSoft },
              ]}>
              {option.label}
              {option.badge ? ` · ${option.badge}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Soft slide-up as content appears. */
export function FadeIn({
  children,
  delay = 0,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Animated.View entering={FadeInDown.duration(320).delay(delay)} style={style}>
      {children}
    </Animated.View>
  );
}

/** Round "add" button that floats above the bottom of a screen. */
export function Fab({ icon = 'add', label, onPress }: { icon?: IconName; label: string; onPress: () => void }) {
  const { colors, mode } = useTheme();
  const text = mode === 'dark' ? colors.mist : '#FFFFFF';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.fab,
        { backgroundColor: mode === 'dark' ? colors.ocean : colors.coral },
        pressed && styles.pressed,
      ]}>
      <Ionicons name={icon} size={20} color={text} />
      <Text style={[styles.fabText, { color: text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  brandWrap: {
    marginBottom: spacing.lg,
  },
  brand: {
    fontFamily: fonts.display,
    fontSize: 42,
    letterSpacing: -1,
  },
  brandSm: {
    fontSize: 28,
  },
  brandSub: {
    marginTop: spacing.xs,
    fontFamily: fonts.body,
    fontSize: 15,
  },
  title: {
    fontFamily: fonts.displayMedium,
    fontSize: 28,
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
    marginBottom: spacing.lg,
  },
  label: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    marginBottom: spacing.xs,
    marginTop: spacing.sm,
  },
  hint: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    marginTop: spacing.xs,
  },
  input: {
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  inputMultiline: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  button: {
    borderRadius: radii.md,
    paddingVertical: 16,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.md,
  },
  buttonSmall: {
    paddingVertical: 10,
    borderRadius: radii.sm,
    marginTop: 0,
  },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonPressed: {
    transform: [{ scale: 0.98 }],
  },
  buttonText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
  },
  buttonTextSmall: { fontSize: 14 },
  card: {
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    marginBottom: spacing.md,
    ...shadows.soft,
  },
  chip: {
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    marginRight: spacing.sm,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
  },
  empty: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  emptyTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: 18,
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  emptyBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 300,
  },
  error: {
    fontFamily: fonts.bodyMedium,
    marginTop: spacing.sm,
  },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm },
  noticeText: { fontFamily: fonts.bodyMedium },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarText: {
    fontFamily: fonts.bodyBold,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(19, 38, 47, 0.45)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    borderRadius: radii.lg,
    padding: spacing.lg,
    maxHeight: '88%',
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  modalWide: {
    maxWidth: 880,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  modalTitle: {
    fontFamily: fonts.displayMedium,
    fontSize: 24,
    flex: 1,
  },
  modalClose: {
    fontFamily: fonts.bodyBold,
  },
  actionRow: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  actionTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
  },
  actionSubtitle: {
    marginTop: 4,
    fontFamily: fonts.body,
    fontSize: 13,
  },
  actionChevron: {
    fontSize: 28,
    lineHeight: 28,
  },
  header: {
    borderBottomWidth: 1,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  headerInner: {
    width: '100%',
    maxWidth: layout.maxContentWidth - spacing.lg * 2,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
  },
  headerBack: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontFamily: fonts.bodyBold, fontSize: 18 },
  headerSub: { fontFamily: fonts.body, fontSize: 13, marginTop: 1 },
  iconButton: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { fontFamily: fonts.bodyBold, fontSize: 12 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  sectionTitle: { fontFamily: fonts.bodyBold, fontSize: 18, flex: 1 },
  sectionAction: { fontFamily: fonts.bodyBold, fontSize: 14 },
  stat: {
    flex: 1,
    minWidth: 96,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
  },
  statIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  statValue: { fontFamily: fonts.display, fontSize: 24 },
  statLabel: { fontFamily: fonts.bodyMedium, fontSize: 12 },
  listRow: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  listIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listTitle: { fontFamily: fonts.bodyBold, fontSize: 15 },
  listSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, marginTop: 2 },
  toggleRow: {
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  segmented: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: radii.md,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    borderRadius: radii.sm,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: { fontFamily: fonts.bodyBold, fontSize: 14 },
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    ...shadows.soft,
    shadowOpacity: 0.18,
    elevation: 5,
  },
  fabText: { fontFamily: fonts.bodyBold, fontSize: 15 },
});
