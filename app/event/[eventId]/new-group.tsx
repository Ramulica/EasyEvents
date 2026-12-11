import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { scrollContentStyle } from '@/components/ContentColumn';
import { Avatar, Button, ErrorText, Field, Label } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import type { TranslationKey } from '@/lib/i18n';
import { fonts, radii, spacing } from '@/lib/theme';
import { useEventId } from '@/lib/useEventId';

export default function NewGroupScreen() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const router = useRouter();
  const eventId = useEventId();
  const {
    canOrganizeCurrentEvent,
    currentParticipant,
    participantsForEvent,
    createGroupChat,
  } = useApp();

  const [title, setTitle] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const people = useMemo(() => {
    const q = search.trim().toLowerCase();
    return participantsForEvent(eventId).filter((p) => {
      if (p.id === currentParticipant?.id) return false;
      if (!q) return true;
      return p.displayName.toLowerCase().includes(q) || p.chatId.includes(q);
    });
  }, [currentParticipant?.id, eventId, participantsForEvent, search]);

  if (!canOrganizeCurrentEvent) {
    return <Redirect href={`/event/${eventId}/chat`} />;
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.mist }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.line, backgroundColor: colors.white }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </Pressable>
        <Text style={[styles.heading, { color: colors.ink }]}>{t('newGroup.title')}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <Label>{t('newGroup.name')}</Label>
        <Field value={title} onChangeText={setTitle} placeholder="e.g. Cabin A" />
        <Label>{t('newGroup.searchPeople')}</Label>
        <Field value={search} onChangeText={setSearch} placeholder={t('manageEvent.search')} />
        <Text style={[styles.meta, { color: colors.inkSoft }]}>
          {t('newGroup.selected', { count: selected.length })}
        </Text>

        {people.map((person) => {
          const active = selected.includes(person.id);
          return (
            <Pressable
              key={person.id}
              onPress={() =>
                setSelected((prev) =>
                  active ? prev.filter((id) => id !== person.id) : [...prev, person.id]
                )
              }
              style={[
                styles.row,
                {
                  backgroundColor: active ? colors.ocean : colors.white,
                  borderColor: colors.line,
                },
              ]}>
              <Avatar name={person.displayName} uri={person.avatarUri} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: active ? '#fff' : colors.ink, fontFamily: fonts.bodyBold }}>
                  {person.displayName}
                </Text>
                <Text style={{ color: active ? 'rgba(255,255,255,0.8)' : colors.inkSoft }}>
                  {t(`roles.${person.role}` as TranslationKey)}
                </Text>
              </View>
              {active ? <Ionicons name="checkmark-circle" size={22} color="#fff" /> : null}
            </Pressable>
          );
        })}

        <ErrorText>{error}</ErrorText>
        <Button
          label={t('newGroup.create')}
          loading={loading}
          onPress={async () => {
            try {
              setLoading(true);
              setError(null);
              if (!title.trim()) throw new Error(t('newGroup.nameRequired'));
              if (selected.length === 0) throw new Error(t('newGroup.selectOne'));
              const id = await createGroupChat(title.trim(), selected);
              router.replace({
                pathname: '/event/[eventId]/conversation/[conversationId]',
                params: { eventId, conversationId: id },
              });
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Could not create group');
            } finally {
              setLoading(false);
            }
          }}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    paddingTop: 52,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  backBtn: { padding: 4 },
  heading: { fontFamily: fonts.bodyBold, fontSize: 18, flex: 1 },
  scroll: { ...scrollContentStyle },
  meta: { fontFamily: fonts.body, marginBottom: spacing.sm },
  row: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
});
