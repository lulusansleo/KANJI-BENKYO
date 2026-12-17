import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { type CardType, recordAnswer } from '../../lib/progress';
import { buildSession, type QuizCard, type QuizMode } from '../../lib/quiz';
import { colors, levelColors } from '../../lib/theme';

const GREEN = '#3B8E5A';
const RED = '#C8412B';

function say(text: string) {
  if (!text) return;
  Speech.stop();
  Speech.speak(text, { language: 'ja-JP', rate: 0.9 });
}

type Result = { card: QuizCard; correct: boolean; learned: boolean };

export default function QuizSession() {
  const params = useLocalSearchParams<{ mode: QuizMode; level: string; types: string; size: string }>();
  const db = useSQLiteContext();

  const [queue, setQueue] = useState<QuizCard[] | null>(null);
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [retried, setRetried] = useState<Set<string>>(new Set());

  useEffect(() => {
    buildSession(db, {
      mode: params.mode,
      level: params.level ? Number(params.level) : undefined,
      types: params.types.split(',') as CardType[],
      size: Number(params.size),
    }).then(setQueue);
  }, [db, params.mode, params.level, params.types, params.size]);

  if (!queue) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (queue.length === 0) {
    const msg =
      params.mode === 'weak'
        ? 'No weak cards here. Nice work.'
        : params.mode === 'revision'
          ? 'Nothing to revise yet. Do a few Learn sessions first.'
          : 'You have learned every card at this level.';
    return (
      <View style={styles.center}>
        <Text style={styles.doneTitle}>{msg}</Text>
        <Pressable onPress={() => router.back()} style={styles.next}>
          <Text style={styles.nextText}>Back</Text>
        </Pressable>
      </View>
    );
  }

  if (index >= queue.length) return <Summary results={results} />;

  const card = queue[index];
  const answered = chosen !== null;
  const correct = chosen === card.answer;

  const choose = async (i: number) => {
    if (answered) return;
    setChosen(i);
    const ok = i === card.answer;
    say(card.reading);
    const firstTry = !retried.has(card.id);
    const saved = await recordAnswer(card, ok, params.mode);
    if (firstTry) setResults((r) => [...r, { card, correct: ok, learned: saved.mastered }]);
    // A missed card comes back once at the end of the session.
    if (!ok && firstTry) {
      setRetried((s) => new Set(s).add(card.id));
      setQueue((q) => (q ? [...q, { ...card }] : q));
    }
  };

  const next = () => {
    Speech.stop();
    setChosen(null);
    setIndex((i) => i + 1);
  };

  return (
    <>
      <Stack.Screen options={{ title: `${Math.min(index + 1, queue.length)} / ${queue.length}` }} />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${(index / queue.length) * 100}%` }]} />
        </View>

        <View style={styles.card}>
          <Text style={[styles.levelTag, { color: levelColors[card.level] }]}>N{card.level}</Text>
          <Text style={[styles.prompt, card.prompt.length > 3 && styles.promptWord]} adjustsFontSizeToFit numberOfLines={1}>
            {card.prompt}
          </Text>
          <Text style={styles.question}>{card.question}</Text>
        </View>

        <View style={styles.options}>
          {card.options.map((opt, i) => {
            const isAnswer = i === card.answer;
            const isChosen = i === chosen;
            const bg = answered && isAnswer ? GREEN : answered && isChosen ? RED : colors.card;
            const fg = answered && (isAnswer || isChosen) ? '#fff' : colors.ink;
            return (
              <Pressable
                key={i}
                onPress={() => choose(i)}
                disabled={answered}
                style={({ pressed }) => [
                  styles.option,
                  { backgroundColor: bg, borderColor: answered && (isAnswer || isChosen) ? bg : colors.border },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Text style={[styles.optionText, { color: fg }]}>{opt}</Text>
              </Pressable>
            );
          })}
        </View>

        {answered && (
          <View style={styles.feedback}>
            <Text style={[styles.verdict, { color: correct ? GREEN : RED }]}>{correct ? 'Correct' : 'Not quite'}</Text>
            <Pressable onPress={() => say(card.reading)}>
              {card.details.map((d, i) => (
                <Text key={i} style={i === 0 ? styles.detailMain : styles.detail}>
                  {d}
                </Text>
              ))}
              <Text style={styles.hint}>Tap to hear it again</Text>
            </Pressable>
            <Pressable onPress={next} style={({ pressed }) => [styles.next, pressed && { opacity: 0.8 }]}>
              <Text style={styles.nextText}>{index + 1 < queue.length ? 'Next' : 'See results'}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </>
  );
}

function Summary({ results }: { results: Result[] }) {
  const right = results.filter((r) => r.correct).length;
  const learned = results.filter((r) => r.learned).length;
  const missed = results.filter((r) => !r.correct);
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: 'Results' }} />
      <View style={styles.card}>
        <Text style={styles.score}>
          {right} / {results.length}
        </Text>
        <Text style={styles.question}>right on the first try</Text>
        {learned > 0 && <Text style={styles.learned}>{learned} cards learned: they leave your level quizzes</Text>}
      </View>
      {missed.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>To work on</Text>
          {missed.map(({ card }) => (
            <Pressable
              key={card.id}
              onPress={() => say(card.reading)}
              style={({ pressed }) => [styles.missed, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.missedPrompt}>{card.prompt}</Text>
              <Text style={styles.missedAnswer} numberOfLines={2}>
                {card.options[card.answer]}
              </Text>
            </Pressable>
          ))}
        </>
      )}
      <Pressable onPress={() => router.back()} style={styles.next}>
        <Text style={styles.nextText}>Done</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  container: { padding: 16, gap: 14, paddingBottom: 48 },
  progressTrack: { height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  progressFill: { height: 4, backgroundColor: colors.accent },
  card: {
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 24,
    paddingHorizontal: 16,
    gap: 4,
  },
  levelTag: { fontSize: 13, fontWeight: '700', alignSelf: 'flex-start' },
  prompt: { fontSize: 110, lineHeight: 130, color: colors.ink },
  promptWord: { fontSize: 64, lineHeight: 80 },
  question: { fontSize: 15, color: colors.muted },
  options: { gap: 10 },
  option: { borderWidth: 1.5, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16, minHeight: 54, justifyContent: 'center' },
  optionText: { fontSize: 17 },
  feedback: { gap: 8 },
  verdict: { fontSize: 18, fontWeight: '700' },
  detailMain: { fontSize: 20, color: colors.ink, fontWeight: '600' },
  detail: { fontSize: 15, color: colors.ink },
  hint: { fontSize: 12, color: colors.muted, marginTop: 4 },
  next: { backgroundColor: colors.accent, borderRadius: 14, paddingVertical: 16, paddingHorizontal: 32, alignItems: 'center', marginTop: 8 },
  nextText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  doneTitle: { fontSize: 18, color: colors.ink, textAlign: 'center' },
  score: { fontSize: 56, fontWeight: '700', color: colors.ink },
  learned: { fontSize: 15, color: GREEN, marginTop: 8, textAlign: 'center' },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 1 },
  missed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  missedPrompt: { fontSize: 28, color: colors.ink },
  missedAnswer: { flex: 1, fontSize: 15, color: colors.ink },
});
