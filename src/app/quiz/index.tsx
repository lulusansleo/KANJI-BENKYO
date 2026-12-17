import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { LEVELS } from '../../lib/db';
import { type CardType, getLevelStats, type LevelStats } from '../../lib/progress';
import type { QuizMode } from '../../lib/quiz';
import { colors, levelColors } from '../../lib/theme';

const MODES: { mode: QuizMode; title: string; note: string }[] = [
  { mode: 'level', title: 'Learn', note: 'New cards and reviews for a level. Learned cards are skipped.' },
  { mode: 'weak', title: 'Weak spots', note: 'Only the cards you keep missing.' },
  { mode: 'revision', title: 'Overall revision', note: 'Everything you have seen, learned cards included.' },
];

const TYPES: { type: CardType; label: string }[] = [
  { type: 'meaning', label: 'Kanji → meaning' },
  { type: 'reading', label: 'Kanji → reading' },
  { type: 'vocab', label: 'Word → meaning' },
];

const SIZES = [10, 20, 30];

function Chip({ label, active, color, onPress }: { label: string; active: boolean; color?: string; onPress: () => void }) {
  const c = color ?? colors.accent;
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active ? { backgroundColor: c, borderColor: c } : { borderColor: colors.border }]}
    >
      <Text style={[styles.chipText, { color: active ? '#fff' : colors.ink }]}>{label}</Text>
    </Pressable>
  );
}

export default function QuizSetup() {
  const [mode, setMode] = useState<QuizMode>('level');
  const [level, setLevel] = useState<number | 'all'>(5);
  const [types, setTypes] = useState<CardType[]>(['meaning', 'reading', 'vocab']);
  const [size, setSize] = useState(20);
  const [stats, setStats] = useState<Record<number, LevelStats>>({});

  useFocusEffect(
    useCallback(() => {
      getLevelStats().then(setStats);
    }, [])
  );

  const effectiveLevel = mode === 'level' && level === 'all' ? 5 : level;
  const toggleType = (t: CardType) =>
    setTypes((cur) => (cur.includes(t) ? (cur.length > 1 ? cur.filter((x) => x !== t) : cur) : [...cur, t]));

  const start = () =>
    router.push({
      pathname: '/quiz/session',
      params: {
        mode,
        level: effectiveLevel === 'all' ? '' : String(effectiveLevel),
        types: types.join(','),
        size: String(size),
      },
    });

  const s = effectiveLevel === 'all' ? undefined : stats[effectiveLevel];
  const totalWeak = Object.values(stats).reduce((n, x) => n + x.weak, 0);
  const totalSeen = Object.values(stats).reduce((n, x) => n + x.seen, 0);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.section}>Mode</Text>
      {MODES.map((m) => (
        <Pressable
          key={m.mode}
          onPress={() => setMode(m.mode)}
          style={[styles.mode, mode === m.mode && { borderColor: colors.accent, backgroundColor: colors.accentSoft }]}
        >
          <Text style={styles.modeTitle}>{m.title}</Text>
          <Text style={styles.modeNote}>{m.note}</Text>
        </Pressable>
      ))}

      <Text style={styles.section}>Level</Text>
      <View style={styles.row}>
        {mode !== 'level' && <Chip label="All" active={level === 'all'} onPress={() => setLevel('all')} />}
        {LEVELS.map((l) => (
          <Chip key={l} label={`N${l}`} color={levelColors[l]} active={effectiveLevel === l} onPress={() => setLevel(l)} />
        ))}
      </View>
      <Text style={styles.stat}>
        {effectiveLevel === 'all'
          ? `${totalSeen} cards seen · ${totalWeak} weak`
          : s
            ? `${s.mastered} learned · ${s.due} due now · ${s.weak} weak`
            : 'Nothing studied at this level yet'}
      </Text>

      <Text style={styles.section}>Questions</Text>
      <View style={styles.row}>
        {TYPES.map((t) => (
          <Chip key={t.type} label={t.label} active={types.includes(t.type)} onPress={() => toggleType(t.type)} />
        ))}
      </View>

      <Text style={styles.section}>Length</Text>
      <View style={styles.row}>
        {SIZES.map((n) => (
          <Chip key={n} label={`${n} cards`} active={size === n} onPress={() => setSize(n)} />
        ))}
      </View>

      <Pressable onPress={start} style={({ pressed }) => [styles.start, pressed && { opacity: 0.8 }]}>
        <Text style={styles.startText}>Start</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 10, paddingBottom: 48 },
  section: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 10,
  },
  mode: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: 14,
    gap: 2,
  },
  modeTitle: { fontSize: 17, fontWeight: '600', color: colors.ink },
  modeNote: { fontSize: 14, color: colors.muted },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1.5, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: colors.card },
  chipText: { fontSize: 15, fontWeight: '600' },
  stat: { fontSize: 14, color: colors.muted },
  start: { marginTop: 20, backgroundColor: colors.accent, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  startText: { color: '#fff', fontSize: 18, fontWeight: '700' },
});
