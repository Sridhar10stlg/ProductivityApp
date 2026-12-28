// Whether ticking a task off asks for its Workbook details. A browser setting (like the To-Do nested view), on by default.
const KEY = 'worklog.askOnComplete';

export function getAskOnComplete(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'false';
  } catch {
    return true; // storage blocked: keep asking
  }
}

export function setAskOnComplete(ask: boolean) {
  try {
    localStorage.setItem(KEY, ask ? 'true' : 'false');
  } catch {
    /* nothing to do */
  }
}
