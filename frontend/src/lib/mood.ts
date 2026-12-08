// One mood/energy scale for the whole app. The API stores 1–10; the UI always
// shows five levels (score 2, 4, 6, 8, 10 → level 1–5) with the same emoji.

export interface Level {
  level: number; // 1–5
  score: number; // stored value
  emoji: string;
  labelKey: string; // i18n key
}

export const MOOD_LEVELS: Level[] = [
  { level: 1, score: 2, emoji: "😞", labelKey: "mood.l1" },
  { level: 2, score: 4, emoji: "😕", labelKey: "mood.l2" },
  { level: 3, score: 6, emoji: "😐", labelKey: "mood.l3" },
  { level: 4, score: 8, emoji: "🙂", labelKey: "mood.l4" },
  { level: 5, score: 10, emoji: "😄", labelKey: "mood.l5" },
];

export const ENERGY_LEVELS: Level[] = [
  { level: 1, score: 2, emoji: "🪫", labelKey: "energy.l1" },
  { level: 2, score: 4, emoji: "😴", labelKey: "energy.l2" },
  { level: 3, score: 6, emoji: "🙂", labelKey: "energy.l3" },
  { level: 4, score: 8, emoji: "💪", labelKey: "energy.l4" },
  { level: 5, score: 10, emoji: "⚡", labelKey: "energy.l5" },
];

/** Closest of the five levels for a stored 1–10 score. */
export function levelFor(score: number | null | undefined, levels: Level[] = MOOD_LEVELS): Level | undefined {
  if (score == null) return undefined;
  return levels.reduce((a, b) => (Math.abs(b.score - score) < Math.abs(a.score - score) ? b : a));
}
