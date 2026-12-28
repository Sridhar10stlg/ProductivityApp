import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Link,
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Select,
  MenuItem,
  IconButton,
  Typography,
  Paper,
  Chip,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Button,
  Stack,
  CircularProgress,
  Alert,
  Popover,
} from '@mui/material';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import FileUploadIcon from '@mui/icons-material/FileUpload';
import PaletteIcon from '@mui/icons-material/Palette';
import ClearIcon from '@mui/icons-material/Clear';
import BarChartIcon from '@mui/icons-material/BarChart';
import { WorklogPageHeader } from '../components/WorklogPageHeader';
import { ComboField, ToolsField, statusColor, useWorkbookLists } from '../components/WorkbookFields';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import dayjs from 'dayjs';
import {
  useGetWorklogsQuery,
  useCreateWorklogMutation,
  useUpdateWorklogMutation,
  useDeleteWorklogMutation,
} from '../store/worklogApi';
import type { WorklogEntry, Priority, RowColor, UpdateWorklogData } from '../types/worklog.types';
import { Link as RouterLink } from 'react-router-dom';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { WorklogImportExportDialog } from '../components/WorklogImportExportDialog';

// ─── Constants ───────────────────────────────────────

const PRIORITY_COLORS: Record<Priority, 'default' | 'info' | 'warning' | 'error'> = {
  NONE: 'default',
  LOW: 'info',
  MEDIUM: 'warning',
  HIGH: 'error',
};

// The stored value 'gold' is the Yellow dot (In progress); it is kept so saved rows and exports stay valid.
// Achievements are the gold rows, a deeper shade than the pale yellow of In progress.
const ROW_BG: Record<RowColor, string> = {
  gold: '#fffde7',
  red: '#fce4ec',
};

const ROW_BG_HOVER: Record<RowColor, string> = {
  gold: '#fff9c4',
  red: '#f8bbd0',
};

// An achievement is a gold row
const ACHIEVEMENT_BG = '#ffe49a';
const ACHIEVEMENT_BG_HOVER = '#ffd966';
const ACHIEVEMENT_ACCENT = '#b8860b';

const COLOR_OPTIONS: { value: RowColor | null; label: string; bg: string; border: string }[] = [
  { value: null, label: 'None', bg: '#f5f5f5', border: '#bdbdbd' },
  { value: 'red', label: 'Red - Blocker', bg: '#ef5350', border: '#b71c1c' },
  { value: 'gold', label: 'Yellow - In progress', bg: '#fdd835', border: '#f9a825' },
];

type ColumnKey = keyof WorklogEntry | 'rowColor' | 'actions' | 'trophy';

const COLUMNS: { key: ColumnKey; label: string; width: number }[] = [
  { key: 'trophy', label: '', width: 44 },
  { key: 'rowColor', label: '', width: 40 },
  { key: 'date', label: 'Date', width: 130 },
  { key: 'natureOfWork', label: 'Nature of Work', width: 150 },
  { key: 'account', label: 'Account', width: 130 },
  { key: 'projectWork', label: 'Project / Work', width: 170 },
  { key: 'importantTasksFeatures', label: 'Important Tasks / Features', width: 240 },
  { key: 'toolsTechSkills', label: 'Tools / Technology / Skills', width: 200 },
  { key: 'remarks', label: 'Remarks', width: 200 },
  { key: 'attachments', label: 'Attachments', width: 160 },
  { key: 'status', label: 'Status', width: 130 },
  { key: 'month', label: 'Month', width: 84 },
  { key: 'week', label: 'Week', width: 64 },
  { key: 'priority', label: 'Priority', width: 110 },
  { key: 'actions', label: '', width: 84 },
];

// ─── Color Cell ──────────────────────────────────────

interface ColorCellProps {
  rowId: number;
  current: RowColor | null;
  onSave: (id: number, data: UpdateWorklogData) => void;
}

function ColorCell({ rowId, current, onSave }: ColorCellProps) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  const activeBg = current ? ROW_BG[current] : 'transparent';
  const activeBorder = current
    ? COLOR_OPTIONS.find((c) => c.value === current)?.border ?? '#bdbdbd'
    : '#bdbdbd';

  return (
    <>
      <Tooltip title="Set row color">
        <IconButton
          size="small"
          onClick={(e) => setAnchorEl(e.currentTarget)}
          sx={{
            width: 22,
            height: 22,
            border: `2px solid ${activeBorder}`,
            bgcolor: activeBg,
            '&:hover': { bgcolor: activeBg, opacity: 0.8 },
            p: 0,
          }}
        >
          {!current && <PaletteIcon sx={{ fontSize: 13, color: 'text.disabled' }} />}
        </IconButton>
      </Tooltip>

      <Popover
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        PaperProps={{ sx: { p: 1, display: 'flex', gap: 0.75 } }}
      >
        {COLOR_OPTIONS.map((opt) => (
          <Tooltip key={String(opt.value)} title={opt.label}>
            <Box
              onClick={() => {
                onSave(rowId, { rowColor: opt.value });
                setAnchorEl(null);
              }}
              sx={{
                width: 24,
                height: 24,
                borderRadius: '50%',
                bgcolor: opt.bg,
                border: `2px solid ${opt.border}`,
                cursor: 'pointer',
                outline: current === opt.value ? `3px solid ${opt.border}` : 'none',
                outlineOffset: 2,
                transition: 'transform 0.1s',
                '&:hover': { transform: 'scale(1.2)' },
              }}
            />
          </Tooltip>
        ))}
      </Popover>
    </>
  );
}

// ─── Editable Cell ───────────────────────────────────

// The tools cell while editing: chips with free typing, saved when the cell loses focus
function ToolsFieldInGrid({ value, suggestions, onDone }: { value: string | null; suggestions: string[]; onDone: (value: string | null, changed: boolean) => void }) {
  const [draft, setDraft] = useState<string | null>(value);
  return (
    <Box onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onDone(draft, draft !== value); }}>
      <ToolsField value={draft} suggestions={suggestions} onChange={setDraft} variant="standard" autoFocus />
    </Box>
  );
}

type Lists = ReturnType<typeof useWorkbookLists>;

interface EditableCellProps {
  row: WorklogEntry;
  field: keyof WorklogEntry;
  isEditing: boolean;
  lists: Lists;
  onStartEdit: (rowId: number, field: string) => void;
  onSave: (id: number, data: UpdateWorklogData) => void;
}

const emptyText = (
  <Typography component="span" sx={{ fontSize: '0.8rem', color: 'text.disabled', fontStyle: 'italic' }}>
    Click to edit
  </Typography>
);

function EditableCell({ row, field, isEditing, lists, onStartEdit, onSave }: EditableCellProps) {
  const rawValue = row[field];
  const value = rawValue !== null && rawValue !== undefined ? String(rawValue) : '';
  const inputRef = useRef<HTMLInputElement>(null);

  const handleBlur = useCallback(
    (e: React.FocusEvent<HTMLInputElement>) => {
      const newVal = e.target.value.trim() || null;
      const oldVal = rawValue ?? null;
      if (newVal !== oldVal) {
        onSave(row.id, { [field]: newVal } as UpdateWorklogData);
      }
    },
    [row.id, field, rawValue, onSave]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      if (e.key === 'Escape') onStartEdit(-1, '');
    },
    [onStartEdit]
  );

  // Month and week are worked out from the date
  if (field === 'month') {
    return <Typography variant="body2" sx={{ fontSize: '0.8rem', color: 'text.secondary', whiteSpace: 'nowrap' }}>{row.month ? dayjs(`${row.month}-01`).format('MMM YYYY') : ''}</Typography>;
  }
  if (field === 'week') {
    return <Typography variant="body2" sx={{ fontSize: '0.8rem', color: 'text.secondary' }}>{row.week ?? ''}</Typography>;
  }

  if (field === 'date') {
    if (isEditing) {
      return (
        <TextField
          type="date"
          defaultValue={row.date ?? ''}
          size="small"
          variant="standard"
          autoFocus
          inputRef={inputRef}
          onBlur={(e) => {
            const newVal = e.target.value || null; // clearing the box leaves the row without a day
            if (newVal !== row.date) onSave(row.id, { date: newVal });
            else onStartEdit(-1, '');
          }}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
          sx={{ width: '100%', '& input': { fontSize: '0.8rem' } }}
        />
      );
    }
    return (
      <Typography
        variant="body2"
        sx={{ cursor: 'pointer', fontSize: '0.8rem', whiteSpace: 'nowrap', color: row.date ? 'text.primary' : 'text.disabled', fontStyle: row.date ? 'normal' : 'italic' }}
        onClick={() => onStartEdit(row.id, field)}
      >
        {row.date ? dayjs(row.date).format('DD MMM YYYY') : 'No date'}
      </Typography>
    );
  }

  // Dropdown columns: pick from the list, or type something new (it joins the list)
  if (field === 'natureOfWork' || field === 'account' || field === 'projectWork' || field === 'status') {
    const options =
      field === 'natureOfWork' ? lists.natures : field === 'account' ? lists.accounts : field === 'status' ? lists.statuses : lists.projectsFor(row.account);
    if (isEditing) {
      return (
        <ComboField
          value={row[field]}
          options={options}
          variant="standard"
          autoFocus
          openOnFocus
          testId={`cell-${field}`}
          onChange={(v) => onSave(row.id, { [field]: v } as UpdateWorklogData)}
          onClose={() => onStartEdit(-1, '')}
        />
      );
    }
    return (
      <Box sx={{ cursor: 'pointer', minHeight: 24, display: 'flex', alignItems: 'center' }} onClick={() => onStartEdit(row.id, field)}>
        {field === 'status' && row.status ? (
          <Chip label={row.status} size="small" color={statusColor(row.status)} variant="outlined" sx={{ fontSize: '0.7rem', height: 22 }} />
        ) : value ? (
          <Typography variant="body2" sx={{ fontSize: '0.8rem', wordBreak: 'break-word' }}>{value}</Typography>
        ) : (
          emptyText
        )}
      </Box>
    );
  }

  if (field === 'toolsTechSkills') {
    if (isEditing) {
      return (
        <ToolsFieldInGrid value={row.toolsTechSkills} suggestions={lists.tools} onDone={(v, changed) => (changed ? onSave(row.id, { toolsTechSkills: v }) : onStartEdit(-1, ''))} />
      );
    }
    return (
      <Box sx={{ cursor: 'pointer', minHeight: 24, display: 'flex', flexWrap: 'wrap', gap: 0.4, alignItems: 'center' }} onClick={() => onStartEdit(row.id, field)}>
        {value ? value.split(/[,;\n]/).map((t) => t.trim()).filter(Boolean).map((t, i) => <Chip key={`${t}-${i}`} label={t} size="small" sx={{ height: 20, fontSize: '0.7rem' }} />) : emptyText}
      </Box>
    );
  }

  if (field === 'priority') {
    if (isEditing) {
      return (
        <Select
          value={value as Priority}
          size="small"
          variant="standard"
          autoFocus
          open
          onClose={() => onStartEdit(-1, '')}
          onChange={(e) => {
            onSave(row.id, { priority: e.target.value as Priority });
            onStartEdit(-1, '');
          }}
          sx={{ fontSize: '0.8rem', minWidth: 90 }}
        >
          {(['NONE', 'LOW', 'MEDIUM', 'HIGH'] as Priority[]).map((p) => (
            <MenuItem key={p} value={p}>
              <PriorityChip value={p} />
            </MenuItem>
          ))}
        </Select>
      );
    }
    return (
      <Box sx={{ cursor: 'pointer' }} onClick={() => onStartEdit(row.id, field)}>
        <PriorityChip value={value as Priority} />
      </Box>
    );
  }

  if (isEditing) {
    return (
      <TextField
        defaultValue={value}
        size="small"
        variant="standard"
        autoFocus
        multiline={field === 'remarks' || field === 'attachments'}
        maxRows={3}
        inputRef={inputRef}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        sx={{ width: '100%', '& input, & textarea': { fontSize: '0.8rem' } }}
      />
    );
  }

  return <ReadMoreText value={value} onEdit={() => onStartEdit(row.id, field)} />;
}

const CLAMP_WORDS = 10; // text longer than this is cut with "...read more"

// Cuts text after the first n words, keeping the line breaks of those words. Returns null when it is short enough.
function firstWords(text: string, n: number): string | null {
  const re = /\S+/g;
  let count = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (++count > n) return text.slice(0, m.index).trimEnd();
  }
  return null;
}

// Long text shows its first words and a "...read more" link, like a chat message; click the text to edit it
function ReadMoreText({ value, onEdit }: { value: string; onEdit: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const short = useMemo(() => firstWords(value, CLAMP_WORDS), [value]);
  const shown = short !== null && !expanded ? `${short} ` : value;

  return (
    <Box>
      <Typography
        variant="body2"
        onClick={onEdit}
        sx={{
          cursor: 'pointer',
          fontSize: '0.8rem',
          color: value ? 'text.primary' : 'text.disabled',
          fontStyle: value ? 'normal' : 'italic',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          minHeight: 20,
          '&:hover': { bgcolor: 'rgba(0,0,0,0.04)', borderRadius: 0.5 },
          px: 0.5,
          py: 0.25,
          borderRadius: 0.5,
        }}
      >
        {value ? shown : 'Click to edit'}
        {short !== null && !expanded && (
          <Link
            component="button"
            type="button"
            underline="hover"
            data-testid="read-more"
            onClick={(e: React.MouseEvent) => { e.stopPropagation(); setExpanded(true); }}
            sx={{ fontSize: '0.75rem', fontWeight: 600, color: '#7b1fa2', verticalAlign: 'baseline' }}
          >
            ...read more
          </Link>
        )}
      </Typography>
      {short !== null && expanded && (
        <Link
          component="button"
          type="button"
          underline="hover"
          data-testid="show-less"
          onClick={(e: React.MouseEvent) => { e.stopPropagation(); setExpanded(false); }}
          sx={{ fontSize: '0.75rem', fontWeight: 600, color: '#7b1fa2', px: 0.5 }}
        >
          Show less
        </Link>
      )}
    </Box>
  );
}

function PriorityChip({ value }: { value: Priority }) {
  return (
    <Chip
      label={value}
      size="small"
      color={PRIORITY_COLORS[value]}
      variant={value === 'NONE' ? 'outlined' : 'filled'}
      sx={{ fontSize: '0.7rem', height: 22 }}
    />
  );
}

// ─── Main Page ───────────────────────────────────────

interface CellEditState {
  rowId: number;
  field: string;
}

const NO_ACCOUNT = '(no account)';
const NO_PROJECT = '(no project)';

// Entries per value of a field, most common first
function countBy(rows: WorklogEntry[], pick: (r: WorklogEntry) => string) {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(pick(r), (counts.get(pick(r)) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

type Period = 'day' | 'week' | 'month';

// Entries per day, week (Monday start) or month, newest first. There is no hours field, so these are counts of entries.
export function rollUp(rows: WorklogEntry[], period: Period): { key: string; label: string; count: number }[] {
  const keyOf = (d: string) => {
    const day = dayjs(d);
    if (period === 'month') return day.startOf('month').format('YYYY-MM-DD');
    if (period === 'week') return day.subtract((day.day() + 6) % 7, 'day').format('YYYY-MM-DD'); // back to Monday
    return day.format('YYYY-MM-DD');
  };
  const labelOf = (key: string) =>
    period === 'month' ? dayjs(key).format('MMM YYYY') : period === 'week' ? `Week of ${dayjs(key).format('D MMM')}` : dayjs(key).format('ddd D MMM');
  const counts = new Map<string, number>();
  for (const r of rows) {
    if (!r.date) continue; // rows without a day belong to no period
    counts.set(keyOf(r.date), (counts.get(keyOf(r.date)) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([key, count]) => ({ key, label: labelOf(key), count }));
}

interface WorklogRowProps {
  row: WorklogEntry;
  editingField: string | null; // the column being edited in this row, if any
  flash: boolean;
  lists: Lists;
  onStartEdit: (rowId: number, field: string) => void;
  onSave: (id: number, data: UpdateWorklogData) => void;
  onDelete: (row: WorklogEntry) => void;
}

// One grid row. Memoised: with hundreds of rows, an edit in one must not redraw the others.
const WorklogRow = React.memo(function WorklogRow({ row, editingField, flash, lists, onStartEdit, onSave, onDelete }: WorklogRowProps) {
      const color = row.rowColor as RowColor | null;
      const baseBg = row.achievement ? ACHIEVEMENT_BG : color ? ROW_BG[color] : 'background.paper';
      const hoverBg = row.achievement ? ACHIEVEMENT_BG_HOVER : color ? ROW_BG_HOVER[color] : '#f3e5f5';

      return (
        <TableRow
          key={row.id}
          id={`wl-row-${row.id}`}
          data-achievement={row.achievement ? 'true' : undefined}
          sx={{
            bgcolor: flash ? '#fff59d' : baseBg,
            '&:hover': { bgcolor: hoverBg },
            transition: 'background-color 0.6s',
          }}
        >
          {COLUMNS.map((col) => (
            <TableCell
              key={col.key}
              sx={{
                borderRight: '1px solid',
                borderColor: 'divider',
                py: 0.75,
                px: col.key === 'rowColor' || col.key === 'trophy' ? 0.5 : 1,
                verticalAlign: 'middle',
                width: col.width,
                minWidth: col.width,
                maxWidth: col.width,
              }}
            >
              {col.key === 'actions' ? (
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                {row.missing.length > 0 && (
                  <Tooltip title={`Still to fill in: ${row.missing.join(', ')}`}>
                    <WarningAmberIcon fontSize="small" sx={{ color: 'warning.main', mr: 0.25 }} data-testid="missing-flag" />
                  </Tooltip>
                )}
                {row.sourceTicketKey && (
                  <Tooltip title={`Open the task ${row.sourceTicketKey} this came from`}>
                    <IconButton
                      size="small"
                      component={RouterLink}
                      to={`/todos?task=${row.sourceTicketKey}`}
                      sx={{ color: 'text.disabled', '&:hover': { color: 'primary.main' } }}
                    >
                      <OpenInNewIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
                <Tooltip title="Delete row">
                  <IconButton
                    size="small"
                    onClick={() => onDelete(row)}
                    sx={{ color: 'text.disabled', '&:hover': { color: 'error.main' } }}
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                </Box>
              ) : col.key === 'trophy' ? (
                <Tooltip title={row.achievement ? 'Achievement (click to unmark)' : 'Mark as an achievement'}>
                  <IconButton
                    size="small"
                    aria-label={row.achievement ? 'Unmark achievement' : 'Mark as achievement'}
                    data-testid="achievement-toggle"
                    onClick={() => onSave(row.id, { achievement: !row.achievement })}
                    sx={{ color: row.achievement ? ACHIEVEMENT_ACCENT : 'text.disabled' }}
                  >
                    {row.achievement ? <EmojiEventsIcon fontSize="small" /> : <EmojiEventsOutlinedIcon fontSize="small" />}
                  </IconButton>
                </Tooltip>
              ) : col.key === 'rowColor' ? (
                <ColorCell rowId={row.id} current={color} onSave={onSave} />
              ) : (
                <EditableCell
                  row={row}
                  field={col.key as keyof WorklogEntry}
                  isEditing={editingField === col.key}
                  lists={lists}
                  onStartEdit={onStartEdit}
                  onSave={onSave}
                />
              )}
            </TableCell>
          ))}
        </TableRow>
      );
});

const PAGE_SIZE = 100;

const SEARCH_KEYS = ['date', 'natureOfWork', 'account', 'projectWork', 'importantTasksFeatures', 'toolsTechSkills', 'remarks', 'attachments', 'status'] as const;

// Every word has to appear somewhere in the row (same rule as the search of the whole log)
function matchesSearch(e: WorklogEntry, words: string[]) {
  if (words.length === 0) return true;
  const text = SEARCH_KEYS.map((k) => e[k] ?? '').join('\u0001').toLowerCase();
  return words.every((w) => text.includes(w));
}

export function WorklogPage() {
  const [params] = useSearchParams();
  const focusId = Number(params.get('entry')) || null;
  const urlQuery = params.get('q') ?? '';

  // The date range is filtered by the server; everything else is filtered here
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState(urlQuery);
  const [priorityFilter, setPriorityFilter] = useState<Priority | ''>('');
  const [accountFilter, setAccountFilter] = useState('');
  const [natureFilter, setNatureFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [onlyAchievements, setOnlyAchievements] = useState(false);
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [period, setPeriod] = useState<Period>('week');
  const [pendingDelete, setPendingDelete] = useState<WorklogEntry | null>(null);
  const [flashId, setFlashId] = useState<number | null>(null);
  const [visible, setVisible] = useState(PAGE_SIZE); // rows drawn so far; the grid draws a page at a time to stay fast

  // A search started on another page of this module arrives as ?q=
  useEffect(() => { setSearch(urlQuery); }, [urlQuery]);

  const { data: loaded = [], isLoading, isError } = useGetWorklogsQuery({ from: from || undefined, to: to || undefined });
  const lists = useWorkbookLists();
  const filtersActive = Boolean(from || to || search.trim() || priorityFilter || accountFilter || natureFilter || statusFilter || onlyAchievements || onlyIncomplete);

  // Accounts and natures offered in the filters: the lists plus anything only used on rows
  const accounts = useMemo(() => [...new Set([...lists.accounts, ...loaded.map((e) => e.account).filter((a): a is string => !!a)])].sort((a, b) => a.localeCompare(b)), [loaded, lists.accounts]);
  const natures = useMemo(() => [...new Set([...lists.natures, ...loaded.map((e) => e.natureOfWork).filter((a): a is string => !!a)])], [loaded, lists.natures]);
  const statuses = useMemo(() => [...new Set([...lists.statuses, ...loaded.map((e) => e.status).filter((a): a is string => !!a)])], [loaded, lists.statuses]);
  const incompleteCount = useMemo(() => loaded.filter((e) => e.missing.length > 0).length, [loaded]);

  const entries = useMemo(() => {
    const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return loaded.filter((e) => {
      if (priorityFilter && e.priority !== priorityFilter) return false;
      if (accountFilter && (accountFilter === NO_ACCOUNT ? e.account : e.account !== accountFilter)) return false;
      if (natureFilter && e.natureOfWork !== natureFilter) return false;
      if (statusFilter && e.status !== statusFilter) return false;
      if (onlyAchievements && !e.achievement) return false;
      if (onlyIncomplete && e.missing.length === 0) return false;
      return matchesSearch(e, words);
    });
  }, [loaded, search, priorityFilter, accountFilter, natureFilter, statusFilter, onlyAchievements, onlyIncomplete]);

  // a new filter starts again from the first page
  useEffect(() => { setVisible(PAGE_SIZE); }, [from, to, search, priorityFilter, accountFilter, natureFilter, statusFilter, onlyAchievements, onlyIncomplete]);
  // a search hit further down the list is drawn before it is scrolled to
  useEffect(() => {
    if (!focusId) return;
    const idx = entries.findIndex((e) => e.id === focusId);
    if (idx >= 0) setVisible((v) => Math.max(v, idx + 1));
  }, [focusId, entries]);

  const clearFilters = () => {
    setFrom('');
    setTo('');
    setSearch('');
    setPriorityFilter('');
    setAccountFilter('');
    setNatureFilter('');
    setStatusFilter('');
    setOnlyAchievements(false);
    setOnlyIncomplete(false);
  };
  const [createWorklog] = useCreateWorklogMutation();
  const [updateWorklog] = useUpdateWorklogMutation();
  const [deleteWorklog] = useDeleteWorklogMutation();

  const [editing, setEditing] = useState<CellEditState | null>(null);
  const [importExportOpen, setImportExportOpen] = useState(false);

  // Coming from a search hit: scroll to that row and flash it
  useEffect(() => {
    if (!focusId || loaded.length === 0) return;
    const el = document.getElementById(`wl-row-${focusId}`);
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    setFlashId(focusId);
    const t = setTimeout(() => setFlashId(null), 3000);
    return () => clearTimeout(t);
  }, [focusId, loaded.length, visible]);

  const handleStartEdit = useCallback((rowId: number, field: string) => {
    setEditing(rowId === -1 ? null : { rowId, field });
  }, []);

  const handleSave = useCallback(
    async (id: number, data: UpdateWorklogData) => {
      await updateWorklog({ id, data });
      setEditing(null);
    },
    [updateWorklog]
  );

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    await deleteWorklog(pendingDelete.id);
    setPendingDelete(null);
  };

  const handleAddRow = useCallback(async () => {
    // A new row is for today: clear the filters so it does not vanish from view
    clearFilters();
    await createWorklog({ date: dayjs().format('YYYY-MM-DD'), sourceType: 'MANUAL' });
  }, [createWorklog]);

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', pt: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (isError) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">Failed to load worklog entries.</Alert>
      </Box>
    );
  }

  const outlined = { borderColor: '#7b1fa2', color: '#7b1fa2', '&:hover': { borderColor: '#6a1b9a', bgcolor: '#f3e5f5' } };

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <WorklogPageHeader
        title="Task Worklog"
        subtitle={
          <>
            {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
            {filtersActive ? ` shown${loaded.length !== entries.length ? ` (of ${loaded.length} in the date range)` : ''}` : ''} — tasks add a row when completed
          </>
        }
        search={{ value: search, onChange: setSearch }}
        actions={
          <>
            <Button variant="outlined" startIcon={<FileUploadIcon />} onClick={() => setImportExportOpen(true)} size="small" sx={outlined}>
              Import / Export
            </Button>
            <Button variant="contained" startIcon={<AddIcon />} onClick={handleAddRow} size="small" sx={{ bgcolor: '#7b1fa2', '&:hover': { bgcolor: '#6a1b9a' } }}>
              Add Row
            </Button>
          </>
        }
      />

      {/* Filters */}
      <Stack direction="row" gap={1.5} flexWrap="wrap" alignItems="center" sx={{ px: 3, py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
        <TextField size="small" type="date" label="From" value={from} onChange={(e) => setFrom(e.target.value)} InputLabelProps={{ shrink: true }} />
        <TextField size="small" type="date" label="To" value={to} onChange={(e) => setTo(e.target.value)} InputLabelProps={{ shrink: true }} />
        <TextField select size="small" label="Account" value={accountFilter} onChange={(e) => setAccountFilter(e.target.value)} sx={{ minWidth: 140 }}>
          <MenuItem value="">All accounts</MenuItem>
          {accounts.map((a) => <MenuItem key={a} value={a}>{a}</MenuItem>)}
          <MenuItem value={NO_ACCOUNT}>{NO_ACCOUNT}</MenuItem>
        </TextField>
        <TextField select size="small" label="Nature" value={natureFilter} onChange={(e) => setNatureFilter(e.target.value)} sx={{ minWidth: 130 }}>
          <MenuItem value="">Any nature</MenuItem>
          {natures.map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} sx={{ minWidth: 130 }}>
          <MenuItem value="">Any status</MenuItem>
          {statuses.map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Priority" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value as Priority | '')} sx={{ minWidth: 120 }}>
          <MenuItem value="">Any priority</MenuItem>
          {(['HIGH', 'MEDIUM', 'LOW', 'NONE'] as Priority[]).map((p) => <MenuItem key={p} value={p}>{p.charAt(0) + p.slice(1).toLowerCase()}</MenuItem>)}
        </TextField>
        <Chip
          icon={<EmojiEventsIcon />}
          label="Achievements"
          clickable
          color={onlyAchievements ? 'success' : 'default'}
          variant={onlyAchievements ? 'filled' : 'outlined'}
          onClick={() => setOnlyAchievements((v) => !v)}
          data-testid="filter-achievements"
        />
        <Chip
          icon={<WarningAmberIcon />}
          label={`Incomplete (${incompleteCount})`}
          clickable
          color={onlyIncomplete ? 'warning' : 'default'}
          variant={onlyIncomplete ? 'filled' : 'outlined'}
          onClick={() => setOnlyIncomplete((v) => !v)}
          data-testid="filter-incomplete"
        />
        {filtersActive && (
          <Button size="small" startIcon={<ClearIcon />} onClick={clearFilters}>Clear filters</Button>
        )}
        <Box sx={{ flex: 1 }} />
        <Button size="small" startIcon={<BarChartIcon />} onClick={() => setShowSummary((v) => !v)} variant={showSummary ? 'contained' : 'outlined'}
          sx={{ ...outlined, color: showSummary ? undefined : '#7b1fa2', bgcolor: showSummary ? '#7b1fa2' : undefined, '&:hover': { bgcolor: showSummary ? '#6a1b9a' : '#f3e5f5' } }}>
          Summary
        </Button>
      </Stack>

      {/* Summary of what is shown: how many entries per account, project and priority */}
      {showSummary && (
        <Box sx={{ px: 3, py: 1.5, borderBottom: '1px solid', borderColor: 'divider', bgcolor: '#faf5fc' }}>
          {entries.length === 0 ? (
            <Typography variant="body2" color="text.secondary">Nothing to summarise.</Typography>
          ) : (
            <Stack gap={1}>
              {[
                ['By account', countBy(entries, (r) => r.account || NO_ACCOUNT), 8],
                ['By project', countBy(entries, (r) => r.projectWork || NO_PROJECT), 10],
                ['By status', countBy(entries, (r) => r.status || '(no status)'), 6],
                ['By priority', countBy(entries, (r) => r.priority), 4],
              ].map(([label, rows, max]) => (
                <Stack key={label as string} direction="row" gap={0.75} flexWrap="wrap" alignItems="center">
                  <Typography variant="caption" fontWeight={700} sx={{ width: 84, color: '#4a148c' }}>{label as string}</Typography>
                  {(rows as [string, number][]).slice(0, max as number).map(([name, n]) => (
                    <Chip key={name} size="small" variant="outlined" label={`${name}: ${n}`} />
                  ))}
                  {(rows as [string, number][]).length > (max as number) && (
                    <Typography variant="caption" color="text.secondary">+{(rows as [string, number][]).length - (max as number)} more</Typography>
                  )}
                </Stack>
              ))}
              <Stack direction="row" gap={0.75} flexWrap="wrap" alignItems="center">
                <Typography variant="caption" fontWeight={700} sx={{ width: 84, color: '#4a148c' }}>Over time</Typography>
                <ToggleButtonGroup size="small" exclusive value={period} onChange={(_, v: Period | null) => v && setPeriod(v)} aria-label="Group entries by">
                  <ToggleButton value="day" sx={{ py: 0, px: 1, fontSize: '0.7rem' }}>Day</ToggleButton>
                  <ToggleButton value="week" sx={{ py: 0, px: 1, fontSize: '0.7rem' }}>Week</ToggleButton>
                  <ToggleButton value="month" sx={{ py: 0, px: 1, fontSize: '0.7rem' }}>Month</ToggleButton>
                </ToggleButtonGroup>
                {rollUp(entries, period).slice(0, 12).map((r) => (
                  <Chip key={r.key} size="small" variant="outlined" label={`${r.label}: ${r.count}`} />
                ))}
                {rollUp(entries, period).length > 12 && (
                  <Typography variant="caption" color="text.secondary">+{rollUp(entries, period).length - 12} more</Typography>
                )}
              </Stack>
            </Stack>
          )}
        </Box>
      )}

      {/* Legend */}
      <Stack direction="row" gap={2} flexWrap="wrap" sx={{ px: 3, py: 0.75, borderBottom: '1px solid', borderColor: 'divider', bgcolor: '#fafafa' }}>
        <Stack direction="row" alignItems="center" gap={0.5}>
          <Box sx={{ width: 14, height: 11, borderRadius: 0.5, bgcolor: ACHIEVEMENT_BG, border: '1.5px solid #e0a800' }} />
          <Typography variant="caption" color="text.secondary">Gold row = achievement (click the trophy)</Typography>
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center' }}>Dot colour:</Typography>
        {COLOR_OPTIONS.filter((c) => c.value !== null).map((c) => (
          <Stack key={c.value} direction="row" alignItems="center" gap={0.5}>
            <Box sx={{ width: 11, height: 11, borderRadius: '50%', bgcolor: c.bg, border: `1.5px solid ${c.border}` }} />
            <Typography variant="caption" color="text.secondary">{c.label}</Typography>
          </Stack>
        ))}
      </Stack>

      {/* Grid */}
      <TableContainer
        component={Paper}
        elevation={0}
        sx={{ flexGrow: 1, overflow: 'auto', borderRadius: 0 }}
      >
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              {COLUMNS.map((col) => (
                <TableCell
                  key={col.key}
                  sx={{
                    width: col.width,
                    minWidth: col.width,
                    bgcolor: '#f3e5f5',
                    fontWeight: 700,
                    fontSize: '0.75rem',
                    color: '#4a148c',
                    borderRight: '1px solid',
                    borderColor: 'divider',
                    py: 1,
                    whiteSpace: 'nowrap',
                    position: 'sticky',
                    top: 0,
                    zIndex: 2,
                  }}
                >
                  {col.label}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>

          <TableBody>
            {entries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={COLUMNS.length} sx={{ textAlign: 'center', py: 6 }}>
                  <CalendarTodayIcon sx={{ fontSize: 40, color: 'text.disabled', mb: 1, display: 'block', mx: 'auto' }} />
                  <Typography color="text.secondary" variant="body2">
                    {filtersActive ? 'No entries match these filters.' : 'No worklog entries yet. Complete a task to auto-populate, import your workbook, or add a row manually.'}
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              entries.slice(0, visible).map((row) => (
                <WorklogRow
                  key={row.id}
                  row={row}
                  editingField={editing?.rowId === row.id ? editing.field : null}
                  flash={flashId === row.id}
                  lists={lists}
                  onStartEdit={handleStartEdit}
                  onSave={handleSave}
                  onDelete={setPendingDelete}
                />
              ))
            )}
            {entries.length > visible && (
              <TableRow>
                <TableCell colSpan={COLUMNS.length} sx={{ textAlign: 'center', py: 1.5 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ mr: 2 }}>Showing {visible} of {entries.length}</Typography>
                  <Button size="small" onClick={() => setVisible((v) => v + PAGE_SIZE)} data-testid="show-more" sx={{ color: '#7b1fa2' }}>Show {Math.min(PAGE_SIZE, entries.length - visible)} more</Button>
                  <Button size="small" onClick={() => setVisible(entries.length)} data-testid="show-all" sx={{ color: '#7b1fa2' }}>Show all</Button>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Footer */}
      <Box sx={{ px: 3, py: 1, borderTop: '1px solid', borderColor: 'divider', bgcolor: '#fafafa' }}>
        <Typography variant="caption" color="text.disabled">
          Click any cell to edit inline · Enter or click away to save · Dropdowns come from Lists (type a new value to add it) · Tasks add a row when completed
        </Typography>
      </Box>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete worklog entry"
        message={`Delete the entry for ${pendingDelete?.date ? dayjs(pendingDelete.date).format('D MMM YYYY') : 'no date'}${
          pendingDelete && (pendingDelete.projectWork || pendingDelete.natureOfWork) ? ` (${pendingDelete.projectWork || pendingDelete.natureOfWork})` : ''
        }? This cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      <WorklogImportExportDialog
        open={importExportOpen}
        onClose={() => setImportExportOpen(false)}
        filters={{
          from, to, q: search.trim(), priority: priorityFilter,
          account: accountFilter && accountFilter !== NO_ACCOUNT ? accountFilter : '',
          noAccount: accountFilter === NO_ACCOUNT,
          nature: natureFilter, status: statusFilter,
          achievement: onlyAchievements, incomplete: onlyIncomplete,
        }}
      />
    </Box>
  );
}
