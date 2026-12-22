// Pure roll-up of the LeetCode log by pattern. Computed on read, never stored.

export interface PatternRow {
  pattern: string | null; // null = problems logged without a pattern
  total: number;
  easy: number;
  medium: number;
  hard: number;
  solo: number;
  soloRate: number; // 0-1
  avgMinutes: number | null; // over the problems that have minutes, rounded
  lastDate: string;
}

interface Entry {
  date: string;
  pattern: string | null;
  difficulty: string;
  minutes: number | null;
  solvedSolo: boolean;
}

// "Two pointers", "two pointers " and "TWO POINTERS" are one pattern. The spelling shown is the one used most often (first seen on a tie).
export function patternStats(entries: Entry[]): PatternRow[] {
  const groups = new Map<string, { names: Map<string, number>; rows: Entry[] }>();
  for (const e of entries) {
    const name = e.pattern?.trim() || null;
    const key = name ? name.toLowerCase() : '';
    const group = groups.get(key) ?? { names: new Map<string, number>(), rows: [] as Entry[] };
    if (name) group.names.set(name, (group.names.get(name) ?? 0) + 1);
    group.rows.push(e);
    groups.set(key, group);
  }

  const result: PatternRow[] = [];
  for (const [key, group] of groups) {
    let shown: string | null = null;
    let best = 0;
    for (const [name, n] of group.names) {
      if (n > best) {
        best = n;
        shown = name;
      }
    }
    const rows = group.rows;
    const timed = rows.filter((r) => r.minutes !== null).map((r) => r.minutes as number);
    const solo = rows.filter((r) => r.solvedSolo).length;
    result.push({
      pattern: key === '' ? null : shown,
      total: rows.length,
      easy: rows.filter((r) => r.difficulty === 'EASY').length,
      medium: rows.filter((r) => r.difficulty === 'MEDIUM').length,
      hard: rows.filter((r) => r.difficulty === 'HARD').length,
      solo,
      soloRate: solo / rows.length,
      avgMinutes: timed.length ? Math.round(timed.reduce((s, m) => s + m, 0) / timed.length) : null,
      lastDate: rows.reduce((max, r) => (r.date > max ? r.date : max), ''),
    });
  }

  // Most practised first; patterns with the same count by name; "no pattern" always last
  return result.sort((a, b) => {
    if ((a.pattern === null) !== (b.pattern === null)) return a.pattern === null ? 1 : -1;
    return b.total - a.total || (a.pattern ?? '').localeCompare(b.pattern ?? '');
  });
}
