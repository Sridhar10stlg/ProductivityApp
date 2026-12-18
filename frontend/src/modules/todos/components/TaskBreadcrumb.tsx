import { Box, Link, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { TicketTag } from './TicketTag';
import type { Task } from '../types/todo.types';

// Where this item sits: PER-12 Plan trip > PER-15 Book flights > PER-17 Compare fares. Each parent is a link back up.
export function TaskBreadcrumb({ task, onNavigate }: { task: Task; onNavigate: (id: number) => void }) {
  return (
    <Box component="nav" aria-label="Task path" sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.25, minWidth: 0 }}>
      {task.ancestors.map((a) => (
        <Box key={a.id} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, minWidth: 0 }}>
          <Link
            component="button"
            type="button"
            underline="hover"
            onClick={() => onNavigate(a.id)}
            title={a.title}
            sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, maxWidth: 130, textAlign: 'left' }}
          >
            <TicketTag ticketKey={a.ticketKey} level={a.level} />
            <Typography variant="caption" noWrap color="text.secondary">{a.title}</Typography>
          </Link>
          <ChevronRightIcon sx={{ fontSize: 16, color: 'text.disabled' }} />
        </Box>
      ))}
      <TicketTag ticketKey={task.ticketKey} level={task.level} />
    </Box>
  );
}
