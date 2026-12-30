import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AttachmentList } from '@/components/Attachments';
import { pageScrollStyle } from '@/components/ContentColumn';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Fab,
  FadeIn,
  IconButton,
  Segmented,
} from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { INFO_CATEGORIES, infoCategory, toneColor, toneSoft } from '@/lib/categories';
import { useFormat } from '@/lib/format';
import { linkLabel, openLink, telHref } from '@/lib/links';
import { paramId } from '@/lib/routeParams';
import { mapsHref } from '@/lib/stay';
import { fonts, spacing } from '@/lib/theme';
import type { InfoCard } from '@/lib/types';
import { useEventId } from '@/lib/useEventId';

type Tab = 'guide' | 'updates';

export default function InfoScreen() {
  const eventId = useEventId();
  const router = useRouter();
  const raw = useLocalSearchParams<{ tab?: string }>();
  const { t } = useI18n();
  const { colors } = useTheme();
  const fmt = useFormat();
  const {
    currentEvent,
    canManageCurrentEvent,
    canOrganizeCurrentEvent,
    infoCardsForEvent,
    announcementsForEvent,
    attachmentsFor,
    moveInfoCard,
  } = useApp();

  const requested = paramId(raw.tab) === 'updates' ? 'updates' : paramId(raw.tab) === 'guide' ? 'guide' : null;
  const [tab, setTab] = useState<Tab>(requested ?? 'guide');
  const [seenRequest, setSeenRequest] = useState(requested);
  const [category, setCategory] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);

  // A link such as "see all updates" can switch the tab while this screen stays mounted
  if (requested !== seenRequest) {
    setSeenRequest(requested);
    if (requested) setTab(requested);
  }

  if (!currentEvent) return null;

  const cards = infoCardsForEvent(eventId);
  const updates = announcementsForEvent(eventId);
  const usedCategories = INFO_CATEGORIES.filter((c) => cards.some((card) => card.category === c.id));
  const visibleCards = category ? cards.filter((card) => card.category === category) : cards;

  const mapLink = mapsHref(currentEvent.mapUrl, currentEvent.address);
  const phoneLink = telHref(currentEvent.contactPhone);
  const hasPlace = Boolean(
    currentEvent.venueName || currentEvent.address || currentEvent.infoBody || currentEvent.contactName || phoneLink
  );

  const move = async (card: InfoCard, direction: -1 | 1) => {
    try {
      setMoving(card.id);
      await moveInfoCard(card.id, direction);
    } catch {
      // the list simply stays as it was
    } finally {
      setMoving(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.mist }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll}>
        <Text style={[styles.title, { color: colors.oceanDeep }]}>{t('info.title')}</Text>
        <Text style={[styles.sub, { color: colors.inkSoft }]}>{t('info.sub')}</Text>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'guide', label: t('info.guide') },
            { value: 'updates', label: t('info.updates'), badge: updates.length || undefined },
          ]}
        />
        <View style={{ height: spacing.md }} />

        {tab === 'guide' ? (
          <FadeIn key="guide">
            {hasPlace ? (
              <Card>
                <View style={styles.cardHead}>
                  <View style={[styles.cardIcon, { backgroundColor: colors.coralSoft }]}>
                    <Ionicons name="location-outline" size={18} color={colors.coral} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.kicker, { color: colors.inkSoft }]}>{t('info.where')}</Text>
                    <Text style={[styles.cardTitle, { color: colors.ink }]}>
                      {currentEvent.venueName || currentEvent.address || currentEvent.name}
                    </Text>
                  </View>
                  {canManageCurrentEvent ? (
                    <IconButton
                      icon="create-outline"
                      size={34}
                      label={t('common.edit')}
                      onPress={() => router.push(`/event/${eventId}/manage-details`)}
                    />
                  ) : null}
                </View>
                {currentEvent.venueName && currentEvent.address ? (
                  <Text style={[styles.body, { color: colors.ink }]}>{currentEvent.address}</Text>
                ) : null}
                {currentEvent.infoBody ? (
                  <Text style={[styles.body, { color: colors.ink }]}>{currentEvent.infoBody}</Text>
                ) : null}
                {currentEvent.contactName || phoneLink ? (
                  <Text style={[styles.body, { color: colors.inkSoft }]}>
                    {t('info.contact')}: {[currentEvent.contactName, currentEvent.contactPhone].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
                <View style={styles.actions}>
                  {mapLink ? (
                    <Button small icon="navigate-outline" label={t('info.openMap')} onPress={() => openLink(mapLink)} style={{ flex: 1 }} />
                  ) : null}
                  {phoneLink ? (
                    <Button
                      small
                      variant="secondary"
                      icon="call-outline"
                      label={t('info.call')}
                      onPress={() => openLink(phoneLink)}
                      style={{ flex: 1 }}
                    />
                  ) : null}
                </View>
              </Card>
            ) : null}

            {usedCategories.length > 2 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.filterScroll}
                contentContainerStyle={{ alignItems: 'center' }}>
                <Chip label={t('info.allTopics')} active={!category} onPress={() => setCategory(null)} />
                {usedCategories.map((c) => (
                  <Chip
                    key={c.id}
                    label={t(c.label)}
                    icon={c.icon}
                    active={category === c.id}
                    onPress={() => setCategory(category === c.id ? null : c.id)}
                  />
                ))}
              </ScrollView>
            ) : null}

            {cards.length === 0 && !hasPlace ? (
              <EmptyState
                icon="compass-outline"
                title={t('info.emptyTitle')}
                body={canOrganizeCurrentEvent ? t('info.emptyHostBody') : t('info.emptyBody')}
              />
            ) : null}

            {visibleCards.map((card, index) => {
              const meta = infoCategory(card.category);
              const accent = toneColor(colors, meta.tone);
              return (
                <Card key={card.id}>
                  <View style={styles.cardHead}>
                    <View style={[styles.cardIcon, { backgroundColor: toneSoft(colors, meta.tone) }]}>
                      <Ionicons name={meta.icon} size={18} color={accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.kicker, { color: colors.inkSoft }]}>{t(meta.label)}</Text>
                      <Text style={[styles.cardTitle, { color: colors.ink }]}>{card.title}</Text>
                    </View>
                    {card.pinned ? <Ionicons name="pin" size={16} color={colors.coral} /> : null}
                  </View>
                  {card.body ? (
                    <Text selectable style={[styles.body, { color: colors.ink }]}>
                      {card.body}
                    </Text>
                  ) : null}
                  <AttachmentList attachments={attachmentsFor('info_card', card.id)} />
                  {card.linkUrl ? (
                    <Pressable onPress={() => openLink(card.linkUrl)} style={styles.link} hitSlop={6}>
                      <Ionicons name="link-outline" size={16} color={colors.coral} />
                      <Text style={[styles.linkText, { color: colors.coral }]} numberOfLines={1}>
                        {linkLabel(card.linkUrl)}
                      </Text>
                    </Pressable>
                  ) : null}
                  {canOrganizeCurrentEvent ? (
                    <View style={[styles.tools, { borderTopColor: colors.line }]}>
                      {!category ? (
                        <>
                          <IconButton
                            icon="arrow-up"
                            size={32}
                            label={t('info.moveUp')}
                            disabled={moving === card.id || visibleCards[index - 1]?.pinned !== card.pinned}
                            onPress={() => move(card, -1)}
                          />
                          <IconButton
                            icon="arrow-down"
                            size={32}
                            label={t('info.moveDown')}
                            disabled={moving === card.id || visibleCards[index + 1]?.pinned !== card.pinned}
                            onPress={() => move(card, 1)}
                          />
                        </>
                      ) : null}
                      <View style={{ flex: 1 }} />
                      <Button
                        small
                        variant="ghost"
                        icon="create-outline"
                        label={t('common.edit')}
                        onPress={() =>
                          router.push({ pathname: '/event/[eventId]/info-card', params: { eventId, cardId: card.id } })
                        }
                      />
                    </View>
                  ) : null}
                </Card>
              );
            })}
          </FadeIn>
        ) : (
          <FadeIn key="updates">
            {updates.length === 0 ? (
              <EmptyState
                icon="megaphone-outline"
                title={t('news.emptyTitle')}
                body={canOrganizeCurrentEvent ? t('news.emptyHostBody') : t('news.emptyBody')}
              />
            ) : (
              updates.map((item) => (
                <Card key={item.id}>
                  <View style={styles.cardHead}>
                    <View style={{ flex: 1, gap: 4 }}>
                      {item.pinned ? <Badge label={t('info.pinned')} tone="coral" icon="pin" /> : null}
                      <Text style={[styles.cardTitle, { color: colors.ink }]}>{item.title}</Text>
                      <Text style={[styles.kicker, { color: colors.inkSoft }]}>
                        {fmt.dayTime(item.createdAt)}
                        {item.updatedAt ? ` · ${t('info.edited')}` : ''}
                      </Text>
                    </View>
                    {canOrganizeCurrentEvent ? (
                      <IconButton
                        icon="create-outline"
                        size={34}
                        label={t('common.edit')}
                        onPress={() =>
                          router.push({
                            pathname: '/event/[eventId]/add-news',
                            params: { eventId, announcementId: item.id },
                          })
                        }
                      />
                    ) : null}
                  </View>
                  <Text selectable style={[styles.body, { color: colors.ink }]}>
                    {item.body}
                  </Text>
                  <AttachmentList attachments={attachmentsFor('announcement', item.id)} />
                </Card>
              ))
            )}
          </FadeIn>
        )}
      </ScrollView>

      {canOrganizeCurrentEvent ? (
        <Fab
          label={tab === 'guide' ? t('info.addCard') : t('news.post')}
          onPress={() =>
            router.push(tab === 'guide' ? `/event/${eventId}/info-card` : `/event/${eventId}/add-news`)
          }
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { ...pageScrollStyle },
  title: { fontFamily: fonts.displayMedium, fontSize: 28 },
  sub: { fontFamily: fonts.body, marginTop: 4, marginBottom: spacing.md, lineHeight: 20 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cardIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontFamily: fonts.bodyMedium, fontSize: 12 },
  cardTitle: { fontFamily: fonts.bodyBold, fontSize: 17, marginTop: 1 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, marginTop: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm },
  linkText: { fontFamily: fonts.bodyBold, fontSize: 14, flexShrink: 1 },
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  filterScroll: { flexGrow: 0, flexShrink: 0, marginBottom: spacing.sm },
});
