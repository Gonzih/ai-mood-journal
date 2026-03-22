export const GUIDANCE: Record<string, { guidance: string; resources: string[] }> = {
  declining_trend: {
    guidance:
      "Mood has been gradually declining. Don't lead with 'what's wrong?' — try 'I've been thinking about you lately. How are things really going?' Give them space to answer slowly.",
    resources: [
      'childmind.org/article/talking-to-kids-about-feelings',
      '988lifeline.org',
    ],
  },
  persistent_anxiety: {
    guidance:
      "Anxiety appearing frequently. Ask: 'What's feeling heavy right now?' Validate before problem-solving. Avoid 'don't worry about it.'",
    resources: [
      'childmind.org/article/anxiety-in-children',
      'anxietycanada.com/resources',
    ],
  },
  social_withdrawal: {
    guidance:
      'Mentions of friends are decreasing. Social withdrawal can be an early depression signal. Try facilitating one low-pressure social activity this week.',
    resources: [
      'childmind.org/article/social-withdrawal-depression',
      'nami.org/Your-Journey/Teens-Young-Adults',
    ],
  },
  crisis_language: {
    guidance:
      "Used language suggesting serious distress. This requires your attention today. Approach calmly, listen without judgment, ask directly if they're thinking about hurting themselves.",
    resources: [
      '988lifeline.org',
      'crisistextline.org (text HOME to 741741)',
      'nimh.nih.gov/health/topics/suicide-prevention',
    ],
  },
  consecutive_low_mood: {
    guidance:
      "Several rough days in a row. Check in with extra warmth — not interrogation. 'I've noticed you seem down. I'm here whenever you want to talk.' Then actually be available.",
    resources: [
      'childmind.org/article/when-your-child-is-sad',
      'apa.org/topics/children/depression',
    ],
  },
  acute_drop: {
    guidance:
      "A sudden mood drop from their baseline. Something specific may have happened. A gentle 'anything going on?' during a low-pressure moment (car ride, dinner cleanup) often works better than a formal check-in.",
    resources: ['childmind.org/article/talking-to-kids-about-feelings'],
  },
};

export const CONNECTION_TIPS = [
  "Kids often open up during low-pressure activities. Try a walk or car ride — side-by-side conversations feel easier than face-to-face for many teens.",
  'Share something from your own day first. Modeling emotional openness makes it safer for them to share.',
  "Avoid leading with advice. 'That sounds really hard' goes further than 'Here's what you should do.'",
  'Physical activity together reduces cortisol. A bike ride or shooting hoops can be a mood reset.',
  'Put your phone away during connection time — fully. They notice.',
  "Validate before problem-solving. 'I understand why you feel that way' before 'Have you tried...'",
];
