import { Link, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getLevelCounts, type Level, LEVELS } from '../lib/db';
import { getLevelStats, type LevelStats } from '../lib/progress';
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

  const [stats, setStats] = useState<Record<number, LevelStats>>({});

  useEffect(() => {
    getLevelCounts(db).then(setCounts);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      getLevelStats().then(setStats);
    }, [])
  );

  const due = Object.values(stats).reduce((n, s) => n + s.due, 0);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.actions}>
        <Link href="/quiz" asChild>
          <Pressable style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
            <Text style={styles.primaryTitle}>Quiz</Text>
            <Text style={styles.primaryNote}>{due > 0 ? `${due} cards due` : 'Flash cards'}</Text>
          </Pressable>
        </Link>
        <Link href="/weak" asChild>
          <Pressable style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
            <Text style={styles.secondaryTitle}>Weak kanji</Text>
            <Text style={styles.cardNote}>The ones you miss</Text>
          </Pressable>
        </Link>
      </View>
      <Text style={styles.subtitle}>Browse by JLPT level</Text>
      {LEVELS.map((level) => (
        <Link key={level} href={{ pathname: '/level/[level]', params: { level: String(level) } }} asChild>
          <Pressable style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
            <View style={[styles.badge, { backgroundColor: levelColors[level] }]}>
              <Text style={styles.badgeText}>N{level}</Text>
            </View>
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>{counts ? `${counts[level]} kanji` : ' '}</Text>
              <Text style={styles.cardNote}>
                {stats[level]?.mastered ? `${stats[level].mastered} cards learned` : LEVEL_NOTES[level]}
              </Text>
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
  subtitle: { color: colors.muted, fontSize: 15, marginTop: 8, marginBottom: 4 },
  actions: { flexDirection: 'row', gap: 12 },
  primary: { flex: 1, backgroundColor: colors.accent, borderRadius: 16, padding: 16, gap: 2 },
  primaryTitle: { color: '#fff', fontSize: 20, fontWeight: '700' },
  primaryNote: { color: '#fff', opacity: 0.85, fontSize: 14 },
  secondary: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 2,
  },
  secondaryTitle: { color: colors.ink, fontSize: 20, fontWeight: '700' },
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
