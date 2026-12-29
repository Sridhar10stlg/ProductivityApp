// Completing a To-Do item that is about LeetCode fills the Streaks module for that day: the LeetCode habit is ticked and,
// when the item names a problem ("LeetCode #1299: Replace Elements ..."), the problem is added to the LeetCode log.
import prisma from '../../shared/db/prisma';

export interface LeetCodeSource {
  title: string;
  note?: string | null;
  project?: string | null;
  account?: string | null;
  tools?: string | null;
}

export interface LeetCodeFacts {
  number: number | null;
  problem: string; // "#1299 Replace Elements With Greatest Element On Right Side"
  link: string | null;
  pattern: string | null;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  notes: string | null;
}

const MENTION = /leet\s*-?\s*code/i;
const GENERIC_TAGS = new Set(['dsa', 'problem solving', 'problem-solving', 'leetcode', 'algorithms', 'algorithm', 'coding', 'practice', 'learning', 'data structures']);

// Is this item about LeetCode at all (title, project, account or a tool tag)?
export const isLeetCodeItem = (s: LeetCodeSource) => [s.title, s.project, s.account, s.tools].some((v) => !!v && MENTION.test(v));

const slugOf = (name: string) =>
  name.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// What the item says about its problem. Returns null when it only says "I did some LeetCode" (the habit is still ticked,
// but there is no problem to log).
export function parseLeetCode(s: LeetCodeSource): LeetCodeFacts | null {
  const title = s.title.trim().replace(/\s+/g, ' ');
  // "LeetCode #1299: Name", "Leetcode 1299 - Name", "#1299 Name", "1299. Name" after the word LeetCode
  const m = title.match(/(?:leet\s*-?\s*code\s*)?(?:problem\s*)?#\s*(\d{1,5})\s*[:.\-–—)]*\s*(.*)$/i) ?? title.match(/leet\s*-?\s*code\s+(\d{1,5})\s*[:.\-–—)]*\s*(.*)$/i);
  const number = m ? parseInt(m[1], 10) : null;
  let name = (m ? m[2] : title).trim();
  const projectIsLeetCode = !!s.project && MENTION.test(s.project);
  if (number === null) {
    // No number: only a project called LeetCode makes the title a problem name
    if (!projectIsLeetCode) return null;
    name = title.replace(MENTION, '').replace(/^[\s:\-–—]+/, '').trim() || title;
  }
  if (!name) return null;

  const hay = [title, s.note, s.tools].filter(Boolean).join(' ');
  const diff = hay.match(/\b(easy|medium|hard)\b/i)?.[1]?.toUpperCase() as LeetCodeFacts['difficulty'] | undefined;
  const pattern = (s.tools ?? '').split(/[,;\n]/).map((t) => t.trim()).find((t) => t && !GENERIC_TAGS.has(t.toLowerCase()) && !/^(easy|medium|hard)$/i.test(t)) ?? null;
  const slug = slugOf(name);
  return {
    number,
    problem: number !== null ? `#${number} ${name}` : name,
    link: slug ? `https://leetcode.com/problems/${slug}/` : null,
    pattern,
    difficulty: diff ?? 'EASY',
    notes: s.note?.trim() || null,
  };
}

// The habit that stands for LeetCode: the active one with the name containing "leetcode" that you tick most
async function leetCodeHabitId(): Promise<number | null> {
  const habits = await prisma.habit.findMany({ where: { archived: false }, select: { id: true, name: true, _count: { select: { entries: true } } } });
  const hit = habits.filter((h) => MENTION.test(h.name)).sort((a, b) => b._count.entries - a._count.entries || a.id - b.id)[0];
  return hit?.id ?? null;
}

export interface AutoLogResult { habitTicked: boolean; problemAdded: boolean }

// Idempotent: a tick that is already there (DONE or N/A) is left alone, and a problem already logged for the day is not added twice.
export async function autoLogLeetCode(source: LeetCodeSource, day: string): Promise<AutoLogResult> {
  const result: AutoLogResult = { habitTicked: false, problemAdded: false };
  if (!isLeetCodeItem(source)) return result;

  const habitId = await leetCodeHabitId();
  if (habitId !== null) {
    const date = await prisma.habitDay.upsert({ where: { date: day }, update: {}, create: { date: day, plan: 'A' } });
    const there = await prisma.habitEntry.findUnique({ where: { dayId_habitId: { dayId: date.id, habitId } } });
    if (!there) {
      await prisma.habitEntry.create({ data: { dayId: date.id, habitId, status: 'DONE' } });
      result.habitTicked = true;
    }
  }

  const facts = parseLeetCode(source);
  if (facts) {
    const sameDay = await prisma.leetCodeEntry.findMany({ where: { date: day }, select: { problem: true } });
    const key = (p: string) => p.trim().toLowerCase();
    if (!sameDay.some((e) => key(e.problem) === key(facts.problem))) {
      await prisma.leetCodeEntry.create({
        data: { date: day, problem: facts.problem, link: facts.link, pattern: facts.pattern, difficulty: facts.difficulty, notes: facts.notes, solvedSolo: true },
      });
      result.problemAdded = true;
    }
  }
  return result;
}
