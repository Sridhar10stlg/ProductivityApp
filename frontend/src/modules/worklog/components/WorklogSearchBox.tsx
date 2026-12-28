import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Chip, ClickAwayListener, IconButton, InputAdornment, List, ListItemButton, ListItemText, Paper, Popper, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import dayjs from 'dayjs';
import { useSearchWorklogsQuery } from '../store/worklogApi';

interface Props {
  /** Filter mode (the Workbook grid): the parent owns the text and filters its own rows. Without it the box shows matches from the whole log. */
  value?: string;
  onChange?: (text: string) => void;
  width?: number;
}

const MIN_CHARS = 2;

// The search of the whole log: task, project, tools, account, remarks and the other columns. Every word has to match somewhere
// in the row. On the Workbook page it filters the grid; on the other pages it lists the best matches and opens the Workbook.
export function WorklogSearchBox({ value, onChange, width = 340 }: Props) {
  const filterMode = onChange !== undefined;
  const navigate = useNavigate();
  const [own, setOwn] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const text = filterMode ? value ?? '' : own;

  useEffect(() => {
    const t = setTimeout(() => setDebounced(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);

  const active = !filterMode && debounced.length >= MIN_CHARS;
  const { data, isFetching } = useSearchWorklogsQuery({ q: debounced, limit: 8 }, { skip: !active });

  const set = (v: string) => (filterMode ? onChange?.(v) : setOwn(v));
  const openWorkbook = (q: string, entry?: number) => {
    setOpen(false);
    navigate(`/worklog?q=${encodeURIComponent(q)}${entry ? `&entry=${entry}` : ''}`);
  };

  return (
    <ClickAwayListener onClickAway={() => setOpen(false)}>
      <Box ref={anchor} sx={{ width, maxWidth: '100%' }}>
        <TextField
          size="small"
          fullWidth
          placeholder="Search task, project, tool, account, remarks"
          value={text}
          onChange={(e) => {
            set(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !filterMode && text.trim()) openWorkbook(text.trim());
            if (e.key === 'Escape') setOpen(false);
          }}
          inputProps={{ 'aria-label': 'Search the workbook', 'data-testid': 'worklog-search' }}
          InputProps={{
            startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
            endAdornment: text ? (
              <InputAdornment position="end">
                <IconButton size="small" aria-label="Clear search" onClick={() => set('')}><ClearIcon fontSize="small" /></IconButton>
              </InputAdornment>
            ) : undefined,
          }}
        />
        {active && open && (
          <Popper open anchorEl={anchor.current} placement="bottom-start" style={{ zIndex: 1300, width: Math.max(width, 420) }}>
            <Paper elevation={6} sx={{ mt: 0.5, maxHeight: 420, overflow: 'auto' }} data-testid="search-results">
              {isFetching && !data ? (
                <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>Searching…</Typography>
              ) : !data || data.total === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>Nothing found for "{debounced}".</Typography>
              ) : (
                <List dense disablePadding>
                  {data.results.map((e) => (
                    <ListItemButton key={e.id} onClick={() => openWorkbook(debounced, e.id)} data-testid="search-hit">
                      <ListItemText
                        primary={e.importantTasksFeatures || e.projectWork || e.remarks || '(no text)'}
                        primaryTypographyProps={{ noWrap: true, fontSize: '0.85rem' }}
                        secondary={`${e.date ? dayjs(e.date).format('D MMM YYYY') : 'No date'}${e.projectWork ? ` · ${e.projectWork}` : ''}`}
                      />
                      {e.account && <Chip size="small" label={e.account} sx={{ ml: 1 }} />}
                    </ListItemButton>
                  ))}
                  <ListItemButton onClick={() => openWorkbook(debounced)} sx={{ borderTop: '1px solid', borderColor: 'divider', color: '#7b1fa2' }} data-testid="search-all">
                    <ListItemText primary={`Show all ${data.total} ${data.total === 1 ? 'match' : 'matches'} in the Workbook`} primaryTypographyProps={{ fontSize: '0.85rem', fontWeight: 600 }} />
                  </ListItemButton>
                </List>
              )}
            </Paper>
          </Popper>
        )}
      </Box>
    </ClickAwayListener>
  );
}
