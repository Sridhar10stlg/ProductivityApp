import { useToday } from '../../../shared/hooks/useToday';
import { useState } from 'react';
import { Box, Button, ButtonBase, Card, CardContent, Chip, IconButton, Tooltip, Typography } from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import WhatshotIcon from '@mui/icons-material/Whatshot';
import dayjs from 'dayjs';
import { PageHeader } from '../../../shared/components/PageHeader';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { DayDrawer } from '../components/DayDrawer';
import { useGetDaysQuery, useGetSummaryQuery } from '../store/ibsApi';
import { GUT_BAND_STYLE, SICK_REASON_LABEL, STATUS_ORDER, STATUS_STYLE } from '../utils/ibsStyle';
import type { IbsDay } from '../types/ibs.types';

const FMT = 'YYYY-MM-DD';
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function IbsCalendarPage() {
  const [month, setMonth] = useState(dayjs().startOf('month'));
  const [openDate, setOpenDate] = useState<string | null>(null);
  const from = month.format(FMT);
  const to = month.endOf('month').format(FMT);
  const todayStr = useToday();

  const { data: days } = useGetDaysQuery({ from, to });
  const { data: summary } = useGetSummaryQuery({ from, to });

  if (!days || !summary) return <LoadingSpinner />;

  const byDate = new Map<string, IbsDay>(days.map((d) => [d.date, d]));
  const offset = (month.day() + 6) % 7; // Monday first
  const cells: (string | null)[] = [
    ...Array<null>(offset).fill(null),
    ...Array.from({ length: month.daysInMonth() }, (_, i) => month.add(i, 'day').format(FMT)),
  ];

  const sickReasons = Object.entries(summary.counts.sickByReason);

  return (
    <Box>
      <PageHeader title="Calendar" subtitle="Each day is coloured by how you marked it. Click a day for the details" />

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 2fr' }, gap: 2, mb: 3 }}>
        <Card>
          <CardContent sx={{ textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">Good days in a row</Typography>
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 0.5 }}>
              <WhatshotIcon sx={{ color: summary.streak.current > 0 ? '#f57c00' : 'text.disabled' }} />
              <Typography variant="h3" fontWeight={800}>{summary.streak.current}</Typography>
            </Box>
            <Typography variant="caption" color="text.secondary">current {summary.streak.current} / best {summary.streak.best}</Typography>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{month.format('MMMM YYYY')}</Typography>
            <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
              {(['good', 'okay', 'flare', 'sick'] as const).map((k) => {
                const status = k.toUpperCase() as keyof typeof STATUS_STYLE;
                return (
                  <Box key={k} sx={{ textAlign: 'center', minWidth: 64 }}>
                    <Typography variant="h4" fontWeight={800}>{summary.counts[k]}</Typography>
                    <Typography variant="caption" color="text.secondary">{STATUS_STYLE[status].label} days</Typography>
                  </Box>
                );
              })}
            </Box>
            {sickReasons.length > 0 && (
              <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 1 }}>
                {sickReasons.map(([reason, n]) => (
                  <Chip key={reason} size="small" variant="outlined" label={`${SICK_REASON_LABEL[reason as keyof typeof SICK_REASON_LABEL] ?? reason}: ${n}`} />
                ))}
              </Box>
            )}
          </CardContent>
        </Card>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <IconButton aria-label="Previous month" onClick={() => setMonth(month.subtract(1, 'month'))}><ChevronLeftIcon /></IconButton>
        <Typography variant="h6" fontWeight={700} sx={{ minWidth: 170, textAlign: 'center' }}>{month.format('MMMM YYYY')}</Typography>
        <IconButton aria-label="Next month" onClick={() => setMonth(month.add(1, 'month'))}><ChevronRightIcon /></IconButton>
        <Button onClick={() => setMonth(dayjs().startOf('month'))}>This month</Button>
      </Box>

      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.75 }}>
            {WEEKDAYS.map((w) => (
              <Typography key={w} variant="caption" color="text.secondary" sx={{ textAlign: 'center', fontWeight: 600 }}>{w}</Typography>
            ))}
            {cells.map((date, i) => {
              if (!date) return <Box key={`blank-${i}`} />;
              const day = byDate.get(date);
              const status = day?.status ?? null;
              const style = status ? STATUS_STYLE[status] : null;
              const future = date > todayStr;
              const band = day?.gut.band ? GUT_BAND_STYLE[day.gut.band] : null;
              const label = [
                dayjs(date).format('dddd D MMMM'),
                style ? `marked ${style.label}` : 'not marked',
                band && day?.gut.score !== null ? `gut score ${day?.gut.score} (${band.label})` : '',
                day?.disagrees ? 'the score disagrees with the mark' : '',
              ].filter(Boolean).join(', ');
              return (
                <Tooltip key={date} title={label} arrow>
                  <ButtonBase
                    aria-label={label}
                    onClick={() => setOpenDate(date)}
                    sx={{
                      position: 'relative',
                      aspectRatio: '1 / 0.9',
                      borderRadius: 2,
                      flexDirection: 'column',
                      justifyContent: 'center',
                      border: date === todayStr ? '3px solid #1976d2' : '1px solid',
                      borderColor: date === todayStr ? '#1976d2' : style ? style.color : 'divider',
                      bgcolor: style ? style.color : 'background.paper',
                      color: style ? style.text : future ? 'text.disabled' : 'text.primary',
                      opacity: future ? 0.55 : 1,
                      '& svg': { fontSize: 20 },
                      '&:focus-visible': { outline: '3px solid #1976d2', outlineOffset: 1 },
                    }}
                  >
                    <Typography variant="body2" fontWeight={700} sx={{ lineHeight: 1 }}>{dayjs(date).date()}</Typography>
                    {style && <Box sx={{ lineHeight: 0 }}>{style.icon}</Box>}
                    {!style && day?.hasData && (
                      <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: 'text.secondary', mt: 0.5 }} />
                    )}
                    {day?.disagrees && (
                      // A small marker where the computed score disagrees with the mark (also a text label above).
                      <Box
                        aria-hidden
                        sx={{
                          position: 'absolute',
                          top: 3,
                          right: 3,
                          width: 0,
                          height: 0,
                          borderLeft: '9px solid transparent',
                          borderTop: `9px solid ${band ? band.color : '#000'}`,
                          filter: 'drop-shadow(0 0 1px #000)',
                        }}
                      />
                    )}
                  </ButtonBase>
                </Tooltip>
              );
            })}
          </Box>
        </CardContent>
      </Card>

      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        {STATUS_ORDER.map((s) => (
          <Chip
            key={s}
            size="small"
            icon={STATUS_STYLE[s].icon}
            label={STATUS_STYLE[s].label}
            sx={{ bgcolor: STATUS_STYLE[s].color, color: STATUS_STYLE[s].text, fontWeight: 600, '& .MuiChip-icon': { color: 'inherit' } }}
          />
        ))}
        <Typography variant="caption" color="text.secondary">
          The corner triangle means the computed gut score disagrees with your mark (its colour is the score's band). A dot means
          something was logged but the day was not marked.
        </Typography>
      </Box>

      <DayDrawer date={openDate} onClose={() => setOpenDate(null)} />
    </Box>
  );
}
