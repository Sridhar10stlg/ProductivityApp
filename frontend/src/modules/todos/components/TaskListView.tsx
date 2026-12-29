import { Fragment, useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Box, TextField, Typography, InputAdornment, IconButton, Tooltip, Snackbar, Button, Chip, Dialog, DialogTitle, DialogContent, DialogActions, Menu, MenuItem, ListItemIcon, ListItemText, Divider, Checkbox, Paper } from '@mui/material';
import dayjs from 'dayjs';
import AddIcon from '@mui/icons-material/Add';
import LightModeIcon from '@mui/icons-material/LightMode';
import StarIcon from '@mui/icons-material/Star';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import ListAltIcon from '@mui/icons-material/ListAlt';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import SortIcon from '@mui/icons-material/Sort';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import CheckIcon from '@mui/icons-material/Check';
import MenuIcon from '@mui/icons-material/Menu';
import ChecklistIcon from '@mui/icons-material/Checklist';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import { useGetTasksQuery, useGetListsQuery, useCreateTaskMutation, useUpdateTaskMutation, useUpdateListMutation, useDeleteListMutation, useReorderTasksMutation, useDeleteTaskMutation } from '../store/todoApi';
import { selectTask, setRepeatNotice, selectSmartView } from '../store/todoUiSlice';
import { SORT_LABELS, sortTasks, groupByDue, type SortKey } from '../utils/taskOrder';
import { useTodoShortcuts, SHORTCUTS } from '../hooks/useTodoShortcuts';
import KeyboardIcon from '@mui/icons-material/Keyboard';
import { TaskItem } from './TaskItem';
import { WorkbookCompletionDialog } from './WorkbookCompletionDialog';
import { getAskOnComplete } from '../../worklog/askOnComplete';
import type { CompletionDetails } from '../types/todo.types';
import { TodoImportExportDialog } from './TodoImportExportDialog';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import type { RootState } from '../../../store';

const VIEW_CONFIG: Record<string, { title: string; icon: React.ReactNode; color: string }> = {
  myday: { title: 'My Day', icon: <LightModeIcon />, color: '#ed6c02' },
  important: { title: 'Important', icon: <StarIcon />, color: '#d32f2f' },
  planned: { title: 'Planned', icon: <CalendarTodayIcon />, color: '#1976d2' },
  all: { title: 'All Tasks', icon: <ListAltIcon />, color: '#388e3c' },
};

export function TaskListView({ onOpenSidebar }: { onOpenSidebar?: () => void }) {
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

  // Sort menu: an explicit choice wins, otherwise Planned sorts by due date and everything else keeps the manual order
  const [sortChoice, setSortChoice] = useState<SortKey | null>(null);
  const [sortAnchor, setSortAnchor] = useState<HTMLElement | null>(null);
  useEffect(() => { setSortChoice(null); }, [selectedView, selectedListId, searchQuery]);
  const sortKey: SortKey = sortChoice ?? (selectedView === 'planned' && !searchQuery ? 'DUE' : 'MANUAL');

  // List rename / delete
  const [listMenuAnchor, setListMenuAnchor] = useState<HTMLElement | null>(null);
  const [renameValue, setRenameValue] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteList] = useDeleteListMutation();

  // Quick-add due date (Planned only shows dated tasks, so it defaults to today there)
  const [newDue, setNewDue] = useState('');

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
      dueDate: newDue || (selectedView === 'planned' ? dayjs().format('YYYY-MM-DD') : undefined),
    });
    setNewTaskTitle('');
    setNewDue('');
  };

  // Select mode: pick several rows, then act on all of them
  const [deleteTask] = useDeleteTaskMutation();
  const [selectMode, setSelectMode] = useState(false);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  useEffect(() => { setSelectMode(false); setPicked(new Set()); }, [selectedView, selectedListId, searchQuery]);
  const leaveSelect = () => { setSelectMode(false); setPicked(new Set()); };
  const togglePick = (id: number) => setPicked((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const pickedTasks = tasks.filter((t) => picked.has(t.id));

  const runBulk = async (action: (t: (typeof tasks)[number]) => Promise<unknown>, rows = pickedTasks) => {
    setBulkBusy(true);
    try { for (const t of rows) await action(t); } finally { setBulkBusy(false); }
    leaveSelect();
  };
  // Completing several at once asks for the Workbook details once, when some of the tasks do not know them yet
  const [bulkAsk, setBulkAsk] = useState<typeof tasks | null>(null);
  const bulkComplete = () => {
    const open = pickedTasks.filter((t) => !t.completed);
    const incomplete = open.some((t) => !(t.wlEffective.nature && t.wlEffective.account && t.wlEffective.project));
    if (getAskOnComplete() && incomplete) setBulkAsk(open);
    else void runBulk((t) => updateTask({ id: t.id, data: { completed: true } }), open);
  };
  const bulkCompleteWith = (open: typeof tasks, d?: CompletionDetails) => {
    setBulkAsk(null);
    // each task takes the answer only for what it does not know already
    return runBulk(
      (t) => updateTask({
        id: t.id,
        data: {
          completed: true,
          ...(d ? { worklog: {
            date: d.date,
            status: d.status,
            natureOfWork: t.wlEffective.nature ? null : d.natureOfWork,
            account: t.wlEffective.account ? null : d.account,
            projectWork: t.wlEffective.project ? null : d.projectWork,
            toolsTechSkills: t.wlEffective.tools ? null : d.toolsTechSkills,
          } } : {}),
        },
      }),
      open
    );
  };
  const sameKnown = (pick: (t: (typeof tasks)[number]) => string | null) => {
    const vals = new Set((bulkAsk ?? []).map(pick));
    return vals.size === 1 ? [...vals][0] : null;
  };
  const bulkImportant = () => {
    const make = pickedTasks.some((t) => !t.important); // all starred already? then unstar them
    return runBulk((t) => updateTask({ id: t.id, data: { important: make } }));
  };
  const bulkMyDay = () => runBulk((t) => updateTask({ id: t.id, data: { myDay: true } }), pickedTasks.filter((t) => !t.completed));
  const bulkDelete = async () => {
    setConfirmBulkDelete(false);
    // Deleting a task deletes what is under it, so skip rows whose parent is also being deleted
    await runBulk((t) => deleteTask(t.id), pickedTasks.filter((t) => !t.ancestors.some((a) => picked.has(a.id))));
  };

  const [reorderTasks] = useReorderTasksMutation();
  const [dragId, setDragId] = useState<number | null>(null);
  const [overId, setOverId] = useState<number | null>(null);
  // Shown straight after a drop, until the server's new order arrives
  const [pendingOrder, setPendingOrder] = useState<number[] | null>(null);
  useEffect(() => { setPendingOrder(null); }, [tasks]);

  let incompleteTasks = sortTasks(tasks.filter((t) => !t.completed), sortKey);
  // My Day is a timetable: timed tasks first by start time, the rest after them in their usual order
  if (selectedView === 'myday' && sortKey === 'MANUAL' && incompleteTasks.some((t) => t.startTime)) {
    incompleteTasks = [...incompleteTasks].sort((a, b) => (a.startTime ? 0 : 1) - (b.startTime ? 0 : 1) || (a.startTime ?? '').localeCompare(b.startTime ?? ''));
  }
  if (pendingOrder) {
    const rank = new Map(pendingOrder.map((id, i) => [id, i]));
    incompleteTasks = [...incompleteTasks].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  }
  const completedTasks = tasks.filter((t) => t.completed);
  const grouped = sortKey === 'DUE' && !searching && selectedView === 'planned';

  // Nested mode: sub-tasks and steps sit under their task (when the task is in the same list) and can be folded.
  // Off by default, so every view keeps showing them as rows of their own, labelled with their path.
  const [nested, setNested] = useState(() => localStorage.getItem('todo.nested') === '1');
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const toggleNested = () => setNested((v) => { localStorage.setItem('todo.nested', v ? '0' : '1'); return !v; });
  const toggleCollapsed = (id: number) => setCollapsed((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const nestedActive = nested && !searching && !selectMode;
  const allRows = [...incompleteTasks, ...completedTasks];
  const presentIds = new Set(allRows.map((t) => t.id));
  const childrenOf = new Map<number, typeof tasks>();
  if (nestedActive) {
    for (const t of allRows) {
      if (t.parentId !== null && presentIds.has(t.parentId)) childrenOf.set(t.parentId, [...(childrenOf.get(t.parentId) ?? []), t]);
    }
  }
  const isRoot = (t: (typeof tasks)[number]) => !nestedActive || t.parentId === null || !presentIds.has(t.parentId);
  const openRoots = incompleteTasks.filter(isRoot);
  const doneRoots = completedTasks.filter(isRoot);
  // The rows in the order they are drawn (folded rows left out), for the j / k shortcuts
  const flatten = (t: (typeof tasks)[number]): number[] => [t.id, ...(collapsed.has(t.id) ? [] : (childrenOf.get(t.id) ?? []).flatMap(flatten))];

  // Keyboard shortcuts (n, /, j, k, Esc, ?)
  const [showShortcuts, setShowShortcuts] = useState(false);
  const orderedIds = [...(grouped ? groupByDue(openRoots).flatMap((g) => g.tasks) : openRoots), ...doneRoots].flatMap(flatten);
  useTodoShortcuts({
    orderedIds,
    selectedId: selectedTaskId,
    onSelect: (id) => dispatch(selectTask(id)),
    onHelp: () => setShowShortcuts(true),
    disabled: selectMode,
  });

  // Drag to reorder works in plain manual order only (not searching, grouped or sorted by a rule)
  const canReorder = sortKey === 'MANUAL' && !searching && !selectMode && !nestedActive && incompleteTasks.length > 1;
  const dropOn = (targetId: number) => {
    if (dragId === null || dragId === targetId) return;
    const all = incompleteTasks.map((t) => t.id);
    const movingDown = all.indexOf(dragId) < all.indexOf(targetId);
    const ids = all.filter((id) => id !== dragId);
    // Dropping on a row lands the task where that row was: before it going up, after it going down
    ids.splice(ids.indexOf(targetId) + (movingDown ? 1 : 0), 0, dragId);
    setPendingOrder(ids);
    reorderTasks(ids);
  };

  const renderTask = (task: (typeof tasks)[number], tree?: React.ComponentProps<typeof TaskItem>['tree']) => {
    if (selectMode) {
      return (
        <Box
          key={task.id}
          onClickCapture={(e) => { e.stopPropagation(); e.preventDefault(); togglePick(task.id); }}
          sx={{ display: 'flex', alignItems: 'center', cursor: 'pointer', bgcolor: picked.has(task.id) ? 'action.selected' : 'transparent', borderRadius: 1 }}
        >
          <Checkbox size="small" checked={picked.has(task.id)} inputProps={{ 'aria-label': `Select ${task.title}` }} sx={{ ml: 0.5 }} />
          <Box sx={{ flex: 1, minWidth: 0, pointerEvents: 'none' }}>
            <TaskItem task={task} selected={false} onClick={() => undefined} />
          </Box>
        </Box>
      );
    }
    const item = <TaskItem key={task.id} task={task} selected={selectedTaskId === task.id} onClick={() => dispatch(selectTask(task.id))} tree={tree} />;
    if (!canReorder) return item;
    return (
      <Box
        key={task.id}
        draggable
        onDragStart={(e) => { setDragId(task.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(task.id)); }}
        onDragOver={(e) => { if (dragId !== null) { e.preventDefault(); setOverId(task.id); } }}
        onDrop={(e) => { e.preventDefault(); dropOn(task.id); setDragId(null); setOverId(null); }}
        onDragEnd={() => { setDragId(null); setOverId(null); }}
        sx={{
          opacity: dragId === task.id ? 0.4 : 1,
          borderTop: '2px solid',
          borderColor: overId === task.id && dragId !== task.id ? 'primary.main' : 'transparent',
        }}
      >
        {item}
      </Box>
    );
  };

  // One row, then (unless folded) what is under it
  const renderNode = (task: (typeof tasks)[number], depth: number): React.ReactNode => {
    if (!nestedActive) return renderTask(task);
    const kids = childrenOf.get(task.id) ?? [];
    const open = !collapsed.has(task.id);
    return (
      <Fragment key={task.id}>
        {renderTask(task, { depth, toggle: kids.length ? { open, count: kids.length, onToggle: () => toggleCollapsed(task.id) } : undefined })}
        {open && kids.map((k) => renderNode(k, depth + 1))}
      </Fragment>
    );
  };

  const saveRename = async () => {
    const name = (renameValue ?? '').trim();
    if (!currentList || !name) return;
    const r = await updateList({ id: currentList.id, data: { name } });
    if (!('error' in r)) setRenameValue(null);
  };
  const removeList = async () => {
    if (!currentList) return;
    const r = await deleteList(currentList.id);
    setConfirmDelete(false);
    if (!('error' in r)) dispatch(selectSmartView('all'));
  };

  return (
    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Header */}
      <Box sx={{ px: { xs: 1.5, md: 3 }, py: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {onOpenSidebar && (
            <IconButton edge="start" aria-label="Open lists" onClick={onOpenSidebar}><MenuIcon /></IconButton>
          )}
          {!searching && viewConfig && <Box sx={{ color: headerColor }}>{viewConfig.icon}</Box>}
          <Typography variant="h5" fontWeight={700} color={headerColor} sx={{ flex: 1 }}>
            {headerTitle}
          </Typography>
          {currentList && (
            <Tooltip title="Ticket prefix: ids in this list look like this. Click to change.">
              <Chip size="small" variant="outlined" label={`${currentList.keyPrefix}-`} onClick={() => setEditPrefix(currentList.keyPrefix)} />
            </Tooltip>
          )}
          {tasks.length > 0 && (
            <Tooltip title={selectMode ? 'Stop selecting' : 'Select several tasks'}>
              <IconButton size="small" aria-label="Select tasks" color={selectMode ? 'primary' : 'default'} onClick={() => (selectMode ? leaveSelect() : setSelectMode(true))}>
                <ChecklistIcon />
              </IconButton>
            </Tooltip>
          )}
          {!searching && tasks.length > 1 && (
            <Tooltip title={`Sort: ${SORT_LABELS[sortKey]}`}>
              <IconButton size="small" aria-label="Sort tasks" onClick={(e) => setSortAnchor(e.currentTarget)}>
                <SortIcon />
              </IconButton>
            </Tooltip>
          )}
          {currentList && (
            <Tooltip title="Rename or delete this list">
              <IconButton size="small" aria-label="List options" onClick={(e) => setListMenuAnchor(e.currentTarget)}>
                <MoreVertIcon />
              </IconButton>
            </Tooltip>
          )}
          {!searching && tasks.length > 0 && (
            <Tooltip title={nested ? 'Showing sub-tasks under their task. Click for a flat list.' : 'Show sub-tasks and steps under their task'}>
              <IconButton size="small" aria-label="Nest sub-tasks" aria-pressed={nested} color={nested ? 'primary' : 'default'} onClick={toggleNested}>
                <AccountTreeIcon />
              </IconButton>
            </Tooltip>
          )}
          <Tooltip title="Keyboard shortcuts (?)">
            <IconButton size="small" aria-label="Keyboard shortcuts" onClick={() => setShowShortcuts(true)}>
              <KeyboardIcon />
            </IconButton>
          </Tooltip>
          <Tooltip title="Import / Export">
            <IconButton size="small" onClick={() => setShowImportExport(true)}>
              <SwapVertIcon />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {searching && (
        <Typography variant="body2" color="text.secondary" sx={{ px: { xs: 1.5, md: 3 }, pb: 1.5 }}>
          {tasks.length >= 100 ? 'First 100 matches' : `${tasks.length} ${tasks.length === 1 ? 'match' : 'matches'}`} for "{searchQuery}" in ticket ids, titles and notes
        </Typography>
      )}

      {/* Add task */}
      {!searching && <Box sx={{ px: { xs: 1.5, md: 3 }, pb: 2, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          <TextField
            size="small"
            placeholder="Add a task"
            inputProps={{ 'aria-label': 'Add a task' }}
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
              flex: '1 1 200px',
              '& .MuiOutlinedInput-root': {
                bgcolor: 'background.paper',
              },
            }}
          />
          <TextField
            size="small"
            type="date"
            label="Due"
            InputLabelProps={{ shrink: true }}
            value={newDue}
            onChange={(e) => setNewDue(e.target.value)}
            sx={{ width: 160, flexShrink: 0, '& .MuiOutlinedInput-root': { bgcolor: 'background.paper' } }}
            inputProps={{ 'aria-label': 'Due date for the new task' }}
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
            {grouped
              ? groupByDue(openRoots).map(({ group, tasks: rows }) => (
                  <Box key={group}>
                    <Typography
                      variant="caption"
                      fontWeight={700}
                      color={group === 'Overdue' ? 'error.main' : 'text.secondary'}
                      sx={{ px: 1.5, pt: 1.5, pb: 0.5, display: 'block', textTransform: 'uppercase' }}
                    >
                      {group} ({rows.length})
                    </Typography>
                    {rows.map((t) => renderNode(t, 0))}
                  </Box>
                ))
              : openRoots.map((t) => renderNode(t, 0))}
            {canReorder && !selectedTaskId && (
              <Typography variant="caption" color="text.disabled" sx={{ px: 1.5, pt: 1, display: 'block' }}>
                Drag a task to change its order
              </Typography>
            )}

            {completedTasks.length > 0 && (
              <>
                <Typography variant="caption" color="text.secondary" sx={{ px: 1.5, pt: 2, display: 'block' }}>
                  Completed ({completedTasks.length})
                </Typography>
                {doneRoots.map((t) => renderNode(t, 0))}
              </>
            )}
          </>
        )}
      </Box>

      {selectMode && (
        <Paper elevation={3} sx={{ mx: 2, mb: 1, px: 1.5, py: 1, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
          <Typography variant="body2" fontWeight={600} sx={{ mr: 1 }}>{picked.size} selected</Typography>
          <Button size="small" onClick={() => setPicked(new Set(tasks.map((t) => t.id)))}>Select all</Button>
          <Box sx={{ flex: 1 }} />
          <Button size="small" disabled={bulkBusy || picked.size === 0} onClick={bulkComplete}>Complete</Button>
          <Button size="small" disabled={bulkBusy || picked.size === 0} onClick={bulkImportant}>Star / unstar</Button>
          <Button size="small" disabled={bulkBusy || picked.size === 0} onClick={bulkMyDay}>Add to My Day</Button>
          <Button size="small" color="error" disabled={bulkBusy || picked.size === 0} onClick={() => setConfirmBulkDelete(true)}>Delete</Button>
          <Button size="small" onClick={leaveSelect}>Cancel</Button>
        </Paper>
      )}

      <WorkbookCompletionDialog
        open={!!bulkAsk}
        title=""
        count={bulkAsk?.length}
        known={{ nature: sameKnown((t) => t.wlEffective.nature), account: sameKnown((t) => t.wlEffective.account), project: sameKnown((t) => t.wlEffective.project), tools: sameKnown((t) => t.wlEffective.tools) }}
        onCancel={() => setBulkAsk(null)}
        onSkip={() => bulkAsk && void bulkCompleteWith(bulkAsk)}
        onSubmit={(d) => bulkAsk && void bulkCompleteWith(bulkAsk, d)}
      />

      <ConfirmDialog
        open={confirmBulkDelete}
        title="Delete selected"
        message={`Delete ${picked.size} selected item${picked.size === 1 ? '' : 's'}, with everything under them? This cannot be undone.`}
        onConfirm={bulkDelete}
        onCancel={() => setConfirmBulkDelete(false)}
      />

      <Menu anchorEl={sortAnchor} open={!!sortAnchor} onClose={() => setSortAnchor(null)}>
        {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
          <MenuItem key={k} selected={k === sortKey} onClick={() => { setSortChoice(k); setSortAnchor(null); }}>
            <ListItemText>{SORT_LABELS[k]}</ListItemText>
            {k === sortKey && <CheckIcon fontSize="small" sx={{ ml: 2 }} />}
          </MenuItem>
        ))}
      </Menu>

      <Menu anchorEl={listMenuAnchor} open={!!listMenuAnchor} onClose={() => setListMenuAnchor(null)}>
        <MenuItem onClick={() => { setRenameValue(currentList?.name ?? ''); setListMenuAnchor(null); }}>
          <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Rename list</ListItemText>
        </MenuItem>
        <Divider />
        <MenuItem onClick={() => { setConfirmDelete(true); setListMenuAnchor(null); }} sx={{ color: 'error.main' }}>
          <ListItemIcon><DeleteIcon fontSize="small" color="error" /></ListItemIcon>
          <ListItemText>Delete list</ListItemText>
        </MenuItem>
      </Menu>

      <Dialog open={showShortcuts} onClose={() => setShowShortcuts(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Keyboard shortcuts</DialogTitle>
        <DialogContent>
          {SHORTCUTS.map((sc) => (
            <Box key={sc.keys} sx={{ display: 'flex', gap: 2, py: 0.5, alignItems: 'baseline' }}>
              <Chip size="small" label={sc.keys} sx={{ minWidth: 44, fontFamily: 'monospace' }} />
              <Typography variant="body2">{sc.does}</Typography>
            </Box>
          ))}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
            Shortcuts do nothing while you are typing in a box or while a dialog is open.
          </Typography>
        </DialogContent>
        <DialogActions><Button onClick={() => setShowShortcuts(false)}>Close</Button></DialogActions>
      </Dialog>

      <Dialog open={renameValue !== null} onClose={() => setRenameValue(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Rename list</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus fullWidth size="small" margin="dense" label="List name"
            value={renameValue ?? ''}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') saveRename(); }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRenameValue(null)}>Cancel</Button>
          <Button variant="contained" disabled={!(renameValue ?? '').trim()} onClick={saveRename}>Save</Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete list"
        message={`Delete "${currentList?.name}" and its ${currentList?.taskCount ?? 0} task${currentList?.taskCount === 1 ? '' : 's'} (with their sub-tasks and steps)? This cannot be undone.`}
        onConfirm={removeList}
        onCancel={() => setConfirmDelete(false)}
      />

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
