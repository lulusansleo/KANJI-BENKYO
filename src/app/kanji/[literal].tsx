import { Stack, useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { formatKun, getKanji, getWordsForKanji, type Kanji, speakable, type Word } from '../../lib/db';
import { colors, levelColors } from '../../lib/theme';

function say(text: string) {
  Speech.stop();
  Speech.speak(text, { language: 'ja-JP', rate: 0.9 });
}

function ReadingChip({ label }: { label: string }) {
  return (
    <Pressable onPress={() => say(speakable(label))} style={({ pressed }) => [styles.chip, pressed && styles.pressed]}>
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

export default function KanjiScreen() {
  const { literal } = useLocalSearchParams<{ literal: string }>();
  const db = useSQLiteContext();
  const [kanji, setKanji] = useState<Kanji | null>(null);
  const [words, setWords] = useState<Word[]>([]);

  useEffect(() => {
    getKanji(db, literal).then(setKanji);
    getWordsForKanji(db, literal).then(setWords);
  }, [db, literal]);

  if (!kanji) return null;

  const facts = [
    kanji.strokes ? `${kanji.strokes} strokes` : null,
    kanji.grade ? (kanji.grade <= 6 ? `Grade ${kanji.grade}` : 'Secondary school') : null,
    kanji.freq ? `#${kanji.freq} most used` : null,
  ].filter(Boolean);

  return (
    <>
      <Stack.Screen options={{ title: kanji.literal }} />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.hero}>
          <Text style={styles.literal}>{kanji.literal}</Text>
          <View style={[styles.levelBadge, { backgroundColor: levelColors[kanji.jlpt] }]}>
            <Text style={styles.levelText}>N{kanji.jlpt}</Text>
          </View>
          <Text style={styles.meaning}>{kanji.meaningsEn.join(', ')}</Text>
          {kanji.meaningsFr.length > 0 && <Text style={styles.meaningFr}>{kanji.meaningsFr.join(', ')}</Text>}
          <Text style={styles.facts}>{facts.join('  ·  ')}</Text>
        </View>

        {kanji.onyomi.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>On'yomi</Text>
            <View style={styles.chips}>
              {kanji.onyomi.map((r) => (
                <ReadingChip key={r} label={r} />
              ))}
            </View>
          </View>
        )}

        {kanji.kunyomi.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Kun'yomi</Text>
            <View style={styles.chips}>
              {kanji.kunyomi.map((r) => (
                <ReadingChip key={r} label={formatKun(r)} />
              ))}
            </View>
          </View>
        )}

        {words.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Words</Text>
            {words.map((w) => (
              <Pressable
                key={w.id}
                onPress={() => say(w.reading)}
                style={({ pressed }) => [styles.word, pressed && styles.pressed]}
              >
                <View style={styles.wordHead}>
                  <Text style={styles.wordWritten}>{w.written}</Text>
                  <Text style={styles.wordReading}>{w.reading}</Text>
                  {w.jlpt && <Text style={[styles.wordLevel, { color: levelColors[w.jlpt] }]}>N{w.jlpt}</Text>}
                </View>
                <Text style={styles.wordMeaning} numberOfLines={2}>
                  {w.meanings.slice(0, 2).join(' / ')}
                </Text>
              </Pressable>
            ))}
            <Text style={styles.hint}>Tap a reading or word to hear it.</Text>
          </View>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 20, paddingBottom: 48 },
  hero: {
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 24,
    paddingHorizontal: 16,
    gap: 6,
  },
  literal: { fontSize: 120, lineHeight: 140, color: colors.ink },
  levelBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 2 },
  levelText: { color: '#fff', fontWeight: '700' },
  meaning: { fontSize: 20, fontWeight: '600', color: colors.ink, textAlign: 'center', marginTop: 6 },
  meaningFr: { fontSize: 16, color: colors.muted, textAlign: 'center', fontStyle: 'italic' },
  facts: { fontSize: 13, color: colors.muted, marginTop: 6 },
  section: { gap: 10 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: colors.accentSoft, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  chipText: { fontSize: 18, color: colors.ink },
  pressed: { opacity: 0.6 },
  word: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 4,
  },
  wordHead: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  wordWritten: { fontSize: 22, color: colors.ink },
  wordReading: { fontSize: 15, color: colors.muted, flex: 1 },
  wordLevel: { fontSize: 12, fontWeight: '700' },
  wordMeaning: { fontSize: 14, color: colors.ink },
  hint: { fontSize: 12, color: colors.muted, textAlign: 'center' },
});
