import { useEffect, useState } from 'react';
import dayjs from 'dayjs';

const FMT = 'YYYY-MM-DD';

// Today's date as "YYYY-MM-DD". Unlike calling dayjs() during render, it updates by itself when midnight passes
// (and when a tab that slept through midnight is shown again), so a page left open overnight does not keep yesterday.
export function useToday(): string {
  const [today, setToday] = useState(() => dayjs().format(FMT));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => setToday(dayjs().format(FMT));
    const schedule = () => {
      const msToMidnight = dayjs().add(1, 'day').startOf('day').diff(dayjs()) + 1000;
      timer = setTimeout(() => { refresh(); schedule(); }, msToMidnight);
    };
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  return today;
}
