import { useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Chip, CircularProgress, IconButton, Paper, Stack, Tooltip, Typography } from '@mui/material';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import dayjs from 'dayjs';
import { WorklogPageHeader } from '../components/WorklogPageHeader';
import { useGetWorklogsQuery, useUpdateWorklogMutation } from '../store/worklogApi';
import type { WorklogEntry } from '../types/worklog.types';

const GREEN = '#2e7d32';

// The green rows of the Workbook as a timeline, newest first, grouped by month
export function WorklogAchievementsPage() {
  const { data = [], isLoading, isError } = useGetWorklogsQuery({});
  const [updateWorklog] = useUpdateWorklogMutation();
  const [account, setAccount] = useState('');

  const all = useMemo(() => data.filter((e) => e.achievement), [data]);
  const accounts = useMemo(() => [...new Set(all.map((e) => e.account).filter((a): a is string => !!a))].sort(), [all]);
  const shown = useMemo(() => all.filter((e) => !account || e.account === account), [all, account]);
  const groups = useMemo(() => {
    const m = new Map<string, WorklogEntry[]>();
    for (const e of shown) m.set(e.month ?? '', [...(m.get(e.month ?? '') ?? []), e]);
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])); // undated ("") last
  }, [shown]);

  if (isLoading) return <Box sx={{ display: 'flex', justifyContent: 'center', pt: 8 }}><CircularProgress /></Box>;
  if (isError) return <Box sx={{ p: 3 }}><Alert severity="error">Failed to load the achievements.</Alert></Box>;

  return (
    <Box sx={{ height: '100%', overflow: 'auto', bgcolor: '#f6fbf6' }}>
      <WorklogPageHeader
        title="Achievements"
        subtitle={`${shown.length} ${shown.length === 1 ? 'achievement' : 'achievements'}${account ? ` for ${account}` : ''} — rows you marked with the trophy`}
      />
      <Box sx={{ p: 3 }}>
        {accounts.length > 1 && (
          <Stack direction="row" gap={0.75} flexWrap="wrap" sx={{ mb: 2 }}>
            <Chip label={`All (${all.length})`} clickable color={account === '' ? 'success' : 'default'} variant={account === '' ? 'filled' : 'outlined'} onClick={() => setAccount('')} />
            {accounts.map((a) => (
              <Chip key={a} label={`${a} (${all.filter((e) => e.account === a).length})`} clickable color={account === a ? 'success' : 'default'} variant={account === a ? 'filled' : 'outlined'} onClick={() => setAccount(a)} />
            ))}
          </Stack>
        )}

        {shown.length === 0 ? (
          <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', borderStyle: 'dashed' }}>
            <EmojiEventsIcon sx={{ fontSize: 44, color: 'text.disabled' }} />
            <Typography color="text.secondary">No achievements yet.</Typography>
            <Typography variant="body2" color="text.disabled">Click the trophy on a Workbook row, or tick "Mark as an achievement" when you complete a task.</Typography>
          </Paper>
        ) : (
          <Stack gap={3}>
            {groups.map(([month, rows]) => (
              <Box key={month || 'none'} data-testid="achievement-group">
                <Stack direction="row" alignItems="center" gap={1} sx={{ mb: 1 }}>
                  <Typography fontWeight={800} sx={{ color: GREEN }}>{month ? dayjs(`${month}-01`).format('MMMM YYYY') : 'No date'}</Typography>
                  <Chip size="small" label={rows.length} sx={{ bgcolor: '#c8e6c9', color: GREEN, fontWeight: 700 }} />
                </Stack>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' }, gap: 1.5 }}>
                  {rows.map((e) => (
                    <Paper
                      key={e.id}
                      elevation={0}
                      data-testid="achievement-item"
                      sx={{ p: 1.75, borderRadius: 3, background: 'linear-gradient(135deg, #e8f5e9, #f9fbe7)', border: '1px solid #c8e6c9', position: 'relative' }}
                    >
                      <Stack direction="row" gap={1.25} alignItems="flex-start">
                        <Box sx={{ width: 38, height: 38, borderRadius: '50%', bgcolor: '#66bb6a', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <EmojiEventsIcon fontSize="small" />
                        </Box>
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Typography variant="caption" color="text.secondary">{e.date ? dayjs(e.date).format('ddd D MMM YYYY') : 'No date'}</Typography>
                          <Typography fontWeight={700} sx={{ lineHeight: 1.25, wordBreak: 'break-word' }}>{e.importantTasksFeatures || e.projectWork || '(no text)'}</Typography>
                          {e.projectWork && e.importantTasksFeatures && <Typography variant="body2" color="text.secondary">{e.projectWork}</Typography>}
                          {e.remarks && <Typography variant="body2" sx={{ mt: 0.5, whiteSpace: 'pre-wrap' }}>{e.remarks}</Typography>}
                          <Stack direction="row" gap={0.5} flexWrap="wrap" sx={{ mt: 1 }}>
                            {e.account && <Chip size="small" label={e.account} />}
                            {e.natureOfWork && <Chip size="small" variant="outlined" label={e.natureOfWork} />}
                            {e.toolsTechSkills?.split(/[,;\n]/).map((t) => t.trim()).filter(Boolean).map((t, i) => <Chip key={`${t}-${i}`} size="small" variant="outlined" label={t} sx={{ bgcolor: '#fff' }} />)}
                          </Stack>
                        </Box>
                        <Stack>
                          <Tooltip title="Open in the Workbook">
                            <IconButton size="small" component={RouterLink} to={`/worklog?entry=${e.id}`} aria-label="Open in the Workbook"><OpenInNewIcon fontSize="small" /></IconButton>
                          </Tooltip>
                          <Tooltip title="Unmark as an achievement">
                            <IconButton size="small" aria-label="Unmark achievement" data-testid="unmark" onClick={() => updateWorklog({ id: e.id, data: { achievement: false } })} sx={{ color: GREEN }}>
                              <EmojiEventsIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </Stack>
                    </Paper>
                  ))}
                </Box>
              </Box>
            ))}
          </Stack>
        )}
      </Box>
    </Box>
  );
}
