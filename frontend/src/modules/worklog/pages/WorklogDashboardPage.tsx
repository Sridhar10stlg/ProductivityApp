import { useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Chip, CircularProgress, MenuItem, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import ListAltIcon from '@mui/icons-material/ListAlt';
import FolderSpecialIcon from '@mui/icons-material/FolderSpecial';
import BusinessIcon from '@mui/icons-material/Business';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import LocalFireDepartmentIcon from '@mui/icons-material/LocalFireDepartment';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import dayjs from 'dayjs';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import { WorklogPageHeader } from '../components/WorklogPageHeader';
import { statusColor } from '../components/WorkbookFields';
import { useGetDashboardQuery } from '../store/worklogApi';
import type { Counted, WorklogEntry } from '../types/worklog.types';

const PURPLE = '#7b1fa2';
const PALETTE = ['#7b1fa2', '#00897b', '#f57c00', '#1976d2', '#c2185b', '#689f38', '#5d4037', '#455a64', '#fbc02d', '#0097a7'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// ─── Pieces ──────────────────────────────────────────

function Panel({ title, subtitle, children, testId, minHeight }: { title: string; subtitle?: string; children: React.ReactNode; testId?: string; minHeight?: number }) {
  return (
    <Paper variant="outlined" data-testid={testId} sx={{ p: 2, borderRadius: 3, minHeight, minWidth: 0, display: 'flex', flexDirection: 'column', borderColor: 'rgba(123,31,162,0.15)', boxShadow: '0 2px 10px rgba(123,31,162,0.05)' }}>
      <Typography fontWeight={700} sx={{ color: '#4a148c', lineHeight: 1.2 }}>{title}</Typography>
      {subtitle && <Typography variant="caption" color="text.secondary">{subtitle}</Typography>}
      <Box sx={{ mt: 1.5, flex: 1, minWidth: 0 }}>{children}</Box>
    </Paper>
  );
}

function Kpi({ label, value, hint, icon, from, to, testId }: { label: string; value: number | string; hint?: string; icon: React.ReactNode; from: string; to: string; testId: string }) {
  return (
    <Paper
      elevation={0}
      data-testid={testId}
      sx={{ p: 2, borderRadius: 3, color: '#fff', background: `linear-gradient(135deg, ${from}, ${to})`, position: 'relative', overflow: 'hidden', minHeight: 104 }}
    >
      <Box sx={{ position: 'absolute', right: -10, top: -10, opacity: 0.18, '& svg': { fontSize: 88 } }}>{icon}</Box>
      <Typography variant="caption" sx={{ opacity: 0.9, letterSpacing: 0.4, textTransform: 'uppercase', fontWeight: 600 }}>{label}</Typography>
      <Typography variant="h4" fontWeight={800} data-testid={`${testId}-value`} sx={{ lineHeight: 1.15, mt: 0.5 }}>{value}</Typography>
      {hint && <Typography variant="caption" sx={{ opacity: 0.9 }}>{hint}</Typography>}
    </Paper>
  );
}

// A ranked list with proportional bars (used for accounts, projects and tools)
function BarList({ rows, color, onPick, testId }: { rows: (Counted & { account?: string | null })[]; color: string; onPick?: (name: string) => void; testId?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  if (rows.length === 0) return <Typography variant="body2" color="text.disabled">No data in this view.</Typography>;
  return (
    <Stack gap={1} data-testid={testId}>
      {rows.map((r) => (
        <Box
          key={`${r.name}-${r.account ?? ''}`}
          onClick={onPick ? () => onPick(r.name) : undefined}
          sx={{ cursor: onPick ? 'pointer' : 'default', '&:hover .bar': { filter: onPick ? 'brightness(1.1)' : undefined } }}
        >
          <Stack direction="row" justifyContent="space-between" gap={1}>
            <Typography variant="body2" noWrap sx={{ minWidth: 0 }}>
              {r.name}
              {r.account ? <Typography component="span" variant="caption" color="text.secondary"> · {r.account}</Typography> : null}
            </Typography>
            <Typography variant="body2" fontWeight={700}>{r.count}</Typography>
          </Stack>
          <Box sx={{ height: 8, borderRadius: 4, bgcolor: 'action.hover', overflow: 'hidden' }}>
            <Box className="bar" sx={{ height: '100%', width: `${(r.count / max) * 100}%`, bgcolor: color, borderRadius: 4, transition: 'width 0.4s' }} />
          </Box>
        </Box>
      ))}
    </Stack>
  );
}

function Donut({ rows, testId }: { rows: Counted[]; testId?: string }) {
  const total = rows.reduce((n, r) => n + r.count, 0);
  if (total === 0) return <Typography variant="body2" color="text.disabled">No data in this view.</Typography>;
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} alignItems="center" gap={2} data-testid={testId}>
      <Box sx={{ width: 170, height: 170, flexShrink: 0, position: 'relative' }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={rows} dataKey="count" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={2} stroke="none">
              {rows.map((r, i) => <Cell key={r.name} fill={r.name.startsWith('(') ? '#bdbdbd' : PALETTE[i % PALETTE.length]} />)}
            </Pie>
            <ChartTooltip formatter={(v: number, n: string) => [`${v} (${Math.round((v / total) * 100)}%)`, n]} />
          </PieChart>
        </ResponsiveContainer>
        <Box sx={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
          <Typography variant="h6" fontWeight={800}>{total}</Typography>
          <Typography variant="caption" color="text.secondary">entries</Typography>
        </Box>
      </Box>
      <Stack gap={0.5} sx={{ minWidth: 0, flex: 1 }}>
        {rows.map((r, i) => (
          <Stack key={r.name} direction="row" alignItems="center" gap={1}>
            <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: r.name.startsWith('(') ? '#bdbdbd' : PALETTE[i % PALETTE.length], flexShrink: 0 }} />
            <Typography variant="body2" noWrap sx={{ flex: 1 }}>{r.name}</Typography>
            <Typography variant="body2" fontWeight={700}>{r.count}</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ width: 36, textAlign: 'right' }}>{Math.round((r.count / total) * 100)}%</Typography>
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}

// 53 weeks of days, Monday at the top, darker = more entries
function Heatmap({ days }: { days: { date: string; count: number }[] }) {
  const cells = useMemo(() => {
    if (days.length === 0) return null;
    const counts = new Map(days.map((d) => [d.date, d.count]));
    const end = dayjs(days[days.length - 1].date);
    const endMonday = end.subtract((end.day() + 6) % 7, 'day');
    const start = endMonday.subtract(52, 'week');
    const max = Math.max(...days.map((d) => d.count));
    const weeks = Array.from({ length: 53 }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => {
        const day = start.add(w * 7 + d, 'day');
        const key = day.format('YYYY-MM-DD');
        return { key, count: counts.get(key) ?? 0, future: day.isAfter(end, 'day'), label: day.format('ddd D MMM YYYY') };
      })
    );
    const months = weeks.map((wk, i) => (i === 0 || wk[0].key.slice(5, 7) !== weeks[i - 1][0].key.slice(5, 7) ? dayjs(wk[0].key).format('MMM') : ''));
    return { weeks, max, months };
  }, [days]);

  if (!cells) return <Typography variant="body2" color="text.disabled">No dated entries.</Typography>;
  const shade = (n: number) => {
    if (n === 0) return '#f1ecf4';
    const t = Math.min(1, n / Math.max(3, cells.max));
    return t > 0.75 ? '#4a148c' : t > 0.5 ? '#7b1fa2' : t > 0.25 ? '#ab47bc' : '#ce93d8';
  };
  return (
    <Box sx={{ overflowX: 'auto', pb: 0.5 }} data-testid="heatmap">
      <Box sx={{ display: 'inline-block' }}>
        <Box sx={{ display: 'flex', gap: '3px', ml: '26px', mb: 0.5 }}>
          {cells.months.map((m, i) => <Typography key={i} variant="caption" sx={{ width: 13, fontSize: 10, color: 'text.secondary', overflow: 'visible', whiteSpace: 'nowrap' }}>{m}</Typography>)}
        </Box>
        <Box sx={{ display: 'flex', gap: '3px' }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '3px', width: 22 }}>
            {WEEKDAYS.map((d, i) => <Typography key={d} variant="caption" sx={{ height: 13, lineHeight: '13px', fontSize: 9, color: 'text.secondary', visibility: i % 2 === 0 ? 'visible' : 'hidden' }}>{d}</Typography>)}
          </Box>
          {cells.weeks.map((wk, i) => (
            <Box key={i} sx={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
              {wk.map((c) =>
                c.future ? (
                  <Box key={c.key} sx={{ width: 13, height: 13 }} />
                ) : (
                  <Tooltip key={c.key} title={`${c.label}: ${c.count} ${c.count === 1 ? 'entry' : 'entries'}`} arrow>
                    <Box sx={{ width: 13, height: 13, borderRadius: '3px', bgcolor: shade(c.count) }} data-count={c.count} />
                  </Tooltip>
                )
              )}
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  );
}

function EntryLine({ e }: { e: WorklogEntry }) {
  return (
    <Stack direction="row" alignItems="center" gap={1.25} sx={{ py: 0.75, borderBottom: '1px solid', borderColor: 'divider', '&:last-child': { borderBottom: 'none' } }} data-testid="recent-entry">
      <Box sx={{ width: 62, flexShrink: 0, textAlign: 'center' }}>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1 }}>{e.date ? dayjs(e.date).format('MMM') : '—'}</Typography>
        <Typography fontWeight={800} sx={{ lineHeight: 1.1 }}>{e.date ? dayjs(e.date).format('D') : '?'}</Typography>
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="body2" fontWeight={600} noWrap>{e.importantTasksFeatures || e.projectWork || e.remarks || '(no text)'}</Typography>
        <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
          {[e.projectWork, e.toolsTechSkills].filter(Boolean).join(' · ') || ' '}
        </Typography>
      </Box>
      {e.account && <Chip size="small" label={e.account} variant="outlined" />}
      {e.status && <Chip size="small" label={e.status} color={statusColor(e.status)} variant="outlined" />}
      {e.achievement && <EmojiEventsIcon fontSize="small" sx={{ color: '#2e7d32' }} />}
    </Stack>
  );
}

// ─── Page ────────────────────────────────────────────

export function WorklogDashboardPage() {
  const [month, setMonth] = useState('All');
  const [account, setAccount] = useState('All');
  const { data, isLoading, isError } = useGetDashboardQuery({ month: month === 'All' ? undefined : month, account: account === 'All' ? undefined : account });

  if (isLoading && !data) return <Box sx={{ display: 'flex', justifyContent: 'center', pt: 8 }}><CircularProgress /></Box>;
  if (isError || !data) return <Box sx={{ p: 3 }}><Alert severity="error">Failed to load the dashboard.</Alert></Box>;

  const t = data.totals;
  const filtered = month !== 'All' || account !== 'All';
  const weekdayRows = data.byWeekday.map((count, i) => ({ day: WEEKDAYS[i], count }));
  const monthRows = data.byMonth.map((m) => ({ ...m, label: dayjs(`${m.month}-01`).format("MMM 'YY") }));

  return (
    <Box sx={{ height: '100%', overflow: 'auto', bgcolor: '#faf7fc' }}>
      <WorklogPageHeader
        title="Dashboard"
        subtitle={t.latestDate ? `Latest entry in view: ${dayjs(t.latestDate).format('D MMM YYYY')}` : 'No dated entries in view'}
        actions={
          <>
            <TextField select size="small" label="Month" value={data.months.includes(month) || month === 'All' ? month : 'All'} onChange={(e) => setMonth(e.target.value)} sx={{ minWidth: 130, bgcolor: '#fff' }} inputProps={{ 'data-testid': 'dash-month' }}>
              <MenuItem value="All">All</MenuItem>
              {data.months.map((m) => <MenuItem key={m} value={m}>{dayjs(`${m}-01`).format('MMM YYYY')}</MenuItem>)}
            </TextField>
            <TextField select size="small" label="Account" value={data.accounts.includes(account) || account === 'All' ? account : 'All'} onChange={(e) => setAccount(e.target.value)} sx={{ minWidth: 140, bgcolor: '#fff' }} inputProps={{ 'data-testid': 'dash-account' }}>
              <MenuItem value="All">All</MenuItem>
              {data.accounts.map((a) => <MenuItem key={a} value={a}>{a}</MenuItem>)}
            </TextField>
            {filtered && <Chip label="Clear" onClick={() => { setMonth('All'); setAccount('All'); }} size="small" />}
          </>
        }
      />

      <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        {/* KPI cards */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)', xl: 'repeat(6, 1fr)' }, gap: 2 }}>
          <Kpi testId="kpi-entries" label="Entries" value={t.entries} hint={t.firstDate ? `since ${dayjs(t.firstDate).format('MMM YYYY')}` : undefined} icon={<ListAltIcon />} from="#7b1fa2" to="#ab47bc" />
          <Kpi testId="kpi-projects" label="Projects" value={t.projects} hint={`${t.accounts} ${t.accounts === 1 ? 'account' : 'accounts'}`} icon={<FolderSpecialIcon />} from="#00897b" to="#26a69a" />
          <Kpi testId="kpi-accounts" label="Accounts" value={t.accounts} hint="with entries in view" icon={<BusinessIcon />} from="#1976d2" to="#42a5f5" />
          <Kpi testId="kpi-days" label="Active days" value={t.activeDays} hint={t.busiestDay ? `busiest ${dayjs(t.busiestDay.date).format('D MMM')} (${t.busiestDay.count})` : undefined} icon={<EventAvailableIcon />} from="#f57c00" to="#ffb74d" />
          <Kpi testId="kpi-achievements" label="Achievements" value={t.achievements} hint="green rows" icon={<EmojiEventsIcon />} from="#2e7d32" to="#66bb6a" />
          <Kpi testId="kpi-incomplete" label="Need details" value={t.incomplete} hint={t.noDate ? `${t.noDate} without a date` : 'missing nature, account, project or status'} icon={<WarningAmberIcon />} from="#c2185b" to="#f06292" />
        </Box>

        {/* Streak line */}
        <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
          <LocalFireDepartmentIcon sx={{ color: '#f57c00' }} />
          <Typography variant="body2" data-testid="streak-line">
            Logged on <strong>{t.currentStreak}</strong> {t.currentStreak === 1 ? 'day' : 'days'} in a row up to the latest entry · longest run <strong>{t.longestStreak}</strong> {t.longestStreak === 1 ? 'day' : 'days'}
          </Typography>
        </Stack>

        {/* Charts */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '3fr 2fr' }, gap: 2.5 }}>
          <Panel title="Entries by month" subtitle={`Last 18 months${account !== 'All' ? ` · ${account}` : ''} · click a bar to filter the page to that month`} testId="chart-months" minHeight={300}>
            <Box sx={{ height: 240 }}>
              <ResponsiveContainer>
                <AreaChart data={monthRows} margin={{ left: -20, right: 8, top: 8 }} onClick={(s) => { const p = (s?.activePayload?.[0]?.payload as { month?: string } | undefined)?.month; if (p && data.months.includes(p)) setMonth(p); }}>
                  <defs>
                    <linearGradient id="wlArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={PURPLE} stopOpacity={0.55} />
                      <stop offset="95%" stopColor={PURPLE} stopOpacity={0.03} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e1d5e7" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={1} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <ChartTooltip formatter={(v: number) => [`${v} entries`, '']} labelStyle={{ fontWeight: 700 }} />
                  <Area type="monotone" dataKey="count" stroke={PURPLE} strokeWidth={2.5} fill="url(#wlArea)" activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </Box>
          </Panel>
          <Panel title="By nature of work" subtitle="Rows without one are counted as Untagged" testId="chart-nature" minHeight={300}>
            <Donut rows={data.byNature} />
          </Panel>
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr 1fr' }, gap: 2.5 }}>
          <Panel title="By account" subtitle="Click one to filter" testId="chart-accounts">
            <BarList rows={data.byAccount} color={PURPLE} onPick={(name) => { if (data.accounts.includes(name)) setAccount(name); }} testId="list-accounts" />
          </Panel>
          <Panel title="By status" testId="chart-status">
            <Donut rows={data.byStatus} />
          </Panel>
          <Panel title="Busiest weekdays" testId="chart-weekday">
            <Box sx={{ height: 190 }}>
              <ResponsiveContainer>
                <BarChart data={weekdayRows} margin={{ left: -20, right: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e1d5e7" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <ChartTooltip formatter={(v: number) => [`${v} entries`, '']} />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                    {weekdayRows.map((r, i) => <Cell key={r.day} fill={i >= 5 ? '#80cbc4' : '#00897b'} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Box>
          </Panel>
        </Box>

        <Panel title="Activity" subtitle="Every day of the last 53 weeks before the latest entry; darker = more entries" testId="chart-heatmap">
          <Heatmap days={data.heatmap} />
        </Panel>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2.5 }}>
          <Panel title="Top projects" subtitle="Most entries in view" testId="chart-projects">
            <BarList rows={data.byProject} color="#00897b" testId="list-projects" />
          </Panel>
          <Panel title="Tools, technology and skills" subtitle="Most used in view" testId="chart-tools">
            {data.byTool.length === 0 ? (
              <Typography variant="body2" color="text.disabled">No tools recorded in this view.</Typography>
            ) : (
              <Stack direction="row" gap={0.75} flexWrap="wrap" data-testid="list-tools">
                {data.byTool.map((tool, i) => (
                  <Chip key={tool.name} label={`${tool.name} · ${tool.count}`} sx={{ bgcolor: `${PALETTE[i % PALETTE.length]}1a`, color: PALETTE[i % PALETTE.length], fontWeight: 600, fontSize: `${Math.max(0.72, 0.95 - i * 0.02)}rem` }} />
                ))}
              </Stack>
            )}
          </Panel>
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2.5 }}>
          <Panel title="Recent achievements" subtitle="Green rows, newest first" testId="panel-achievements">
            {data.recentAchievements.length === 0 ? (
              <Typography variant="body2" color="text.disabled">No achievements in this view. Click the trophy on a Workbook row to mark one.</Typography>
            ) : (
              <Stack gap={1}>
                {data.recentAchievements.map((e) => (
                  <Paper key={e.id} elevation={0} sx={{ p: 1.25, borderRadius: 2, background: 'linear-gradient(90deg, #e8f5e9, #f1f8e9)', border: '1px solid #c8e6c9' }} data-testid="achievement-card">
                    <Stack direction="row" gap={1} alignItems="center">
                      <EmojiEventsIcon sx={{ color: '#2e7d32' }} />
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography variant="body2" fontWeight={700} noWrap>{e.importantTasksFeatures || e.projectWork || '(no text)'}</Typography>
                        <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                          {[e.date ? dayjs(e.date).format('D MMM YYYY') : 'No date', e.account, e.projectWork].filter(Boolean).join(' · ')}
                        </Typography>
                      </Box>
                    </Stack>
                  </Paper>
                ))}
                <Typography component={RouterLink} to="/worklog/achievements" variant="body2" sx={{ color: '#2e7d32', fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                  All achievements <OpenInNewIcon sx={{ fontSize: 14 }} />
                </Typography>
              </Stack>
            )}
          </Panel>
          <Panel title="Latest entries" subtitle="Follows the Month and Account filters" testId="panel-recent">
            {data.recent.length === 0 ? <Typography variant="body2" color="text.disabled">Nothing in this view.</Typography> : data.recent.map((e) => <EntryLine key={e.id} e={e} />)}
          </Panel>
        </Box>
      </Box>
    </Box>
  );
}
