/**
 * Shared personal wellness configuration matching backend/app/services/wellness_service.py.
 */

export const EMOTION_OPTIONS = [
  { id: "calm", label: "Calm", group: "positive" },
  { id: "happy", label: "Happy", group: "positive" },
  { id: "grateful", label: "Grateful", group: "positive" },
  { id: "energized", label: "Energized", group: "positive" },
  { id: "hopeful", label: "Hopeful", group: "positive" },
  { id: "neutral", label: "Neutral", group: "neutral" },
  { id: "tired", label: "Tired", group: "challenging" },
  { id: "stressed", label: "Stressed", group: "challenging" },
  { id: "anxious", label: "Anxious", group: "challenging" },
  { id: "sad", label: "Sad", group: "challenging" },
  { id: "overwhelmed", label: "Overwhelmed", group: "challenging" },
  { id: "irritable", label: "Irritable", group: "challenging" },
];

export const EMOTION_LABEL_MAP = Object.fromEntries(
  EMOTION_OPTIONS.map((item) => [item.id, item.label])
);

export const MOOD_SCALE_LABELS = {
  1: "Very low",
  2: "Low",
  3: "Struggling",
  4: "Uneasy",
  5: "Okay",
  6: "Fair",
  7: "Good",
  8: "Very good",
  9: "Great",
  10: "Thriving",
};

export const BREATHING_EXERCISES = {
  box: {
    id: "box",
    name: "Box Breathing",
    patternLabel: "4-4-4-4",
    description:
      "Even, steady four-count breathing used to calm the nervous system and restore focus.",
    phases: [
      { key: "inhale", label: "Inhale", seconds: 4, instruction: "Breathe in slowly through your nose" },
      { key: "hold", label: "Hold", seconds: 4, instruction: "Gently hold your breath, relax your shoulders" },
      { key: "exhale", label: "Exhale", seconds: 4, instruction: "Exhale softly and steadily through your mouth" },
      { key: "hold-out", label: "Hold", seconds: 4, instruction: "Pause calmly before the next breath" },
    ],
  },
  "4-7-8": {
    id: "4-7-8",
    name: "4-7-8 Breathing",
    patternLabel: "4-7-8",
    description:
      "Extended exhale rhythm that helps ease tension, racing thoughts, and bedtime restlessness.",
    phases: [
      { key: "inhale", label: "Inhale", seconds: 4, instruction: "Breathe in quietly through your nose" },
      { key: "hold", label: "Hold", seconds: 7, instruction: "Hold gently without straining" },
      { key: "exhale", label: "Exhale", seconds: 8, instruction: "Exhale slowly and completely with a soft sigh" },
    ],
  },
  deep: {
    id: "deep",
    name: "Deep Breathing",
    patternLabel: "4-2-6",
    description:
      "Simple diaphragmatic breathing that lets your belly expand and releases everyday stress.",
    phases: [
      { key: "inhale", label: "Inhale", seconds: 4, instruction: "Let your belly rise as you breathe in deeply" },
      { key: "hold", label: "Pause", seconds: 2, instruction: "Rest lightly at the top of your breath" },
      { key: "exhale", label: "Exhale", seconds: 6, instruction: "Release slowly and let your shoulders drop" },
    ],
  },
};

export function getCycleSeconds(exercise) {
  return exercise.phases.reduce((sum, phase) => sum + phase.seconds, 0);
}

export function getTodayIsoDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
