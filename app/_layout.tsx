import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_700Bold,
} from '@expo-google-fonts/dm-sans';
import { Fraunces_600SemiBold, Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import 'react-native-reanimated';

import { AnimatedAtmosphere } from '@/components/AnimatedAtmosphere';
import { AppProvider, useApp } from '@/contexts/AppContext';
import { I18nProvider } from '@/contexts/I18nContext';
import { ThemeProvider, useTheme } from '@/contexts/ThemeContext';

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function RootNavigator() {
  const { ready } = useApp();
  const { colors } = useTheme();

  if (!ready) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.mist,
        }}>
        <AnimatedAtmosphere />
        <ActivityIndicator color={colors.ocean} size="large" />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.mist, width: '100%' }}>
      <AnimatedAtmosphere />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: colors.mist,
            flex: 1,
          },
        }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)/login" />
        <Stack.Screen name="(auth)/signup" />
        <Stack.Screen name="guest/join" />
        <Stack.Screen name="guest/select-user" />
        <Stack.Screen name="member/index" />
        <Stack.Screen name="member/settings" />
        <Stack.Screen name="member/create-event" />
        <Stack.Screen name="member/event/[eventId]" />
        <Stack.Screen name="event/[eventId]" />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
    Fraunces_600SemiBold,
    Fraunces_700Bold,
  });
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), 2500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (fontsLoaded || fontError || timedOut) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [fontsLoaded, fontError, timedOut]);

  if (!fontsLoaded && !fontError && !timedOut) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E5E8E4' }}>
        <ActivityIndicator color="#5A7068" size="large" />
      </View>
    );
  }

  return (
    <ThemeProvider>
      <I18nProvider>
        <AppProvider>
          <RootNavigator />
        </AppProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
