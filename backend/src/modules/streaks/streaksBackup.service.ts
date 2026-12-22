import { z } from 'zod';
import prisma from '../../shared/db/prisma';
import { ymdSchema } from '../../shared/utils/dateText';
import { HttpError } from '../../shared/utils/httpError';
import fs from 'fs';
import path from 'path';
import dayjs from 'dayjs';
import { backupDatabase, backupDirectory } from '../../shared/db/backup';
import { ensureDefaults } from './streaks.service';

// A complete, lossless copy of everything the Streaks module stores: settings, phases, every habit field (schedules, weekly
// targets, start dates, archived, order, legacy columns), every day (plan, well-spent mark, notes, ticks) and the LeetCode log.
// Unlike the Excel export, restoring it brings back exactly what was saved. Scores and streaks are computed, so they are not in it.

export const BACKUP_FORMAT = 'productivity-streaks-backup';

const habitGroup = z.enum(['ANCHOR', 'BODY', 'BRAIN']);

export const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(1),
  exportedAt: z.string().optional(),
  settings: z.object({
    startDate: ymdSchema,
    productiveThreshold: z.number().min(0).max(1),
    planCThreshold: z.number().min(0).max(1),
    weeklyGoal: z.number().int().min(0).max(7),
    bodyNeeded: z.number().int().min(0).max(50),
    brainNeeded: z.number().int().min(0).max(50),
    gateEasy: z.number().int().min(0),
    gateTotal: z.number().int().min(0),
    gateMedium: z.number().int().min(0),
  }),
  phases: z.array(
    z.object({
      phase: z.number().int(),
      startsInWeek: z.number().int(),
      brainNeeded: z.number().int(),
      description: z.string().nullable(),
    })
  ),
  habits: z.array(
    z.object({
      name: z.string().min(1),
      group: habitGroup,
      activeFromPhase: z.number().int(),
      startDate: ymdSchema.nullable(),
      points: z.number().int(),
      weekdays: z.string().regex(/^[0-6](,[0-6])*$/).nullable(),
      weeklyTarget: z.number().int().min(1).max(7).nullable(),
      sortOrder: z.number().int(),
      archived: z.boolean(),
    })
  ),
  days: z.array(
    z.object({
      date: ymdSchema,
      plan: z.enum(['A', 'B', 'C']),
      wellSpent: z.boolean(),
      notes: z.string().nullable(),
      entries: z.array(z.object({ habit: z.string(), status: z.enum(['DONE', 'NA']) })),
    })
  ),
  leetcode: z.array(
    z.object({
      date: ymdSchema,
      problem: z.string(),
      link: z.string().nullable(),
      pattern: z.string().nullable(),
      difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']),
      minutes: z.number().int().nullable(),
      solvedSolo: z.boolean(),
      redoDone: z.boolean(),
      notes: z.string().nullable(),
    })
  ),
});

export type StreaksBackup = z.infer<typeof backupSchema>;

export async function createBackup(): Promise<StreaksBackup> {
  await ensureDefaults();
  const [settings, phases, habits, days, leetcode] = await Promise.all([
    prisma.habitSettings.findUniqueOrThrow({ where: { id: 1 } }),
    prisma.habitPhase.findMany({ orderBy: { phase: 'asc' } }),
    prisma.habit.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    prisma.habitDay.findMany({ orderBy: { date: 'asc' }, include: { entries: { include: { habit: { select: { name: true } } } } } }),
    prisma.leetCodeEntry.findMany({ orderBy: [{ date: 'asc' }, { id: 'asc' }] }),
  ]);

  return {
    format: BACKUP_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: {
      startDate: settings.startDate,
      productiveThreshold: settings.productiveThreshold,
      planCThreshold: settings.planCThreshold,
      weeklyGoal: settings.weeklyGoal,
      bodyNeeded: settings.bodyNeeded,
      brainNeeded: settings.brainNeeded,
      gateEasy: settings.gateEasy,
      gateTotal: settings.gateTotal,
      gateMedium: settings.gateMedium,
    },
    phases: phases.map((p) => ({ phase: p.phase, startsInWeek: p.startsInWeek, brainNeeded: p.brainNeeded, description: p.description })),
    habits: habits.map((h) => ({
      name: h.name,
      group: h.group as 'ANCHOR' | 'BODY' | 'BRAIN',
      activeFromPhase: h.activeFromPhase,
      startDate: h.startDate,
      points: h.points,
      weekdays: h.weekdays,
      weeklyTarget: h.weeklyTarget,
      sortOrder: h.sortOrder,
      archived: h.archived,
    })),
    days: days.map((d) => ({
      date: d.date,
      plan: d.plan as 'A' | 'B' | 'C',
      wellSpent: d.wellSpent,
      notes: d.notes,
      entries: d.entries.map((e) => ({ habit: e.habit.name, status: e.status as 'DONE' | 'NA' })).sort((a, b) => a.habit.localeCompare(b.habit)),
    })),
    leetcode: leetcode.map((l) => ({
      date: l.date,
      problem: l.problem,
      link: l.link,
      pattern: l.pattern,
      difficulty: l.difficulty as 'EASY' | 'MEDIUM' | 'HARD',
      minutes: l.minutes,
      solvedSolo: l.solvedSolo,
      redoDone: l.redoDone,
      notes: l.notes,
    })),
  };
}

export interface RestoreResult {
  snapshot: string | null; // where the previous data was saved before it was replaced
  habits: number;
  days: number;
  entries: number;
  leetcode: number;
}

// Replaces ALL Streaks data with the backup, in one transaction: either everything is restored or nothing changes.
export async function restoreBackup(buffer: Buffer): Promise<RestoreResult> {
  let raw: unknown;
  try {
    raw = JSON.parse(buffer.toString('utf8'));
  } catch {
    throw HttpError.badRequest('That file is not valid JSON');
  }
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw HttpError.badRequest(`That is not a Streaks backup file (${first.path.join('.') || 'format'}: ${first.message})`);
  }
  const data = parsed.data;

  const names = new Set<string>();
  for (const h of data.habits) {
    if (names.has(h.name)) throw HttpError.badRequest(`The backup lists the habit "${h.name}" twice`);
    names.add(h.name);
  }
  const dates = new Set<string>();
  for (const d of data.days) {
    if (dates.has(d.date)) throw HttpError.badRequest(`The backup has the day ${d.date} twice`);
    dates.add(d.date);
    const seen = new Set<string>();
    for (const e of d.entries) {
      if (!names.has(e.habit)) throw HttpError.badRequest(`Day ${d.date} refers to an unknown habit "${e.habit}"`);
      if (seen.has(e.habit)) throw HttpError.badRequest(`Day ${d.date} lists "${e.habit}" twice`);
      seen.add(e.habit);
    }
  }
  const phaseNumbers = new Set<number>();
  for (const p of data.phases) {
    if (phaseNumbers.has(p.phase)) throw HttpError.badRequest(`The backup lists phase ${p.phase} twice`);
    phaseNumbers.add(p.phase);
  }

  // Safety net first: a snapshot of the current Streaks data (JSON, restorable with this same feature) and the daily database
  // copy, both in the backups folder next to the database, so even a restore you regret can be undone.
  const dir = backupDirectory();
  let snapshot: string | null = null;
  if (dir) {
    snapshot = path.join(dir, `streaks-before-restore-${dayjs().format('YYYY-MM-DD-HHmmss')}.json`);
    fs.writeFileSync(snapshot, JSON.stringify(await createBackup(), null, 2));
  }
  await backupDatabase();

  const counts = await prisma.$transaction(
    async (tx) => {
      await tx.habitEntry.deleteMany();
      await tx.habitDay.deleteMany();
      await tx.habit.deleteMany();
      await tx.habitPhase.deleteMany();
      await tx.leetCodeEntry.deleteMany();

      await tx.habitSettings.upsert({ where: { id: 1 }, update: data.settings, create: { id: 1, ...data.settings } });
      if (data.phases.length) await tx.habitPhase.createMany({ data: data.phases });

      const idByName = new Map<string, number>();
      for (const h of data.habits) {
        const created = await tx.habit.create({ data: h });
        idByName.set(h.name, created.id);
      }

      let entries = 0;
      for (const d of data.days) {
        await tx.habitDay.create({
          data: {
            date: d.date,
            plan: d.plan,
            wellSpent: d.wellSpent,
            notes: d.notes,
            entries: { create: d.entries.map((e) => ({ habitId: idByName.get(e.habit) as number, status: e.status })) },
          },
        });
        entries += d.entries.length;
      }

      if (data.leetcode.length) await tx.leetCodeEntry.createMany({ data: data.leetcode });
      return { habits: data.habits.length, days: data.days.length, entries, leetcode: data.leetcode.length };
    },
    { timeout: 120_000, maxWait: 30_000 }
  );

  return { snapshot, ...counts };
}
