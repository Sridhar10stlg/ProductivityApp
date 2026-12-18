import { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import { Box, Drawer, useMediaQuery, useTheme } from '@mui/material';
import { TodoSidebar } from '../components/TodoSidebar';
import { TaskListView } from '../components/TaskListView';
import { TaskDetail } from '../components/TaskDetail';
import { useGetTaskQuery, useLazyGetTaskByKeyQuery } from '../store/todoApi';
import { selectTask, selectSmartView, selectList } from '../store/todoUiSlice';
import type { RootState } from '../../../store';

export function TodoPage() {
  const dispatch = useDispatch();
  const { selectedTaskId } = useSelector((state: RootState) => state.todoUi);

  // Under 900px the sidebar is a slide-in drawer and the task panel covers the screen
  const isNarrow = useMediaQuery(useTheme().breakpoints.down('md'));
  const [sidebarOpen, setSidebarOpen] = useState(false);
  useEffect(() => { if (!isNarrow) setSidebarOpen(false); }, [isNarrow]);

  // The panel loads the selected item itself: a sub-task or step is not always a row of the current view
  const { data: selectedTask } = useGetTaskQuery(selectedTaskId ?? 0, { skip: !selectedTaskId });

  // Deep link: /todos?task=PER-15 opens that item (in its list) and then drops the parameter
  const [params, setParams] = useSearchParams();
  const [lookupByKey] = useLazyGetTaskByKeyQuery();
  const linkedKey = params.get('task');
  useEffect(() => {
    if (!linkedKey) return;
    lookupByKey(linkedKey).then((r) => {
      if (r.data) {
        if (r.data.listId) dispatch(selectList(r.data.listId)); else dispatch(selectSmartView('all'));
        dispatch(selectTask(r.data.id));
      }
      setParams({}, { replace: true });
    });
  }, [linkedKey, lookupByKey, dispatch, setParams]);

  return (
    <Box
      sx={{
        display: 'flex',
        height: 'calc(100vh - 64px)',
        bgcolor: 'background.default',
      }}
    >
      {isNarrow ? (
        <Drawer open={sidebarOpen} onClose={() => setSidebarOpen(false)} PaperProps={{ sx: { width: 260 } }}>
          <TodoSidebar fullWidth onNavigate={() => setSidebarOpen(false)} />
        </Drawer>
      ) : (
        <TodoSidebar />
      )}
      <TaskListView onOpenSidebar={isNarrow ? () => setSidebarOpen(true) : undefined} />
      {selectedTaskId && selectedTask && selectedTask.id === selectedTaskId && (
        // key: each item gets a fresh panel, so its title and note fields never show the previous item's text
        <TaskDetail key={selectedTask.id} task={selectedTask} onClose={() => dispatch(selectTask(null))} onNavigate={(id) => dispatch(selectTask(id))} />
      )}
    </Box>
  );
}
