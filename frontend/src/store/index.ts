import { configureStore } from '@reduxjs/toolkit';
import { transactionApi } from '../modules/expenses/store/expenseApi';
import { todoApi } from '../modules/todos/store/todoApi';
import { apiErrorReducer } from './apiErrorSlice';
import { todoUiReducer } from '../modules/todos/store/todoUiSlice';
import { worklogApi } from '../modules/worklog/store/worklogApi';
import { streaksApi } from '../modules/streaks/store/streaksApi';
import { ibsApi } from '../modules/ibs/store/ibsApi';

export const store = configureStore({
  reducer: {
    [transactionApi.reducerPath]: transactionApi.reducer,
    [todoApi.reducerPath]: todoApi.reducer,
    [worklogApi.reducerPath]: worklogApi.reducer,
    [streaksApi.reducerPath]: streaksApi.reducer,
    [ibsApi.reducerPath]: ibsApi.reducer,
    todoUi: todoUiReducer,
    apiError: apiErrorReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware()
      .concat(transactionApi.middleware)
      .concat(todoApi.middleware)
      .concat(worklogApi.middleware)
      .concat(streaksApi.middleware)
      .concat(ibsApi.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
