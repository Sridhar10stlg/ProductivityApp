import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { SmartView } from '../types/todo.types';

interface TodoUiState {
  selectedView: SmartView | null;
  selectedListId: number | null;
  selectedTaskId: number | null;
  // Text in the search box; while it is not empty the list shows search results instead of the selected view
  searchQuery: string;
  // Shown after completing a repeating task: when the next one is due, with an Undo
  repeatNotice: { taskId: number; title: string; nextDue: string } | null;
}

const initialState: TodoUiState = {
  selectedView: 'myday',
  selectedListId: null,
  selectedTaskId: null,
  searchQuery: '',
  repeatNotice: null,
};

const todoUiSlice = createSlice({
  name: 'todoUi',
  initialState,
  reducers: {
    selectSmartView(state, action: PayloadAction<SmartView>) {
      state.selectedView = action.payload;
      state.selectedListId = null;
      state.selectedTaskId = null;
      state.searchQuery = '';
    },
    selectList(state, action: PayloadAction<number>) {
      state.selectedView = null;
      state.selectedListId = action.payload;
      state.selectedTaskId = null;
      state.searchQuery = '';
    },
    setSearchQuery(state, action: PayloadAction<string>) {
      state.searchQuery = action.payload;
    },
    selectTask(state, action: PayloadAction<number | null>) {
      state.selectedTaskId = action.payload;
    },
    setRepeatNotice(state, action: PayloadAction<TodoUiState['repeatNotice']>) {
      state.repeatNotice = action.payload;
    },
  },
});

export const { selectSmartView, selectList, selectTask, setSearchQuery, setRepeatNotice } = todoUiSlice.actions;
export const todoUiReducer = todoUiSlice.reducer;
