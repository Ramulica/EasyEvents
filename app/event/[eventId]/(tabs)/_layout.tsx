import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EventHeader } from '@/components/EventHeader';
import { useApp } from '@/contexts/AppContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import { fonts } from '@/lib/theme';

function TabIcon({
  name,
  color,
  size,
  count = 0,
}: {
  name: keyof typeof Ionicons.glyphMap;
  color: string;
  size: number;
  count?: number;
}) {
  const { colors } = useTheme();
  return (
    <View>
      <Ionicons name={name} size={size} color={color} />
      {count > 0 ? (
        <View
          style={{
            position: 'absolute',
            top: -4,
            right: -10,
            minWidth: 17,
            height: 17,
            borderRadius: 9,
            paddingHorizontal: 4,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.coral,
            borderWidth: 1.5,
            borderColor: colors.white,
          }}>
          <Text style={{ color: '#fff', fontFamily: fonts.bodyBold, fontSize: 9 }}>
            {count > 9 ? '9+' : count}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export default function EventTabsLayout() {
  const { canOrganizeCurrentEvent, unreadMessageCount, unreadInviteCount } = useApp();
  const { t } = useI18n();
  const { colors, mode } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ flex: 1, backgroundColor: colors.mist }}>
      <EventHeader />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: mode === 'dark' ? colors.aqua : colors.coral,
          tabBarInactiveTintColor: colors.inkSoft,
          tabBarStyle: {
            backgroundColor: colors.white,
            borderTopColor: colors.line,
            height: 60 + insets.bottom,
            paddingBottom: insets.bottom + 6,
            paddingTop: 6,
          },
          tabBarLabelStyle: {
            fontFamily: fonts.bodyMedium,
            fontSize: 11,
          },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: t('tabs.home'),
            tabBarIcon: ({ color, size, focused }) => (
              <TabIcon name={focused ? 'home' : 'home-outline'} color={color as string} size={size} />
            ),
          }}
        />
        <Tabs.Screen
          name="calendar"
          options={{
            title: t('tabs.calendar'),
            tabBarIcon: ({ color, size, focused }) => (
              <TabIcon name={focused ? 'calendar' : 'calendar-outline'} color={color as string} size={size} />
            ),
          }}
        />
        <Tabs.Screen
          name="chat"
          options={{
            title: t('tabs.chat'),
            tabBarIcon: ({ color, size, focused }) => (
              <TabIcon
                name={focused ? 'chatbubbles' : 'chatbubbles-outline'}
                color={color as string}
                size={size}
                count={unreadMessageCount + unreadInviteCount}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="info"
          options={{
            title: t('tabs.info'),
            tabBarIcon: ({ color, size, focused }) => (
              <TabIcon name={focused ? 'compass' : 'compass-outline'} color={color as string} size={size} />
            ),
          }}
        />
        <Tabs.Screen
          name="host"
          options={{
            title: t('tabs.manage'),
            tabBarButton: canOrganizeCurrentEvent ? undefined : () => null,
            tabBarItemStyle: canOrganizeCurrentEvent ? undefined : { display: 'none' },
            tabBarIcon: ({ color, size, focused }) => (
              <TabIcon name={focused ? 'options' : 'options-outline'} color={color as string} size={size} />
            ),
          }}
        />
      </Tabs>
    </View>
  );
}
