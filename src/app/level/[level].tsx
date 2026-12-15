import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions } from 'react-native';

import { getKanjiForLevel, type KanjiSummary, type Level } from '../../lib/db';
import { colors, levelColors } from '../../lib/theme';

const TILE_MIN = 84;
const GAP = 8;
const PADDING = 12;

export default function LevelScreen() {
  const { level: levelParam } = useLocalSearchParams<{ level: string }>();
  const level = Number(levelParam) as Level;
  const db = useSQLiteContext();
  const { width } = useWindowDimensions();
  const [kanji, setKanji] = useState<KanjiSummary[]>([]);

  useEffect(() => {
    getKanjiForLevel(db, level).then(setKanji);
  }, [db, level]);

  const columns = Math.max(3, Math.floor((width - PADDING * 2 + GAP) / (TILE_MIN + GAP)));
  const tile = (width - PADDING * 2 - GAP * (columns - 1)) / columns;

  return (
    <>
      <Stack.Screen options={{ title: `N${level} · ${kanji.length} kanji` }} />
      <FlatList
        data={kanji}
        key={columns}
        numColumns={columns}
        keyExtractor={(k) => k.literal}
        contentContainerStyle={{ padding: PADDING, gap: GAP }}
        columnWrapperStyle={{ gap: GAP }}
        initialNumToRender={60}
        renderItem={({ item }) => (
          <Link href={{ pathname: '/kanji/[literal]', params: { literal: item.literal } }} asChild>
            <Pressable
              style={({ pressed }) => [
                styles.tile,
                { width: tile, height: tile + 18, borderTopColor: levelColors[level] },
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.literal}>{item.literal}</Text>
              <Text style={styles.meaning} numberOfLines={1}>
                {item.meaning}
              </Text>
            </Pressable>
          </Link>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  tile: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderTopWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  pressed: { opacity: 0.6 },
  literal: { fontSize: 38, color: colors.ink },
  meaning: { fontSize: 11, color: colors.muted, marginTop: 2 },
});
