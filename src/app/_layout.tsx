import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { Suspense } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { KANJI_DB_NAME } from '../lib/db';
import { colors } from '../lib/theme';

function Loading() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

export default function RootLayout() {
  return (
    <Suspense fallback={<Loading />}>
      <SQLiteProvider
        databaseName={KANJI_DB_NAME}
        assetSource={{ assetId: require('../../assets/db/kanji.db') }}
        useSuspense
      >
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.accent,
            headerTitleStyle: { color: colors.ink },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Screen name="index" options={{ title: 'Kanji' }} />
          <Stack.Screen name="level/[level]" options={{ title: '' }} />
          <Stack.Screen name="kanji/[literal]" options={{ title: '' }} />
          <Stack.Screen name="quiz/index" options={{ title: 'Quiz' }} />
          <Stack.Screen name="quiz/session" options={{ title: '', gestureEnabled: false }} />
          <Stack.Screen name="weak" options={{ title: 'Weak kanji' }} />
        </Stack>
      </SQLiteProvider>
    </Suspense>
  );
}
