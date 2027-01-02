import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Box, Checkbox, Typography, IconButton, Tooltip } from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import RepeatIcon from '@mui/icons-material/Repeat';
import StarIcon from '@mui/icons-material/Star';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import dayjs from 'dayjs';
import { useUpdateTaskMutation, useDeleteTaskMutation } from '../store/todoApi';
import { setRepeatNotice, selectTask } from '../store/todoUiSlice';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import type { RootState } from '../../../store';
import { useCompleteItem } from '../hooks/useCompleteItem';
import { describeRepeat } from '../utils/repeat';
import { TicketTag } from './TicketTag';
import type { Task } from '../types/todo.types';

const PRIORITY_COLORS: Record<string, string> = {
  HIGH: '#d32f2f',
  MEDIUM: '#ed6c02',
  LOW: '#1976d2',
};

interface TaskItemProps {
  task: Task;
  selected: boolean;
  onClick: () => void;
  /** Nested list mode: how deep the row is, and a chevron to fold what is under it */
  tree?: { depth: number; toggle?: { open: boolean; count: number; onToggle: () => void } };
}

export function TaskItem({ task, selected, onClick, tree }: TaskItemProps) {
  const [updateTask] = useUpdateTaskMutation();
  const [deleteTask] = useDeleteTaskMutation();
  const dispatch = useDispatch();
  const selectedTaskId = useSelector((state: RootState) => state.todoUi.selectedTaskId);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const underneath = task.children.reduce((n, c) => n + 1 + (c.children?.length ?? 0), 0);

  // Completing a repeating task creates the next one: say when it is due, with an Undo
  const { toggle, dialog } = useCompleteItem((result) => {
    if (result.nextTask?.dueDate) {
      dispatch(setRepeatNotice({ taskId: task.id, title: task.title, nextDue: result.nextTask.dueDate }));
    }
  });
  const toggleCompleted = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggle(task);
  };

  const toggleImportant = (e: React.MouseEvent) => {
    e.stopPropagation();
    updateTask({ id: task.id, data: { important: !task.important } });
  };

  const handleDelete = async () => {
    setConfirmDelete(false);
    await deleteTask(task.id);
    // Close the side panel if it was showing this item (or something under it, which goes with it)
    if (selectedTaskId === task.id) dispatch(selectTask(null));
  };

  const isOverdue = task.dueDate && !task.completed && dayjs(task.dueDate).isBefore(dayjs(), 'day');
  const childDone = task.children.filter((c) => c.completed).length;
  const childTotal = task.children.length;
  const childWord = task.level === 0 ? 'sub-tasks' : 'steps';

  return (
    <Box
      onClick={onClick}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        pl: 1.5 + (tree ? tree.depth * 3.5 : 0),
        pr: 1.5,
        py: 1,
        cursor: 'pointer',
        bgcolor: selected ? 'action.selected' : 'transparent',
        borderRadius: 1,
        '&:hover': { bgcolor: selected ? 'action.selected' : 'action.hover' },
        transition: 'background 0.15s',
      }}
    >
      {tree && (
        // Always take the chevron's width in nested mode, so rows line up whether or not they have anything under them
        <Box sx={{ width: 28, flexShrink: 0, ml: -0.5 }}>
          {tree.toggle && (
            <Tooltip title={tree.toggle.open ? `Hide ${tree.toggle.count} under it` : `Show ${tree.toggle.count} under it`}>
              <IconButton
                size="small"
                aria-label={tree.toggle.open ? 'Collapse' : 'Expand'}
                aria-expanded={tree.toggle.open}
                onClick={(e) => { e.stopPropagation(); tree.toggle?.onToggle(); }}
              >
                {tree.toggle.open ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
              </IconButton>
            </Tooltip>
          )}
        </Box>
      )}
      <Checkbox
        checked={task.completed}
        onClick={toggleCompleted}
        size="small"
        sx={{
          color: task.priority !== 'NONE' ? PRIORITY_COLORS[task.priority] : undefined,
          '&.Mui-checked': { color: '#bdbdbd' },
        }}
      />

      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          variant="body2"
          sx={{
            textDecoration: task.completed ? 'line-through' : 'none',
            color: task.completed ? 'text.disabled' : 'text.primary',
            fontWeight: 500,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {task.ancestors.length > 0 && !tree?.depth && (
            // A sub-task or step is its own row, labelled with where it belongs
            <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }} title={task.ancestors.map((a) => `${a.ticketKey} ${a.title}`).join(' > ')}>
              {task.ancestors.map((a) => a.title).join(' › ')} {'› '}
            </Box>
          )}
          {task.title}
        </Typography>
        <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', mt: 0.25, flexWrap: 'wrap' }}>
          <TicketTag ticketKey={task.ticketKey} level={task.level} />
          {task.startTime && (
            <Typography variant="caption" color={task.completed ? 'text.disabled' : 'primary.main'} fontWeight={600} data-testid="time-slot-label" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}>
              <AccessTimeIcon sx={{ fontSize: 13 }} />
              {task.endTime ? `${task.startTime}-${task.endTime}` : task.startTime}
            </Typography>
          )}
          {task.dueDate && (
            <Typography variant="caption" color={isOverdue ? 'error.main' : 'text.secondary'}>
              {dayjs(task.dueDate).format('MMM D')}
            </Typography>
          )}
          {task.repeatUnit && (
            <Tooltip title={describeRepeat(task) ?? ''}>
              <RepeatIcon aria-label={describeRepeat(task) ?? 'Repeats'} sx={{ fontSize: 14, color: 'text.secondary' }} />
            </Tooltip>
          )}
          {childTotal > 0 && (
            <Typography variant="caption" color="text.secondary">
              {childDone}/{childTotal} {childWord}
            </Typography>
          )}
          {task.list && (
            <Typography variant="caption" color="text.secondary">
              {task.list.name}
            </Typography>
          )}
        </Box>
      </Box>

      <IconButton size="small" onClick={toggleImportant}>
        {task.important ? (
          <StarIcon fontSize="small" sx={{ color: '#d32f2f' }} />
        ) : (
          <StarBorderIcon fontSize="small" sx={{ color: 'text.disabled' }} />
        )}
      </IconButton>
      <Tooltip title="Delete">
        <IconButton size="small" aria-label={`Delete ${task.title}`} data-testid="task-delete" onClick={(e) => { e.stopPropagation(); setConfirmDelete(true); }}>
          <DeleteOutlineIcon fontSize="small" sx={{ color: 'text.disabled', '&:hover': { color: 'error.main' } }} />
        </IconButton>
      </Tooltip>
      {dialog}
      <Box onClick={(e) => e.stopPropagation()} sx={{ display: 'contents' }}>
      <ConfirmDialog
        open={confirmDelete}
        title="Delete"
        message={underneath > 0
          ? `Delete "${task.title}" and the ${underneath} ${underneath === 1 ? 'item' : 'items'} under it? This cannot be undone.`
          : `Delete "${task.title}"? This cannot be undone.`}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
      </Box>
    </Box>
  );
}
