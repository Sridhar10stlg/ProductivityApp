import { Box } from '@mui/material';

// Task, sub-task and step get a different tint so a row's level reads at a glance (the ticket id and the path carry it too)
const LEVEL_COLOR = ['#1976d2', '#7b1fa2', '#00796b'];
export const LEVEL_NAME = ['Task', 'Sub-task', 'Step'];

export function TicketTag({ ticketKey, level }: { ticketKey: string; level: number }) {
  const color = LEVEL_COLOR[level] ?? LEVEL_COLOR[0];
  return (
    <Box
      component="span"
      title={`${ticketKey} · ${LEVEL_NAME[level] ?? 'Task'}`}
      sx={{
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize: 11,
        fontWeight: 600,
        lineHeight: 1,
        color,
        border: `1px solid ${color}55`,
        bgcolor: `${color}12`,
        borderRadius: 0.75,
        px: 0.6,
        py: 0.25,
        whiteSpace: 'nowrap',
      }}
    >
      {ticketKey}
    </Box>
  );
}
