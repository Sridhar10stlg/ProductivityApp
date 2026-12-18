import { useDispatch, useSelector } from 'react-redux';
import { Alert, Snackbar } from '@mui/material';
import { dismissNotice } from '../../store/apiErrorSlice';
import type { RootState } from '../../store';

// One place that tells you a request failed (a load or a save), whichever module made it
export function ApiErrorNotice() {
  const dispatch = useDispatch();
  const notice = useSelector((state: RootState) => state.apiError.notice);
  return (
    <Snackbar
      key={notice?.id}
      open={notice !== null}
      autoHideDuration={8000}
      onClose={(_e, reason) => { if (reason !== 'clickaway') dispatch(dismissNotice()); }}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert severity="error" variant="filled" onClose={() => dispatch(dismissNotice())} sx={{ maxWidth: 560 }}>
        {notice?.message}
      </Alert>
    </Snackbar>
  );
}
