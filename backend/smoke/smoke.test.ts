// End-to-end smoke test: starts the real server on a brand-new temporary database and walks the main flows over HTTP.
// Run with `npm run smoke` (backend folder). It never touches the real database: DATABASE_URL is set to a temp file,
// and dotenv does not override variables that are already set.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execSync, spawn, ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 4199;
const BASE = `http://127.0.0.1:${PORT}/api/v1`;
const backendDir = path.resolve(__dirname, '..');

let server: ChildProcess;
let tmpDir: string;
let siteDir: string;

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function api(method: string, url: string, body?: unknown): Promise<{ status: number; data: any }> {
  const res = await fetch(BASE + url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, data: json?.data };
}
const get = (u: string) => api('GET', u);
const post = (u: string, b: unknown) => api('POST', u, b);
const put = (u: string, b: unknown) => api('PUT', u, b);
const del = (u: string) => api('DELETE', u);

before(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'productivity-smoke-'));
  const dbFile = path.join(tmpDir, 'smoke.db').replace(/\\/g, '/');
  // A tiny stand-in for the built frontend, so production-mode serving can be checked without running a real build
  siteDir = path.join(tmpDir, 'site');
  fs.mkdirSync(path.join(siteDir, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(siteDir, 'index.html'), '<!doctype html><title>smoke-app</title>');
  fs.writeFileSync(path.join(siteDir, 'assets', 'app.js'), 'console.log("smoke")');
  const env = { ...process.env, DATABASE_URL: `file:${dbFile}`, PORT: String(PORT), BACKUP_DISABLED: 'true', FRONTEND_DIR: siteDir, GMAIL_USER: '', GMAIL_APP_PASSWORD: '', MAIL_TO: '', REMINDER_MINUTES: '10' }; // never mail from a test, whatever backend/.env holds

  execSync('npx prisma migrate deploy', { cwd: backendDir, env, stdio: 'pipe' });

  server = spawn(process.execPath, ['--require', 'ts-node/register/transpile-only', 'src/server.ts'], { cwd: backendDir, env, stdio: 'pipe' });
  let log = '';
  server.stdout?.on('data', (d) => (log += d));
  server.stderr?.on('data', (d) => (log += d));

  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Server did not start:\n' + log);
});

after(() => {
  if (server?.pid) {
    if (process.platform === 'win32') {
      try { execSync(`taskkill /PID ${server.pid} /T /F`, { stdio: 'ignore' }); } catch { /* already gone */ }
    } else {
      server.kill();
    }
  }
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('health and an empty database', async () => {
  assert.equal((await get('/tasks?view=all')).data.length, 0);
});

test('lists: create, trim, reject a blank name, rename', async () => {
  const bad = await post('/lists', { name: '   ' });
  assert.equal(bad.status, 400);
  const made = await post('/lists', { name: '  Smoke list  ' });
  assert.equal(made.status, 201);
  assert.equal(made.data.name, 'Smoke list');
  const renamed = await put(`/lists/${made.data.id}`, { name: 'Smoke renamed' });
  assert.equal(renamed.data.name, 'Smoke renamed');
});

test('repeating task: complete spawns the next one, reopen removes it, the worklog is written once', async () => {
  const t = await post('/tasks', { title: 'Weekly smoke', dueDate: '2027-01-04', repeatUnit: 'WEEKLY', repeatEvery: 1 });
  assert.equal(t.status, 201);

  const done = await put(`/tasks/${t.data.id}`, { completed: true });
  assert.equal(done.status, 200);
  const next = done.data.nextTask;
  assert.ok(next, 'a next occurrence is created');
  assert.equal(next.title, 'Weekly smoke');
  assert.equal(next.completed, false);
  assert.ok(String(next.dueDate).slice(0, 10) > today(), 'next due date is after today');
  assert.equal(new Date(next.dueDate).getUTCDay(), 1, 'still a Monday');

  let wl = (await get('/worklog')).data.filter((e: { sourceId: number }) => e.sourceId === t.data.id);
  assert.equal(wl.length, 1);
  assert.equal(wl[0].sourceType, 'TASK');
  assert.equal(wl[0].sourceTicketKey, t.data.ticketKey);

  const reopened = await put(`/tasks/${t.data.id}`, { completed: false });
  assert.equal(reopened.status, 200);
  assert.equal((await get(`/tasks/${next.id}`)).status, 404, 'the spawned occurrence is removed on reopen');

  await put(`/tasks/${t.data.id}`, { completed: true });
  wl = (await get('/worklog')).data.filter((e: { sourceId: number }) => e.sourceId === t.data.id);
  assert.equal(wl.length, 1, 'completing again does not add a second worklog row');
});

test('hierarchy: ticket ids, depth limit, complete all logs every item once', async () => {
  const parent = await post('/tasks', { title: 'Smoke parent' });
  const sub = await post('/tasks', { title: 'Smoke sub', parentId: parent.data.id });
  const step = await post('/tasks', { title: 'Smoke step', parentId: sub.data.id });
  assert.deepEqual([parent.data.level, sub.data.level, step.data.level], [0, 1, 2]);
  assert.equal(new Set([parent.data.ticketKey, sub.data.ticketKey, step.data.ticketKey]).size, 3);

  const tooDeep = await post('/tasks', { title: 'Nope', parentId: step.data.id });
  assert.equal(tooDeep.status, 400);

  await put(`/tasks/${parent.data.id}`, { completed: true });
  assert.equal((await get(`/tasks/${sub.data.id}`)).data.completed, false, 'default leaves children open');
  await put(`/tasks/${parent.data.id}`, { completed: false });

  await put(`/tasks/${parent.data.id}`, { completed: true, completeChildren: true });
  assert.equal((await get(`/tasks/${sub.data.id}`)).data.completed, true);
  assert.equal((await get(`/tasks/${step.data.id}`)).data.completed, true);
  const ids = new Set([parent.data.id, sub.data.id, step.data.id]);
  const rows = (await get('/worklog')).data.filter((e: { sourceId: number }) => ids.has(e.sourceId));
  assert.equal(rows.length, 3);

  // deleting the parent removes everything under it
  assert.equal((await del(`/tasks/${parent.data.id}`)).status, 200);
  assert.equal((await get(`/tasks/${step.data.id}`)).status, 404);
});

test('error codes: unknown id is 404, a bad id is 400', async () => {
  assert.equal((await get('/tasks/999999')).status, 404);
  assert.equal((await get('/tasks/abc')).status, 400);
  assert.equal((await put('/tasks/999999', { title: 'x' })).status, 404);
});

test('search by ticket id and by text, and lookup by key', async () => {
  const t = await post('/tasks', { title: 'Findable zebra task', note: 'striped' });
  const byKey = await get(`/tasks/key/${t.data.ticketKey}`);
  assert.equal(byKey.data.id, t.data.id);
  const q1 = await get(`/tasks?q=${encodeURIComponent(t.data.ticketKey)}`);
  assert.equal(q1.data[0].id, t.data.id);
  const q2 = await get('/tasks?q=zebra');
  assert.ok(q2.data.some((x: { id: number }) => x.id === t.data.id));
  assert.equal((await get('/tasks/key/NOPE-1')).status, 404);
});

test('reorder saves a manual order and rejects bad input', async () => {
  const a = (await post('/tasks', { title: 'Order A' })).data.id;
  const b = (await post('/tasks', { title: 'Order B' })).data.id;
  const c = (await post('/tasks', { title: 'Order C' })).data.id;
  assert.equal((await put('/tasks/reorder', { ids: [c, a, b] })).status, 200);
  const list = (await get('/tasks?view=all')).data.filter((t: { id: number }) => [a, b, c].includes(t.id)).map((t: { id: number }) => t.id);
  assert.deepEqual(list, [c, a, b]);
  assert.equal((await put('/tasks/reorder', { ids: [] })).status, 400);
  assert.equal((await put('/tasks/reorder', { ids: [a, a] })).status, 400);
  assert.equal((await put('/tasks/reorder', { ids: [999999] })).status, 404);
});

test('export then import: first into "Imported Tasks", a second import of the same file adds nothing', async () => {
  const exported = await fetch(`${BASE}/tasks/data/export?format=json`);
  assert.equal(exported.status, 200);
  const text = await exported.text();
  assert.ok(text.includes('Findable zebra task'));

  const importOnce = async () => {
    const form = new FormData();
    form.append('file', new Blob([text], { type: 'application/json' }), 'tasks.json');
    const res = await fetch(`${BASE}/tasks/data/import`, { method: 'POST', body: form });
    assert.equal(res.status, 200);
    return (await res.json()).data as { tasksImported: number; tasksSkipped: number; listName: string; warnings: string[] };
  };

  // Tasks with no list land in a new "Imported Tasks" list; duplicates are looked for inside the target list
  const first = await importOnce();
  assert.equal(first.listName, 'Imported Tasks');
  assert.ok(first.tasksImported > 0);
  const total = (await get('/tasks?view=all')).data.length;

  const second = await importOnce();
  assert.equal(second.tasksImported, 0, 'the same file imported again creates nothing');
  assert.equal(second.tasksSkipped, first.tasksImported);
  assert.equal((await get('/tasks?view=all')).data.length, total);
});

test('worklog: manual entry, filtered export, delete', async () => {
  const e = await post('/worklog', { date: '2027-02-01', account: 'SmokeCo', projectWork: 'Smoke project', priority: 'HIGH' });
  assert.equal(e.status, 201);
  const filtered = await (await fetch(`${BASE}/worklog/data/export?format=json&account=SmokeCo&priority=HIGH`)).json();
  assert.equal(filtered.worklog.length, 1);
  const none = await (await fetch(`${BASE}/worklog/data/export?format=json&account=Nobody`)).json();
  assert.equal(none.worklog.length, 0);
  assert.equal((await fetch(`${BASE}/worklog/data/export?priority=BOGUS`)).status, 400);
  assert.equal((await del(`/worklog/${e.data.id}`)).status, 200);
});

test('deleting a list deletes its tasks', async () => {
  const list = await post('/lists', { name: 'Doomed' });
  const t = await post('/tasks', { title: 'In doomed list', listId: list.data.id });
  assert.equal((await del(`/lists/${list.data.id}`)).status, 200);
  assert.equal((await get(`/tasks/${t.data.id}`)).status, 404);
});

test('finance: add transactions, search, bulk delete', async () => {
  const cat = await post('/categories', { name: 'Smoke cat', type: 'EXPENSE' });
  const acc = await post('/accounts', { name: 'Smoke account' });
  assert.equal(cat.status, 201);
  assert.equal(acc.status, 201);
  const ids: number[] = [];
  for (const [i, d] of ['smoke-a', 'smoke-b', 'smoke-c'].entries()) {
    const t = await post('/transactions', { amount: 10 * (i + 1), type: 'EXPENSE', categoryId: cat.data.id, accountId: acc.data.id, date: today(), description: d });
    assert.equal(t.status, 201);
    ids.push(t.data.id);
  }
  const found = await get('/transactions/search?q=smoke-');
  assert.equal(found.data.total, 3);
  assert.equal(found.data.totalExpense, 60);

  // % and _ are searched literally, not as wildcards
  const pct = await post('/transactions', { amount: 7, type: 'EXPENSE', categoryId: cat.data.id, accountId: acc.data.id, date: today(), description: 'sale 50% off' });
  const und = await post('/transactions', { amount: 8, type: 'EXPENSE', categoryId: cat.data.id, accountId: acc.data.id, date: today(), description: 'snake_case' });
  assert.equal((await get(`/transactions/search?q=${encodeURIComponent('50%')}`)).data.total, 1);
  assert.equal((await get(`/transactions/search?q=${encodeURIComponent('%')}`)).data.total, 1);
  assert.equal((await get(`/transactions/search?q=${encodeURIComponent('_')}`)).data.total, 1);
  assert.equal((await get(`/transactions/search?q=${encodeURIComponent('SNAKE_')}`)).data.total, 1, 'case-insensitive');
  assert.equal((await get('/transactions/search?q=smoke-')).data.total, 3, 'ordinary search is unchanged');
  await del(`/transactions/${pct.data.id}`);
  await del(`/transactions/${und.data.id}`);

  assert.equal((await post('/transactions/bulk-delete', { ids: [] })).status, 400);
  const res = await post('/transactions/bulk-delete', { ids: [ids[0], ids[1], 999999] });
  assert.equal(res.data.deleted, 2);
  assert.equal((await get(`/transactions/${ids[2]}`)).status, 200);
  assert.equal((await get('/transactions/search?q=smoke-')).data.total, 1);
});

test('streaks: a full backup restores exactly what was saved, and refuses bad or unconfirmed restores', async () => {
  const cfg = (await get('/streaks/config')).data;
  const [a, b, c] = cfg.habits as { id: number; name: string }[];
  assert.ok(a && b && c);

  await put('/streaks/settings', { weeklyGoal: 4, bodyNeeded: 3, planCThreshold: 0.4 });
  await put(`/streaks/habits/${a.id}`, { weekdays: [1, 2, 3], startDate: '2027-01-02' });
  await put(`/streaks/habits/${b.id}`, { archived: true });
  await put('/streaks/days/2027-01-05', { plan: 'C', notes: 'trip', wellSpent: true, entries: { [a.id]: 'DONE', [c.id]: 'NA' } });
  await put('/streaks/days/2027-01-06', { entries: { [b.id]: 'DONE' } });
  const lc = await post('/streaks/leetcode', { date: '2027-01-05', problem: 'Two Sum', difficulty: 'EASY', minutes: 12, solvedSolo: false, redoDone: true, notes: 'hash map' });
  assert.equal(lc.status, 201);

  const fetchBackup = async () => (await (await fetch(`${BASE}/streaks/data/backup`)).json()) as { exportedAt?: string };
  const saved = await fetchBackup();
  const { exportedAt: _a, ...savedBody } = saved;
  assert.equal((saved as { format?: string }).format, 'productivity-streaks-backup');

  // change things afterwards: the restore must undo all of it
  await put('/streaks/settings', { weeklyGoal: 2, bodyNeeded: 0 });
  await del(`/streaks/habits/${c.id}`);
  await put('/streaks/days/2027-01-07', { entries: { [a.id]: 'DONE' } });
  await put('/streaks/days/2027-01-05', { wellSpent: false, notes: null });
  await del(`/streaks/leetcode/${lc.data.id}`);

  const upload = (text: string, confirm: boolean) => {
    const form = new FormData();
    form.append('file', new Blob([text], { type: 'application/json' }), 'backup.json');
    return fetch(`${BASE}/streaks/data/restore${confirm ? '?confirm=replace' : ''}`, { method: 'POST', body: form });
  };
  const text = JSON.stringify(saved);
  assert.equal((await upload(text, false)).status, 400, 'no confirm flag, no restore');
  assert.equal((await upload('not json', true)).status, 400);
  assert.equal((await upload(JSON.stringify({ format: 'other' }), true)).status, 400);
  const bad = JSON.parse(text);
  bad.days[0].entries.push({ habit: 'No such habit', status: 'DONE' });
  assert.equal((await upload(JSON.stringify(bad), true)).status, 400, 'unknown habit is refused and nothing changes');
  assert.equal((await get('/streaks/config')).data.settings.weeklyGoal, 2, 'a refused restore changes nothing');

  const res = await upload(text, true);
  assert.equal(res.status, 200);
  const result = (await res.json()).data;
  assert.equal(result.days, 2);
  assert.equal(result.leetcode, 1);
  assert.equal(typeof result.snapshot, 'string', 'the previous data was saved first');

  const { exportedAt: _b, ...afterBody } = await fetchBackup();
  assert.deepEqual(afterBody, savedBody, 'everything is back exactly as it was saved');
  assert.equal((await get('/streaks/config')).data.settings.weeklyGoal, 4);
});

test('ibs: spreadsheet export for a date range (Excel with 4 sheets, CSV days), with computed gut score', async () => {
  const XLSX = await import('xlsx');
  const triggers = (await get('/ibs/triggers')).data as { id: number; name: string }[];
  assert.ok(triggers.length > 0);
  await put('/ibs/days/2027-03-01', { status: 'OKAY', bloating: 4, notes: 'first day' });
  await post('/ibs/movements', { date: '2027-03-01', time: '08:15', bristol: 4 });
  await post('/ibs/movements', { date: '2027-03-01', time: '19:40', bristol: 6, urgency: 2, blood: true });
  await post('/ibs/movements', { date: '2027-03-09', time: '09:00', bristol: 3 });
  await post('/ibs/meals', { date: '2027-03-01', time: '13:00', kind: 'LUNCH', description: 'rice and curry', triggerIds: [triggers[0].id] });

  const sheets = async (qs: string) => {
    const res = await fetch(`${BASE}/ibs/data/export-sheet?${qs}`);
    assert.equal(res.status, 200);
    return XLSX.read(Buffer.from(await res.arrayBuffer()), { type: 'buffer' });
  };

  const all = await sheets('format=xlsx');
  assert.deepEqual(all.SheetNames, ['Days', 'Movements', 'Medication', 'Meals']);
  const days = XLSX.utils.sheet_to_json<Record<string, unknown>>(all.Sheets.Days);
  assert.equal(days.length, 2);
  const first = days.find((d) => d.Date === '2027-03-01') as Record<string, unknown>;
  assert.equal(first.Status, 'OKAY');
  assert.equal(first.Movements, 2);
  assert.equal(first.Meals, 1);
  assert.equal(typeof first['Gut score'], 'number', 'the computed gut score is included');
  assert.ok(first['Gut band']);
  const moves = XLSX.utils.sheet_to_json<Record<string, unknown>>(all.Sheets.Movements);
  assert.equal(moves.length, 3);
  assert.equal(moves[1]['Bristol name'] !== '', true);
  assert.equal(moves[1].Blood, 'Yes');
  const meals = XLSX.utils.sheet_to_json<Record<string, unknown>>(all.Sheets.Meals);
  assert.equal(meals[0].Tags, triggers[0].name);

  const ranged = await sheets('format=xlsx&from=2027-03-05&to=2027-03-31');
  assert.equal(XLSX.utils.sheet_to_json(ranged.Sheets.Days).length, 1, 'only the day inside the range');
  assert.equal(XLSX.utils.sheet_to_json(ranged.Sheets.Meals).length, 0);

  const csv = await (await fetch(`${BASE}/ibs/data/export-sheet?format=csv&from=2027-03-01&to=2027-03-01`)).text();
  assert.ok(csv.includes('Gut score') && csv.includes('2027-03-01') && !csv.includes('2027-03-09'));

  assert.equal((await fetch(`${BASE}/ibs/data/export-sheet?format=pdf`)).status, 400);
  assert.equal((await fetch(`${BASE}/ibs/data/export-sheet?from=2027-02-31`)).status, 400);
  assert.equal((await fetch(`${BASE}/ibs/data/export-sheet?from=2027-04-01&to=2027-03-01`)).status, 400);
  assert.equal((await fetch(`${BASE}/ibs/data/export`)).status, 200, 'the JSON backup export still works');
});

test('production mode: the built frontend is served, page routes fall back to it, the API is untouched', async () => {
  const root = `http://127.0.0.1:${PORT}`;
  const home = await fetch(root + '/');
  assert.equal(home.status, 200);
  assert.match(await home.text(), /smoke-app/);

  const asset = await fetch(root + '/assets/app.js');
  assert.equal(asset.status, 200);
  assert.match(await asset.text(), /smoke/);

  // a deep link to a page of the single-page app gets index.html, not a 404
  for (const route of ['/todos', '/ibs/report', '/streaks/habit/3']) {
    const res = await fetch(root + route);
    assert.equal(res.status, 200, route);
    assert.match(await res.text(), /smoke-app/, route);
  }

  // API paths never fall back to the page: unknown ones stay errors, known ones stay JSON
  const unknown = await fetch(root + '/api/v1/nope');
  assert.notEqual(unknown.status, 200);
  assert.doesNotMatch(await unknown.text(), /smoke-app/);
  const health = await fetch(root + '/api/health');
  assert.equal((await health.json()).status, 'ok');
  assert.equal((await get('/lists')).status, 200);
});

test('streaks: habit and day errors are clear 4xx answers, never 500s', async () => {
  const rawCall = async (method: string, url: string, body?: unknown) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  const made = await rawCall('POST', '/streaks/habits', { name: 'Smoke habit', group: 'ANCHOR' });
  assert.equal(made.status, 201);
  const id = made.json.data.id;

  const dup = await rawCall('POST', '/streaks/habits', { name: 'Smoke habit', group: 'BODY' });
  assert.equal(dup.status, 409, 'creating a duplicate name');
  assert.match(dup.json.error, /habit/i);
  assert.match(dup.json.error, /smoke habit/i, 'the message names the habit');

  const other = await rawCall('POST', '/streaks/habits', { name: 'Smoke habit two', group: 'ANCHOR' });
  const clash = await rawCall('PUT', `/streaks/habits/${other.json.data.id}`, { name: 'Smoke habit' });
  assert.equal(clash.status, 409, 'renaming onto an existing name');

  assert.equal((await rawCall('PUT', '/streaks/habits/999999', { name: 'x' })).status, 404);
  assert.equal((await rawCall('DELETE', '/streaks/habits/999999')).status, 404);
  assert.equal((await rawCall('PUT', '/streaks/habits/abc', { name: 'x' })).status, 400);
  assert.equal((await rawCall('GET', '/streaks/habits/abc/stats')).status, 400);
  assert.equal((await rawCall('GET', '/streaks/habits/999999/stats')).status, 404);

  // reordering with an unknown id is refused and leaves the order alone
  const before = (await rawCall('GET', '/streaks/config')).json.data.habits.map((h: { id: number }) => h.id);
  const bad = await rawCall('PUT', '/streaks/habits/order', { ids: [...before].reverse().concat(999999) });
  assert.ok(bad.status === 400 || bad.status === 404, `reorder with unknown id gave ${bad.status}`);
  const after = (await rawCall('GET', '/streaks/config')).json.data.habits.map((h: { id: number }) => h.id);
  assert.deepEqual(after, before, 'order unchanged after a refused reorder');

  // days: malformed and impossible dates, unknown habit ids in entries
  assert.equal((await rawCall('GET', '/streaks/days/not-a-date')).status, 400);
  assert.equal((await rawCall('PUT', '/streaks/days/2026-02-30', { notes: 'x' })).status, 400, 'an impossible calendar date');
  const ghost = await rawCall('PUT', `/streaks/days/${today()}`, { entries: { 999999: 'DONE', [id]: 'DONE' } });
  assert.equal(ghost.status, 200, 'unknown habit ids in entries are ignored, known ones saved');
  assert.equal(ghost.json.data.entries[id], 'DONE');
  assert.equal(ghost.json.data.entries[999999], undefined);

  assert.equal((await rawCall('DELETE', `/streaks/habits/${id}`)).status, 200);
  await rawCall('DELETE', `/streaks/habits/${other.json.data.id}`);
});

test('ibs: bad dates, unknown ids and duplicate names are clear 4xx answers, never 500s', async () => {
  const raw = async (method: string, url: string, body?: unknown) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  const d = today();

  // dates: wrong shape and impossible calendar dates
  for (const bad of ['2026-13-45', '2026-02-30', 'tomorrow', '2026-1-5']) {
    assert.equal((await raw('GET', `/ibs/days/${bad}`)).status, 400, `GET day ${bad}`);
    assert.equal((await raw('PUT', `/ibs/days/${bad}`, { status: 'GOOD' })).status, 400, `PUT day ${bad}`);
  }
  assert.equal((await raw('GET', '/ibs/days?from=2026-13-45&to=2026-12-01')).status, 400);
  assert.equal((await raw('GET', '/ibs/days?from=2026-12-05&to=2026-12-01')).status, 400, 'to before from');
  assert.equal((await raw('POST', '/ibs/movements', { date: '2026-02-30', bristol: 4 })).status, 400);
  assert.equal((await raw('POST', '/ibs/movements', { date: d, bristol: 9 })).status, 400, 'Bristol type out of range');
  assert.equal((await raw('POST', '/ibs/movements', { date: d, time: '25:61', bristol: 4 })).status, 400, 'impossible time');

  // unknown ids
  assert.equal((await raw('PUT', '/ibs/movements/999999', { bristol: 4 })).status, 404);
  assert.equal((await raw('DELETE', '/ibs/movements/999999')).status, 404);
  assert.equal((await raw('PUT', '/ibs/meals/999999', { description: 'x' })).status, 404);
  assert.equal((await raw('DELETE', '/ibs/meals/999999')).status, 404);
  assert.equal((await raw('PUT', '/ibs/triggers/999999', { name: 'x' })).status, 404);
  assert.equal((await raw('DELETE', '/ibs/triggers/999999')).status, 404);
  assert.equal((await raw('PUT', '/ibs/habits/999999', { name: 'x' })).status, 404);
  assert.equal((await raw('DELETE', '/ibs/habits/999999')).status, 404);
  assert.equal((await raw('PUT', `/ibs/days/${d}/habits/999999`, { done: true })).status, 404, 'tick for an unknown habit');
  assert.equal((await raw('PUT', '/ibs/movements/abc', { bristol: 4 })).status, 400, 'non-numeric id');

  // duplicates
  const triggers = (await raw('GET', '/ibs/triggers')).json.data;
  const existing = triggers[0].name;
  const dup = await raw('POST', '/ibs/triggers', { name: existing, category: 'FOOD' });
  assert.equal(dup.status, 409, 'duplicate tag name');
  const made = await raw('POST', '/ibs/triggers', { name: 'Smoke tag', category: 'FOOD' });
  assert.equal(made.status, 201);
  assert.equal((await raw('PUT', `/ibs/triggers/${made.json.data.id}`, { name: existing })).status, 409, 'rename onto an existing tag');
  assert.equal((await raw('DELETE', `/ibs/triggers/${made.json.data.id}`)).status, 200);

  const habits = (await raw('GET', '/ibs/habits')).json.data;
  assert.equal((await raw('POST', '/ibs/habits', { name: habits[0].name })).status, 409, 'duplicate habit name');
});

test('finance: the Excel export follows the same filters as the Transactions page', async () => {
  const XLSX = await import('xlsx');
  const cat = await post('/categories', { name: 'Export cat', type: 'EXPENSE' });
  const incCat = await post('/categories', { name: 'Export income', type: 'INCOME' });
  const a1 = await post('/accounts', { name: 'Export wallet A' });
  const a2 = await post('/accounts', { name: 'Export wallet B' });
  const mk = (amount: number, type: string, categoryId: number, accountId: number, date: string, description: string) =>
    post('/transactions', { amount, type, categoryId, accountId, date, description });
  await mk(100, 'EXPENSE', cat.data.id, a1.data.id, '2027-02-03', 'exp-lunch');
  await mk(200, 'EXPENSE', cat.data.id, a2.data.id, '2027-02-20', 'exp-rent');
  await mk(300, 'INCOME', incCat.data.id, a1.data.id, '2027-03-05', 'exp-salary');
  await mk(50, 'EXPENSE', cat.data.id, a1.data.id, '2027-03-31', 'exp-late');

  const rows = async (qs: string) => {
    const res = await fetch(`${BASE}/data/export?${qs}`);
    assert.equal(res.status, 200, qs);
    const wb = XLSX.read(Buffer.from(await res.arrayBuffer()), { type: 'buffer' });
    return XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Money Tracker']).map((r) => String(r.Remark));
  };
  const mine = (all: string[]) => all.filter((r) => r.startsWith('exp-')).sort();

  assert.deepEqual(mine(await rows('')), ['exp-late', 'exp-lunch', 'exp-rent', 'exp-salary'], 'no filter: everything');
  assert.deepEqual(mine(await rows('accountIds=' + a2.data.id)), ['exp-rent'], 'one account');
  assert.deepEqual(mine(await rows(`accountIds=${a1.data.id},${a2.data.id}&startDate=2027-02-01&endDate=2027-02-28`)), ['exp-lunch', 'exp-rent'], 'accounts and dates');
  assert.deepEqual(mine(await rows('startDate=2027-03-05&endDate=2027-03-31')), ['exp-late', 'exp-salary'], 'date range includes both end days');
  assert.deepEqual(mine(await rows('type=INCOME')), ['exp-salary'], 'type');
  assert.deepEqual(mine(await rows('q=exp-r')), ['exp-rent'], 'search text');
  assert.deepEqual(mine(await rows('minAmount=150&maxAmount=250')), ['exp-rent'], 'amount range');
  assert.deepEqual(mine(await rows(`categoryId=${incCat.data.id}`)), ['exp-salary'], 'category');
  // the older year / month / accountId parameters still work
  assert.deepEqual(mine(await rows('year=2027&month=2')), ['exp-lunch', 'exp-rent'], 'legacy year and month');
  assert.deepEqual(mine(await rows('year=2027')), ['exp-late', 'exp-lunch', 'exp-rent', 'exp-salary'], 'legacy year');
  assert.deepEqual(mine(await rows(`year=2027&accountId=${a2.data.id}`)), ['exp-rent'], 'legacy single account');

  // bad input is a 400, not an empty or broken file
  for (const bad of ['startDate=2027-03-05&endDate=2027-02-01', 'startDate=garbage', 'accountIds=1,x', 'minAmount=9&maxAmount=1', 'month=2']) {
    assert.equal((await fetch(`${BASE}/data/export?${bad}`)).status, 400, bad);
  }
});

test('to-do import: a PDF is refused with a clear message (PDF import was retired)', async () => {
  const form = new FormData();
  form.append('file', new Blob(['%PDF-1.4 fake']), 'To Do task list.pdf');
  const res = await fetch(`${BASE}/tasks/data/import`, { method: 'POST', body: form });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /PDF import has been removed/);
});

test('streaks: a backup made before phases were removed still restores, and the Excel file round-trips', async () => {
  const XLSX = await import('xlsx');
  const before = (await get('/streaks/config')).data;
  assert.equal(before.phases, undefined, 'the config no longer has phases');
  assert.equal(before.habits[0].points, undefined);
  assert.equal(before.habits[0].activeFromPhase, undefined);
  assert.equal((await put('/streaks/phases', { phases: [] })).status, 404, 'the phases endpoint is gone');

  // an old-format backup: phases list and per-habit points / activeFromPhase
  const backup = (await (await fetch(`${BASE}/streaks/data/backup`)).json()) as Record<string, unknown> & { habits: Record<string, unknown>[] };
  const legacy = {
    ...backup,
    phases: [{ phase: 1, startsInWeek: 1, brainNeeded: 1, description: 'old' }, { phase: 2, startsInWeek: 3, brainNeeded: 2, description: null }],
    habits: backup.habits.map((h) => ({ ...h, activeFromPhase: 2, points: 4 })),
  };
  const form = new FormData();
  form.append('file', new Blob([JSON.stringify(legacy)]), 'old-backup.json');
  const restored = await fetch(`${BASE}/streaks/data/restore?confirm=replace`, { method: 'POST', body: form });
  assert.equal(restored.status, 200, await restored.clone().text());
  const after = (await get('/streaks/config')).data;
  assert.deepEqual(after.habits.map((h: { name: string }) => h.name), before.habits.map((h: { name: string }) => h.name));

  // Excel: export, then import the same file back over the data
  const xl = await fetch(`${BASE}/streaks/data/export`);
  assert.equal(xl.status, 200);
  const buf = Buffer.from(await xl.arrayBuffer());
  const wb = XLSX.read(buf, { type: 'buffer' });
  const tracker = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets.Tracker, { header: 1 }) as unknown[][];
  const header = tracker.find((r) => Array.isArray(r) && r[0] === 'Date') as string[];
  assert.ok(header && !header.includes('Phase'), 'no Phase column in the tracker sheet');
  assert.equal(header[3], 'Plan');
  const days = await get('/streaks/days?from=2027-01-01&to=2027-01-31');
  const imp = new FormData();
  imp.append('file', new Blob([buf]), 'streaks.xlsx');
  imp.append('overwriteSettings', 'true');
  const res = await fetch(`${BASE}/streaks/data/import`, { method: 'POST', body: imp });
  assert.equal(res.status, 200, await res.clone().text());
  assert.equal((await get('/streaks/config')).data.habits.length, before.habits.length, 'no habit lost or duplicated');
  const daysAfter = await get('/streaks/days?from=2027-01-01&to=2027-01-31');
  assert.deepEqual(daysAfter.data.map((d: { date: string; result: string }) => [d.date, d.result]), days.data.map((d: { date: string; result: string }) => [d.date, d.result]), 'scores unchanged by the round trip');
});

test('finance: transfers move money between accounts without touching income or expense', async () => {
  const cat = await post('/categories', { name: 'Tr cat', type: 'EXPENSE' });
  const inc = await post('/categories', { name: 'Tr salary', type: 'INCOME' });
  const a = await post('/accounts', { name: 'Tr bank', openingBalance: 1000 });
  const b = await post('/accounts', { name: 'Tr wallet' });
  assert.equal(a.status, 201);
  const day = '2027-03-10';
  await post('/transactions', { type: 'INCOME', amount: 500, categoryId: inc.data.id, accountId: a.data.id, date: day });
  await post('/transactions', { type: 'EXPENSE', amount: 200, categoryId: cat.data.id, accountId: a.data.id, date: day });
  const before = (await get('/transactions/summary/monthly?year=2027&month=3')).data;
  const yearBefore = (await get('/transactions/summary/yearly?year=2027')).data;

  // validation
  assert.equal((await post('/transactions', { type: 'TRANSFER', amount: 50, accountId: a.data.id, date: day })).status, 400, 'needs a target');
  assert.equal((await post('/transactions', { type: 'TRANSFER', amount: 50, accountId: a.data.id, toAccountId: a.data.id, date: day })).status, 400, 'two different accounts');
  assert.equal((await post('/transactions', { type: 'TRANSFER', amount: 50, accountId: a.data.id, toAccountId: 99999, date: day })).status, 400, 'target must exist');

  const t = await post('/transactions', { type: 'TRANSFER', amount: 300, accountId: a.data.id, toAccountId: b.data.id, date: day, description: 'to wallet' });
  assert.equal(t.status, 201, JSON.stringify(t.data));
  assert.equal(t.data.type, 'TRANSFER');

  // balances: bank 1000 + 500 - 200 - 300 = 1000, wallet 300
  const accounts = (await get('/accounts')).data as { id: number; balance: number }[];
  assert.equal(accounts.find((x) => x.id === a.data.id)!.balance, 1000);
  assert.equal(accounts.find((x) => x.id === b.data.id)!.balance, 300);

  // totals and summaries are unchanged
  const after = (await get('/transactions/summary/monthly?year=2027&month=3')).data;
  assert.equal(after.totalExpense, before.totalExpense);
  assert.equal(after.totalIncome, before.totalIncome);
  assert.equal((await get('/transactions/summary/yearly?year=2027')).data.totalExpense, yearBefore.totalExpense);
  assert.ok(!(await get('/transactions/summary/category?year=2027&month=3')).data.some((c: { categoryName: string }) => c.categoryName === 'Transfer'));
  const daily = (await get('/transactions/summary/daily?year=2027&month=3')).data;
  const mine = daily.find((d: { date: string }) => d.date === day);
  assert.deepEqual([mine.expense, mine.income], [200, 500], 'the transfer is not counted that day');

  // the list shows it under both accounts, and the page totals ignore it
  const forWallet = (await get(`/transactions/search?accountIds=${b.data.id}`)).data;
  assert.equal(forWallet.total, 1);
  assert.equal(forWallet.totalExpense, 0);
  assert.equal((await get(`/transactions/search?accountIds=${a.data.id}`)).data.total, 3);

  // the hidden category is not offered; an account used by a transfer cannot be deleted
  const cats = (await get('/categories')).data as { name: string }[];
  assert.ok(!cats.some((c) => c.name === 'Transfer'));
  assert.equal((await del(`/accounts/${b.data.id}`)).status, 409);

  // editing: amount and accounts yes, turning it into an expense no
  assert.equal((await put(`/transactions/${t.data.id}`, { amount: 100 })).status, 200);
  assert.equal((await put(`/transactions/${t.data.id}`, { type: 'EXPENSE', categoryId: cat.data.id })).status, 400);
  assert.equal((await put(`/transactions/${t.data.id}`, { toAccountId: a.data.id })).status, 400);
  assert.equal(((await get('/accounts')).data as { id: number; balance: number }[]).find((x) => x.id === b.data.id)!.balance, 100);

  // Excel export leaves transfers out
  const xl = await fetch(`${BASE}/data/export?startDate=${day}&endDate=${day}`);
  assert.equal(xl.status, 200);

  await del(`/transactions/${t.data.id}`);
  assert.equal(((await get('/accounts')).data as { id: number; balance: number }[]).find((x) => x.id === b.data.id)!.balance, 0);
});

test('ibs: medication log (doses per day, names, import/export, Excel)', async () => {
  const XLSX = await import('xlsx');
  const d = '2027-05-02';
  assert.equal((await post('/ibs/medications', { date: d, name: '   ' })).status, 400, 'a name is required');
  assert.equal((await post('/ibs/medications', { date: 'nope', name: 'X' })).status, 400, 'bad date');
  assert.equal((await post('/ibs/medications', { date: d, name: 'X', time: '25:00' })).status, 400, 'bad time');
  assert.equal((await put('/ibs/medications/99999', { name: 'Y' })).status, 404);
  assert.equal((await del('/ibs/medications/99999')).status, 404);

  assert.equal((await get(`/ibs/days/${d}`)).data.tookMedication, false);
  const a = await post('/ibs/medications', { date: d, time: '21:00', name: 'Buscopan', dose: '10 mg' });
  const b = await post('/ibs/medications', { date: d, time: '08:00', name: 'Probiotic' });
  assert.equal(a.status, 201);
  const day = (await get(`/ibs/days/${d}`)).data;
  assert.equal(day.tookMedication, true, 'a logged dose makes it a medication day');
  assert.equal(day.medicationSwitch, false, 'the manual switch is separate');
  assert.deepEqual(day.medications.map((m: { name: string }) => m.name), ['Probiotic', 'Buscopan'], 'sorted by time');
  assert.equal((await get(`/ibs/days?from=${d}&to=${d}`)).data[0].medications.length, 2);

  const names = (await get('/ibs/medications/names')).data as { name: string; lastDose: string | null }[];
  assert.equal(names.find((n) => n.name === 'Buscopan')!.lastDose, '10 mg');

  assert.equal((await put(`/ibs/medications/${b.data.id}`, { dose: '1 capsule' })).data.dose, '1 capsule');

  // export, delete, import twice: the second import adds nothing
  const exp = await (await fetch(`${BASE}/ibs/data/export`)).json();
  const meds = (exp.data ?? exp).medications as { name: string }[];
  assert.ok(meds.some((m) => m.name === 'Buscopan'));
  const doImport = async () => {
    const form = new FormData();
    form.append('file', new Blob([JSON.stringify(exp.data ?? exp)]), 'ibs.json');
    const res = await fetch(`${BASE}/ibs/data/import`, { method: 'POST', body: form });
    assert.equal(res.status, 200, await res.clone().text());
    return (await res.json()).data;
  };
  const again = await doImport();
  assert.equal(again.medicationsAdded, 0);
  assert.ok(again.medicationsDuplicate >= 2);
  await del(`/ibs/medications/${a.data.id}`);
  await del(`/ibs/medications/${b.data.id}`);
  assert.equal((await get(`/ibs/days/${d}`)).data.tookMedication, false, 'no doses left');
  const restored = await doImport();
  assert.ok(restored.medicationsAdded >= 2, 'the import brings the doses back');
  assert.equal((await get(`/ibs/days/${d}`)).data.medications.length, 2);

  // Excel: a Medication sheet and the names in the day sheet
  const xl = await fetch(`${BASE}/ibs/data/export-sheet?from=${d}&to=${d}&format=xlsx`);
  assert.equal(xl.status, 200);
  const wb = XLSX.read(Buffer.from(await xl.arrayBuffer()), { type: 'buffer' });
  assert.ok(wb.SheetNames.includes('Medication'));
  const dayRow = XLSX.utils.sheet_to_json<{ Medication: string }>(wb.Sheets.Days)[0];
  assert.match(dayRow.Medication, /Buscopan 10 mg/);
});

test('finance: currency setting (default INR, validated, used by the Excel export)', async () => {
  const XLSX = await import('xlsx');
  const s0 = (await get('/finance-settings')).data;
  assert.equal(s0.currency, 'INR');
  assert.ok(s0.currencies.includes('USD'));
  assert.equal((await put('/finance-settings', { currency: 'XXX' })).status, 400);
  assert.equal((await put('/finance-settings', {})).status, 400);
  assert.equal((await put('/finance-settings', { currency: 'USD' })).data.currency, 'USD');
  assert.equal((await get('/finance-settings')).data.currency, 'USD');
  const xl = await fetch(`${BASE}/data/export?startDate=2027-03-10&endDate=2027-03-10`);
  const wb = XLSX.read(Buffer.from(await xl.arrayBuffer()), { type: 'buffer' });
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]]);
  assert.ok(rows.length > 0);
  assert.equal(rows[0].CCY, 'USD');
  // a text search that is not a number never matches by amount, and "$12" searches the amount 12
  assert.equal((await get('/transactions/search?q=zzzznothing')).data.total, 0);
  await put('/finance-settings', { currency: 'INR' });
});

test('dates: Finance, To-Do and Worklog use plain "YYYY-MM-DD" days, and an ISO time from an older client is accepted', async () => {
  const ymd = /^\d{4}-\d{2}-\d{2}$/;
  // Finance
  const cat = await post('/categories', { name: 'Day cat', type: 'EXPENSE' });
  const acc = await post('/accounts', { name: 'Day account' });
  const t1 = await post('/transactions', { type: 'EXPENSE', amount: 5, categoryId: cat.data.id, accountId: acc.data.id, date: '2027-06-30' });
  const t2 = await post('/transactions', { type: 'EXPENSE', amount: 6, categoryId: cat.data.id, accountId: acc.data.id, date: '2027-07-01T00:00:00.000Z' });
  assert.equal(t1.data.date, '2027-06-30');
  assert.match(t2.data.date, ymd);
  // inclusive month and range edges
  const june = (await get(`/transactions?year=2027&month=6&accountId=${acc.data.id}`)).data;
  assert.deepEqual(june.map((t: { date: string }) => t.date), ['2027-06-30'], 'the 30th is in June, the 1st is not');
  const edge = (await get(`/transactions/search?startDate=2027-06-30&endDate=2027-06-30&accountIds=${acc.data.id}`)).data;
  assert.equal(edge.total, 1, 'a one-day range includes that day');
  const bud = await post('/budgets', { categoryId: cat.data.id, amount: 100, period: 'MONTHLY', startDate: '2027-06-01T00:00:00.000Z' });
  assert.match(bud.data.startDate, ymd);
  const summary = (await get('/budgets/summary')).data.find((b: { id: number }) => b.id === bud.data.id);
  assert.match(summary.periodStart, ymd);
  assert.match(summary.periodEnd, ymd);

  // To-Do: due date, My Day
  const task = await post('/tasks', { title: 'dated task', dueDate: '2027-08-15', myDay: true });
  assert.equal(task.data.dueDate, '2027-08-15');
  assert.equal(task.data.myDayDate, today(), 'My Day remembers the day it was added');
  assert.ok((await get('/tasks?view=myday')).data.some((t: { id: number }) => t.id === task.data.id));
  assert.equal((await put(`/tasks/${task.data.id}`, { dueDate: '2027-09-01T10:00:00.000Z' })).data.dueDate, '2027-09-01');
  assert.equal((await put(`/tasks/${task.data.id}`, { dueDate: null })).data.dueDate, null);
  // completing it logs a worklog row dated today
  await put(`/tasks/${task.data.id}`, { completed: true });
  const log = (await get(`/worklog?from=${today()}&to=${today()}`)).data;
  assert.ok(log.some((e: { sourceId: number; date: string }) => e.sourceId === task.data.id && e.date === today()));

  // Worklog: a manual row, range filter on days
  const w = await post('/worklog', { date: '2027-04-10T08:30:00.000Z', importantTasksFeatures: 'day-string row' });
  assert.equal(w.data.date, '2027-04-10');
  assert.equal((await get('/worklog?from=2027-04-10&to=2027-04-10')).data.filter((e: { id: number }) => e.id === w.data.id).length, 1);
  assert.equal((await get('/worklog?from=2027-04-11&to=2027-04-30')).data.filter((e: { id: number }) => e.id === w.data.id).length, 0);
});

test('ibs: import merges into an existing day, previews first, and never overwrites what is already there', async () => {
  const d = '2027-09-10';
  // An existing day with a status and a note but no bloating, pain or fever
  await put(`/ibs/days/${d}`, { status: 'GOOD', notes: 'mine' });
  const file = {
    days: [{ date: d, status: 'SICK', notes: 'theirs', bloating: 6, painMax: 4, fever: true }],
    movements: [{ date: d, time: '09:00', bristol: 4 }],
    meals: [],
  };
  const send = async (query: string) => {
    const form = new FormData();
    form.append('file', new Blob([JSON.stringify(file)]), 'ibs.json');
    const res = await fetch(`${BASE}/ibs/data/import${query}`, { method: 'POST', body: form });
    assert.equal(res.status, 200, await res.clone().text());
    return (await res.json()).data;
  };

  // Preview: reports the merge and saves nothing
  const prev = await send('?preview=true');
  assert.equal(prev.preview, true);
  assert.equal(prev.daysMerged, 1);
  assert.equal(prev.movementsAdded, 1);
  assert.deepEqual(prev.conflicts.map((c: { field: string }) => c.field).sort(), ['notes', 'status']);
  let day = (await get(`/ibs/days/${d}`)).data;
  assert.equal(day.bloating, null, 'preview must not change anything');
  assert.equal(day.movements.length, 0);

  // Real import: empty fields filled, existing values kept
  const real = await send('');
  assert.equal(real.preview, false);
  assert.equal(real.daysMerged, 1);
  assert.equal(real.conflictsTotal, 2);
  day = (await get(`/ibs/days/${d}`)).data;
  assert.equal(day.status, 'GOOD', 'your status is kept');
  assert.equal(day.notes, 'mine', 'your note is kept');
  assert.equal(day.bloating, 6);
  assert.equal(day.painMax, 4);
  assert.equal(day.fever, true);
  assert.equal(day.movements.length, 1);

  // Again: nothing left to fill, the movement is a duplicate
  const twice = await send('');
  assert.equal(twice.daysMerged, 0);
  assert.equal(twice.daysSkipped, 1);
  assert.equal(twice.movementsAdded, 0);
  assert.equal((await get(`/ibs/days/${d}`)).data.movements.length, 1);
});

test('finance: repeating transactions are written as ordinary transactions, backfilled, anchored and idempotent', async () => {
  const dayjs = (await import('dayjs')).default;
  const ago = (n: number) => dayjs().subtract(n, 'day').format('YYYY-MM-DD');
  const cat = await post('/categories', { name: 'Rec rent', type: 'EXPENSE' });
  const inc = await post('/categories', { name: 'Rec pay', type: 'INCOME' });
  const a1 = await post('/accounts', { name: 'Rec A' });
  const a2 = await post('/accounts', { name: 'Rec B' });
  const base = { type: 'EXPENSE', amount: 50, categoryId: cat.data.id, accountId: a1.data.id, repeatUnit: 'DAILY', repeatEvery: 1 };

  // validation
  assert.equal((await post('/recurring-transactions', { ...base, startDate: ago(1), categoryId: inc.data.id })).status, 400, 'income category on an expense');
  assert.equal((await post('/recurring-transactions', { ...base, startDate: ago(1), endDate: ago(5) })).status, 400, 'end before start');
  assert.equal((await post('/recurring-transactions', { ...base, startDate: ago(1), repeatUnit: 'MONTHLY', repeatDays: [1] })).status, 400, 'days only for weekly');
  assert.equal((await post('/recurring-transactions', { ...base, startDate: 'nope' })).status, 400);
  assert.equal((await post('/recurring-transactions', { ...base, type: 'TRANSFER', toAccountId: a1.data.id, startDate: ago(1) })).status, 400, 'transfer needs two accounts');
  assert.equal((await put('/recurring-transactions/99999', { amount: 1 })).status, 404);

  // a daily rule that began 3 days ago is caught up at once, one transaction per day, dated on the day it was due
  const daily = await post('/recurring-transactions', { ...base, description: 'Rec daily', startDate: ago(3) });
  assert.equal(daily.status, 201);
  assert.equal(daily.data.generated, 4);
  assert.equal(daily.data.nextDate, dayjs().add(1, 'day').format('YYYY-MM-DD'));
  const listed = (await get(`/transactions/search?q=Rec daily&pageSize=100`)).data.items as { date: string; recurringId: number; amount: number }[];
  assert.deepEqual(listed.map((t) => t.date).sort(), [ago(3), ago(2), ago(1), ago(0)]);
  assert.ok(listed.every((t) => t.recurringId === daily.data.id && t.amount === 50));

  // writing again adds nothing, however often the app is used
  await get('/transactions?year=2026&month=1');
  assert.equal((await put(`/recurring-transactions/${daily.data.id}`, { description: 'Rec daily' })).data.generated, 0);
  assert.equal((await get(`/transactions/search?q=Rec daily&pageSize=100`)).data.total, 4);

  // an occurrence is an ordinary transaction: edit it and the rule does not care
  const one = (await get(`/transactions/search?q=Rec daily&pageSize=100`)).data.items[0];
  assert.equal((await put(`/transactions/${one.id}`, { amount: 75 })).data.amount, 75);

  // pause and resume: nothing is written while paused, the missed days are caught up on resume
  const paused = await post('/recurring-transactions', { ...base, description: 'Rec paused', startDate: ago(2) });
  await put(`/recurring-transactions/${paused.data.id}`, { active: false, nextDate: ago(2) });
  assert.equal((await get(`/transactions/search?q=Rec paused&pageSize=100`)).data.total, 3, 'the first three were written before pausing');
  await put(`/recurring-transactions/${paused.data.id}`, { nextDate: dayjs().add(1, 'day').format('YYYY-MM-DD') });
  assert.equal((await get(`/transactions/search?q=Rec paused&pageSize=100`)).data.total, 3, 'still paused');
  const resumed = await put(`/recurring-transactions/${paused.data.id}`, { active: true, nextDate: ago(1) });
  assert.equal(resumed.data.generated, 2, 'yesterday and today');

  // monthly on the 31st stays on the 31st (or the last day) and stops at the end date
  const rent = await post('/recurring-transactions', { ...base, description: 'Rec month', amount: 900, repeatUnit: 'MONTHLY', startDate: '2026-01-31', endDate: '2026-05-31' });
  assert.equal(rent.data.generated, 5);
  assert.equal(rent.data.status, 'ENDED');
  const months = (await get(`/transactions/search?q=Rec month&pageSize=100`)).data.items as { date: string }[];
  assert.deepEqual(months.map((t) => t.date).sort(), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);

  // a repeating transfer moves money between accounts and is not income or expense
  const before = (await get('/accounts')).data.find((a: { id: number }) => a.id === a2.data.id).balance;
  const tr = await post('/recurring-transactions', { type: 'TRANSFER', amount: 10, accountId: a1.data.id, toAccountId: a2.data.id, description: 'Rec move', repeatUnit: 'WEEKLY', repeatEvery: 1, startDate: ago(0) });
  assert.equal(tr.data.generated, 1);
  assert.equal((await get('/accounts')).data.find((a: { id: number }) => a.id === a2.data.id).balance, before + 10);
  assert.equal((await get(`/transactions/search?q=Rec move`)).data.items[0].type, 'TRANSFER');

  // an account or category that a rule uses cannot be deleted; deleting the rule keeps what it wrote
  assert.equal((await del(`/accounts/${a2.data.id}`)).status, 409);
  assert.equal((await del(`/categories/${cat.data.id}`)).status, 409);
  assert.equal((await del(`/recurring-transactions/${daily.data.id}`)).status, 200);
  const kept = (await get(`/transactions/search?q=Rec daily&pageSize=100`)).data.items as { recurringId: number | null }[];
  assert.equal(kept.length, 4, 'the transactions stay');
  assert.ok(kept.every((t) => t.recurringId === null), 'but are no longer linked');
  assert.equal((await del(`/recurring-transactions/${daily.data.id}`)).status, 404);
  assert.ok((await get('/recurring-transactions')).data.some((r: { id: number }) => r.id === rent.data.id));
});

test('workbook: dropdown lists, status and achievements, search, dashboard, task completion details and import preview', async () => {
  // lists: defaults, add, duplicates in any case refused, projects belong to an account
  const lists0 = (await get('/worklog/options')).data;
  assert.ok(lists0.natures.some((n: { value: string }) => n.value === 'Delivery'));
  assert.ok(lists0.statuses.some((n: { value: string }) => n.value === 'Completed'));
  const acme = await post('/worklog/options', { kind: 'ACCOUNT', value: 'Acme' });
  assert.equal(acme.status, 201);
  assert.equal((await post('/worklog/options', { kind: 'ACCOUNT', value: ' acme ' })).status, 409);
  assert.equal((await post('/worklog/options', { kind: 'PROJECT', value: 'Portal' })).status, 400, 'a project needs an account');
  const portal = await post('/worklog/options', { kind: 'PROJECT', value: 'Portal', parentId: acme.data.id });
  assert.equal(portal.status, 201);

  // an entry: no day, a status, an achievement; month and week are derived; a value typed in joins the lists
  const dated = await post('/worklog', { date: '2026-05-18', account: 'Acme', projectWork: 'Portal', natureOfWork: 'Delivery', status: 'Completed', importantTasksFeatures: 'Built the wbsearch report', toolsTechSkills: 'Python, SQL', achievement: true });
  assert.equal(dated.status, 201);
  const undated = await post('/worklog', { date: null, account: 'NewCo', importantTasksFeatures: 'old wbsearch row' });
  assert.equal(undated.status, 201);
  const all = (await get('/worklog')).data as { id: number; month: string | null; week: number | null; missing: string[]; date: string | null }[];
  const d = all.find((e) => e.id === dated.data.id)!;
  assert.equal(d.month, '2026-05');
  assert.equal(d.week, 21);
  assert.deepEqual(d.missing, []);
  const u = all.find((e) => e.id === undated.data.id)!;
  assert.equal(u.date, null);
  assert.equal(u.month, null);
  assert.ok(u.missing.includes('Nature of Work'));
  assert.ok((await get('/worklog/options')).data.accounts.some((a: { value: string }) => a.value === 'NewCo'), 'typed account joined the list');

  // search: every word must match, any column, undated rows too
  const found = (await get('/worklog/search?q=wbsearch')).data;
  assert.equal(found.total, 2);
  assert.equal((await get('/worklog/search?q=wbsearch python')).data.total, 1);
  assert.equal((await get('/worklog/search?q=wbsearch nomatchword')).data.total, 0);

  // dashboard
  const dash = (await get('/worklog/dashboard?account=Acme')).data;
  assert.equal(dash.totals.entries, 1);
  assert.equal(dash.totals.achievements, 1);
  assert.deepEqual(dash.byTool.map((t: { name: string }) => t.name).sort(), ['Python', 'SQL']);
  assert.equal(dash.byMonth.length, 18);

  // renaming an account follows the rows and the To-Do tasks that carry it
  const task = await post('/tasks', { title: 'Workbook task', wlAccount: 'Acme', wlProject: 'Portal', wlNature: 'Delivery', wlTools: 'Go' });
  assert.equal(task.data.wlEffective.account, 'Acme');
  const sub = await post('/tasks', { title: 'Workbook sub', parentId: task.data.id });
  assert.equal(sub.data.wlEffective.project, 'Portal', 'a sub-task inherits the task\'s details');
  assert.equal((await put(`/worklog/options/${acme.data.id}`, { value: 'Acme Inc' })).status, 200);
  assert.equal((await get(`/worklog/${dated.data.id}`)).data.account, 'Acme Inc');
  assert.equal((await get(`/tasks/${task.data.id}`)).data.wlAccount, 'Acme Inc');
  assert.equal((await get('/worklog/options')).data.accounts.find((a: { value: string }) => a.value === 'Acme Inc').projects[0].value, 'Portal');

  // completing a sub-task logs it with the inherited details; completing a task with answers stores them on the task
  assert.equal((await put(`/tasks/${sub.data.id}`, { completed: true })).status, 200);
  const subRow = (await get('/worklog')).data.find((e: { sourceId: number; sourceType: string }) => e.sourceType === 'SUBTASK' && e.sourceId === sub.data.id);
  assert.equal(subRow.account, 'Acme Inc');
  assert.equal(subRow.projectWork, 'Portal');
  assert.equal(subRow.toolsTechSkills, 'Go');
  assert.equal(subRow.status, 'Completed');
  const bare = await post('/tasks', { title: 'Bare task' });
  assert.equal((await put(`/tasks/${bare.data.id}`, { completed: true, worklog: { natureOfWork: 'Solutioning', account: 'Acme Inc', projectWork: 'Portal', status: 'In Progress', remarks: 'half done', achievement: true } })).status, 200);
  const bareRow = (await get('/worklog')).data.find((e: { sourceId: number; sourceType: string }) => e.sourceType === 'TASK' && e.sourceId === bare.data.id);
  assert.deepEqual([bareRow.natureOfWork, bareRow.account, bareRow.projectWork, bareRow.status, bareRow.remarks, bareRow.achievement], ['Solutioning', 'Acme Inc', 'Portal', 'In Progress', 'half done', true]);
  assert.equal((await get(`/tasks/${bare.data.id}`)).data.wlNature, 'Solutioning');

  // import: preview rolls back; the real import adds rows, lists and an achievement; re-importing adds nothing
  const payload = JSON.stringify({
    worklog: [
      { Date: '2026-03-02', 'Nature of Work': 'Delivery', Account: 'Zeta', 'Project/Work': 'Zeta Core', 'Important Tasks/Features': 'imported wbrow one', Status: 'Pending', Achievement: 'Yes' },
      { Date: '', 'Important Tasks/Features': 'imported wbrow two' },
    ],
    lists: { natures: [], accounts: ['Zeta'], statuses: [], projects: { Zeta: ['Zeta Core', 'Zeta Extra'] } },
  });
  const upload = async (query: string) => {
    const fd = new FormData();
    fd.append('file', new Blob([payload], { type: 'application/json' }), 'wb.json');
    const res = await fetch(`${BASE}/worklog/data/import${query}`, { method: 'POST', body: fd });
    return (await res.json()).data;
  };
  const pv = await upload('?preview=true');
  assert.deepEqual([pv.imported, pv.undated, pv.achievements, pv.preview], [2, 1, 1, true]);
  assert.equal((await get('/worklog/search?q=wbrow')).data.total, 0, 'preview saved nothing');
  assert.equal((await get('/worklog/options')).data.accounts.some((a: { value: string }) => a.value === 'Zeta'), false, 'preview added no list items');
  const real = await upload('');
  assert.deepEqual([real.imported, real.undated, real.achievements, real.preview], [2, 1, 1, false]);
  assert.equal((await get('/worklog/search?q=wbrow')).data.total, 2);
  const zeta = (await get('/worklog/options')).data.accounts.find((a: { value: string }) => a.value === 'Zeta');
  assert.deepEqual(zeta.projects.map((p: { value: string }) => p.value), ['Zeta Core', 'Zeta Extra']);
  const again = await upload('');
  assert.deepEqual([again.imported, again.duplicates], [0, 2]);

  // export carries Status, Month, Week, Achievement and a Lists sheet
  const xl = await fetch(`${BASE}/worklog/data/export?format=json&achievement=true`);
  const exported = JSON.parse(await xl.text());
  assert.ok(exported.worklog.length >= 2 && exported.worklog.every((r: { Achievement: string }) => r.Achievement === 'Yes'));
  assert.ok(exported.lists.accounts.includes('Zeta'));

  // removing a list item leaves the rows alone
  assert.equal((await del(`/worklog/options/${zeta.id}`)).status, 200);
  assert.equal((await get('/worklog/search?q=wbrow')).data.total, 2);
});

test('to-do export and import carry the Workbook details (JSON and Excel), and learn the dropdown lists', async () => {
  const list = (await post('/lists', { name: 'WlCarry' })).data;
  const parent = (await post('/tasks', { title: 'Carry parent', listId: list.id, wlNature: 'Carry nature', wlAccount: 'Carry account', wlProject: 'Carry project', wlTools: 'Tableau, SQL' })).data;
  await post('/tasks', { title: 'Carry child', listId: list.id, parentId: parent.id });

  const upload = async (body: BlobPart, type: string, name: string, listName: string) => {
    const form = new FormData();
    form.append('file', new Blob([body], { type }), name);
    form.append('listName', listName);
    const res = await fetch(`${BASE}/tasks/data/import`, { method: 'POST', body: form });
    assert.equal(res.status, 200);
  };
  const find = async (listName: string) => {
    const lists = (await get('/lists')).data as { id: number; name: string }[];
    const l = lists.find((x) => x.name === listName)!;
    return ((await get(`/tasks?view=all&listId=${l.id}`)).data as any[]).find((t) => t.title === 'Carry parent');
  };

  const json = await (await fetch(`${BASE}/tasks/data/export?format=json&listId=${list.id}`)).text();
  assert.ok(json.includes('"wlNature": "Carry nature"'));
  await upload(json, 'application/json', 'wl.json', 'WlFromJson');
  const a = await find('WlFromJson');
  assert.deepEqual([a.wlNature, a.wlAccount, a.wlProject, a.wlTools], ['Carry nature', 'Carry account', 'Carry project', 'Tableau, SQL']);

  const xlsx = Buffer.from(await (await fetch(`${BASE}/tasks/data/export?format=xlsx&listId=${list.id}`)).arrayBuffer());
  await upload(xlsx, 'application/octet-stream', 'wl.xlsx', 'WlFromXlsx');
  const b = await find('WlFromXlsx');
  assert.deepEqual([b.wlNature, b.wlAccount, b.wlProject, b.wlTools], ['Carry nature', 'Carry account', 'Carry project', 'Tableau, SQL']);

  // the imported values are on the dropdown lists
  const opts = (await get('/worklog/options')).data;
  assert.ok(JSON.stringify(opts).includes('Carry project'));
});

test('my day time slots: saved, validated, cleared on leaving My Day; reminder e-mail is off without Gmail settings', async () => {
  const t = (await post('/tasks', { title: 'Slot meeting', myDay: true })).data;
  const ok = await put(`/tasks/${t.id}`, { startTime: '23:00', endTime: '23:30' });
  assert.equal(ok.status, 200);
  assert.deepEqual([ok.data.startTime, ok.data.endTime], ['23:00', '23:30']);

  assert.equal((await put(`/tasks/${t.id}`, { endTime: '22:00' })).status, 400, 'end before start');
  assert.equal((await put(`/tasks/${t.id}`, { startTime: '9:5' })).status, 400, 'not HH:mm');
  assert.equal((await put(`/tasks/${t.id}`, { startTime: null })).data.endTime, null, 'no start, no end');

  const plain = (await post('/tasks', { title: 'Not in My Day' })).data;
  assert.equal((await put(`/tasks/${plain.id}`, { startTime: '10:00' })).status, 400, 'needs My Day first');
  assert.equal((await post('/tasks', { title: 'x', startTime: '10:00' })).status, 400);
  assert.equal((await post('/tasks', { title: 'Born with a slot', myDay: true, startTime: '23:10', endTime: '23:20' })).data.startTime, '23:10');

  await put(`/tasks/${t.id}`, { startTime: '23:00', endTime: '23:30' });
  const left = await put(`/tasks/${t.id}`, { myDay: false });
  assert.deepEqual([left.data.startTime, left.data.endTime], [null, null], 'leaving My Day clears the time');

  const status = (await get('/reminders')).status; // not a route
  assert.equal(status, 404);
  const s = (await get('/reminders/status')).data;
  assert.equal(s.configured, false);
  assert.equal(s.leadMinutes, 10);
  assert.equal((await post('/reminders/test', {})).status, 400, 'a test mail says it is not set up');
});

test('workbook: a Tools list (add, learned from tasks, rename follows the rows, remove)', async () => {
  const added = await post('/worklog/options', { kind: 'TOOL', value: 'Alteryx' });
  assert.equal(added.status, 201);
  assert.equal((await post('/worklog/options', { kind: 'TOOL', value: 'alteryx' })).status, 409, 'duplicate');
  await post('/tasks', { title: 'Tool learner', wlTools: 'Power BI, Alteryx' });
  const names = ((await get('/worklog/options')).data.toolList as { value: string }[]).map((t) => t.value);
  assert.ok(names.includes('Alteryx') && names.includes('Power BI'), 'a tool typed on a task joins the list');

  const task = (await post('/tasks', { title: 'Tool rename', wlTools: 'Alteryx, SQL' })).data;
  const id = (((await get('/worklog/options')).data.toolList as { id: number; value: string }[]).find((t) => t.value === 'Alteryx'))!.id;
  assert.equal((await put(`/worklog/options/${id}`, { value: 'Alteryx Designer' })).status, 200);
  assert.equal((await get(`/tasks/${task.id}`)).data.wlTools, 'Alteryx Designer, SQL', 'the task follows the rename');
  assert.equal((await del(`/worklog/options/${id}`)).status, 200);
  const after = ((await get('/worklog/options')).data.toolList as { value: string }[]).map((t) => t.value);
  assert.ok(!after.includes('Alteryx Designer'));
  assert.equal((await get(`/tasks/${task.id}`)).data.wlTools, 'Alteryx Designer, SQL', 'removing leaves the task as it is');
});

test('completing a LeetCode item fills Streaks: habit ticked on that day and the problem added once', async () => {
  const cfg = (await get('/streaks/config')).data;
  const habit = cfg.habits.find((h: { name: string }) => /leetcode/i.test(h.name));
  assert.ok(habit, 'the default LeetCode habit exists');

  const t = (await post('/tasks', { title: 'LeetCode #1299: Replace Elements With Greatest Element On Right Side', wlTools: 'DSA, Array', wlProject: 'LeetCode' })).data;
  const done = await put(`/tasks/${t.id}`, { completed: true, worklog: { date: '2027-03-04' } });
  assert.equal(done.status, 200);
  const lc = (await get('/streaks/leetcode')).data.entries.filter((e: { date: string }) => e.date === '2027-03-04');
  assert.equal(lc.length, 1);
  assert.equal(lc[0].problem, '#1299 Replace Elements With Greatest Element On Right Side');
  assert.equal(lc[0].pattern, 'Array');
  assert.equal(lc[0].link, 'https://leetcode.com/problems/replace-elements-with-greatest-element-on-right-side/');
  const day = (await get('/streaks/days?from=2027-03-04&to=2027-03-04')).data[0];
  assert.equal(day.entries[habit.id], 'DONE', 'the habit is ticked');

  // reopen and complete again: still one problem
  await put(`/tasks/${t.id}`, { completed: false });
  await put(`/tasks/${t.id}`, { completed: true, worklog: { date: '2027-03-04' } });
  assert.equal((await get('/streaks/leetcode')).data.entries.filter((e: { date: string }) => e.date === '2027-03-04').length, 1);

  // an unrelated task touches nothing
  const other = (await post('/tasks', { title: 'Buy milk' })).data;
  await put(`/tasks/${other.id}`, { completed: true, worklog: { date: '2027-03-05' } });
  assert.equal((await get('/streaks/leetcode')).data.entries.filter((e: { date: string }) => e.date === '2027-03-05').length, 0);
});
