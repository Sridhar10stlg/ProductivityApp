import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import {
  Alert, Box, Button, Chip, GlobalStyles, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField,
  ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import PrintIcon from '@mui/icons-material/Print';
import { PageHeader } from '../../../shared/components/PageHeader';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { useToday } from '../../../shared/hooks/useToday';
import { useGetBristolQuery, useGetDaysQuery, useGetInsightsQuery, useGetReferenceQuery, useGetSummaryQuery } from '../store/ibsApi';
import type { IbsDay, RedFlag } from '../types/ibs.types';

const FMT = 'YYYY-MM-DD';
const MAX_DAYS = 400;

const FLAG_TEXT: Record<RedFlag, string> = { BLOOD: 'Blood', MUCUS: 'Mucus', SEVERE_PAIN: 'Severe pain', FEVER: 'Fever' };
const REASON_TEXT: Record<string, string> = {
  IBS_FLARE: 'IBS flare', COLD_FEVER: 'Cold or fever', FOOD_POISONING: 'Food poisoning', STOMACH_BUG: 'Stomach bug', OTHER: 'Other',
};

const pretty = (d: string) => dayjs(d).format('ddd D MMM YYYY');
const pct = (n: number | null) => (n === null ? '-' : `${n}%`);

// The day's highest pain, whether it was logged on the day or on a movement; null when none was
// One line per medicine: how many doses, and the distinct doses used
function medicineSummary(rows: IbsDay[]) {
  const byName = new Map<string, { name: string; count: number; doses: string[] }>();
  for (const d of rows) {
    for (const m of d.medications) {
      const e = byName.get(m.name.toLowerCase()) ?? { name: m.name, count: 0, doses: [] };
      e.count++;
      if (m.dose && !e.doses.includes(m.dose)) e.doses.push(m.dose);
      byName.set(m.name.toLowerCase(), e);
    }
  }
  return Array.from(byName.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function peakPain(day: IbsDay): number | null {
  const pains = [day.painMax, ...day.movements.map((m) => m.pain)].filter((p): p is number => typeof p === 'number');
  return pains.length ? Math.max(...pains) : null;
}

// What the day's red flags actually were, in words ("Blood, pain 8/10")
function flagDetail(day: IbsDay) {
  const parts: string[] = [];
  if (day.redFlags.includes('BLOOD')) parts.push('blood');
  if (day.redFlags.includes('MUCUS')) parts.push('mucus');
  if (day.redFlags.includes('SEVERE_PAIN')) {
    parts.push(`pain ${peakPain(day)}/10`);
  }
  if (day.redFlags.includes('FEVER')) parts.push('fever');
  return parts.join(', ');
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box sx={{ mb: 3, breakInside: 'avoid' }}>
      <Typography variant="h6" fontWeight={700} sx={{ mb: 1, borderBottom: '2px solid', borderColor: 'divider', pb: 0.5 }}>{title}</Typography>
      {children}
    </Box>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Box sx={{ minWidth: 150 }}>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography variant="h6" fontWeight={700}>{value}</Typography>
    </Box>
  );
}

// A summary of a date range for showing to a doctor. Built only from what is logged, and printable (Print button, or Ctrl+P).
export function IbsReportPage() {
  const today = useToday();
  const [preset, setPreset] = useState<'14' | '30' | '90' | 'custom'>('30');
  const [customFrom, setCustomFrom] = useState(dayjs(today).subtract(29, 'day').format(FMT));
  const [customTo, setCustomTo] = useState(today);

  const customValid = customFrom !== '' && customTo !== '' && customFrom <= customTo && dayjs(customTo).diff(dayjs(customFrom), 'day') < MAX_DAYS;
  const range = useMemo(() => {
    if (preset === 'custom') return customValid ? { from: customFrom, to: customTo } : null;
    return { from: dayjs(today).subtract(Number(preset) - 1, 'day').format(FMT), to: today };
  }, [preset, customFrom, customTo, customValid, today]);

  const skip = range === null;
  const q = range ?? { from: today, to: today };
  const { data: days, isLoading } = useGetDaysQuery(q, { skip });
  const { data: bristol } = useGetBristolQuery({ ...q, heat: 'worst' }, { skip });
  const { data: summary } = useGetSummaryQuery(q, { skip });
  const { data: insights } = useGetInsightsQuery(q, { skip });
  const { data: reference } = useGetReferenceQuery();

  const facts = useMemo(() => {
    const rows = days ?? [];
    const scored = rows.filter((d) => d.gut.score !== null);
    const avg = scored.length ? Math.round(scored.reduce((s, d) => s + (d.gut.score as number), 0) / scored.length) : null;
    const bands: Record<string, number> = { GOOD: 0, OKAY: 0, ROUGH: 0, SEVERE: 0 };
    for (const d of scored) bands[d.gut.band as string]++;
    return {
      logged: rows.filter((d) => d.hasData),
      redFlagDays: rows.filter((d) => d.redFlags.length > 0),
      medDays: rows.filter((d) => d.tookMedication),
      medicines: medicineSummary(rows),
      feverDays: rows.filter((d) => d.fever),
      vomitingDays: rows.filter((d) => d.vomiting),
      worst: [...scored].sort((a, b) => (a.gut.score as number) - (b.gut.score as number)).slice(0, 5),
      avg,
      bands,
      scoredCount: scored.length,
    };
  }, [days]);

  const spanDays = range ? dayjs(range.to).diff(dayjs(range.from), 'day') + 1 : 0;
  const possible = (insights?.triggers ?? []).filter((t) => t.label === 'possible_link');

  return (
    <Box>
      <GlobalStyles
        styles={{
          '@media print': {
            '.MuiAppBar-root, .MuiDrawer-root, [data-noprint]': { display: 'none !important' },
            main: { margin: '0 !important', padding: '0 !important', width: '100% !important', minHeight: '0 !important' },
            body: { background: '#fff !important' },
          },
        }}
      />
      <Box data-noprint="true">
        <PageHeader title="Doctor visit report" subtitle="A one-page summary of a date range to print or show at an appointment" />
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', mb: 2 }}>
          <ToggleButtonGroup size="small" exclusive value={preset} onChange={(_, v) => v && setPreset(v)} aria-label="Report range">
            <ToggleButton value="14">14 days</ToggleButton>
            <ToggleButton value="30">30 days</ToggleButton>
            <ToggleButton value="90">90 days</ToggleButton>
            <ToggleButton value="custom">Custom</ToggleButton>
          </ToggleButtonGroup>
          {preset === 'custom' && (
            <>
              <TextField type="date" size="small" label="From" InputLabelProps={{ shrink: true }} value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} inputProps={{ max: customTo }} />
              <TextField type="date" size="small" label="To" InputLabelProps={{ shrink: true }} value={customTo} onChange={(e) => setCustomTo(e.target.value)} inputProps={{ min: customFrom, max: today }} />
            </>
          )}
          <Button variant="contained" startIcon={<PrintIcon />} onClick={() => window.print()} disabled={skip}>Print / save as PDF</Button>
        </Box>
        {preset === 'custom' && !customValid && (
          <Alert severity="warning" sx={{ mb: 2 }}>That range is not valid (From must be on or before To, and at most 13 months).</Alert>
        )}
      </Box>

      {skip ? null : isLoading || !days || !bristol || !summary ? (
        <LoadingSpinner />
      ) : (
        <Paper variant="outlined" sx={{ p: 3, '@media print': { border: 'none', p: 0 } }}>
          <Typography variant="h5" fontWeight={700}>IBS summary</Typography>
          <Typography color="text.secondary" sx={{ mb: 0.5 }}>
            {pretty(range.from)} to {pretty(range.to)} ({spanDays} days) · printed {dayjs().format('D MMM YYYY')}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
            Self-tracked information, not a diagnosis. {reference?.note ?? ''}
          </Typography>

          <Section title="Overview">
            <Stack direction="row" gap={3} flexWrap="wrap">
              <Fact label="Days with a log" value={`${facts.logged.length} of ${spanDays}`} />
              <Fact label="Bowel movements" value={bristol.stats.total} />
              <Fact label="Per logged day" value={bristol.stats.perLoggedDay ?? '-'} />
              <Fact label="In the healthy range (type 3-4)" value={pct(bristol.stats.healthyPct)} />
              <Fact label="Average Bristol type" value={bristol.stats.avgType ?? '-'} />
              <Fact label="Longest gap between movements" value={bristol.stats.longestGapHours === null ? '-' : `${bristol.stats.longestGapHours} h`} />
              <Fact label="Average gut score" value={facts.avg === null ? '-' : `${facts.avg} / 100`} />
            </Stack>
            <Typography variant="body2" sx={{ mt: 1.5 }}>
              How the days were marked: {summary.counts.good} good, {summary.counts.okay} okay, {summary.counts.flare} flare, {summary.counts.sick} sick
              {Object.keys(summary.counts.sickByReason).length > 0 && (
                <> ({Object.entries(summary.counts.sickByReason).map(([r, n]) => `${REASON_TEXT[r] ?? r}: ${n}`).join(', ')})</>
              )}
              .
            </Typography>
            {facts.scoredCount > 0 && (
              <Typography variant="body2">
                Computed gut score bands over {facts.scoredCount} scored days: {facts.bands.GOOD} good, {facts.bands.OKAY} okay, {facts.bands.ROUGH} rough, {facts.bands.SEVERE} severe.
              </Typography>
            )}
            <Typography variant="body2" sx={{ mt: 0.5 }}>{bristol.trend.text}</Typography>
          </Section>

          <Section title="Stool types (Bristol scale)">
            <Table size="small" sx={{ maxWidth: 560 }}>
              <TableHead>
                <TableRow><TableCell>Type</TableCell><TableCell>Description</TableCell><TableCell align="right">Count</TableCell></TableRow>
              </TableHead>
              <TableBody>
                {bristol.stats.distribution.map((n, i) => (
                  <TableRow key={i}>
                    <TableCell>{i + 1}</TableCell>
                    <TableCell>{reference?.bristol.find((b) => b.number === i + 1)?.name ?? ''}</TableCell>
                    <TableCell align="right">{n}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>

          <Section title={`Warning signs logged (${facts.redFlagDays.length} days)`}>
            {facts.redFlagDays.length === 0 ? (
              <Typography variant="body2">None logged in this period (blood, mucus, pain 7/10 or more, fever).</Typography>
            ) : (
              <Table size="small">
                <TableHead><TableRow><TableCell>Date</TableCell><TableCell>What</TableCell><TableCell>Notes</TableCell></TableRow></TableHead>
                <TableBody>
                  {facts.redFlagDays.map((d) => (
                    <TableRow key={d.date}>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{pretty(d.date)}</TableCell>
                      <TableCell>{d.redFlags.map((f) => FLAG_TEXT[f]).join(', ')} ({flagDetail(d)})</TableCell>
                      <TableCell>{d.notes ?? ''}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section>

          <Section title="Medication, fever and vomiting">
            <Typography variant="body2">
              Medication taken on {facts.medDays.length} {facts.medDays.length === 1 ? 'day' : 'days'}
              {facts.medDays.length > 0 && <>: {facts.medDays.map((d) => dayjs(d.date).format('D MMM')).join(', ')}</>}.
            </Typography>
            {facts.medicines.length > 0 ? (
              <Table size="small" data-testid="report-medicines">
                <TableHead>
                  <TableRow>
                    <TableCell>Medicine</TableCell>
                    <TableCell>Doses</TableCell>
                    <TableCell>Doses taken</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {facts.medicines.map((m) => (
                    <TableRow key={m.name}>
                      <TableCell>{m.name}</TableCell>
                      <TableCell>{m.count}</TableCell>
                      <TableCell>{m.doses.join(', ')}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              facts.medDays.length > 0 && <Typography variant="body2" color="text.secondary">No medicine names were logged for these days (only the yes/no switch).</Typography>
            )}
            <Typography variant="body2">
              Fever on {facts.feverDays.length} {facts.feverDays.length === 1 ? 'day' : 'days'}
              {facts.feverDays.length > 0 && <>: {facts.feverDays.map((d) => dayjs(d.date).format('D MMM')).join(', ')}</>}. Vomiting on {facts.vomitingDays.length}{' '}
              {facts.vomitingDays.length === 1 ? 'day' : 'days'}
              {facts.vomitingDays.length > 0 && <>: {facts.vomitingDays.map((d) => dayjs(d.date).format('D MMM')).join(', ')}</>}.
            </Typography>
          </Section>

          {facts.worst.length > 0 && (
            <Section title="Hardest days (lowest gut score)">
              <Table size="small">
                <TableHead><TableRow><TableCell>Date</TableCell><TableCell>Score</TableCell><TableCell>Marked</TableCell><TableCell>Notes</TableCell></TableRow></TableHead>
                <TableBody>
                  {facts.worst.map((d) => (
                    <TableRow key={d.date}>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{pretty(d.date)}</TableCell>
                      <TableCell>{d.gut.score} ({d.gut.band?.toLowerCase()})</TableCell>
                      <TableCell>{d.status ? `${d.status.toLowerCase()}${d.sickReason ? ` · ${REASON_TEXT[d.sickReason] ?? d.sickReason}` : ''}` : '-'}</TableCell>
                      <TableCell>{d.notes ?? ''}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Section>
          )}

          {possible.length > 0 && (
            <Section title="Possible food or drink links">
              <Typography variant="body2" sx={{ mb: 0.5 }}>
                Tags that were followed by a rough or severe day noticeably more often than on clean days. An association in my own log, not proof.
              </Typography>
              <Stack direction="row" gap={1} flexWrap="wrap">
                {possible.map((t) => (
                  <Chip key={t.trigger} size="small" variant="outlined" label={`${t.trigger}: ${t.exposureRate}% vs ${t.otherRate}% (${t.exposureDays} days${t.confidence === 'low' ? ', low confidence' : ''})`} />
                ))}
              </Stack>
            </Section>
          )}

          <Section title="Day by day">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Date</TableCell><TableCell>Marked</TableCell><TableCell>Score</TableCell><TableCell align="right">Moves</TableCell>
                  <TableCell>Types</TableCell><TableCell>Pain</TableCell><TableCell>Bloat</TableCell><TableCell>Flags</TableCell><TableCell>Notes</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {days.filter((d) => d.hasData).map((d) => (
                  <TableRow key={d.date} sx={{ breakInside: 'avoid' }}>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{dayjs(d.date).format('ddd D MMM')}</TableCell>
                    <TableCell>{d.status ? d.status.toLowerCase() : ''}</TableCell>
                    <TableCell>{d.gut.score ?? ''}</TableCell>
                    <TableCell align="right">{d.movements.length}</TableCell>
                    <TableCell>{d.movements.map((m) => m.bristol).join(', ')}</TableCell>
                    <TableCell>{peakPain(d) ?? ''}</TableCell>
                    <TableCell>{d.bloating ?? ''}</TableCell>
                    <TableCell>{d.redFlags.map((f) => FLAG_TEXT[f]).join(', ')}</TableCell>
                    <TableCell>{d.notes ?? ''}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>
        </Paper>
      )}
    </Box>
  );
}
