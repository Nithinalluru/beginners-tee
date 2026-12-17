import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const guides = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/guides' }),
  schema: z.object({
    title: z.string(),
    description: z.string().max(170),
    category: z.enum(['Getting started', 'On the course', 'Mindset', 'Gear', 'Practice']),
    readingMinutes: z.number(),
    updated: z.coerce.date(),
    pathStep: z.number().int().min(1).max(8).optional(),
    takeaways: z.array(z.string()).min(2),
    tool: z.object({ href: z.string(), label: z.string() }).optional(),
    faq: z.array(z.object({ q: z.string(), a: z.string() })).optional(),
  }),
});

const drills = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/drills' }),
  schema: z.object({
    title: z.string(),
    description: z.string().max(170),
    skill: z.enum(['Grip & setup', 'Contact', 'Slice', 'Shanks', 'Chipping', 'Bunkers', 'Putting', 'Routine & nerves']),
    where: z.array(z.enum(['Driving range', 'Backyard', 'Living room', 'Putting mat', 'Practice green', 'Practice bunker'])),
    minutes: z.number(),
    reps: z.string(),
    successTarget: z.string(),
    level: z.enum(['First week', 'Beginner', 'Improving beginner']),
    equipment: z.array(z.string()),
    steps: z.array(z.string()).min(3),
    pathStep: z.number().int().min(1).max(8),
    fixes: z.array(z.string()).default([]),
    updated: z.coerce.date(),
  }),
});

export const collections = { guides, drills };
