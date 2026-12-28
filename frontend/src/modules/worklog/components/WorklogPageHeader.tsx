import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { WorklogSearchBox } from './WorklogSearchBox';

interface Props {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** The Workbook page passes its own text so the box filters the grid; other pages leave this out */
  search?: { value: string; onChange: (text: string) => void };
}

// The top of every Task Worklog page: title, the search of the whole log, and the page's own buttons
export function WorklogPageHeader({ title, subtitle, actions, search }: Props) {
  return (
    <Stack
      direction={{ xs: 'column', md: 'row' }}
      alignItems={{ xs: 'stretch', md: 'center' }}
      justifyContent="space-between"
      gap={1.5}
      sx={{ px: 3, py: 2, borderBottom: '1px solid', borderColor: 'divider' }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h6" fontWeight={700} color="#7b1fa2">{title}</Typography>
        {subtitle && <Typography variant="body2" color="text.secondary">{subtitle}</Typography>}
      </Box>
      <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
        <WorklogSearchBox value={search?.value} onChange={search?.onChange} />
        {actions}
      </Stack>
    </Stack>
  );
}
