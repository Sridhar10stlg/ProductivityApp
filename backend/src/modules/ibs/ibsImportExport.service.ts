import prisma from '../../shared/db/prisma';
import { normText, splitNewAndDuplicate } from '../../shared/utils/dedupe';
import type { HabitAuto } from './ibs.engine';
import { ensureDefaults } from './ibs.service';
import { importFileSchema } from './ibs.types';
import { HttpError } from '../../shared/utils/httpError';

// JSON backup of the whole IBS log. Importing the same file again adds nothing: movements and meals are
// matched with the shared count-based duplicate check, and a day that already exists is left as it is.

export async function exportJson() {
  await ensureDefaults();
  const [triggers, habits, checks, days, movements, meals, medications] = await Promise.all([
    prisma.ibsTrigger.findMany({ orderBy: { name: 'asc' } }),
    prisma.ibsHabit.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    prisma.ibsHabitCheck.findMany({ orderBy: { date: 'asc' }, include: { habit: true } }),
    prisma.ibsDay.findMany({ orderBy: { date: 'asc' } }),
    prisma.ibsMovement.findMany({ orderBy: [{ date: 'asc' }, { time: 'asc' }] }),
    prisma.ibsMeal.findMany({
      orderBy: [{ date: 'asc' }, { time: 'asc' }],
      include: { triggers: { include: { trigger: true } } },
    }),
    prisma.ibsMedication.findMany({ orderBy: [{ date: 'asc' }, { time: 'asc' }, { id: 'asc' }] }),
  ]);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    triggers: triggers.map((t) => ({ name: t.name, category: t.category })),
    habits: habits.map((h) => ({ name: h.name, archived: h.archived, auto: h.auto })),
    habitChecks: checks.map((c) => ({ date: c.date, habit: c.habit.name, done: c.done })),
    days: days.map((d) => ({
      date: d.date,
      status: d.status,
      sickReason: d.sickReason,
      fever: d.fever,
      vomiting: d.vomiting,
      tookMedication: d.tookMedication,
      bloating: d.bloating,
      painMax: d.painMax,
      notes: d.notes,
    })),
    movements: movements.map((m) => ({
      date: m.date,
      time: m.time,
      bristol: m.bristol,
      urgency: m.urgency,
      pain: m.pain,
      blood: m.blood,
      mucus: m.mucus,
      notes: m.notes,
    })),
    medications: medications.map((m) => ({ date: m.date, time: m.time, name: m.name, dose: m.dose, notes: m.notes })),
    meals: meals.map((m) => ({
      date: m.date,
      time: m.time,
      kind: m.kind,
      description: m.description,
      triggers: m.triggers.map((t) => t.trigger.name),
    })),
  };
}

export interface IbsImportResult {
  triggersCreated: number;
  habitsCreated: number;
  habitChecksAdded: number;
  daysAdded: number;
  daysSkipped: number;
  movementsAdded: number;
  movementsDuplicate: number;
  mealsAdded: number;
  mealsDuplicate: number;
  medicationsAdded: number;
  medicationsDuplicate: number;
}

export async function importJson(buffer: Buffer): Promise<IbsImportResult> {
  let raw: unknown;
  try {
    raw = JSON.parse(buffer.toString('utf-8').replace(/^﻿/, ''));
  } catch {
    throw HttpError.badRequest('This file is not valid JSON');
  }
  const parsed = importFileSchema.safeParse(raw);
  if (!parsed.success) throw HttpError.badRequest('Unrecognised format: expected an IBS export with days, movements and meals');
  const file = parsed.data;
  if (!file.days.length && !file.movements.length && !file.meals.length && !file.habitChecks.length && !file.medications.length) {
    throw HttpError.badRequest('The file has no days, movements, meals, medication or habit checks to import');
  }

  await ensureDefaults();
  const result: IbsImportResult = {
    triggersCreated: 0,
    habitsCreated: 0,
    habitChecksAdded: 0,
    daysAdded: 0,
    daysSkipped: 0,
    movementsAdded: 0,
    movementsDuplicate: 0,
    mealsAdded: 0,
    mealsDuplicate: 0,
    medicationsAdded: 0,
    medicationsDuplicate: 0,
  };

  await prisma.$transaction(
    async (tx) => {
      // 1. Triggers: create the missing ones (including names that only appear on meals)
      const idByName = new Map((await tx.ibsTrigger.findMany()).map((t) => [t.name.toLowerCase(), t.id]));
      const wanted = new Map<string, string>(); // lower name -> category
      for (const t of file.triggers) wanted.set(t.name.toLowerCase(), t.category ?? 'FOOD');
      for (const meal of file.meals) for (const name of meal.triggers ?? []) if (!wanted.has(name.toLowerCase())) wanted.set(name.toLowerCase(), 'FOOD');
      const displayName = new Map<string, string>();
      for (const t of file.triggers) displayName.set(t.name.toLowerCase(), t.name);
      for (const meal of file.meals) for (const name of meal.triggers ?? []) if (!displayName.has(name.toLowerCase())) displayName.set(name.toLowerCase(), name);
      for (const [lower, category] of wanted) {
        if (idByName.has(lower)) continue;
        const created = await tx.ibsTrigger.create({ data: { name: displayName.get(lower) as string, category } });
        idByName.set(lower, created.id);
        result.triggersCreated++;
      }

      // 1b. Food habits: create the missing ones (including names that only appear on checks), then add the ticks
      const habitIdByName = new Map((await tx.ibsHabit.findMany()).map((h) => [h.name.toLowerCase(), h.id]));
      const habitWanted = new Map<string, { name: string; archived: boolean; auto: HabitAuto | null }>();
      for (const h of file.habits) habitWanted.set(h.name.toLowerCase(), { name: h.name, archived: h.archived ?? false, auto: h.auto ?? null });
      for (const c of file.habitChecks) if (!habitWanted.has(c.habit.toLowerCase())) habitWanted.set(c.habit.toLowerCase(), { name: c.habit, archived: false, auto: null });
      let nextOrder = ((await tx.ibsHabit.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;
      for (const [lower, h] of habitWanted) {
        if (habitIdByName.has(lower)) continue;
        const created = await tx.ibsHabit.create({ data: { name: h.name, archived: h.archived, auto: h.auto, sortOrder: nextOrder++ } });
        habitIdByName.set(lower, created.id);
        result.habitsCreated++;
      }
      if (file.habitChecks.length) {
        const existingChecks = new Set((await tx.ibsHabitCheck.findMany()).map((c) => `${c.date}|${c.habitId}`));
        const fresh: { date: string; habitId: number; done: boolean }[] = [];
        for (const c of file.habitChecks) {
          const habitId = habitIdByName.get(c.habit.toLowerCase());
          if (habitId === undefined || existingChecks.has(`${c.date}|${habitId}`)) continue;
          existingChecks.add(`${c.date}|${habitId}`);
          fresh.push({ date: c.date, habitId, done: c.done ?? true });
        }
        if (fresh.length) await tx.ibsHabitCheck.createMany({ data: fresh });
        result.habitChecksAdded = fresh.length;
      }

      // 2. Days: a day that already exists is left as it is
      const existingDays = new Set((await tx.ibsDay.findMany({ select: { date: true } })).map((d) => d.date));
      for (const d of file.days) {
        if (existingDays.has(d.date)) {
          result.daysSkipped++;
          continue;
        }
        await tx.ibsDay.create({
          data: {
            date: d.date,
            status: d.status ?? null,
            sickReason: d.sickReason ?? null,
            fever: d.fever ?? false,
            vomiting: d.vomiting ?? false,
            tookMedication: d.tookMedication ?? false,
            bloating: d.bloating ?? null,
            painMax: d.painMax ?? null,
            notes: d.notes ?? null,
          },
        });
        existingDays.add(d.date);
        result.daysAdded++;
      }

      // 3. Movements
      if (file.movements.length) {
        const dates = file.movements.map((m) => m.date).sort();
        const existing = await tx.ibsMovement.findMany({ where: { date: { gte: dates[0], lte: dates[dates.length - 1] } } });
        type M = (typeof file.movements)[number];
        const keyOf = (m: { date: string; time?: string | null; bristol: number; urgency?: number; pain?: number | null; blood?: boolean; mucus?: boolean; notes?: string | null }) =>
          [m.date, m.time ?? '', m.bristol, m.urgency ?? 0, m.pain ?? '', m.blood ? 1 : 0, m.mucus ? 1 : 0, normText(m.notes)].join('|');
        const { fresh, duplicates } = splitNewAndDuplicate<M>(file.movements, existing.map(keyOf), keyOf);
        if (fresh.length) {
          await tx.ibsMovement.createMany({
            data: fresh.map((m) => ({
              date: m.date,
              time: m.time ?? null,
              bristol: m.bristol,
              urgency: m.urgency ?? 0,
              pain: m.pain ?? null,
              blood: m.blood ?? false,
              mucus: m.mucus ?? false,
              notes: m.notes ?? null,
            })),
          });
        }
        result.movementsAdded = fresh.length;
        result.movementsDuplicate = duplicates;
      }

      // 4. Meals
      if (file.meals.length) {
        const dates = file.meals.map((m) => m.date).sort();
        const existing = await tx.ibsMeal.findMany({
          where: { date: { gte: dates[0], lte: dates[dates.length - 1] } },
          include: { triggers: { include: { trigger: true } } },
        });
        type F = (typeof file.meals)[number];
        const tagKey = (names: string[]) => names.map((n) => n.toLowerCase()).sort().join(',');
        const keyOf = (m: { date: string; time?: string | null; kind: string; description?: string; triggers?: string[] }) =>
          [m.date, m.time ?? '', m.kind, normText(m.description), tagKey(m.triggers ?? [])].join('|');
        const existingKeys = existing.map((m) => keyOf({ ...m, triggers: m.triggers.map((t) => t.trigger.name) }));
        const { fresh, duplicates } = splitNewAndDuplicate<F>(file.meals, existingKeys, keyOf);
        for (const m of fresh) {
          const triggerIds = Array.from(new Set((m.triggers ?? []).map((n) => idByName.get(n.toLowerCase())).filter((id): id is number => id !== undefined)));
          await tx.ibsMeal.create({
            data: {
              date: m.date,
              time: m.time ?? null,
              kind: m.kind,
              description: m.description ?? '',
              triggers: { create: triggerIds.map((triggerId) => ({ triggerId })) },
            },
          });
        }
        result.mealsAdded = fresh.length;
        result.mealsDuplicate = duplicates;
      }

      // 5. Medication
      if (file.medications.length) {
        const dates = file.medications.map((m) => m.date).sort();
        const existing = await tx.ibsMedication.findMany({ where: { date: { gte: dates[0], lte: dates[dates.length - 1] } } });
        type D = (typeof file.medications)[number];
        const keyOf = (m: { date: string; time?: string | null; name: string; dose?: string | null }) =>
          [m.date, m.time ?? '', normText(m.name), normText(m.dose)].join('|');
        const { fresh, duplicates } = splitNewAndDuplicate<D>(file.medications, existing.map(keyOf), keyOf);
        if (fresh.length) {
          await tx.ibsMedication.createMany({
            data: fresh.map((m) => ({ date: m.date, time: m.time ?? null, name: m.name, dose: m.dose || null, notes: m.notes || null })),
          });
        }
        result.medicationsAdded = fresh.length;
        result.medicationsDuplicate = duplicates;
      }
    },
    { timeout: 120000, maxWait: 10000 }
  );

  return result;
}
