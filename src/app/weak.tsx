import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { getWeakKanji } from '../lib/progress';
import { colors, levelColors } from '../lib/theme';

export default function WeakKanji() {
  const [items, setItems] = useState<{ literal: string; lapses: number; level: number }[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      getWeakKanji().then(setItems);
    }, [])
  );

  if (items && items.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.empty}>No weak kanji yet. The ones you miss in quizzes will show up here.</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={items ?? []}
      keyExtractor={(i) => i.literal}
      contentContainerStyle={styles.container}
      ListHeaderComponent={
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/quiz/session',
              params: { mode: 'weak', level: '', types: 'meaning,reading,vocab', size: '20' },
            })
          }
          style={({ pressed }) => [styles.button, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.buttonText}>Quiz my weak spots</Text>
        </Pressable>
      }
      renderItem={({ item }) => (
        <Link href={{ pathname: '/kanji/[literal]', params: { literal: item.literal } }} asChild>
          <Pressable style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
            <Text style={styles.literal}>{item.literal}</Text>
            <Text style={[styles.level, { color: levelColors[item.level] }]}>N{item.level}</Text>
            <Text style={styles.misses}>
              missed {item.lapses} {item.lapses === 1 ? 'time' : 'times'}
            </Text>
          </Pressable>
        </Link>
      )}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  empty: { fontSize: 16, color: colors.muted, textAlign: 'center' },
  container: { padding: 16, gap: 8 },
  button: { backgroundColor: colors.accent, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginBottom: 8 },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  literal: { fontSize: 32, color: colors.ink },
  level: { fontSize: 13, fontWeight: '700' },
  misses: { flex: 1, textAlign: 'right', fontSize: 14, color: colors.muted },
});
