#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

import {
  upsertMoodEntry,
  getEntriesForProfile,
  getRecentEntries,
  getEntriesForWeek,
  upsertWeeklySummary,
  markSummarySent,
} from './db.js';
import { encrypt, decrypt } from './crypto.js';
import {
  normalizeMood,
  computeSentiment,
  extractTopics,
  getEncouragement,
} from './checkin.js';
import { detectFlags, requiresImmediateAlert, calculateStreak, calculateTrend } from './patterns.js';
import { generateDigest, getLastSunday } from './digest.js';
import { sendAlert } from './notify.js';
import { GUIDANCE } from './guidance.js';

// ─── Zod schemas ────────────────────────────────────────────────────────────

const CheckInInput = z.object({
  profileId: z.string(),
  mood: z.string().optional(),
  freeText: z.string().optional(),
});

const GetMoodSummaryInput = z.object({
  profileId: z.string(),
  days: z.number().int().positive().default(7),
});

const GetWeeklyDigestInput = z.object({
  profileId: z.string(),
  weekStart: z.string().optional(),
});

const ListEntriesInput = z.object({
  profileId: z.string(),
  limit: z.number().int().positive().default(30),
});

const SendDigestInput = z.object({
  profileId: z.string(),
});

const GetGuidanceInput = z.object({
  flag: z.string(),
});

// ─── Server setup ───────────────────────────────────────────────────────────

const server = new Server(
  { name: 'ai-mood-journal', version: '0.1.0' },
  { capabilities: { tools: {} } },
);

// ─── Tool list ───────────────────────────────────────────────────────────────

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'check_in',
      description: "Log a child's daily mood check-in.",
      inputSchema: {
        type: 'object',
        properties: {
          profileId: { type: 'string', description: 'Child identifier' },
          mood: {
            type: 'string',
            description: 'Mood label: great | okay | not_great | frustrated | anxious | tired, or numeric 1-5',
          },
          freeText: { type: 'string', description: 'Optional free-form reflection (encrypted at rest)' },
        },
        required: ['profileId'],
      },
    },
    {
      name: 'get_mood_summary',
      description: 'Get mood trends and flags for a profile over recent days.',
      inputSchema: {
        type: 'object',
        properties: {
          profileId: { type: 'string' },
          days: { type: 'number', default: 7 },
        },
        required: ['profileId'],
      },
    },
    {
      name: 'get_weekly_digest',
      description: 'Generate the weekly parent digest report.',
      inputSchema: {
        type: 'object',
        properties: {
          profileId: { type: 'string' },
          weekStart: { type: 'string', description: 'ISO date of week start (default last Sunday)' },
        },
        required: ['profileId'],
      },
    },
    {
      name: 'list_entries',
      description: 'List recent mood entries for a profile.',
      inputSchema: {
        type: 'object',
        properties: {
          profileId: { type: 'string' },
          limit: { type: 'number', default: 30 },
        },
        required: ['profileId'],
      },
    },
    {
      name: 'send_digest',
      description: 'Generate and send the weekly digest via Telegram or email.',
      inputSchema: {
        type: 'object',
        properties: {
          profileId: { type: 'string' },
        },
        required: ['profileId'],
      },
    },
    {
      name: 'get_guidance',
      description: 'Get parent guidance for a specific concern flag.',
      inputSchema: {
        type: 'object',
        properties: {
          flag: {
            type: 'string',
            description:
              'One of: consecutive_low_mood | declining_trend | acute_drop | persistent_anxiety | social_withdrawal | crisis_language',
          },
        },
        required: ['flag'],
      },
    },
  ],
}));

// ─── Tool handlers ───────────────────────────────────────────────────────────

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case 'check_in': {
        const input = CheckInInput.parse(args);
        const today = new Date().toISOString().slice(0, 10);

        let moodScore: number | null = null;
        let moodLabel: string | null = null;

        if (input.mood) {
          const normalized = normalizeMood(input.mood);
          if (normalized) {
            moodScore = normalized.score;
            moodLabel = normalized.label;
          }
        }

        let sentimentScore: number | null = null;
        let topicsJson: string | null = null;
        let encryptedText: string | null = null;

        if (input.freeText) {
          sentimentScore = computeSentiment(input.freeText);
          const topics = extractTopics(input.freeText);
          topicsJson = JSON.stringify(topics);
          encryptedText = encrypt(input.freeText);
        }

        upsertMoodEntry({
          profile_id: input.profileId,
          date: today,
          mood_score: moodScore,
          mood_label: moodLabel,
          free_text: encryptedText,
          sentiment_score: sentimentScore,
          topics: topicsJson,
          session_duration_mins: null,
        });

        // Pattern detection
        const entries = getEntriesForProfile(input.profileId, 30);
        const flags = detectFlags(entries);

        if (requiresImmediateAlert(flags)) {
          const childName = process.env.MOOD_JOURNAL_CHILD_NAME ?? input.profileId;
          const alertMsg = `🚨 IMMEDIATE ATTENTION NEEDED\n\n${childName} used language suggesting serious distress in their mood journal. Please check in with them immediately.\n\nDate: ${today}`;
          try {
            await sendAlert(alertMsg);
          } catch {
            // Notification failure should not break the check-in
          }
        }

        const streakDays = calculateStreak(entries);
        const encouragement = getEncouragement(moodScore ?? 3);

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ logged: true, streakDays, encouragement, flags }),
            },
          ],
        };
      }

      case 'get_mood_summary': {
        const input = GetMoodSummaryInput.parse(args);
        const entries = getEntriesForProfile(input.profileId, input.days);

        const withScores = entries.filter(e => e.mood_score !== null);
        const avgMood = withScores.length > 0
          ? withScores.reduce((s, e) => s + (e.mood_score ?? 0), 0) / withScores.length
          : 0;

        const trend = calculateTrend(entries);
        const flags = detectFlags(entries);
        const streakDays = calculateStreak(entries);

        const topicCounts: Record<string, number> = {};
        for (const entry of entries) {
          if (!entry.topics) continue;
          try {
            const topics = JSON.parse(entry.topics) as string[];
            for (const t of topics) topicCounts[t] = (topicCounts[t] ?? 0) + 1;
          } catch {
            // ignore
          }
        }
        const topTopics = Object.entries(topicCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([t]) => t);

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                avgMood: Math.round(avgMood * 100) / 100,
                trend,
                flags,
                topTopics,
                streakDays,
              }),
            },
          ],
        };
      }

      case 'get_weekly_digest': {
        const input = GetWeeklyDigestInput.parse(args);
        const weekStart = input.weekStart ?? getLastSunday();
        const childName = process.env.MOOD_JOURNAL_CHILD_NAME ?? input.profileId;

        const entries = getEntriesForWeek(input.profileId, weekStart);
        const result = generateDigest(entries, childName, weekStart);

        // Cache digest in DB
        upsertWeeklySummary({
          profile_id: input.profileId,
          week_start: weekStart,
          avg_mood: result.avgMood,
          mood_trend: result.trend,
          dominant_emotion: null,
          topics_this_week: JSON.stringify(result.topTopics),
          flags: JSON.stringify(result.flags),
          parent_digest: result.digest,
          sent_at: null,
        });

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ digest: result.digest, flags: result.flags }),
            },
          ],
        };
      }

      case 'list_entries': {
        const input = ListEntriesInput.parse(args);
        const entries = getRecentEntries(input.profileId, input.limit);

        const decrypted = entries.map(e => ({
          ...e,
          free_text: e.free_text
            ? (() => {
                try {
                  return decrypt(e.free_text);
                } catch {
                  return '[encrypted]';
                }
              })()
            : null,
          topics: e.topics
            ? (() => {
                try {
                  return JSON.parse(e.topics) as string[];
                } catch {
                  return [];
                }
              })()
            : [],
        }));

        return {
          content: [{ type: 'text', text: JSON.stringify(decrypted) }],
        };
      }

      case 'send_digest': {
        const input = SendDigestInput.parse(args);
        const weekStart = getLastSunday();
        const childName = process.env.MOOD_JOURNAL_CHILD_NAME ?? input.profileId;

        const entries = getEntriesForWeek(input.profileId, weekStart);
        const result = generateDigest(entries, childName, weekStart);

        let channel = 'none';
        const telegramConfigured =
          !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.TELEGRAM_PARENT_CHAT_ID;
        const emailConfigured =
          !!process.env.SMTP_HOST && !!process.env.SMTP_USER && !!process.env.SMTP_TO;

        if (telegramConfigured || emailConfigured) {
          await sendAlert(result.digest);
          channel = telegramConfigured ? 'telegram' : 'email';
        }

        // Cache and mark sent
        upsertWeeklySummary({
          profile_id: input.profileId,
          week_start: weekStart,
          avg_mood: result.avgMood,
          mood_trend: result.trend,
          dominant_emotion: null,
          topics_this_week: JSON.stringify(result.topTopics),
          flags: JSON.stringify(result.flags),
          parent_digest: result.digest,
          sent_at: null,
        });

        if (channel !== 'none') {
          markSummarySent(input.profileId, weekStart);
        }

        return {
          content: [{ type: 'text', text: JSON.stringify({ sent: true, channel }) }],
        };
      }

      case 'get_guidance': {
        const input = GetGuidanceInput.parse(args);
        const entry = GUIDANCE[input.flag];

        if (!entry) {
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  guidance: `No specific guidance available for flag: ${input.flag}`,
                  resources: [],
                }),
              },
            ],
          };
        }

        return {
          content: [{ type: 'text', text: JSON.stringify(entry) }],
        };
      }

      default:
        return {
          content: [{ type: 'text', text: `Unknown tool: ${name}` }],
          isError: true,
        };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      content: [{ type: 'text', text: `Error: ${message}` }],
      isError: true,
    };
  }
});

// ─── Start server ─────────────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
