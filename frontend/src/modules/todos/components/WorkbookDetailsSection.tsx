import { Box, Link, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { ComboField, ToolsField, splitTools, useWorkbookLists } from '../../worklog/components/WorkbookFields';
import { useUpdateTaskMutation } from '../store/todoApi';
import type { Task } from '../types/todo.types';

// The Workbook columns a task can carry ahead of time. Completing the task logs them; whatever is empty is asked for then.
// A sub-task or step that leaves a field empty uses the one of the task above it (shown as a hint).
export function WorkbookDetailsSection({ task }: { task: Task }) {
  const [updateTask] = useUpdateTaskMutation();
  const lists = useWorkbookLists();
  const eff = task.wlEffective;
  const inherited = (own: string | null, effective: string | null) => (!own && effective ? `From the task above: ${effective}` : undefined);

  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
        Workbook details (logged when this is completed)
      </Typography>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <ComboField label="Nature of Work" value={task.wlNature} options={lists.natures} onChange={(v) => { lists.addToList('NATURE', v); updateTask({ id: task.id, data: { wlNature: v } }); }} helperText={inherited(task.wlNature, eff.nature)} testId="td-nature" />
        <ComboField label="Account" value={task.wlAccount} options={lists.accounts} onChange={(v) => { lists.addToList('ACCOUNT', v); updateTask({ id: task.id, data: { wlAccount: v } }); }} helperText={inherited(task.wlAccount, eff.account)} testId="td-account" />
        <ComboField label="Project / Work" value={task.wlProject} options={lists.projectsFor(task.wlAccount ?? eff.account)} onChange={(v) => { lists.addToList('PROJECT', v, task.wlAccount ?? eff.account); updateTask({ id: task.id, data: { wlProject: v } }); }} helperText={inherited(task.wlProject, eff.project)} testId="td-project" />
        <ToolsField label="Tools / Technology / Skills" value={task.wlTools} suggestions={lists.tools} onChange={(v) => { splitTools(v).forEach((t) => lists.addToList('TOOL', t)); updateTask({ id: task.id, data: { wlTools: v } }); }} testId="td-tools" />
      </Box>
      <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 0.75 }}>
        Not on the list? Type it and press Enter: it is added to the dropdown. Rename or remove choices on the Workbook's <Link component={RouterLink} to="/worklog/lists" underline="hover">Lists</Link> page.
      </Typography>
    </Box>
  );
}
