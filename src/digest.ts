import type { MoodEntry } from './db.js';
import type { Flag } from './patterns.js';
import { detectFlags, calculateTrend } from './patterns.js';
import { CONNECTION_TIPS } from './guidance.js';

function getLastSunday(): string {
  const today = new Date();
  const day = today.getDay(); // 0 = Sunday
  const diff = day === 0 ? 7 : day; // go back to last Sunday (not today if today is Sunday)
  const sunday = new Date(today);
  sunday.setDate(today.getDate() - diff);
  return sunday.toISOString().slice(0, 10);
}

function formatDateRange(weekStart: string): string {
  const start = new Date(weekStart);
  const end = new Date(weekStart);
  end.setDate(end.getDate() + 6);

  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  return `${start.toLocaleDateString('en-US', opts)} – ${end.toLocaleDateString('en-US', opts)}`;
}

function getNextSunday(weekStart: string): string {
  const d = new Date(weekStart);
  d.setDate(d.getDate() + 14);
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

function moodEmoji(avg: number): string {
  if (avg >= 4.5) return '😄';
  if (avg >= 3.5) return '😊';
  if (avg >= 2.5) return '😐';
  if (avg >= 1.5) return '😔';
  return '😞';
}

function moodLabel(avg: number): string {
  if (avg >= 4.5) return 'Excellent';
  if (avg >= 3.5) return 'Good';
  if (avg >= 2.5) return 'Okay';
  if (avg >= 1.5) return 'Low';
  return 'Very Low';
}

function trendDescription(trend: string): string {
  switch (trend) {
    case 'improving': return 'Things have been looking up as the week progressed. 📈';
    case 'declining': return 'Mood trended downward this week. Worth a check-in. 📉';
    case 'volatile': return 'Big swings this week — some great moments and some tough ones. 🎢';
    default: return 'Mood stayed fairly steady throughout the week. ⚖️';
  }
}

function flagsSection(flags: Flag[]): string {
  if (flags.length === 0) return 'No concerning patterns detected this week. ✅';

  const lines = ['⚠️ Patterns to be aware of:'];
  for (const flag of flags) {
    switch (flag) {
      case 'crisis_language':
        lines.push('  🚨 Crisis language detected — immediate attention may be needed.');
        break;
      case 'consecutive_low_mood':
        lines.push('  📉 Several consecutive low-mood days.');
        break;
      case 'declining_trend':
        lines.push('  ↘️ Overall declining trend across the period.');
        break;
      case 'acute_drop':
        lines.push('  ⬇️ Sudden drop from baseline mood.');
        break;
      case 'persistent_anxiety':
        lines.push('  😰 Anxiety reported on 4+ days this week.');
        break;
      case 'social_withdrawal':
        lines.push('  🧍 Signs of social withdrawal in shared reflections.');
        break;
    }
  }
  return lines.join('\n');
}

export interface DigestResult {
  digest: string;
  flags: Flag[];
  weekStart: string;
  avgMood: number;
  trend: string;
  topTopics: string[];
}

export function generateDigest(
  entries: MoodEntry[],
  childName: string,
  weekStartOverride?: string,
): DigestResult {
  const weekStart = weekStartOverride ?? getLastSunday();
  const dateRange = formatDateRange(weekStart);
  const nextSunday = getNextSunday(weekStart);

  const withScores = entries.filter(e => e.mood_score !== null);
  const avgMood = withScores.length > 0
    ? withScores.reduce((s, e) => s + (e.mood_score ?? 0), 0) / withScores.length
    : 3;

  const trend = calculateTrend(entries);
  const flags = detectFlags(entries);

  // Top topics
  const topicCounts: Record<string, number> = {};
  for (const entry of entries) {
    if (!entry.topics) continue;
    try {
      const topics = JSON.parse(entry.topics) as string[];
      for (const t of topics) {
        topicCounts[t] = (topicCounts[t] ?? 0) + 1;
      }
    } catch {
      // ignore parse errors
    }
  }
  const topTopics = Object.entries(topicCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([t]) => t);

  const topicsList = topTopics.length > 0
    ? topTopics.map(t => `  • ${t.charAt(0).toUpperCase() + t.slice(1)}`).join('\n')
    : '  • Nothing specific noted this week.';

  const prevWeekStart = new Date(weekStart);
  prevWeekStart.setDate(prevWeekStart.getDate() - 7);
  // We don't have previous week data here, so skip delta for now
  const deltaStr = '';

  const tip = CONNECTION_TIPS[Math.floor(Math.random() * CONNECTION_TIPS.length)];

  const digest = [
    `📊 ${childName}'s Week in Review — ${dateRange}`,
    '',
    `Overall mood this week: ${moodEmoji(avgMood)} ${moodLabel(avgMood)} (${avgMood.toFixed(1)}/5${deltaStr})`,
    `Trend: ${trendDescription(trend)}`,
    '',
    `What ${childName} talked about this week:`,
    topicsList,
    '',
    flagsSection(flags),
    '',
    `💡 Connection tip this week:`,
    tip,
    '',
    `Next report: ${nextSunday}.`,
  ].join('\n');

  return { digest, flags, weekStart, avgMood, trend, topTopics };
}

export { getLastSunday };
