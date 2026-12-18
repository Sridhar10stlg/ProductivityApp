import { useSelector, useDispatch } from 'react-redux';
import { Box } from '@mui/material';
import { TodoSidebar } from '../components/TodoSidebar';
import { TaskListView } from '../components/TaskListView';
import { TaskDetail } from '../components/TaskDetail';
import { useGetTaskQuery } from '../store/todoApi';
import { selectTask } from '../store/todoUiSlice';
import type { RootState } from '../../../store';

export function TodoPage() {
  const dispatch = useDispatch();
  const { selectedTaskId } = useSelector((state: RootState) => state.todoUi);

  // The panel loads the selected item itself: a sub-task or step is not always a row of the current view
  const { data: selectedTask } = useGetTaskQuery(selectedTaskId ?? 0, { skip: !selectedTaskId });

  return (
    <Box
      sx={{
        display: 'flex',
        height: 'calc(100vh - 64px)',
        bgcolor: 'background.default',
      }}
    >
      <TodoSidebar />
      <TaskListView />
      {selectedTaskId && selectedTask && selectedTask.id === selectedTaskId && (
        // key: each item gets a fresh panel, so its title and note fields never show the previous item's text
        <TaskDetail key={selectedTask.id} task={selectedTask} onClose={() => dispatch(selectTask(null))} onNavigate={(id) => dispatch(selectTask(id))} />
      )}
    </Box>
  );
}
