import { Link } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getLevelCounts, type Level, LEVELS } from '../lib/db';
import { colors, levelColors } from '../lib/theme';

const LEVEL_NOTES: Record<Level, string> = {
  5: 'Basics: numbers, days, people',
  4: 'Everyday life',
  3: 'Bridge to intermediate',
  2: 'News and work',
  1: 'Advanced and literary',
};

export default function Home() {
  const db = useSQLiteContext();
  const [counts, setCounts] = useState<Record<Level, number> | null>(null);

  useEffect(() => {
    getLevelCounts(db).then(setCounts);
  }, [db]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.subtitle}>Choose a JLPT level</Text>
      {LEVELS.map((level) => (
        <Link key={level} href={{ pathname: '/level/[level]', params: { level: String(level) } }} asChild>
          <Pressable style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
            <View style={[styles.badge, { backgroundColor: levelColors[level] }]}>
              <Text style={styles.badgeText}>N{level}</Text>
            </View>
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>{counts ? `${counts[level]} kanji` : ' '}</Text>
              <Text style={styles.cardNote}>{LEVEL_NOTES[level]}</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </Link>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  subtitle: { color: colors.muted, fontSize: 15, marginBottom: 4 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 16,
  },
  pressed: { opacity: 0.7 },
  badge: { width: 56, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 20, fontWeight: '700' },
  cardBody: { flex: 1, gap: 2 },
  cardTitle: { color: colors.ink, fontSize: 18, fontWeight: '600' },
  cardNote: { color: colors.muted, fontSize: 14 },
  chevron: { color: colors.muted, fontSize: 28 },
});
