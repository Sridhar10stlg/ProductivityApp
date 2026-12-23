import { useToday } from '../../../shared/hooks/useToday';
import { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Card,
  CardContent,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceArea,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import dayjs from 'dayjs';
import { PageHeader } from '../../../shared/components/PageHeader';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { Disclaimer, RedFlagHint } from '../components/Notes';
import { useGetBristolQuery, useGetInsightsQuery, useGetReferenceQuery, useGetSummaryQuery } from '../store/ibsApi';
import { BAND_LABEL, BAND_SHAPE, BRISTOL_STYLE, SICK_REASON_LABEL } from '../utils/ibsStyle';
import type { BristolBand, BristolReport, InsightLabel, Insights } from '../types/ibs.types';

const FMT = 'YYYY-MM-DD';
type Preset = '7' | '30' | '90' | 'custom';

// ─── Chart pieces ───────────────────────────────────────────

// Marker shape per band (diamond, circle, triangle, square) so bands differ by shape as well as colour.
function MarkerShape(props: { cx?: number; cy?: number; payload?: { bristol: number; band: BristolBand } }) {
  const { cx = 0, cy = 0, payload } = props;
  if (!payload) return null;
  const fill = BRISTOL_STYLE[payload.bristol].color;
  const common = { fill, stroke: '#2b2b2b', strokeWidth: 1.2 };
  const r = 6;
  switch (BAND_SHAPE[payload.band]) {
    case 'diamond':
      return <polygon points={`${cx},${cy - r - 1} ${cx + r + 1},${cy} ${cx},${cy + r + 1} ${cx - r - 1},${cy}`} {...common} />;
    case 'triangle':
      return <polygon points={`${cx},${cy - r - 1} ${cx + r + 1},${cy + r} ${cx - r - 1},${cy + r}`} {...common} />;
    case 'square':
      return <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} {...common} />;
    default:
      return <circle cx={cx} cy={cy} r={r} {...common} />;
  }
}

function Timeline({ report, names }: { report: BristolReport; names: Record<number, string> }) {
  const start = dayjs(report.from).startOf('day').valueOf();
  const end = dayjs(report.to).endOf('day').valueOf();
  const data = report.points.map((p) => ({
    ...p,
    x: dayjs(`${p.date} ${p.time ?? '12:00'}`).valueOf(),
    y: p.bristol,
  }));
  // About a week between ticks, whatever the range.
  const step = Math.max(1, Math.round(report.days / 8)) * 86400000;
  const ticks: number[] = [];
  for (let t = start; t <= end; t += step) ticks.push(t);

  return (
    <Box sx={{ height: 300 }} role="img" aria-label={`Timeline of ${data.length} movements by Bristol type. Types 3 and 4 are the healthy band.`}>
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 10, right: 16, bottom: 6, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <ReferenceArea y1={2.5} y2={4.5} fill="#009E73" fillOpacity={0.14} stroke="#009E73" strokeOpacity={0.4} label={{ value: 'Healthy 3-4', position: 'insideTopRight', fontSize: 11, fill: '#00785a' }} />
          <XAxis type="number" dataKey="x" domain={[start, end]} ticks={ticks} tickFormatter={(v) => dayjs(v).format('D MMM')} fontSize={12} />
          <YAxis type="number" dataKey="y" domain={[0.5, 7.5]} ticks={[1, 2, 3, 4, 5, 6, 7]} allowDecimals={false} fontSize={12} width={34} label={{ value: 'Type', angle: -90, position: 'insideLeft', fontSize: 12 }} />
          <ChartTooltip
            cursor={{ strokeDasharray: '3 3' }}
            content={({ payload }) => {
              const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
              if (!p) return null;
              return (
                <Box sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', p: 1, borderRadius: 1 }}>
                  <Typography variant="caption" sx={{ display: 'block' }}>{dayjs(p.date).format('ddd D MMM')} {p.time ?? ''}</Typography>
                  <Typography variant="body2" fontWeight={700}>Type {p.bristol}: {names[p.bristol]}</Typography>
                </Box>
              );
            }}
          />
          <Scatter data={data} shape={<MarkerShape />} isAnimationActive={false} />
        </ScatterChart>
      </ResponsiveContainer>
    </Box>
  );
}

function Distribution({ report, names }: { report: BristolReport; names: Record<number, string> }) {
  const data = report.stats.distribution.map((count, i) => ({ type: i + 1, label: String(i + 1), count }));
  return (
    <Box sx={{ height: 260 }} role="img" aria-label={`Number of movements per Bristol type: ${data.map((d) => `type ${d.type} ${d.count}`).join(', ')}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 20, right: 16, bottom: 22, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" fontSize={12} label={{ value: 'Bristol type', position: 'insideBottom', offset: -12, fontSize: 12 }} />
          <YAxis allowDecimals={false} fontSize={12} width={34} />
          <ChartTooltip
            formatter={(value: number) => [`${value} movement${value === 1 ? '' : 's'}`, 'Count']}
            labelFormatter={(label) => `Type ${label}: ${names[Number(label)]}`}
          />
          <Bar dataKey="count" isAnimationActive={false} stroke="#2b2b2b" strokeWidth={1}>
            {data.map((d) => (
              <Cell key={d.type} fill={BRISTOL_STYLE[d.type].color} />
            ))}
            <LabelList dataKey="count" position="top" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </Box>
  );
}

// Calendar heatmap: weeks are columns (Monday to Sunday), each day coloured by its worst or average Bristol
// type, with the number printed in the cell so colour is not the only signal.
function Heatmap({ report }: { report: BristolReport }) {
  const values = new Map(report.heatmap.map((h) => [h.date, h]));
  const first = dayjs(report.from);
  const gridStart = first.subtract((first.day() + 6) % 7, 'day');
  const weeks = Math.ceil((dayjs(report.to).diff(gridStart, 'day') + 1) / 7);
  const cols = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => gridStart.add(w * 7 + d, 'day')));

  return (
    <Box sx={{ overflowX: 'auto', pb: 1 }} role="img" aria-label="Calendar heatmap of each day's Bristol type">
      <Box sx={{ display: 'flex', gap: '4px' }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '4px', pr: 0.5 }}>
          {['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((l, i) => (
            <Box key={i} sx={{ height: 30, display: 'flex', alignItems: 'center', fontSize: 11, color: 'text.secondary' }}>{l}</Box>
          ))}
        </Box>
        {cols.map((col, w) => (
          <Box key={w} sx={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {col.map((d) => {
              const date = d.format(FMT);
              const inRange = date >= report.from && date <= report.to;
              const v = values.get(date);
              const type = v?.value != null ? Math.min(7, Math.max(1, Math.round(v.value))) : null;
              const style = type ? BRISTOL_STYLE[type] : null;
              return (
                <Tooltip
                  key={date}
                  title={inRange ? `${d.format('ddd D MMM')}: ${v?.value != null ? `${report.heat === 'avg' ? 'average' : 'worst'} type ${v.value} (${v.count} movement${v.count === 1 ? '' : 's'})` : 'no movement logged'}` : ''}
                  arrow
                >
                  <Box
                    sx={{
                      width: 30,
                      height: 30,
                      borderRadius: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 11,
                      fontWeight: 800,
                      visibility: inRange ? 'visible' : 'hidden',
                      bgcolor: style ? style.color : 'action.hover',
                      color: style ? style.text : 'text.disabled',
                      border: '1px solid',
                      borderColor: style ? '#2b2b2b44' : 'divider',
                    }}
                  >
                    {v?.value != null ? (report.heat === 'avg' ? v.value.toFixed(1) : v.value) : ''}
                  </Box>
                </Tooltip>
              );
            })}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

const hoursText = (h: number | null) => (h === null ? '-' : h >= 48 ? `${Math.floor(h / 24)} d ${Math.round(h % 24)} h` : `${h} h`);

function StatCard({ title, value, note }: { title: string; value: string; note?: string }) {
  return (
    <Card>
      <CardContent sx={{ textAlign: 'center' }}>
        <Typography variant="body2" color="text.secondary">{title}</Typography>
        <Typography variant="h4" fontWeight={800}>{value}</Typography>
        {note && <Typography variant="caption" color="text.secondary">{note}</Typography>}
      </CardContent>
    </Card>
  );
}

const INSIGHT_LABEL: Record<InsightLabel, { text: string; color: 'warning' | 'default' | 'info' }> = {
  possible_link: { text: 'Possible link', color: 'warning' },
  no_clear_link: { text: 'No clear link', color: 'default' },
  not_enough_data: { text: 'Not enough data', color: 'info' },
};

function InsightsTable({ insights }: { insights: Insights }) {
  const reasons = Object.entries(insights.excluded.byReason)
    .map(([r, n]) => `${n} ${(SICK_REASON_LABEL[r as keyof typeof SICK_REASON_LABEL] ?? r).toLowerCase()}`)
    .join(', ');
  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        {insights.excluded.total > 0
          ? `${insights.excluded.total} day${insights.excluded.total === 1 ? '' : 's'} left out because they were not IBS flares (${reasons}). `
          : 'No days were left out. '}
        {insights.daysConsidered} day{insights.daysConsidered === 1 ? '' : 's'} with a gut score were used.
      </Typography>
      {insights.triggers.length === 0 ? (
        <Typography variant="body2" color="text.secondary">Tag meals with possible triggers to see how they line up with your gut score.</Typography>
      ) : (
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Trigger</TableCell>
                <TableCell align="right">Rough or severe after it</TableCell>
                <TableCell align="right">On clean days</TableCell>
                <TableCell align="right">Gap</TableCell>
                <TableCell>Verdict</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {insights.triggers.map((t) => (
                <TableRow key={t.trigger}>
                  <TableCell>{t.trigger}</TableCell>
                  <TableCell align="right">{t.exposureRate === null ? '-' : `${t.exposureRate}%`} <Typography component="span" variant="caption" color="text.secondary">({t.exposureBad} of {t.exposureDays} days)</Typography></TableCell>
                  <TableCell align="right">{t.otherRate === null ? '-' : `${t.otherRate}%`} <Typography component="span" variant="caption" color="text.secondary">({t.otherBad} of {t.otherDays} days)</Typography></TableCell>
                  <TableCell align="right">{t.gapPts === null ? '-' : `${t.gapPts > 0 ? '+' : ''}${t.gapPts} pts`}</TableCell>
                  <TableCell>
                    <Chip size="small" color={INSIGHT_LABEL[t.label].color} label={INSIGHT_LABEL[t.label].text} />
                    {t.confidence === 'low' && (
                      <Chip size="small" variant="outlined" label="Low confidence" sx={{ ml: 0.5 }} title="Fewer than 10 days on one side: treat this as a hint only" />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        This shows an association in your own log, not proof. A day counts as rough if the gut score on that day or the next was rough or
        severe. Clean days have no exposure the day before, that day or the day after. A verdict needs at least 6 days on each side, and
        with fewer than 10 it is marked low confidence.
      </Typography>
      {insights.tagsTested > 1 && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }} data-testid="insight-chance-note">
          {insights.tagsTested} tags were tested at once, so by chance alone a few can look linked. Worth discussing with a doctor or testing
          on purpose (leave the food out for a couple of weeks), not a finding.
        </Typography>
      )}
    </Box>
  );
}

// ─── Page ───────────────────────────────────────────────────

export function IbsTrendsPage() {
  const todayStr = useToday();
  const [preset, setPreset] = useState<Preset>('30');
  const [customFrom, setCustomFrom] = useState(dayjs(todayStr).subtract(29, 'day').format(FMT));
  const [customTo, setCustomTo] = useState(todayStr);
  const [heat, setHeat] = useState<'worst' | 'avg'>('worst');

  const customValid = customFrom !== '' && customTo !== '' && customFrom <= customTo && dayjs(customTo).diff(dayjs(customFrom), 'day') < 399;
  const range = useMemo(() => {
    if (preset === 'custom') {
      return customValid ? { from: customFrom, to: customTo } : { from: todayStr, to: todayStr };
    }
    return { from: dayjs(todayStr).subtract(Number(preset) - 1, 'day').format(FMT), to: todayStr };
  }, [preset, customFrom, customTo, customValid, todayStr]);

  const { data: reference } = useGetReferenceQuery();
  const { data: report } = useGetBristolQuery({ ...range, heat });
  const { data: insights } = useGetInsightsQuery(range);
  const { data: summary } = useGetSummaryQuery(range);

  const names = useMemo(() => Object.fromEntries((reference?.bristol ?? []).map((t) => [t.number, t.name])), [reference]);

  if (!report || !reference) return <LoadingSpinner />;
  const s = report.stats;
  const none = s.total === 0;

  return (
    <Box>
      <PageHeader title="Trends" subtitle="How your Bristol types and gut days look over time" />
      <Disclaimer />
      {summary && <RedFlagHint {...summary.redFlag} />}

      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', mb: 3 }}>
        <ToggleButtonGroup exclusive size="small" value={preset} onChange={(_, v: Preset | null) => v && setPreset(v)} aria-label="Range">
          <ToggleButton value="7">Week</ToggleButton>
          <ToggleButton value="30">Month</ToggleButton>
          <ToggleButton value="90">3 months</ToggleButton>
          <ToggleButton value="custom">Custom</ToggleButton>
        </ToggleButtonGroup>
        {preset === 'custom' && (
          <>
            <TextField type="date" size="small" label="From" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} InputLabelProps={{ shrink: true }} inputProps={{ max: customTo }} />
            <TextField type="date" size="small" label="To" value={customTo} onChange={(e) => setCustomTo(e.target.value)} InputLabelProps={{ shrink: true }} inputProps={{ min: customFrom, max: todayStr }} />
          </>
        )}
        {preset === 'custom' && !customValid && (
          <Alert severity="warning" sx={{ py: 0 }}>
            That range is not valid (From must be on or before To, and at most about 13 months). Showing today only.
          </Alert>
        )}
        <Typography variant="body2" color="text.secondary">
          {dayjs(range.from).format('D MMM YYYY')} to {dayjs(range.to).format('D MMM YYYY')} · {s.total} movement{s.total === 1 ? '' : 's'}
        </Typography>
      </Box>

      {none ? (
        <Alert severity="info" sx={{ mb: 3 }}>No movements logged in this range yet. Log a few on the Today page and the charts will fill in.</Alert>
      ) : (
        <>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' }, gap: 2, mb: 2 }}>
            <StatCard title="In the healthy range" value={s.healthyPct === null ? '-' : `${s.healthyPct}%`} note={`types 3-4, of ${s.total} movements`} />
            <StatCard title="Average type" value={s.avgType === null ? '-' : String(s.avgType)} note={`of ${s.total} movements`} />
            <StatCard title="Movements per day" value={s.perLoggedDay === null ? '-' : String(s.perLoggedDay)} note="on days with any log" />
            <StatCard title="Longest gap" value={hoursText(s.longestGapHours)} note="only across days you logged; approximate if times are missing" />
            <StatCard title="Since last type 3-4" value={s.daysSinceHealthy === null ? '-' : `${s.daysSinceHealthy} d`} note="days" />
          </Box>

          <Alert severity={report.trend.kind === 'same' || report.trend.kind === 'not_enough_data' ? 'info' : 'warning'} variant="outlined" sx={{ mb: 3 }}>
            {report.trend.text}
          </Alert>

          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" fontWeight={700}>Every movement over time</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                The shaded band is the healthy range (types 3-4). Marker shape shows the band: diamond constipated, circle healthy, triangle watch, square loose.
              </Typography>
              <Timeline report={report} names={names} />
            </CardContent>
          </Card>

          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 3, mb: 3 }}>
            <Card>
              <CardContent>
                <Typography variant="h6" fontWeight={700}>How many of each type</Typography>
                <Distribution report={report} names={names} />
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1, flexWrap: 'wrap', gap: 1 }}>
                  <Typography variant="h6" fontWeight={700}>Day by day</Typography>
                  <ToggleButtonGroup exclusive size="small" value={heat} onChange={(_, v: 'worst' | 'avg' | null) => v && setHeat(v)} aria-label="Heatmap value">
                    <ToggleButton value="worst">Worst of the day</ToggleButton>
                    <ToggleButton value="avg">Average</ToggleButton>
                  </ToggleButtonGroup>
                </Box>
                <Heatmap report={report} />
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
                  {(['CONSTIPATED', 'HEALTHY', 'WATCH', 'LOOSE'] as const).map((b) => (
                    <Chip key={b} size="small" variant="outlined" label={BAND_LABEL[b]} />
                  ))}
                </Box>
              </CardContent>
            </Card>
          </Box>
        </>
      )}

      <Card>
        <CardContent>
          <Typography variant="h6" fontWeight={700} sx={{ mb: 1 }}>Possible triggers</Typography>
          {insights ? <InsightsTable insights={insights} /> : <LoadingSpinner />}
        </CardContent>
      </Card>
    </Box>
  );
}
