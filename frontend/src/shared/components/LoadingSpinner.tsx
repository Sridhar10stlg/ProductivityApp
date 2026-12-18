import { useSelector } from 'react-redux';
import { Box, Button, CircularProgress, Typography } from '@mui/material';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import type { RootState } from '../../store';

interface LoadingSpinnerProps {
  message?: string;
}

// Pages show this while their data is missing. If a load has failed, show why and offer a retry instead of spinning forever.
export function LoadingSpinner({ message = 'Loading...' }: LoadingSpinnerProps) {
  const loadError = useSelector((state: RootState) => state.apiError.loadError);
  if (loadError) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', py: 8, textAlign: 'center' }}>
        <ErrorOutlineIcon color="error" sx={{ fontSize: 48 }} />
        <Typography variant="body1" sx={{ mt: 1 }}>Could not load this page</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2, maxWidth: 420 }}>{loadError}</Typography>
        <Button variant="outlined" onClick={() => window.location.reload()}>Try again</Button>
      </Box>
    );
  }
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        py: 8,
      }}
    >
      <CircularProgress size={40} />
      <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
        {message}
      </Typography>
    </Box>
  );
}
