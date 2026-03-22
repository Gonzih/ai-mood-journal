import type { MoodEntry } from './db.js';

export type Flag =
  | 'consecutive_low_mood'
  | 'declining_trend'
  | 'acute_drop'
  | 'persistent_anxiety'
  | 'social_withdrawal'
  | 'crisis_language';

const CRISIS_KEYWORDS = [
  'hurt myself', 'kill myself', 'want to die', 'end it', 'no point',
  'hopeless', 'worthless', 'disappear forever', 'nobody cares',
];

const SOCIAL_WITHDRAWAL_KEYWORDS = [
  'alone', 'no friends', 'nobody', 'lonely', 'isolated', 'excluded', 'left out',
];

function hasCrisisLanguage(entries: MoodEntry[]): boolean {
  for (const entry of entries) {
    if (!entry.free_text) continue;
    const lower = entry.free_text.toLowerCase();
    for (const kw of CRISIS_KEYWORDS) {
      if (lower.includes(kw)) return true;
    }
  }
  return false;
}

function hasSocialWithdrawal(entries: MoodEntry[]): boolean {
  // Check last 7 entries for social withdrawal signals
  const recent = entries.slice(-7);
  let count = 0;
  for (const entry of recent) {
    if (!entry.free_text) continue;
    const lower = entry.free_text.toLowerCase();
    for (const kw of SOCIAL_WITHDRAWAL_KEYWORDS) {
      if (lower.includes(kw)) {
        count++;
        break;
      }
    }
  }
  return count >= 3;
}

function hasConsecutiveLowMood(entries: MoodEntry[]): boolean {
  if (entries.length < 3) return false;
  const recent = entries.slice(-7);
  let consecutive = 0;
  for (const entry of recent) {
    if (entry.mood_score !== null && entry.mood_score <= 2) {
      consecutive++;
      if (consecutive >= 3) return true;
    } else {
      consecutive = 0;
    }
  }
  return false;
}

function hasDecliningTrend(entries: MoodEntry[]): boolean {
  // Need at least 14 days
  const withScores = entries.filter(e => e.mood_score !== null);
  if (withScores.length < 6) return false;

  const midpoint = Math.floor(withScores.length / 2);
  const firstHalf = withScores.slice(0, midpoint);
  const secondHalf = withScores.slice(midpoint);

  const avgFirst = firstHalf.reduce((s, e) => s + (e.mood_score ?? 0), 0) / firstHalf.length;
  const avgSecond = secondHalf.reduce((s, e) => s + (e.mood_score ?? 0), 0) / secondHalf.length;

  return avgFirst - avgSecond > 0.7;
}

function hasAcuteDrop(entries: MoodEntry[]): boolean {
  if (entries.length < 4) return false;
  const withScores = entries.filter(e => e.mood_score !== null);
  if (withScores.length < 4) return false;

  // Calculate baseline from all but the last 2 entries
  const baseline = withScores.slice(0, -2);
  const avgBaseline = baseline.reduce((s, e) => s + (e.mood_score ?? 0), 0) / baseline.length;
  const recent = withScores.slice(-2);
  const avgRecent = recent.reduce((s, e) => s + (e.mood_score ?? 0), 0) / recent.length;

  return avgBaseline - avgRecent > 1.5;
}

function hasPersistentAnxiety(entries: MoodEntry[]): boolean {
  const recent = entries.slice(-7);
  let anxiousDays = 0;
  for (const entry of recent) {
    if (entry.mood_label === 'anxious') {
      anxiousDays++;
    }
  }
  return anxiousDays >= 4;
}

export function detectFlags(entries: MoodEntry[]): Flag[] {
  const flags: Flag[] = [];

  if (hasCrisisLanguage(entries)) flags.push('crisis_language');
  if (hasConsecutiveLowMood(entries)) flags.push('consecutive_low_mood');
  if (hasDecliningTrend(entries)) flags.push('declining_trend');
  if (hasAcuteDrop(entries)) flags.push('acute_drop');
  if (hasPersistentAnxiety(entries)) flags.push('persistent_anxiety');
  if (hasSocialWithdrawal(entries)) flags.push('social_withdrawal');

  return flags;
}

export function requiresImmediateAlert(flags: Flag[]): boolean {
  return flags.includes('crisis_language');
}

export function calculateStreak(entries: MoodEntry[]): number {
  if (entries.length === 0) return 0;

  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  const today = new Date().toISOString().slice(0, 10);

  let streak = 0;
  let currentDate = new Date(today);

  for (const entry of sorted) {
    const entryDate = entry.date;
    const expected = currentDate.toISOString().slice(0, 10);

    if (entryDate === expected) {
      streak++;
      currentDate.setDate(currentDate.getDate() - 1);
    } else if (entryDate < expected) {
      break;
    }
  }

  return streak;
}

export function calculateTrend(entries: MoodEntry[]): string {
  const withScores = entries.filter(e => e.mood_score !== null);
  if (withScores.length < 2) return 'stable';

  const midpoint = Math.floor(withScores.length / 2);
  const firstHalf = withScores.slice(0, midpoint);
  const secondHalf = withScores.slice(midpoint);

  const avgFirst = firstHalf.reduce((s, e) => s + (e.mood_score ?? 0), 0) / firstHalf.length;
  const avgSecond = secondHalf.reduce((s, e) => s + (e.mood_score ?? 0), 0) / secondHalf.length;
  const diff = avgSecond - avgFirst;

  // Check volatility (standard deviation)
  const allScores = withScores.map(e => e.mood_score ?? 0);
  const mean = allScores.reduce((s, v) => s + v, 0) / allScores.length;
  const variance = allScores.reduce((s, v) => s + (v - mean) ** 2, 0) / allScores.length;
  const stdDev = Math.sqrt(variance);

  if (stdDev > 1.2) return 'volatile';
  if (diff > 0.5) return 'improving';
  if (diff < -0.5) return 'declining';
  return 'stable';
}
