import { useState } from 'react';
import { Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack, TextField, Typography } from '@mui/material';
import dayjs from 'dayjs';
import { ComboField, ToolsField, splitTools, useWorkbookLists } from '../../worklog/components/WorkbookFields';
import { setAskOnComplete } from '../../worklog/askOnComplete';
import type { CompletionDetails, WorkbookDetails } from '../types/todo.types';

interface Props {
  open: boolean;
  title: string;
  known: WorkbookDetails; // what the task already carries (its own, or from the task above it)
  onSkip: () => void; // complete without details
  onSubmit: (details: CompletionDetails) => void;
  onCancel: () => void;
  count?: number; // set when several tasks are completed at once: remarks and the achievement mark are left out
}

// Ticking a task off logs it in the Workbook. This asks for the columns the task does not know yet; the ones it knows are filled in.
export function WorkbookCompletionDialog(props: Props) {
  return (
    <Dialog open={props.open} onClose={props.onCancel} onClick={(e) => e.stopPropagation()} maxWidth="sm" fullWidth>
      {props.open && <Form {...props} />}
    </Dialog>
  );
}

function Form({ title, known, onSkip, onSubmit, onCancel, count }: Props) {
  const many = count !== undefined;
  const lists = useWorkbookLists();
  const [date, setDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [nature, setNature] = useState<string | null>(known.nature);
  const [account, setAccount] = useState<string | null>(known.account);
  const [project, setProject] = useState<string | null>(known.project);
  const [tools, setTools] = useState<string | null>(known.tools);
  const [status, setStatus] = useState<string | null>('Completed');
  const [remarks, setRemarks] = useState('');
  const [achievement, setAchievement] = useState(false);
  const [dontAsk, setDontAsk] = useState(false);

  const fromTask = (v: string | null) => (v ? 'From the task' : undefined);
  const done = () => {
    if (dontAsk) setAskOnComplete(false);
  };

  return (
    <>
      <DialogTitle sx={{ pb: 0.5 }}>
        Log to Workbook
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, fontWeight: 400 }}>
          {many ? `Completing ${count} tasks. What you fill in is used for the ones that do not have it yet; the rest keep their own.` : `Completing "${title}". Fill in what the Workbook should record.`}
        </Typography>
      </DialogTitle>
      <DialogContent>
        <Stack gap={2} sx={{ pt: 1.5 }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
            <ComboField label="Nature of Work" value={nature} options={lists.natures} onChange={(v) => { lists.addToList('NATURE', v); setNature(v); }} helperText={fromTask(known.nature)} testId="wb-nature" />
            <ComboField label="Account" value={account} options={lists.accounts} onChange={(v) => { lists.addToList('ACCOUNT', v); setAccount(v); }} helperText={fromTask(known.account)} testId="wb-account" />
            <ComboField label="Project / Work" value={project} options={lists.projectsFor(account)} onChange={(v) => { lists.addToList('PROJECT', v, account); setProject(v); }} helperText={fromTask(known.project) ?? (account ? `Projects of ${account}` : undefined)} testId="wb-project" />
            <ComboField label="Status" value={status} options={lists.statuses} onChange={setStatus} testId="wb-status" />
          </Box>
          <ToolsField label="Tools / Technology / Skills" value={tools} suggestions={lists.tools} onChange={(v) => { splitTools(v).forEach((t) => lists.addToList('TOOL', t)); setTools(v); }} testId="wb-tools" />
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '180px 1fr' }, gap: 2 }}>
            <TextField size="small" type="date" label="Date" value={date} onChange={(e) => setDate(e.target.value)} InputLabelProps={{ shrink: true }} />
            {!many && <TextField size="small" label="Remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} />}
          </Box>
          {!many && <FormControlLabel control={<Checkbox checked={achievement} onChange={(e) => setAchievement(e.target.checked)} />} label="Mark as an achievement" />}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        <FormControlLabel
          control={<Checkbox size="small" checked={dontAsk} onChange={(e) => setDontAsk(e.target.checked)} />}
          label={<Typography variant="caption">Don't ask again (Task Worklog &gt; Lists turns it back on)</Typography>}
        />
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button onClick={onCancel}>Cancel</Button>
          <Button onClick={() => { done(); onSkip(); }}>Skip details</Button>
          <Button
            variant="contained"
            data-testid="wb-submit"
            onClick={() => {
              done();
              onSubmit({
                date: date || undefined,
                natureOfWork: nature,
                account,
                projectWork: project,
                toolsTechSkills: tools,
                status,
                remarks: remarks.trim() || null,
                achievement,
              });
            }}
          >
            {many ? `Complete ${count} & log` : 'Complete & log'}
          </Button>
        </Box>
      </DialogActions>
    </>
  );
}
