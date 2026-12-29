import { useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, CircularProgress, FormControlLabel, IconButton, InputBase, Paper, Stack, Switch, Tooltip, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { WorklogPageHeader } from '../components/WorklogPageHeader';
import { getAskOnComplete, setAskOnComplete } from '../askOnComplete';
import { useCreateOptionMutation, useDeleteOptionMutation, useGetOptionsQuery, useRenameOptionMutation } from '../store/worklogApi';
import type { OptionItem, OptionKind } from '../types/worklog.types';

const PURPLE = '#7b1fa2';

interface Pending {
  id: number;
  value: string;
  kind: OptionKind;
  used: number;
  projects?: number;
}

interface ListCardProps {
  title: string;
  kind: OptionKind;
  items: OptionItem[];
  parentId?: number;
  addLabel: string;
  onDelete: (p: Pending) => void;
  testId: string;
  dense?: boolean;
}

// One editable list: the items with how many rows use each, rename (pencil), remove, and a box to add the next one
function ListCard({ title, kind, items, parentId, addLabel, onDelete, testId, dense }: ListCardProps) {
  const [createOption] = useCreateOptionMutation();
  const [renameOption] = useRenameOptionMutation();
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: number; value: string } | null>(null);

  const add = async () => {
    const value = draft.trim();
    if (!value) return;
    try {
      await createOption({ kind, value, parentId }).unwrap();
      setDraft('');
    } catch {
      /* a duplicate or invalid name is reported by the error notice; keep the text so it can be fixed */
    }
  };
  const saveRename = async () => {
    if (!editing) return;
    const original = items.find((i) => i.id === editing.id);
    if (original && editing.value.trim() && editing.value.trim() !== original.value) {
      try {
        await renameOption({ id: editing.id, value: editing.value.trim() }).unwrap();
      } catch {
        return; // keep editing; the notice says why
      }
    }
    setEditing(null);
  };

  const body = (
    <Stack gap={0.25} data-testid={testId}>
      {items.length === 0 && <Typography variant="body2" color="text.disabled" sx={{ py: 0.5 }}>Nothing here yet.</Typography>}
      {items.map((it) => (
        <Stack key={it.id} direction="row" alignItems="center" gap={0.5} sx={{ minHeight: 34, '&:hover .opt-actions': { opacity: 1 } }}>
          {editing?.id === it.id ? (
            <>
              <InputBase
                autoFocus
                value={editing.value}
                onChange={(e) => setEditing({ id: it.id, value: e.target.value })}
                onKeyDown={(e) => { if (e.key === 'Enter') void saveRename(); if (e.key === 'Escape') setEditing(null); }}
                sx={{ flex: 1, fontSize: '0.9rem', borderBottom: `1px solid ${PURPLE}` }}
                inputProps={{ 'aria-label': `Rename ${it.value}`, 'data-testid': 'rename-input' }}
              />
              <IconButton size="small" aria-label="Save name" onClick={() => void saveRename()}><CheckIcon fontSize="small" /></IconButton>
              <IconButton size="small" aria-label="Cancel" onClick={() => setEditing(null)}><CloseIcon fontSize="small" /></IconButton>
            </>
          ) : (
            <>
              <Typography variant="body2" sx={{ flex: 1, wordBreak: 'break-word' }}>{it.value}</Typography>
              {it.used > 0 && <Chip size="small" variant="outlined" label={it.used} title={`${it.used} ${it.used === 1 ? 'entry uses' : 'entries use'} this`} sx={{ height: 20, fontSize: '0.7rem' }} />}
              <Box className="opt-actions" sx={{ opacity: { xs: 1, md: 0.3 }, transition: 'opacity 0.15s', display: 'flex' }}>
                <Tooltip title="Rename (rows that use it follow)">
                  <IconButton size="small" aria-label={`Rename ${it.value}`} onClick={() => setEditing({ id: it.id, value: it.value })}><EditIcon fontSize="small" /></IconButton>
                </Tooltip>
                <Tooltip title="Remove from the list">
                  <IconButton
                    size="small"
                    aria-label={`Remove ${it.value}`}
                    onClick={() => onDelete({ id: it.id, value: it.value, kind, used: it.used, projects: (it as { projects?: unknown[] }).projects?.length })}
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            </>
          )}
        </Stack>
      ))}
      <Stack direction="row" gap={0.5} sx={{ mt: 1 }}>
        <InputBase
          value={draft}
          placeholder={addLabel}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void add(); }}
          sx={{ flex: 1, fontSize: '0.9rem', px: 1, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}
          inputProps={{ 'aria-label': addLabel, 'data-testid': `${testId}-add` }}
        />
        <Button size="small" startIcon={<AddIcon />} onClick={() => void add()} disabled={!draft.trim()} sx={{ color: PURPLE }}>Add</Button>
      </Stack>
    </Stack>
  );

  if (dense) return body;
  return (
    <Paper variant="outlined" sx={{ p: 2, flex: '1 1 280px', minWidth: 260 }}>
      <Typography fontWeight={700} sx={{ color: '#4a148c', mb: 1 }}>{title}</Typography>
      {body}
    </Paper>
  );
}

export function WorklogListsPage() {
  const { data, isLoading, isError } = useGetOptionsQuery();
  const [createOption] = useCreateOptionMutation();
  const [deleteOption] = useDeleteOptionMutation();
  const [pending, setPending] = useState<Pending | null>(null);
  const [ask, setAsk] = useState(getAskOnComplete());
  const [newAccount, setNewAccount] = useState('');

  if (isLoading) return <Box sx={{ display: 'flex', justifyContent: 'center', pt: 8 }}><CircularProgress /></Box>;
  if (isError || !data) return <Box sx={{ p: 3 }}><Alert severity="error">Failed to load the lists.</Alert></Box>;

  const confirmDelete = async () => {
    if (!pending) return;
    await deleteOption(pending.id);
    setPending(null);
  };
  const addAccount = async () => {
    const value = newAccount.trim();
    if (!value) return;
    try {
      await createOption({ kind: 'ACCOUNT', value }).unwrap();
      setNewAccount('');
    } catch {
      /* reported by the error notice */
    }
  };

  return (
    <Box sx={{ height: '100%', overflow: 'auto' }}>
      <WorklogPageHeader title="Lists" subtitle="The dropdown choices of the Workbook and the To-Do page. Add one here or type it into any dropdown." />
      <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Alert severity="info" sx={{ fontSize: '0.85rem' }}>
          Removing a choice only takes it off the dropdown: rows that already use it keep their text. Renaming one updates those rows too.
        </Alert>

        <Stack direction="row" gap={2} flexWrap="wrap" alignItems="flex-start">
          <ListCard title="Nature of Work" kind="NATURE" items={data.natures} addLabel="Add a nature of work" onDelete={setPending} testId="list-nature" />
          <ListCard title="Status" kind="STATUS" items={data.statuses} addLabel="Add a status" onDelete={setPending} testId="list-status" />
          <ListCard title="Tools / Technology / Skills" kind="TOOL" items={data.toolList} addLabel="Add a tool or skill" onDelete={setPending} testId="list-tool" />
          <Paper variant="outlined" sx={{ p: 2, flex: '2 1 420px', minWidth: 300 }}>
            <Typography fontWeight={700} sx={{ color: '#4a148c' }}>Accounts and their projects</Typography>
            <Typography variant="caption" color="text.secondary">The Project / Work dropdown shows the projects of the chosen account.</Typography>
            <Box sx={{ mt: 1 }}>
              {data.accounts.length === 0 && <Typography variant="body2" color="text.disabled" sx={{ py: 1 }}>No accounts yet. Add one below, or import your workbook.</Typography>}
              {data.accounts.map((a) => (
                <Accordion key={a.id} disableGutters variant="outlined" data-testid={`account-${a.value}`} sx={{ '&:before': { display: 'none' } }}>
                  <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    <Typography fontWeight={600} sx={{ flex: 1 }}>{a.value}</Typography>
                    <Chip size="small" variant="outlined" label={`${a.projects.length} ${a.projects.length === 1 ? 'project' : 'projects'}`} sx={{ mr: 1 }} />
                  </AccordionSummary>
                  <AccordionDetails>
                    <Stack direction="row" gap={0.5} alignItems="center" sx={{ mb: 1 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>{a.used} {a.used === 1 ? 'entry' : 'entries'} on this account</Typography>
                      <AccountRename id={a.id} value={a.value} />
                      <Tooltip title="Remove the account and its projects from the lists">
                        <IconButton size="small" aria-label={`Remove ${a.value}`} onClick={() => setPending({ id: a.id, value: a.value, kind: 'ACCOUNT', used: a.used, projects: a.projects.length })}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                    <ListCard title="" kind="PROJECT" parentId={a.id} items={a.projects} addLabel={`Add a project to ${a.value}`} onDelete={setPending} testId={`projects-${a.value}`} dense />
                  </AccordionDetails>
                </Accordion>
              ))}
              <Stack direction="row" gap={0.5} sx={{ mt: 1.5 }}>
                <InputBase
                  value={newAccount}
                  placeholder="Add an account"
                  onChange={(e) => setNewAccount(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void addAccount(); }}
                  sx={{ flex: 1, fontSize: '0.9rem', px: 1, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}
                  inputProps={{ 'aria-label': 'Add an account', 'data-testid': 'list-account-add' }}
                />
                <Button size="small" startIcon={<AddIcon />} onClick={() => void addAccount()} disabled={!newAccount.trim()} sx={{ color: PURPLE }}>Add</Button>
              </Stack>
            </Box>
          </Paper>
        </Stack>

        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography fontWeight={700} sx={{ color: '#4a148c' }}>When a task is completed</Typography>
          <FormControlLabel
            control={<Switch checked={ask} onChange={(e) => { setAsk(e.target.checked); setAskOnComplete(e.target.checked); }} inputProps={{ 'aria-label': 'Ask for workbook details when completing a task' }} />}
            label="Ask for the Workbook details (nature, account, project, tools, status) when a task without them is ticked off"
          />
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            Skipped details leave the row incomplete; the Workbook's "Incomplete" filter finds those rows. This is a setting of this browser.
          </Typography>
        </Paper>
      </Box>

      <ConfirmDialog
        open={pending !== null}
        title={`Remove "${pending?.value ?? ''}"?`}
        message={
          pending
            ? `It leaves the dropdown${pending.projects ? ` together with its ${pending.projects} ${pending.projects === 1 ? 'project' : 'projects'}` : ''}. ${pending.used ? `The ${pending.used} ${pending.used === 1 ? 'entry that uses' : 'entries that use'} it keep their text.` : ''}`
            : ''
        }
        confirmLabel="Remove"
        onConfirm={confirmDelete}
        onCancel={() => setPending(null)}
      />
    </Box>
  );
}

// Rename for an account sits in its panel header row
function AccountRename({ id, value }: { id: number; value: string }) {
  const [renameOption] = useRenameOptionMutation();
  const [editing, setEditing] = useState<string | null>(null);
  if (editing === null) {
    return (
      <Tooltip title="Rename the account (its rows and tasks follow)">
        <IconButton size="small" aria-label={`Rename ${value}`} onClick={() => setEditing(value)}><EditIcon fontSize="small" /></IconButton>
      </Tooltip>
    );
  }
  const save = async () => {
    if (editing.trim() && editing.trim() !== value) {
      try {
        await renameOption({ id, value: editing.trim() }).unwrap();
      } catch {
        return;
      }
    }
    setEditing(null);
  };
  return (
    <>
      <InputBase autoFocus value={editing} onChange={(e) => setEditing(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void save(); if (e.key === 'Escape') setEditing(null); }} sx={{ fontSize: '0.9rem', borderBottom: `1px solid ${PURPLE}` }} inputProps={{ 'aria-label': `Rename ${value}`, 'data-testid': 'account-rename-input' }} />
      <IconButton size="small" aria-label="Save name" onClick={() => void save()}><CheckIcon fontSize="small" /></IconButton>
      <IconButton size="small" aria-label="Cancel" onClick={() => setEditing(null)}><CloseIcon fontSize="small" /></IconButton>
    </>
  );
}
