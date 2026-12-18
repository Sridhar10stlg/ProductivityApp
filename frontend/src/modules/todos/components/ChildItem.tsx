import { Box, Checkbox, IconButton, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import dayjs from 'dayjs';
import { useDeleteTaskMutation, useUpdateTaskMutation } from '../store/todoApi';
import { TicketTag } from './TicketTag';
import type { TaskChild } from '../types/todo.types';

interface ChildItemProps {
  child: TaskChild;
  onOpen: (id: number) => void;
}

// One sub-task (under a task) or step (under a sub-task). Clicking its title opens it in the panel.
export function ChildItem({ child, onOpen }: ChildItemProps) {
  const [updateTask] = useUpdateTaskMutation();
  const [deleteTask] = useDeleteTaskMutation();
  const below = child.children ?? [];
  const belowDone = below.filter((c) => c.completed).length;
  const overdue = child.dueDate && !child.completed && dayjs(child.dueDate).isBefore(dayjs(), 'day');

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, py: 0.25, '&:hover .child-delete': { opacity: 1 } }}>
      <Checkbox
        checked={child.completed}
        onChange={() => updateTask({ id: child.id, data: { completed: !child.completed } })}
        size="small"
        inputProps={{ 'aria-label': `Mark ${child.title} done` }}
      />
      <Box
        role="button"
        tabIndex={0}
        onClick={() => onOpen(child.id)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(child.id); } }}
        sx={{ flex: 1, minWidth: 0, cursor: 'pointer', borderRadius: 1, px: 0.5, py: 0.25, '&:hover': { bgcolor: 'action.hover' } }}
      >
        <Typography
          variant="body2"
          sx={{
            textDecoration: child.completed ? 'line-through' : 'none',
            color: child.completed ? 'text.disabled' : 'text.primary',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {child.title}
        </Typography>
        <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', mt: 0.25 }}>
          <TicketTag ticketKey={child.ticketKey} level={child.level} />
          {child.dueDate && (
            <Typography variant="caption" color={overdue ? 'error.main' : 'text.secondary'}>
              {dayjs(child.dueDate).format('MMM D')}
            </Typography>
          )}
          {below.length > 0 && (
            <Typography variant="caption" color="text.secondary">{belowDone}/{below.length} steps</Typography>
          )}
        </Box>
      </Box>
      <IconButton
        className="child-delete"
        size="small"
        aria-label={`Delete ${child.title}`}
        onClick={() => deleteTask(child.id)}
        sx={{ opacity: { xs: 1, md: 0.35 }, transition: 'opacity 0.15s' }}
      >
        <DeleteIcon fontSize="small" sx={{ color: 'text.disabled' }} />
      </IconButton>
    </Box>
  );
}
