import { useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Box, TextField, Typography, InputAdornment, IconButton, Tooltip, Snackbar, Button, Chip, Dialog, DialogTitle, DialogContent, DialogActions } from '@mui/material';
import dayjs from 'dayjs';
import AddIcon from '@mui/icons-material/Add';
import LightModeIcon from '@mui/icons-material/LightMode';
import StarIcon from '@mui/icons-material/Star';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import ListAltIcon from '@mui/icons-material/ListAlt';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import { useGetTasksQuery, useGetListsQuery, useCreateTaskMutation, useUpdateTaskMutation, useUpdateListMutation } from '../store/todoApi';
import { selectTask, setRepeatNotice } from '../store/todoUiSlice';
import { TaskItem } from './TaskItem';
import { TodoImportExportDialog } from './TodoImportExportDialog';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { EmptyState } from '../../../shared/components/EmptyState';
import type { RootState } from '../../../store';

const VIEW_CONFIG: Record<string, { title: string; icon: React.ReactNode; color: string }> = {
  myday: { title: 'My Day', icon: <LightModeIcon />, color: '#ed6c02' },
  important: { title: 'Important', icon: <StarIcon />, color: '#d32f2f' },
  planned: { title: 'Planned', icon: <CalendarTodayIcon />, color: '#1976d2' },
  all: { title: 'All Tasks', icon: <ListAltIcon />, color: '#388e3c' },
};

export function TaskListView() {
  const dispatch = useDispatch();
  const { selectedView, selectedListId, selectedTaskId, repeatNotice, searchQuery } = useSelector((state: RootState) => state.todoUi);
  const [updateTask] = useUpdateTaskMutation();
  const { data: lists = [] } = useGetListsQuery();
  const [createTask] = useCreateTaskMutation();

  const searching = searchQuery.length > 0;
  const queryParams = searching
    ? { q: searchQuery }
    : selectedView
    ? { view: selectedView }
    : selectedListId
      ? { listId: selectedListId }
      : { view: 'all' as const };

  const { data: tasks = [], isLoading } = useGetTasksQuery(queryParams);

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [showImportExport, setShowImportExport] = useState(false);

  const viewConfig = selectedView ? VIEW_CONFIG[selectedView] : null;
  const [updateList, { error: prefixError }] = useUpdateListMutation();
  const [editPrefix, setEditPrefix] = useState<string | null>(null);

  const currentList = !searching && selectedListId ? lists.find((l) => l.id === selectedListId) : null;
  const headerTitle = searching ? 'Search results' : viewConfig?.title || currentList?.name || 'Tasks';
  const headerColor = viewConfig?.color || currentList?.color || '#388e3c';

  // Only assign listId when viewing a specific list
  const handleAddTask = async () => {
    const trimmed = newTaskTitle.trim();
    if (!trimmed) return;

    await createTask({
      title: trimmed,
      listId: selectedListId || undefined,
      myDay: selectedView === 'myday' ? true : undefined,
      important: selectedView === 'important' ? true : undefined,
    });
    setNewTaskTitle('');
  };

  const incompleteTasks = tasks.filter((t) => !t.completed);
  const completedTasks = tasks.filter((t) => t.completed);

  return (
    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Header */}
      <Box sx={{ px: 3, py: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {!searching && viewConfig && <Box sx={{ color: headerColor }}>{viewConfig.icon}</Box>}
          <Typography variant="h5" fontWeight={700} color={headerColor} sx={{ flex: 1 }}>
            {headerTitle}
          </Typography>
          {currentList && (
            <Tooltip title="Ticket prefix: ids in this list look like this. Click to change.">
              <Chip size="small" variant="outlined" label={`${currentList.keyPrefix}-`} onClick={() => setEditPrefix(currentList.keyPrefix)} />
            </Tooltip>
          )}
          <Tooltip title="Import / Export">
            <IconButton size="small" onClick={() => setShowImportExport(true)}>
              <SwapVertIcon />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {searching && (
        <Typography variant="body2" color="text.secondary" sx={{ px: 3, pb: 1.5 }}>
          {tasks.length >= 100 ? 'First 100 matches' : `${tasks.length} ${tasks.length === 1 ? 'match' : 'matches'}`} for "{searchQuery}" in ticket ids, titles and notes
        </Typography>
      )}

      {/* Add task */}
      {!searching && <Box sx={{ px: 3, pb: 2 }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Add a task"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleAddTask(); }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <AddIcon color="primary" />
                </InputAdornment>
              ),
            }}
            sx={{
              '& .MuiOutlinedInput-root': {
                bgcolor: 'background.paper',
              },
            }}
          />
        </Box>}

      {/* Task list */}
      <Box sx={{ flex: 1, overflow: 'auto', px: 2 }}>
        {isLoading ? (
          <LoadingSpinner />
        ) : tasks.length === 0 ? (
          <EmptyState message={searching ? `Nothing matches "${searchQuery}"` : 'No tasks here yet'} />
        ) : (
          <>
            {incompleteTasks.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                selected={selectedTaskId === task.id}
                onClick={() => dispatch(selectTask(task.id))}
              />
            ))}

            {completedTasks.length > 0 && (
              <>
                <Typography variant="caption" color="text.secondary" sx={{ px: 1.5, pt: 2, display: 'block' }}>
                  Completed ({completedTasks.length})
                </Typography>
                {completedTasks.map((task) => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    selected={selectedTaskId === task.id}
                    onClick={() => dispatch(selectTask(task.id))}
                  />
                ))}
              </>
            )}
          </>
        )}
      </Box>

      <Dialog open={editPrefix !== null} onClose={() => setEditPrefix(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Ticket prefix</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus fullWidth size="small" margin="dense" label="Prefix (2 to 5 letters)"
            value={editPrefix ?? ''}
            onChange={(e) => setEditPrefix(e.target.value.toUpperCase())}
            error={!!prefixError}
            helperText="New tasks in this list get ids like PREFIX-12. Existing ids keep their prefix."
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditPrefix(null)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!currentList || !/^[A-Z]{2,5}$/.test(editPrefix ?? '')}
            onClick={async () => {
              if (!currentList || !editPrefix) return;
              const r = await updateList({ id: currentList.id, data: { keyPrefix: editPrefix } });
              if (!('error' in r)) setEditPrefix(null);
            }}
          >Save</Button>
        </DialogActions>
      </Dialog>

      <TodoImportExportDialog
        open={showImportExport}
        onClose={() => setShowImportExport(false)}
      />

      <Snackbar
        open={!!repeatNotice}
        autoHideDuration={8000}
        onClose={(_, reason) => reason !== 'clickaway' && dispatch(setRepeatNotice(null))}
        message={repeatNotice ? `Done. Next "${repeatNotice.title}" is due ${dayjs(repeatNotice.nextDue).format('ddd D MMM')}` : ''}
        action={
          <Button
            color="primary"
            size="small"
            onClick={async () => {
              if (!repeatNotice) return;
              // Reopening removes the occurrence that was just created
              await updateTask({ id: repeatNotice.taskId, data: { completed: false } });
              dispatch(setRepeatNotice(null));
            }}
          >
            Undo
          </Button>
        }
      />
    </Box>
  );
}
