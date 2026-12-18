import { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { useUpdateTaskMutation } from '../store/todoApi';
import type { TaskChild, UpdatedTask } from '../types/todo.types';

interface Completable {
  id: number;
  title: string;
  completed: boolean;
  level: number;
  children?: TaskChild[];
}

// How many items under this one are still open (sub-tasks and their steps)
function openBelow(children: TaskChild[] | undefined): number {
  return (children ?? []).reduce((n, c) => n + (c.completed ? 0 : 1) + openBelow(c.children), 0);
}

// Ticking an item done. When it still has open items under it, ask: complete them too, only this one, or cancel.
// Unticking never asks. `dialog` must be rendered by the caller (it is a portal, so its clicks are stopped from reaching the row).
export function useCompleteItem(onCompleted?: (result: UpdatedTask) => void) {
  const [updateTask] = useUpdateTaskMutation();
  const [asking, setAsking] = useState<{ item: Completable; open: number } | null>(null);

  const send = async (item: Completable, completeChildren: boolean) => {
    try {
      const result = await updateTask({ id: item.id, data: { completed: true, ...(completeChildren ? { completeChildren: true } : {}) } }).unwrap();
      onCompleted?.(result);
    } catch {
      /* the list refetches on its own; the error notice explains a failure */
    }
  };

  const toggle = async (item: Completable) => {
    if (item.completed) {
      try {
        await updateTask({ id: item.id, data: { completed: false } }).unwrap();
      } catch {
        /* see above */
      }
      return;
    }
    const open = openBelow(item.children);
    if (open > 0) setAsking({ item, open });
    else await send(item, false);
  };

  const close = () => setAsking(null);
  const choose = async (all: boolean) => {
    const target = asking;
    close();
    if (target) await send(target.item, all);
  };

  const word = asking ? (asking.item.level === 0 ? 'sub-tasks and steps' : 'steps') : '';
  const dialog = (
    <Dialog open={!!asking} onClose={close} onClick={(e) => e.stopPropagation()} maxWidth="xs" fullWidth>
      <DialogTitle>Complete "{asking?.item.title}"?</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {asking?.open === 1 ? '1 item' : `${asking?.open} items`} under it ({word}) {asking?.open === 1 ? 'is' : 'are'} still open.
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>Cancel</Button>
        <Button onClick={() => choose(false)}>Only this one</Button>
        <Button variant="contained" onClick={() => choose(true)}>Complete all</Button>
      </DialogActions>
    </Dialog>
  );

  return { toggle, dialog };
}
