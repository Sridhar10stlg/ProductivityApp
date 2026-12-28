// Pure rules of the workbook: derived columns (month, ISO week), what counts as "incomplete", and the numbers behind the
// Dashboard. Nothing here touches the database, so it is unit tested on its own (worklog.engine.test.ts).

export interface EngineEntry {
  id: number;
  date: string | null; // "YYYY-MM-DD" or null (no day recorded)
  natureOfWork: string | null;
  account: string | null;
  projectWork: string | null;
  importantTasksFeatures: string | null;
  toolsTechSkills: string | null;
  remarks: string | null;
  status: string | null;
  achievement: boolean;
}

// "2026-05-18" -> "2026-05"
export function monthOf(day: string | null): string | null {
  return day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day.slice(0, 7) : null;
}

// ISO 8601 week number (Monday first; week 1 holds the first Thursday of the year), like Excel's ISOWEEKNUM.
export function isoWeek(day: string | null): number | null {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const weekday = date.getUTCDay() || 7; // Monday = 1 ... Sunday = 7
  date.setUTCDate(date.getUTCDate() + 4 - weekday); // the Thursday of this week decides the year
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  return Math.ceil(((date.getTime() - yearStart) / 86400000 + 1) / 7);
}

// 0 = Monday ... 6 = Sunday
export function weekdayIndex(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7);
}

// The detail the Workbook asks for when something is completed: a row is incomplete while one of these is empty
export function missingDetails(e: Pick<EngineEntry, 'natureOfWork' | 'account' | 'projectWork' | 'status'>): string[] {
  const missing: string[] = [];
  if (!e.natureOfWork) missing.push('Nature of Work');
  if (!e.account) missing.push('Account');
  if (!e.projectWork) missing.push('Project / Work');
  if (!e.status) missing.push('Status');
  return missing;
}

// "Python, Agentfield" -> ["Python", "Agentfield"]
export function splitTools(text: string | null | undefined): string[] {
  return (text ?? '')
    .split(/[,;\n]/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export interface Counted {
  name: string;
  count: number;
}

function tally(values: (string | null | undefined)[], max?: number): Counted[] {
  const counts = new Map<string, number>();
  const names = new Map<string, string>(); // first spelling seen for a case-insensitive key
  for (const v of values) {
    const t = v?.trim();
    if (!t) continue;
    const key = t.toLowerCase();
    if (!names.has(key)) names.set(key, t);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const rows = [...counts.entries()]
    .map(([key, count]) => ({ name: names.get(key) as string, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return max ? rows.slice(0, max) : rows;
}

export interface DashboardFilter {
  month?: string | null; // "YYYY-MM"; empty = all
  account?: string | null; // empty = all
}

export interface DashboardResult {
  filter: { month: string; account: string };
  months: string[]; // months that have entries, newest first (for the dropdown)
  accounts: string[]; // accounts used, most entries first
  totals: {
    entries: number;
    projects: number;
    accounts: number;
    activeDays: number;
    achievements: number;
    incomplete: number; // entries missing nature, account, project or status
    noDate: number;
    latestDate: string | null;
    firstDate: string | null;
    busiestDay: { date: string; count: number } | null;
    currentStreak: number; // consecutive days with an entry, counted back from the latest entry
    longestStreak: number;
  };
  byNature: Counted[]; // an entry without a nature is counted as "(Untagged)"
  byAccount: Counted[];
  byStatus: Counted[];
  byProject: (Counted & { account: string | null })[];
  byTool: Counted[];
  byMonth: { month: string; count: number }[]; // 18 months ending at the latest month; respects the account filter only
  byWeekday: number[]; // Monday..Sunday
  heatmap: { date: string; count: number }[]; // every day with entries in the last 53 weeks before the latest entry; respects the account filter only
  recentAchievements: number[]; // entry ids, newest first
  recent: number[]; // entry ids of the latest entries in view
}

const UNTAGGED = '(Untagged)';
const NO_ACCOUNT = '(No account)';
const NO_STATUS = '(No status)';

function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

// Streaks of consecutive days in a sorted list of distinct days
function streaks(daysAsc: string[]): { current: number; longest: number } {
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of daysAsc) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  return { current: run, longest }; // `run` is the streak that ends at the latest day
}

const byNewest = (a: EngineEntry, b: EngineEntry) => (b.date ?? '').localeCompare(a.date ?? '') || b.id - a.id;

export function buildDashboard(all: EngineEntry[], filter: DashboardFilter = {}): DashboardResult {
  const month = filter.month && filter.month !== 'All' ? filter.month : '';
  const account = filter.account && filter.account !== 'All' ? filter.account : '';

  const inAccount = (e: EngineEntry) => !account || (e.account ?? '') === account;
  const accountRows = all.filter(inAccount);
  const view = accountRows.filter((e) => !month || monthOf(e.date) === month);

  const dated = view.filter((e) => e.date).sort(byNewest);
  const viewDays = [...new Set(dated.map((e) => e.date as string))].sort();
  const perDay = new Map<string, number>();
  for (const e of dated) perDay.set(e.date as string, (perDay.get(e.date as string) ?? 0) + 1);
  let busiest: { date: string; count: number } | null = null;
  for (const [date, count] of perDay) if (!busiest || count > busiest.count || (count === busiest.count && date > busiest.date)) busiest = { date, count };
  const st = streaks(viewDays);

  // Month list and the 18-month chart follow the latest month in the log (like the workbook), not today's date
  const monthsAll = [...new Set(all.map((e) => monthOf(e.date)).filter((m): m is string => !!m))].sort().reverse();
  const latestMonth = monthsAll[0] ?? null;
  const monthCounts = new Map<string, number>();
  for (const e of accountRows) {
    const m = monthOf(e.date);
    if (m) monthCounts.set(m, (monthCounts.get(m) ?? 0) + 1);
  }
  const byMonth: { month: string; count: number }[] = [];
  if (latestMonth) {
    for (let i = 17; i >= 0; i--) {
      const m = addMonths(latestMonth, -i);
      byMonth.push({ month: m, count: monthCounts.get(m) ?? 0 });
    }
  }

  const weekday = [0, 0, 0, 0, 0, 0, 0];
  for (const e of dated) weekday[weekdayIndex(e.date as string)]++;

  // Heatmap: the 53 weeks that end with the latest day that has an entry (account filter applies, month filter does not)
  const accountDated = accountRows.filter((e) => e.date);
  const latestAny = accountDated.reduce<string | null>((m, e) => (!m || (e.date as string) > m ? (e.date as string) : m), null);
  const heat = new Map<string, number>();
  if (latestAny) {
    const start = addDays(latestAny, -(53 * 7 - 1));
    for (const e of accountDated) if ((e.date as string) >= start) heat.set(e.date as string, (heat.get(e.date as string) ?? 0) + 1);
  }

  const projectKey = (e: EngineEntry) => `${(e.account ?? '').toLowerCase()}\u0000${(e.projectWork ?? '').trim().toLowerCase()}`;
  const projectRows = new Map<string, { name: string; account: string | null; count: number }>();
  for (const e of view) {
    const p = e.projectWork?.trim();
    if (!p) continue;
    const row = projectRows.get(projectKey(e));
    if (row) row.count++;
    else projectRows.set(projectKey(e), { name: p, account: e.account, count: 1 });
  }

  const accountsUsed = tally(all.map((e) => e.account));

  return {
    filter: { month: month || 'All', account: account || 'All' },
    months: monthsAll,
    accounts: accountsUsed.map((a) => a.name),
    totals: {
      entries: view.length,
      projects: projectRows.size,
      accounts: new Set(view.map((e) => (e.account ?? '').toLowerCase()).filter(Boolean)).size,
      activeDays: viewDays.length,
      achievements: view.filter((e) => e.achievement).length,
      incomplete: view.filter((e) => missingDetails(e).length > 0).length,
      noDate: view.filter((e) => !e.date).length,
      latestDate: dated[0]?.date ?? null,
      firstDate: viewDays[0] ?? null,
      busiestDay: busiest,
      currentStreak: viewDays.length ? st.current : 0,
      longestStreak: st.longest,
    },
    byNature: tally(view.map((e) => e.natureOfWork ?? UNTAGGED)),
    byAccount: tally(view.map((e) => e.account ?? NO_ACCOUNT)),
    byStatus: tally(view.map((e) => e.status ?? NO_STATUS)),
    byProject: [...projectRows.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 10),
    byTool: tally(view.flatMap((e) => splitTools(e.toolsTechSkills)), 12),
    byMonth,
    byWeekday: weekday,
    heatmap: [...heat.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, count]) => ({ date, count })),
    recentAchievements: view.filter((e) => e.achievement).sort(byNewest).slice(0, 6).map((e) => e.id),
    recent: [...view].sort(byNewest).slice(0, 10).map((e) => e.id),
  };
}
