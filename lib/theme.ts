export type ThemeColors = {
  ink: string;
  inkSoft: string;
  mist: string;
  white: string;
  ocean: string;
  oceanDeep: string;
  aqua: string;
  aquaSoft: string;
  coral: string;
  coralSoft: string;
  sand: string;
  line: string;
  success: string;
  danger: string;
  warning: string;
  heroGradient: [string, string, string];
  orbA: string;
  orbB: string;
  orbC: string;
};

/** Soft moss daylight — warm-gray greens, low glare. */
export const lightColors: ThemeColors = {
  ink: '#2C3330',
  inkSoft: '#6A736E',
  mist: '#E5E8E4',
  white: '#F2F4F1',
  ocean: '#5A7068',
  oceanDeep: '#3E4F48',
  aqua: '#6F8B80',
  aquaSoft: '#D9E3DE',
  coral: '#B88878',
  coralSoft: '#EDE3DE',
  sand: '#E2DFD6',
  line: '#CDD4CF',
  success: '#5E9478',
  danger: '#B87474',
  warning: '#B89655',
  heroGradient: ['#5A7068', '#6F8B80', '#B88878'],
  orbA: 'rgba(111, 139, 128, 0.28)',
  orbB: 'rgba(184, 136, 120, 0.22)',
  orbC: 'rgba(226, 223, 214, 0.55)',
};

/** Soft forest dusk — deep green-gray, never stark black/white. */
export const darkColors: ThemeColors = {
  ink: '#DCE2DC',
  inkSoft: '#9AA39B',
  mist: '#171C19',
  white: '#222925',
  ocean: '#8FA88A',
  oceanDeep: '#DCE2DC',
  aqua: '#A3B8A8',
  aquaSoft: '#2A332E',
  coral: '#C4A286',
  coralSoft: '#2C2620',
  sand: '#1E2621',
  line: '#333C36',
  success: '#7BB894',
  danger: '#C88A8A',
  warning: '#C4B06A',
  heroGradient: ['#171C19', '#1E2A24', '#3A4F44'],
  orbA: 'rgba(143, 168, 138, 0.22)',
  orbB: 'rgba(196, 162, 134, 0.16)',
  orbC: 'rgba(58, 79, 68, 0.35)',
};

/** Default light palette for module-level StyleSheets; prefer useTheme() in components. */
export const colors = lightColors;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

/** Comfortable content column for web + phone (not phone-narrow on desktop). */
export const layout = {
  maxContentWidth: 880,
  formMaxWidth: 440,
};

export const radii = {
  sm: 10,
  md: 16,
  lg: 24,
  xl: 32,
};

export const fonts = {
  display: 'Fraunces_700Bold',
  displayMedium: 'Fraunces_600SemiBold',
  body: 'DMSans_400Regular',
  bodyMedium: 'DMSans_500Medium',
  bodyBold: 'DMSans_700Bold',
};

export const shadows = {
  soft: {
    shadowColor: '#2C3330',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
};
