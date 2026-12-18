import { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  Box,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Badge,
  Divider,
  TextField,
  Typography,
  InputAdornment,
  IconButton,
} from '@mui/material';
import LightModeIcon from '@mui/icons-material/LightMode';
import StarIcon from '@mui/icons-material/Star';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import ListAltIcon from '@mui/icons-material/ListAlt';
import FolderIcon from '@mui/icons-material/Folder';
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import { useGetListsQuery, useGetTaskStatsQuery, useCreateListMutation, useLazyGetTaskByKeyQuery } from '../store/todoApi';
import { selectSmartView, selectList, selectTask, setSearchQuery } from '../store/todoUiSlice';
import type { RootState } from '../../../store';
import type { SmartView, TaskStats } from '../types/todo.types';

const smartViews: { key: SmartView; label: string; icon: React.ReactNode; color: string }[] = [
  { key: 'myday', label: 'My Day', icon: <LightModeIcon />, color: '#ed6c02' },
  { key: 'important', label: 'Important', icon: <StarIcon />, color: '#d32f2f' },
  { key: 'planned', label: 'Planned', icon: <CalendarTodayIcon />, color: '#1976d2' },
  { key: 'all', label: 'All Tasks', icon: <ListAltIcon />, color: '#388e3c' },
];

interface TodoSidebarProps {
  // Inside the phone drawer: fill the drawer and close it once something is picked
  fullWidth?: boolean;
  onNavigate?: () => void;
}

export function TodoSidebar({ fullWidth = false, onNavigate }: TodoSidebarProps) {
  const dispatch = useDispatch();
  const { selectedView, selectedListId, searchQuery } = useSelector((state: RootState) => state.todoUi);
  const { data: lists = [] } = useGetListsQuery();
  const { data: stats } = useGetTaskStatsQuery();
  const [createList] = useCreateListMutation();
  const [showNewList, setShowNewList] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [text, setText] = useState('');
  const [lookupByKey] = useLazyGetTaskByKeyQuery();

  // Search as you type, after a short pause; picking a view or list clears the store query, so clear the box too
  useEffect(() => {
    const t = setTimeout(() => dispatch(setSearchQuery(text.trim())), 250);
    return () => clearTimeout(t);
  }, [text, dispatch]);
  useEffect(() => { if (!searchQuery) setText((cur) => (cur.trim() ? '' : cur)); }, [searchQuery]);

  // Enter on a full ticket id (PER-15) opens that item straight away
  const handleSearchEnter = async () => {
    const q = text.trim();
    if (!/^[A-Za-z]{2,5}-\d+$/.test(q)) return;
    const r = await lookupByKey(q);
    if (r.data) {
      dispatch(selectTask(r.data.id));
      onNavigate?.();
    }
  };

  const handleCreateList = async () => {
    const name = newListName.trim();
    if (!name) return;
    await createList({ name });
    setNewListName('');
    setShowNewList(false);
  };

  const STAT_KEYS: Record<SmartView, keyof Omit<TaskStats, 'lists'>> = {
    myday: 'myDay',
    important: 'important',
    planned: 'planned',
    all: 'all',
  };

  const getSmartCount = (key: SmartView) => {
    if (!stats) return 0;
    return stats[STAT_KEYS[key]] || 0;
  };

  return (
    <Box sx={{ width: fullWidth ? '100%' : 220, borderRight: '1px solid', borderColor: 'divider', height: '100%', overflow: 'auto' }}>
      <Box sx={{ p: 1.5, pb: 0 }}>
        <TextField
          fullWidth
          size="small"
          placeholder="Search or ticket id"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { handleSearchEnter(); if (text.trim()) onNavigate?.(); } if (e.key === 'Escape') setText(''); }}
          inputProps={{ 'aria-label': 'Search tasks' }}
          InputProps={{
            startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
            endAdornment: text ? (
              <InputAdornment position="end">
                <IconButton size="small" aria-label="Clear search" onClick={() => setText('')}><CloseIcon fontSize="small" /></IconButton>
              </InputAdornment>
            ) : undefined,
          }}
        />
      </Box>
      <Box sx={{ p: 2, pb: 1 }}>
        <Typography variant="subtitle2" color="text.secondary" fontWeight={600}>
          VIEWS
        </Typography>
      </Box>
      <List dense>
        {smartViews.map((sv) => (
          <ListItemButton
            key={sv.key}
            selected={!searchQuery && selectedView === sv.key}
            onClick={() => { dispatch(selectSmartView(sv.key)); onNavigate?.(); }}
            sx={{
              '&.Mui-selected': { bgcolor: `${sv.color}10`, borderRight: `3px solid ${sv.color}` },
            }}
          >
            <ListItemIcon sx={{ minWidth: 36, color: selectedView === sv.key ? sv.color : undefined }}>
              {sv.icon}
            </ListItemIcon>
            <ListItemText
              primary={sv.label}
              primaryTypographyProps={{
                fontWeight: selectedView === sv.key ? 700 : 400,
                fontSize: '0.875rem',
              }}
            />
            <Badge
              badgeContent={getSmartCount(sv.key)}
              color="default"
              sx={{ '& .MuiBadge-badge': { fontSize: '0.7rem', minWidth: 18, height: 18 } }}
            />
          </ListItemButton>
        ))}
      </List>

      <Divider sx={{ my: 1 }} />

      <Box sx={{ px: 2, pb: 0.5 }}>
        <Typography variant="subtitle2" color="text.secondary" fontWeight={600}>
          LISTS
        </Typography>
      </Box>
      <List dense>
        {lists.map((list) => (
          <ListItemButton
            key={list.id}
            selected={selectedListId === list.id}
            onClick={() => { dispatch(selectList(list.id)); onNavigate?.(); }}
            sx={{
              '&.Mui-selected': { bgcolor: '#388e3c10', borderRight: '3px solid #388e3c' },
            }}
          >
            <ListItemIcon sx={{ minWidth: 36 }}>
              <FolderIcon fontSize="small" sx={{ color: list.color || '#607d8b' }} />
            </ListItemIcon>
            <ListItemText
              primary={list.name}
              primaryTypographyProps={{ fontSize: '0.875rem', fontWeight: selectedListId === list.id ? 700 : 400 }}
            />
            <Badge
              badgeContent={stats?.lists[list.id] || 0}
              color="default"
              sx={{ '& .MuiBadge-badge': { fontSize: '0.7rem', minWidth: 18, height: 18 } }}
            />
          </ListItemButton>
        ))}

        {showNewList ? (
          <Box sx={{ px: 2, py: 0.5 }}>
            <TextField
              autoFocus
              size="small"
              placeholder="List name"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateList();
                if (e.key === 'Escape') { setShowNewList(false); setNewListName(''); }
              }}
              onBlur={() => { if (!newListName.trim()) setShowNewList(false); }}
              fullWidth
            />
          </Box>
        ) : (
          <ListItemButton onClick={() => setShowNewList(true)}>
            <ListItemIcon sx={{ minWidth: 36 }}>
              <AddIcon fontSize="small" color="primary" />
            </ListItemIcon>
            <ListItemText
              primary="New List"
              primaryTypographyProps={{ fontSize: '0.875rem', color: 'primary.main', fontWeight: 500 }}
            />
          </ListItemButton>
        )}
      </List>
    </Box>
  );
}
