import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeInUp,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LanguageToggle } from '@/components/LanguageToggle';
import { Button } from '@/components/ui';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { fonts, radii, spacing } from '@/lib/theme';

type SectionKey = 'product' | 'guide' | 'about' | 'features' | 'start';

const GUIDE_ICONS = [
  'person-add-outline',
  'calendar-outline',
  'people-outline',
  'ticket-outline',
] as const;

function FloatingOrb({
  size,
  color,
  top,
  left,
  delay,
  drift,
}: {
  size: number;
  color: string;
  top: number;
  left: number;
  delay: number;
  drift: number;
}) {
  const anim = useSharedValue(0);

  useEffect(() => {
    anim.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 4200, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 4200, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      )
    );
  }, [anim, delay]);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(anim.value, [0, 1], [0, drift]) },
      { scale: interpolate(anim.value, [0, 1], [1, 1.08]) },
    ],
    opacity: interpolate(anim.value, [0, 0.5, 1], [0.35, 0.55, 0.35]),
  }));

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          top,
          left,
        },
        style,
      ]}
    />
  );
}

function GuidePulse() {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withRepeat(
      withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }),
      -1,
      false
    );
  }, [p]);

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(p.value, [0, 1], [1, 1.7]) }],
    opacity: interpolate(p.value, [0, 1], [0.55, 0]),
  }));

  return (
    <View style={styles.pulseWrap}>
      <Animated.View style={[styles.pulseRing, style]} />
      <View style={styles.pulseDot} />
    </View>
  );
}

export default function WelcomeScreen() {
  const router = useRouter();
  const { session, currentAccount, configured } = useApp();
  const { colors, mode, toggleTheme } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isWide = width >= 900;
  const heroHeight = Math.max(460, Math.min(height * 0.78, 640));
  const scrollRef = useRef<{ scrollTo: (opts: { y: number; animated?: boolean }) => void } | null>(
    null
  );
  const sectionY = useRef<Partial<Record<SectionKey, number>>>({});
  const [menuOpen, setMenuOpen] = useState(false);

  const brandReveal = useSharedValue(0);
  useEffect(() => {
    brandReveal.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [brandReveal]);

  const brandStyle = useAnimatedStyle(() => ({
    opacity: brandReveal.value,
    transform: [{ translateY: interpolate(brandReveal.value, [0, 1], [28, 0]) }],
  }));

  if (session?.kind === 'guest') {
    return <Redirect href={`/event/${session.eventId}`} />;
  }

  if (session?.kind === 'member' && currentAccount) {
    return <Redirect href="/member" />;
  }

  const gradient = colors.heroGradient;

  const navItems: { key: SectionKey; label: string }[] = [
    { key: 'product', label: t('welcome.navProduct') },
    { key: 'guide', label: t('welcome.navGuide') },
    { key: 'about', label: t('welcome.navAbout') },
    { key: 'features', label: t('welcome.navFeatures') },
    { key: 'start', label: t('welcome.navContact') },
  ];

  const guideSteps = [
    {
      n: '01',
      title: t('welcome.step1Title'),
      body: t('welcome.step1Body'),
      icon: GUIDE_ICONS[0],
      cue: t('welcome.step1Cue'),
    },
    {
      n: '02',
      title: t('welcome.step2Title'),
      body: t('welcome.step2Body'),
      icon: GUIDE_ICONS[1],
      cue: t('welcome.step2Cue'),
    },
    {
      n: '03',
      title: t('welcome.step3Title'),
      body: t('welcome.step3Body'),
      icon: GUIDE_ICONS[2],
      cue: t('welcome.step3Cue'),
    },
    {
      n: '04',
      title: t('welcome.step4Title'),
      body: t('welcome.step4Body'),
      icon: GUIDE_ICONS[3],
      cue: t('welcome.step4Cue'),
    },
  ];

  const productItems = [
    {
      icon: 'calendar-outline' as const,
      title: t('welcome.product1Title'),
      body: t('welcome.product1Body'),
    },
    {
      icon: 'people-outline' as const,
      title: t('welcome.product2Title'),
      body: t('welcome.product2Body'),
    },
    {
      icon: 'key-outline' as const,
      title: t('welcome.product3Title'),
      body: t('welcome.product3Body'),
    },
  ];

  const featureItems = [
    {
      icon: 'calendar-clear-outline' as const,
      title: t('welcome.featureCalendar'),
      body: t('welcome.featureCalendarBody'),
    },
    {
      icon: 'chatbubbles-outline' as const,
      title: t('welcome.featureChat'),
      body: t('welcome.featureChatBody'),
    },
    {
      icon: 'newspaper-outline' as const,
      title: t('welcome.featureNews'),
      body: t('welcome.featureNewsBody'),
    },
    {
      icon: 'shield-checkmark-outline' as const,
      title: t('welcome.featureRoles'),
      body: t('welcome.featureRolesBody'),
    },
  ];

  const aboutPoints = [
    t('welcome.aboutPoint1'),
    t('welcome.aboutPoint2'),
    t('welcome.aboutPoint3'),
    t('welcome.aboutPoint4'),
  ];

  const rememberSectionY = (key: SectionKey, y: number) => {
    sectionY.current[key] = y;
  };

  const scrollTo = (key: SectionKey) => {
    setMenuOpen(false);
    const y = sectionY.current[key];
    if (y == null) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 72), animated: true });
  };

  const goSignup = () => router.push('/(auth)/signup');
  const goLogin = () => router.push('/(auth)/login');
  const goGuest = () => router.push('/guest/join');

  return (
    <View style={[styles.root, { backgroundColor: colors.mist }]}>
      <View
        style={[
          styles.nav,
          {
            paddingTop: insets.top + 8,
            backgroundColor: colors.mist,
            borderBottomColor: colors.line,
          },
        ]}>
        <View style={[styles.navInner, isWide && styles.navInnerWide]}>
          <Pressable onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}>
            <Text style={[styles.navBrand, { color: colors.oceanDeep }]}>{t('welcome.brand')}</Text>
          </Pressable>

          {isWide ? (
            <View style={styles.navLinks}>
              {navItems.map((item) => (
                <Pressable key={item.key} onPress={() => scrollTo(item.key)} style={styles.navLink}>
                  <Text style={[styles.navLinkText, { color: colors.inkSoft }]}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Pressable
              onPress={() => setMenuOpen((v) => !v)}
              style={[styles.menuBtn, { borderColor: colors.line }]}
              accessibilityLabel="Menu">
              <Ionicons name={menuOpen ? 'close' : 'menu'} size={22} color={colors.ink} />
            </Pressable>
          )}

          <View style={styles.navActions}>
            <Pressable
              onPress={toggleTheme}
              style={[styles.menuBtn, { borderColor: colors.line }]}
              accessibilityLabel={t('eventHeader.theme')}>
              <Ionicons name={mode === 'dark' ? 'sunny-outline' : 'moon-outline'} size={20} color={colors.ink} />
            </Pressable>
            {isWide ? <LanguageToggle /> : null}
            {isWide ? (
              <>
                <Pressable onPress={goLogin} disabled={!configured} style={styles.navGhost}>
                  <Text style={[styles.navGhostText, { color: colors.ocean }]}>{t('welcome.signIn')}</Text>
                </Pressable>
                <Pressable
                  onPress={goSignup}
                  disabled={!configured}
                  style={[styles.navPrimary, { backgroundColor: colors.coral, opacity: configured ? 1 : 0.5 }]}>
                  <Text style={styles.navPrimaryText}>{t('welcome.createAccount')}</Text>
                </Pressable>
              </>
            ) : null}
          </View>
        </View>

        {!isWide && menuOpen ? (
          <View style={[styles.mobileMenu, { borderTopColor: colors.line, backgroundColor: colors.mist }]}>
            {navItems.map((item) => (
              <Pressable key={item.key} onPress={() => scrollTo(item.key)} style={styles.mobileLink}>
                <Text style={[styles.mobileLinkText, { color: colors.ink }]}>{item.label}</Text>
              </Pressable>
            ))}
            <View style={styles.mobileLang}>
              <LanguageToggle />
            </View>
            <Button label={t('welcome.signIn')} variant="secondary" disabled={!configured} onPress={goLogin} />
            <Button label={t('welcome.createAccount')} disabled={!configured} onPress={goSignup} />
          </View>
        ) : null}
      </View>

      <ScrollView
        ref={(node) => {
          scrollRef.current = node;
        }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 48 }}>
        {/* Hero — centered */}
        <View style={[styles.hero, { height: heroHeight, paddingTop: 28 }]}>
          <LinearGradient
            colors={[...gradient]}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <FloatingOrb size={220} color="rgba(255,255,255,0.08)" top={-40} left={-60} delay={0} drift={24} />
          <FloatingOrb
            size={160}
            color="rgba(232,93,76,0.22)"
            top={90}
            left={Math.max(40, width - 220)}
            delay={400}
            drift={-18}
          />
          <FloatingOrb
            size={120}
            color="rgba(61,184,168,0.25)"
            top={heroHeight - 200}
            left={40}
            delay={800}
            drift={16}
          />

          <Animated.View style={[styles.heroInner, brandStyle]}>
            <Text style={styles.brand}>{t('welcome.brand')}</Text>
            <Text style={styles.tagline}>{t('welcome.tagline')}</Text>
            <Text style={styles.heroSupport}>{t('welcome.support')}</Text>

            <View style={styles.ctaRow}>
              <Pressable
                disabled={!configured}
                onPress={goSignup}
                style={({ pressed }) => [
                  styles.ctaPrimary,
                  { opacity: !configured ? 0.5 : pressed ? 0.88 : 1 },
                ]}>
                <Text style={styles.ctaPrimaryText}>{t('welcome.createAccount')}</Text>
              </Pressable>
              <Pressable
                disabled={!configured}
                onPress={goLogin}
                style={({ pressed }) => [
                  styles.ctaGhost,
                  { opacity: !configured ? 0.5 : pressed ? 0.85 : 1 },
                ]}>
                <Text style={styles.ctaGhostText}>{t('welcome.signIn')}</Text>
              </Pressable>
            </View>

            <Pressable disabled={!configured} onPress={goGuest} style={styles.guestLink}>
              <Ionicons name="arrow-forward-circle-outline" size={18} color="#D7F3F1" />
              <Text style={styles.guestLinkText}>{t('welcome.joinGuest')}</Text>
            </Pressable>
          </Animated.View>

          <Animated.View entering={FadeInUp.delay(500).duration(700)} style={styles.scrollCue}>
            <Pressable onPress={() => scrollTo('guide')} style={styles.scrollCueBtn}>
              <GuidePulse />
              <Text style={styles.scrollCueText}>{t('welcome.scrollCue')}</Text>
            </Pressable>
          </Animated.View>
        </View>

        {/* Product */}
        <View
          onLayout={(e) => rememberSectionY('product', e.nativeEvent.layout.y)}
          style={[styles.section, { backgroundColor: colors.mist }]}>
          <View style={styles.sectionInner}>
            <Text style={[styles.eyebrow, { color: colors.aqua }]}>{t('welcome.productEyebrow')}</Text>
            <Text style={[styles.sectionTitle, { color: colors.oceanDeep }]}>{t('welcome.productTitle')}</Text>
            <Text style={[styles.sectionLead, { color: colors.inkSoft }]}>{t('welcome.productLead')}</Text>
            <View style={[styles.grid, isWide && styles.grid3]}>
              {productItems.map((item, i) => (
                <Animated.View
                  key={item.title}
                  entering={FadeInDown.delay(80 + i * 90).duration(450)}
                  style={[styles.featureBlock, { borderColor: colors.line }]}>
                  <Ionicons name={item.icon} size={22} color={colors.ocean} />
                  <Text style={[styles.featureTitle, { color: colors.ink }]}>{item.title}</Text>
                  <Text style={[styles.featureBody, { color: colors.inkSoft }]}>{item.body}</Text>
                </Animated.View>
              ))}
            </View>
          </View>
        </View>

        {/* Guide — always visible, high contrast */}
        <View
          onLayout={(e) => rememberSectionY('guide', e.nativeEvent.layout.y)}
          style={[styles.section, styles.guideSection, { backgroundColor: colors.white }]}>
          <View style={styles.sectionInner}>
            <Text style={[styles.eyebrow, { color: colors.aqua }]}>{t('welcome.guideEyebrow')}</Text>
            <Text style={[styles.sectionTitle, { color: colors.oceanDeep }]}>{t('welcome.guideTitle')}</Text>
            <Text style={[styles.sectionLead, { color: colors.inkSoft }]}>{t('welcome.guideLead')}</Text>

            {!configured ? (
              <View style={[styles.warn, { backgroundColor: colors.coralSoft, borderColor: colors.line }]}>
                <Text style={[styles.warnTitle, { color: colors.ink }]}>{t('welcome.supabaseTitle')}</Text>
                <Text style={[styles.warnBody, { color: colors.inkSoft }]}>{t('welcome.supabaseBody')}</Text>
              </View>
            ) : null}

            <View style={[styles.guideGrid, isWide && styles.guideGridWide]}>
              {guideSteps.map((step, i) => (
                <Animated.View
                  key={step.n}
                  entering={FadeInDown.delay(100 + i * 100).duration(480)}
                  style={[
                    styles.guideStep,
                    {
                      backgroundColor: colors.mist,
                      borderColor: colors.line,
                    },
                  ]}>
                  <View style={styles.guideStepTop}>
                    <View style={[styles.stepNum, { backgroundColor: colors.ocean }]}>
                      <Text style={styles.stepNumText}>{step.n}</Text>
                    </View>
                    <View style={styles.stepCueRow}>
                      <Ionicons name={step.icon} size={15} color={colors.aqua} />
                      <Text style={[styles.stepCue, { color: colors.aqua }]}>{step.cue}</Text>
                    </View>
                  </View>
                  <Text style={[styles.stepTitle, { color: colors.ink }]}>{step.title}</Text>
                  <Text style={[styles.stepText, { color: colors.inkSoft }]}>{step.body}</Text>
                </Animated.View>
              ))}
            </View>
          </View>
        </View>

        {/* About */}
        <View
          onLayout={(e) => rememberSectionY('about', e.nativeEvent.layout.y)}
          style={[styles.section, { backgroundColor: colors.mist }]}>
          <View style={styles.sectionInner}>
            <Text style={[styles.eyebrow, { color: colors.aqua }]}>{t('welcome.aboutEyebrow')}</Text>
            <Text style={[styles.sectionTitle, { color: colors.oceanDeep }]}>{t('welcome.aboutTitle')}</Text>
            <Text style={[styles.sectionLead, { color: colors.inkSoft }]}>{t('welcome.aboutLead')}</Text>
            <View style={styles.aboutList}>
              {aboutPoints.map((point) => (
                <View key={point} style={styles.aboutRow}>
                  <Ionicons name="checkmark-circle" size={20} color={colors.aqua} />
                  <Text style={[styles.aboutText, { color: colors.ink }]}>{point}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        {/* Features */}
        <View
          onLayout={(e) => rememberSectionY('features', e.nativeEvent.layout.y)}
          style={[styles.section, { backgroundColor: colors.white }]}>
          <View style={styles.sectionInner}>
            <Text style={[styles.eyebrow, { color: colors.aqua }]}>{t('welcome.featuresEyebrow')}</Text>
            <Text style={[styles.sectionTitle, { color: colors.oceanDeep }]}>{t('welcome.featuresTitle')}</Text>
            <View style={[styles.grid, isWide && styles.grid2]}>
              {featureItems.map((item, i) => (
                <Animated.View
                  key={item.title}
                  entering={FadeInDown.delay(80 + i * 80).duration(450)}
                  style={[styles.featureBlock, { borderColor: colors.line }]}>
                  <Ionicons name={item.icon} size={22} color={colors.ocean} />
                  <Text style={[styles.featureTitle, { color: colors.ink }]}>{item.title}</Text>
                  <Text style={[styles.featureBody, { color: colors.inkSoft }]}>{item.body}</Text>
                </Animated.View>
              ))}
            </View>
          </View>
        </View>

        {/* Final CTA */}
        <View
          onLayout={(e) => rememberSectionY('start', e.nativeEvent.layout.y)}
          style={styles.ctaBand}>
          <LinearGradient
            colors={[...gradient]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.sectionInner}>
            <Text style={styles.ctaEyebrow}>{t('welcome.ctaEyebrow')}</Text>
            <Text style={styles.ctaBandTitle}>{t('welcome.ctaTitle')}</Text>
            <Text style={styles.ctaBandLead}>{t('welcome.ctaLead')}</Text>
            <View style={styles.guideActions}>
              <Button label={t('welcome.ctaStart')} disabled={!configured} onPress={goSignup} />
              <Button
                label={t('welcome.ctaSignIn')}
                variant="secondary"
                disabled={!configured}
                onPress={goLogin}
              />
              <Button
                label={t('welcome.ctaJoin')}
                variant="ghost"
                disabled={!configured}
                onPress={goGuest}
              />
            </View>
          </View>
        </View>

        <View style={[styles.footer, { borderTopColor: colors.line }]}>
          <Text style={[styles.footerBrand, { color: colors.oceanDeep }]}>{t('welcome.brand')}</Text>
          <Text style={[styles.footerMeta, { color: colors.inkSoft }]}>
            {t('welcome.footerRights', { year: new Date().getFullYear() })}
          </Text>
          <View style={styles.footerLinks}>
            {navItems.map((item) => (
              <Pressable key={item.key} onPress={() => scrollTo(item.key)}>
                <Text style={[styles.footerLink, { color: colors.inkSoft }]}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  nav: {
    zIndex: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingBottom: 10,
  },
  navInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  navInnerWide: { maxWidth: 1120, width: '100%', alignSelf: 'center' },
  navBrand: {
    fontFamily: fonts.display,
    fontSize: 22,
    letterSpacing: -0.5,
  },
  navLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
    justifyContent: 'center',
  },
  navLink: { paddingVertical: 8, paddingHorizontal: 12 },
  navLinkText: { fontFamily: fonts.bodyMedium, fontSize: 14 },
  navActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  navGhost: { paddingVertical: 8, paddingHorizontal: 10 },
  navGhostText: { fontFamily: fonts.bodyBold, fontSize: 14 },
  navPrimary: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radii.md,
  },
  navPrimaryText: { fontFamily: fonts.bodyBold, color: '#fff', fontSize: 14 },
  menuBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileMenu: {
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  mobileLink: { paddingVertical: 12 },
  mobileLinkText: { fontFamily: fonts.bodyBold, fontSize: 16 },
  mobileLang: { marginVertical: 8 },
  hero: {
    width: '100%',
    overflow: 'hidden',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  heroInner: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    maxWidth: 640,
    width: '100%',
    paddingTop: spacing.md,
  },
  brand: {
    fontFamily: fonts.display,
    fontSize: 52,
    letterSpacing: -1.5,
    color: '#FFFFFF',
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  tagline: {
    fontFamily: fonts.displayMedium,
    fontSize: 26,
    lineHeight: 32,
    color: '#D7F3F1',
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  heroSupport: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
    color: 'rgba(255,255,255,0.78)',
    marginBottom: spacing.xl,
    maxWidth: 520,
    textAlign: 'center',
  },
  ctaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: spacing.md,
    justifyContent: 'center',
  },
  ctaPrimary: {
    backgroundColor: '#B88878',
    paddingVertical: 14,
    paddingHorizontal: 22,
    borderRadius: radii.md,
  },
  ctaPrimaryText: {
    fontFamily: fonts.bodyBold,
    color: '#fff',
    fontSize: 16,
  },
  ctaGhost: {
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
    paddingVertical: 14,
    paddingHorizontal: 22,
    borderRadius: radii.md,
  },
  ctaGhostText: {
    fontFamily: fonts.bodyBold,
    color: '#fff',
    fontSize: 16,
  },
  guestLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  guestLinkText: {
    fontFamily: fonts.bodyMedium,
    color: '#D9E3DE',
    fontSize: 15,
  },
  scrollCue: {
    alignItems: 'center',
    gap: 8,
    paddingBottom: spacing.sm,
  },
  scrollCueBtn: { alignItems: 'center', gap: 8 },
  scrollCueText: {
    fontFamily: fonts.bodyMedium,
    color: 'rgba(255,255,255,0.7)',
    fontSize: 13,
  },
  pulseWrap: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#B88878',
  },
  pulseRing: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#B88878',
  },
  section: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xxl,
  },
  guideSection: {
    paddingVertical: spacing.xxl + 8,
  },
  sectionInner: {
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
    alignItems: 'center',
  },
  eyebrow: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  sectionTitle: {
    fontFamily: fonts.displayMedium,
    fontSize: 34,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  sectionLead: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
    marginBottom: spacing.xl,
    maxWidth: 560,
    textAlign: 'center',
  },
  grid: {
    width: '100%',
    gap: spacing.md,
  },
  grid2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  grid3: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  featureBlock: {
    flexGrow: 1,
    flexBasis: 260,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: 8,
  },
  featureTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: 18,
  },
  featureBody: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
  },
  warn: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
    width: '100%',
    maxWidth: 640,
  },
  warnTitle: { fontFamily: fonts.bodyBold, marginBottom: 4 },
  warnBody: { fontFamily: fonts.body, lineHeight: 20 },
  guideGrid: {
    width: '100%',
    gap: spacing.md,
  },
  guideGridWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  guideStep: {
    flexGrow: 1,
    flexBasis: 220,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: 8,
  },
  guideStepTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  stepNum: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { fontFamily: fonts.bodyBold, color: '#fff', fontSize: 13 },
  stepCueRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepCue: { fontFamily: fonts.bodyBold, fontSize: 12, letterSpacing: 0.4 },
  stepTitle: { fontFamily: fonts.bodyBold, fontSize: 18 },
  stepText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  aboutList: { width: '100%', maxWidth: 640, gap: spacing.md },
  aboutRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  aboutText: { flex: 1, fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  ctaBand: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xxl,
    overflow: 'hidden',
  },
  ctaEyebrow: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.7)',
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  ctaBandTitle: {
    fontFamily: fonts.displayMedium,
    fontSize: 34,
    color: '#fff',
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  ctaBandLead: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
    color: 'rgba(255,255,255,0.8)',
    marginBottom: spacing.xl,
    textAlign: 'center',
    maxWidth: 480,
  },
  guideActions: { width: '100%', maxWidth: 420, gap: 4 },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 10,
  },
  footerBrand: { fontFamily: fonts.displayMedium, fontSize: 18 },
  footerMeta: { fontFamily: fonts.body, fontSize: 13 },
  footerLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16 },
  footerLink: { fontFamily: fonts.bodyMedium, fontSize: 13 },
});
