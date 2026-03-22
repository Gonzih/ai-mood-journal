const POSITIVE_WORDS = [
  'happy', 'great', 'awesome', 'good', 'fun', 'excited', 'love', 'wonderful',
  'amazing', 'fantastic', 'enjoyed', 'laugh', 'smile', 'proud', 'calm',
];

const NEGATIVE_WORDS = [
  'sad', 'bad', 'angry', 'hate', 'terrible', 'awful', 'crying', 'stressed',
  'worried', 'scared', 'alone', 'hurt', 'tired', 'bored', 'lonely',
  'anxious', 'nervous',
];

const TOPIC_KEYWORDS: Record<string, string[]> = {
  school: ['school', 'class', 'teacher', 'lesson', 'grade', 'test', 'exam', 'study'],
  friends: ['friend', 'friends', 'buddy', 'pal', 'classmate', 'hang out', 'hangout'],
  family: ['mom', 'dad', 'parent', 'sister', 'brother', 'family', 'home', 'grandma', 'grandpa'],
  gaming: ['game', 'gaming', 'play', 'video game', 'minecraft', 'roblox', 'xbox', 'playstation', 'nintendo'],
  sports: ['sport', 'soccer', 'football', 'basketball', 'baseball', 'swim', 'run', 'practice', 'team', 'coach'],
  homework: ['homework', 'assignment', 'project', 'essay', 'math', 'science', 'history'],
  sleep: ['sleep', 'tired', 'rest', 'nap', 'insomnia', 'awake', 'nightmare', 'dream'],
  health: ['sick', 'health', 'doctor', 'medicine', 'pain', 'headache', 'stomach', 'hurt'],
  music: ['music', 'song', 'sing', 'band', 'concert', 'guitar', 'piano', 'listen'],
  art: ['art', 'draw', 'paint', 'sketch', 'creative', 'craft', 'design'],
};

export const MOOD_SCORE_MAP: Record<string, number> = {
  great: 5,
  okay: 3,
  not_great: 2,
  frustrated: 2,
  anxious: 2,
  tired: 2,
};

export function normalizeMood(mood: string): { label: string; score: number } | null {
  const lower = mood.toLowerCase().trim().replace(/[\s-]/g, '_');

  if (MOOD_SCORE_MAP[lower] !== undefined) {
    return { label: lower, score: MOOD_SCORE_MAP[lower] };
  }

  // Try numeric
  const num = parseInt(lower, 10);
  if (!isNaN(num) && num >= 1 && num <= 5) {
    const labels: Record<number, string> = { 1: 'not_great', 2: 'not_great', 3: 'okay', 4: 'great', 5: 'great' };
    return { label: labels[num], score: num };
  }

  return null;
}

export function computeSentiment(text: string): number {
  if (!text || text.trim().length === 0) return 0;

  const lower = text.toLowerCase();
  const words = lower.split(/\W+/);

  let positiveCount = 0;
  let negativeCount = 0;

  for (const word of words) {
    if (POSITIVE_WORDS.includes(word)) positiveCount++;
    if (NEGATIVE_WORDS.includes(word)) negativeCount++;
  }

  const total = positiveCount + negativeCount;
  if (total === 0) return 0;

  // Normalize to -1.0 to 1.0
  return Math.max(-1, Math.min(1, (positiveCount - negativeCount) / total));
}

export function extractTopics(text: string): string[] {
  if (!text || text.trim().length === 0) return [];

  const lower = text.toLowerCase();
  const found: string[] = [];

  for (const [topic, keywords] of Object.entries(TOPIC_KEYWORDS)) {
    for (const kw of keywords) {
      if (lower.includes(kw)) {
        found.push(topic);
        break;
      }
    }
  }

  return [...new Set(found)];
}

export function getEncouragement(score: number): string {
  if (score >= 4) {
    return "Great to hear! Keep up that positive energy! 🌟";
  } else if (score === 3) {
    return "Thanks for sharing! Remember, okay days are perfectly fine. 😊";
  } else {
    return "I hear you. Rough days happen — you're not alone. 💙";
  }
}
