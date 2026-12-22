import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { Box, Paper, ToggleButton, ToggleButtonGroup, Tooltip, Typography, alpha } from '@mui/material';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import { PageHeader } from '../../../shared/components/PageHeader';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToday } from '../../../shared/hooks/useToday';
import { useGetDaysQuery, useGetWeeklyQuery } from '../store/streaksApi';
import { RESULT_COLORS, RESULT_LABELS } from '../types/streaks.types';
import type { DayResult, DayScore } from '../types/streaks.types';

const FMT = 'YYYY-MM-DD';
const WEEKDAYS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];
const RESULTS: DayResult[] = ['PRODUCTIVE', 'WELL_SPENT', 'PLAN_C_OK', 'NOT_YET'];

// Monday of the week that contains the date (weeks here start on Monday, like the planner)
const mondayOf = (d: dayjs.Dayjs) => d.subtract((d.day() + 6) % 7, 'day');

function Heatmap({ days, from, to }: { days: Map<string, DayScore>; from: string; to: string }) {
  const weeks: string[][] = [];
  for (let start = dayjs(from); !start.isAfter(dayjs(to)); start = start.add(7, 'day')) {
    weeks.push(Array.from({ length: 7 }, (_, i) => start.add(i, 'day').format(FMT)));
  }
  return (
    <Box sx={{ overflowX: 'auto', pb: 1 }}>
      <Box sx={{ display: 'flex', gap: '3px' }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '3px', mr: 0.5, pt: '18px' }}>
          {WEEKDAYS.map((w, i) => (
            <Typography key={i} variant="caption" color="text.secondary" sx={{ height: 18, lineHeight: '18px', fontSize: 10 }}>{w}</Typography>
          ))}
        </Box>
        {weeks.map((week, wi) => (
          <Box key={week[0]} sx={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
            <Typography variant="caption" color="text.secondary" sx={{ height: 15, fontSize: 10, whiteSpace: 'nowrap' }}>
              {wi === 0 || dayjs(week[0]).date() <= 7 ? dayjs(week[0]).format('MMM') : ''}
            </Typography>
            {week.map((date) => {
              const future = date > to;
              const day = days.get(date);
              const result = day?.result ?? null;
              const color = result ? RESULT_COLORS[result] : null;
              const label = `${dayjs(date).format('ddd D MMM YYYY')}: ${result ? RESULT_LABELS[result] : day?.logged ? 'Logged' : 'Not logged'}`;
              return (
                <Tooltip key={date} title={future ? '' : label} arrow disableInteractive>
                  <Box
                    data-date={date}
                    data-result={result ?? (future ? 'future' : 'none')}
                    aria-label={future ? undefined : label}
                    sx={{
                      width: 18, height: 18, borderRadius: '3px',
                      visibility: future ? 'hidden' : 'visible',
                      bgcolor: color ?? 'action.hover',
                      border: color ? 'none' : '1px solid',
                      borderColor: 'divider',
                      ...(date === to ? { outline: '2px solid', outlineColor: 'primary.main' } : {}),
                    }}
                  />
                </Tooltip>
              );
            })}
          </Box>
        ))}
      </Box>
      <Box sx={{ display: 'flex', gap: 2, mt: 1.5, flexWrap: 'wrap' }}>
        {RESULTS.map((r) => (
          <Box key={r} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Box sx={{ width: 12, height: 12, borderRadius: '2px', bgcolor: RESULT_COLORS[r] }} />
            <Typography variant="caption">{RESULT_LABELS[r]}</Typography>
          </Box>
        ))}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Box sx={{ width: 12, height: 12, borderRadius: '2px', border: '1px solid', borderColor: 'divider' }} />
          <Typography variant="caption">Not logged</Typography>
        </Box>
      </Box>
    </Box>
  );
}

export function StreaksTrendsPage() {
  const today = useToday();
  const [weeksBack, setWeeksBack] = useState<8 | 16 | 26>(16);
  const { data: weekly } = useGetWeeklyQuery();

  // Heatmap runs from the Monday (weeksBack - 1) weeks before this week up to today
  const from = mondayOf(dayjs(today)).subtract(weeksBack - 1, 'week').format(FMT);
  const { data: dayList } = useGetDaysQuery({ from, to: today });
  const dayMap = useMemo(() => new Map((dayList ?? []).map((d) => [d.date, d])), [dayList]);

  const weekRows = useMemo(
    () =>
      (weekly?.weeks ?? [])
        .filter((w) => w.end >= from && w.start <= today)
        .map((w) => ({
          label: dayjs(w.start).format('D MMM'),
          productive: w.productive,
          planC: w.planCOk,
          notYet: w.notYet,
          avg: w.avgScore === null ? null : Math.round(w.avgScore * 100),
        })),
    [weekly, from, today]
  );

  if (!weekly || !dayList) return <LoadingSpinner />;

  const logged = dayList.filter((d) => d.logged);
  const rate = (r: DayResult[]) => (logged.length ? Math.round((logged.filter((d) => d.result && r.includes(d.result)).length / logged.length) * 100) : null);
  const good = rate(['PRODUCTIVE', 'WELL_SPENT', 'PLAN_C_OK']);

  return (
    <Box>
      <PageHeader title="Trends" subtitle="How your weeks and days have been going" />
      <ToggleButtonGroup size="small" exclusive value={weeksBack} onChange={(_, v) => v && setWeeksBack(v)} aria-label="Range" sx={{ mb: 2 }}>
        <ToggleButton value={8}>8 weeks</ToggleButton>
        <ToggleButton value={16}>16 weeks</ToggleButton>
        <ToggleButton value={26}>26 weeks</ToggleButton>
      </ToggleButtonGroup>

      {logged.length === 0 ? (
        <EmptyState message="Nothing logged in this period yet" />
      ) : (
        <>
          <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
            <Typography variant="subtitle1" fontWeight={700}>Days in the last {weeksBack} weeks</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              {logged.length} logged days, {good}% of them good days (productive, well spent or Plan C ok).
            </Typography>
            <Heatmap days={dayMap} from={from} to={today} />
          </Paper>

          <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
            <Typography variant="subtitle1" fontWeight={700}>Productive days per week</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>The dashed line is your weekly goal ({weekly.goal}).</Typography>
            <Box sx={{ height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weekRows} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                  <YAxis allowDecimals={false} domain={[0, 7]} ticks={[0, 1, 2, 3, 4, 5, 6, 7]} tick={{ fontSize: 11 }} />
                  <ChartTooltip cursor={{ fill: alpha('#000', 0.04) }} />
                  <Legend />
                  <ReferenceLine y={weekly.goal} stroke="#455a64" strokeDasharray="5 4" />
                  <Bar dataKey="productive" name="Productive" stackId="w" fill={RESULT_COLORS.PRODUCTIVE} />
                  <Bar dataKey="planC" name="Plan C ok" stackId="w" fill={RESULT_COLORS.PLAN_C_OK} />
                  <Bar dataKey="notYet" name="Not yet" stackId="w" fill={RESULT_COLORS.NOT_YET} />
                </BarChart>
              </ResponsiveContainer>
            </Box>
          </Paper>

          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle1" fontWeight={700}>Average completion per week</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>How much of each day's plan you got done, averaged over the week.</Typography>
            <Box sx={{ height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weekRows} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                  <ChartTooltip formatter={(v) => (v == null ? 'No data' : `${v}%`)} />
                  <Line type="monotone" dataKey="avg" name="Average" stroke="#1976d2" strokeWidth={2} dot={{ r: 3 }} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </Box>
          </Paper>
        </>
      )}
    </Box>
  );
}
