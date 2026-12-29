import { useState } from 'react';
import {
  Box,
  Typography,
  TextField,
  IconButton,
  MenuItem,
  Divider,
  Chip,
  Button,
  Tooltip,
  Snackbar,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import DeleteIcon from '@mui/icons-material/Delete';
import StarIcon from '@mui/icons-material/Star';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import LightModeIcon from '@mui/icons-material/LightMode';
import AddIcon from '@mui/icons-material/Add';
import LinkIcon from '@mui/icons-material/Link';
import dayjs from 'dayjs';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { useUpdateTaskMutation, useDeleteTaskMutation, useCreateTaskMutation, useGetListsQuery } from '../store/todoApi';
import { ChildItem } from './ChildItem';
import { RepeatControl } from './RepeatControl';
import { TaskBreadcrumb } from './TaskBreadcrumb';
import { WorkbookDetailsSection } from './WorkbookDetailsSection';
import { TimeSlotSection } from './TimeSlotSection';
import { LEVEL_NAME } from './TicketTag';
import type { Task, Priority } from '../types/todo.types';

const PRIORITIES: { value: Priority; label: string; color: string }[] = [
  { value: 'NONE', label: 'None', color: '#bdbdbd' },
  { value: 'LOW', label: 'Low', color: '#1976d2' },
  { value: 'MEDIUM', label: 'Medium', color: '#ed6c02' },
  { value: 'HIGH', label: 'High', color: '#d32f2f' },
];

interface TaskDetailProps {
  task: Task;
  onClose: () => void;
  // Open another item (a parent in the breadcrumb, or one of this item's sub-tasks or steps) in this panel
  onNavigate: (id: number | null) => void;
}

// The panel for any level. A task lists its sub-tasks, a sub-task lists its steps, a step lists nothing. Sub-tasks and steps have
// everything a task has except Repeat, and they follow their parent's list.
export function TaskDetail({ task, onClose, onNavigate }: TaskDetailProps) {
  const [updateTask] = useUpdateTaskMutation();
  const [deleteTask] = useDeleteTaskMutation();
  const [createTask] = useCreateTaskMutation();
  const { data: lists = [] } = useGetListsQuery();

  const [newChildTitle, setNewChildTitle] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [note, setNote] = useState(task.note || '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const canHaveChildren = task.level < 2;
  const childWord = task.level === 0 ? 'Sub-tasks' : 'Steps';
  const childWordOne = task.level === 0 ? 'sub-task' : 'step';
  const parent = task.ancestors[task.ancestors.length - 1] ?? null;
  const listName = lists.find((l) => l.id === task.listId)?.name ?? 'None';
  const underneath = task.children.reduce((n, c) => n + 1 + (c.children?.length ?? 0), 0);

  const handleTitleSave = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== task.title) {
      updateTask({ id: task.id, data: { title: trimmed } });
    }
    setEditingTitle(false);
  };

  const handleNoteBlur = () => {
    if (note !== (task.note || '')) {
      updateTask({ id: task.id, data: { note: note || null } });
    }
  };

  const handleAddChild = () => {
    const trimmed = newChildTitle.trim();
    if (!trimmed) return;
    createTask({ title: trimmed, parentId: task.id });
    setNewChildTitle('');
  };

  const [linkMessage, setLinkMessage] = useState<string | null>(null);
  const copyLink = async () => {
    const link = `${window.location.origin}/todos?task=${task.ticketKey}`;
    try {
      await navigator.clipboard.writeText(link);
      setLinkMessage(`Link to ${task.ticketKey} copied`);
    } catch {
      setLinkMessage(`Could not copy. The link is ${link}`); // clipboard blocked by the browser
    }
  };

  const handleDelete = async () => {
    await deleteTask(task.id);
    setConfirmDelete(false);
    // Deleting a sub-task or step lands you back on its parent; deleting a task closes the panel
    if (parent) onNavigate(parent.id);
    else onClose();
  };

  return (
    <Box
      sx={{
        // Beside the list on a wide screen; over the whole page (under the app bar) on a phone
        width: { xs: '100%', md: 350 },
        position: { xs: 'fixed', md: 'static' },
        top: { xs: 56, sm: 64 },
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: { xs: 1050, md: 'auto' },
        borderLeft: '1px solid',
        borderColor: 'divider',
        height: { xs: 'auto', md: '100%' },
        overflow: 'auto',
        bgcolor: 'background.paper',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Header: where this item sits, then star and close */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, p: 2, pb: 1 }}>
        <TaskBreadcrumb task={task} onNavigate={(id) => onNavigate(id)} />
        <Box sx={{ display: 'flex', flexShrink: 0 }}>
          <Tooltip title={`Copy link to ${task.ticketKey}`}>
            <IconButton size="small" aria-label="Copy link" onClick={copyLink}><LinkIcon /></IconButton>
          </Tooltip>
          <IconButton size="small" aria-label="Important" onClick={() => updateTask({ id: task.id, data: { important: !task.important } })}>
            {task.important ? <StarIcon sx={{ color: '#d32f2f' }} /> : <StarBorderIcon />}
          </IconButton>
          <IconButton size="small" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </Box>
      </Box>

      <Box sx={{ flex: 1, px: 2, pb: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {/* Title */}
        {editingTitle ? (
          <TextField
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={handleTitleSave}
            onKeyDown={(e) => { if (e.key === 'Enter') handleTitleSave(); }}
            variant="standard"
            inputProps={{ style: { fontSize: '1.1rem', fontWeight: 600 } }}
          />
        ) : (
          <Typography
            variant="h6"
            fontWeight={600}
            onClick={() => { setTitle(task.title); setEditingTitle(true); }}
            sx={{
              cursor: 'pointer',
              textDecoration: task.completed ? 'line-through' : 'none',
              color: task.completed ? 'text.disabled' : 'text.primary',
            }}
          >
            {task.title}
          </Typography>
        )}

        {/* My Day toggle */}
        <Chip
          icon={<LightModeIcon />}
          label={task.myDay ? 'Added to My Day' : 'Add to My Day'}
          variant={task.myDay ? 'filled' : 'outlined'}
          color={task.myDay ? 'warning' : 'default'}
          size="small"
          onClick={() => updateTask({ id: task.id, data: { myDay: !task.myDay } })}
          sx={{ alignSelf: 'flex-start' }}
        />
        {task.myDay && <TimeSlotSection task={task} />}

        {/* Sub-tasks (of a task) or steps (of a sub-task): each opens in this panel */}
        {canHaveChildren && (
          <Box>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              {childWord}
              {task.children.length > 0 && ` · ${task.children.filter((c) => c.completed).length}/${task.children.length} done`}
            </Typography>
            {task.children.map((c) => (
              <ChildItem key={c.id} child={c} onOpen={(id) => onNavigate(id)} />
            ))}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
              <AddIcon fontSize="small" color="primary" />
              <TextField
                size="small"
                variant="standard"
                placeholder={`Add a ${childWordOne}`}
                value={newChildTitle}
                onChange={(e) => setNewChildTitle(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleAddChild(); }}
                sx={{ flex: 1 }}
                inputProps={{ 'aria-label': `Add a ${childWordOne}` }}
              />
            </Box>
          </Box>
        )}

        <Divider />

        {/* Due date */}
        <TextField
          label="Due Date"
          type="date"
          size="small"
          value={task.dueDate ? dayjs(task.dueDate).format('YYYY-MM-DD') : ''}
          // A repeating task needs a due date, so it cannot be cleared until the repeat is removed
          onChange={(e) => (e.target.value || !task.repeatUnit) && updateTask({ id: task.id, data: { dueDate: e.target.value || null } })}
          helperText={task.repeatUnit ? 'Remove the repeat to clear the due date' : undefined}
          InputLabelProps={{ shrink: true }}
        />

        {/* Repeat: tasks only */}
        {task.level === 0 && <RepeatControl task={task} />}

        <Divider />

        {/* The Workbook row this becomes when completed */}
        <WorkbookDetailsSection key={task.id} task={task} />

        <Divider />

        {/* Priority */}
        <TextField
          select
          label="Priority"
          size="small"
          value={task.priority}
          onChange={(e) => updateTask({ id: task.id, data: { priority: e.target.value as Priority } })}
        >
          {PRIORITIES.map((p) => (
            <MenuItem key={p.value} value={p.value}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: p.color }} />
                {p.label}
              </Box>
            </MenuItem>
          ))}
        </TextField>

        {/* List: a task can be moved (its sub-tasks and steps go with it); the others follow their parent */}
        {task.level === 0 ? (
          <TextField
            select
            label="List"
            size="small"
            value={task.listId ?? ''}
            onChange={(e) => {
              const val = e.target.value;
              updateTask({ id: task.id, data: { listId: val ? parseInt(val, 10) : null } });
            }}
            helperText={underneath > 0 ? 'Its sub-tasks and steps move with it' : undefined}
          >
            <MenuItem value="">None</MenuItem>
            {lists.map((list) => (
              <MenuItem key={list.id} value={list.id}>{list.name}</MenuItem>
            ))}
          </TextField>
        ) : (
          <TextField label="List" size="small" value={listName} disabled helperText={`A ${LEVEL_NAME[task.level].toLowerCase()} follows its parent's list`} />
        )}

        {/* Note */}
        <TextField
          label="Note"
          multiline
          minRows={3}
          size="small"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={handleNoteBlur}
          placeholder="Add a note..."
        />

        <Divider />

        {/* Delete */}
        <Button
          startIcon={<DeleteIcon />}
          color="error"
          size="small"
          onClick={() => (underneath > 0 ? setConfirmDelete(true) : handleDelete())}
          sx={{ alignSelf: 'flex-start' }}
        >
          Delete {LEVEL_NAME[task.level]}
        </Button>
      </Box>

      <Snackbar open={linkMessage !== null} autoHideDuration={3000} onClose={() => setLinkMessage(null)} message={linkMessage} />

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${LEVEL_NAME[task.level].toLowerCase()}`}
        message={`Delete "${task.title}" and the ${underneath} ${underneath === 1 ? 'item' : 'items'} under it? This cannot be undone.`}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </Box>
  );
}
