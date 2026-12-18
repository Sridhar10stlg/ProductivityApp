import { createSlice, isFulfilled, isRejectedWithValue, type PayloadAction } from '@reduxjs/toolkit';

// Every failed request, from any module's RTK Query slice, lands here, so a server problem shows up as a message instead of an
// empty page or a spinner that never stops.
interface ApiErrorState {
  // The last failed *load* (query); cleared when any load succeeds. LoadingSpinner shows it in place of the spinner.
  loadError: string | null;
  // The last failed request of any kind (load or save), shown once in a snackbar
  notice: { id: number; message: string } | null;
}

const initialState: ApiErrorState = { loadError: null, notice: null };

// Lookups where "not found" is an expected answer, not a failure worth announcing
const QUIET_ENDPOINTS = new Set(['getTaskByKey']);

function messageFrom(payload: unknown): string {
  const p = payload as { status?: number | string; data?: { error?: string; details?: { message: string }[] } } | undefined;
  if (p?.status === 'FETCH_ERROR') return 'Cannot reach the server. Is the app running?';
  if (p?.status === 'PARSING_ERROR') return 'The server sent a reply the app could not read';
  const detail = p?.data?.details?.[0]?.message;
  if (p?.data?.error) return detail ? `${p.data.error}: ${detail}` : p.data.error;
  if (typeof p?.status === 'number' && p.status >= 500) return 'The server did not answer properly. Is the app running?';
  return typeof p?.status === 'number' ? `The server returned an error (${p.status})` : 'Something went wrong';
}

const slice = createSlice({
  name: 'apiError',
  initialState,
  reducers: {
    dismissNotice(state) {
      state.notice = null;
    },
    clearLoadError(state, _action: PayloadAction<void>) {
      state.loadError = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addMatcher(isRejectedWithValue, (state, action) => {
        const arg = (action.meta as { arg?: { type?: string; endpointName?: string } }).arg;
        if (!arg || !arg.endpointName || QUIET_ENDPOINTS.has(arg.endpointName)) return; // not an RTK Query request
        const message = messageFrom(action.payload);
        if (arg.type === 'query') state.loadError = message;
        state.notice = { id: (state.notice?.id ?? 0) + 1, message: arg.type === 'query' ? `Could not load: ${message}` : `Could not save: ${message}` };
      })
      .addMatcher(isFulfilled, (state, action) => {
        const arg = (action.meta as { arg?: { type?: string; endpointName?: string } }).arg;
        if (arg?.type === 'query' && arg.endpointName) state.loadError = null;
      });
  },
});

export const { dismissNotice, clearLoadError } = slice.actions;
export const apiErrorReducer = slice.reducer;
