import fs from 'fs';
import path from 'path';
import dayjs from 'dayjs';
import prisma from './prisma';

// Daily copy of the database. OneDrive sync is not a backup (a damaged file syncs as happily as a good one), so keep dated
// copies made with SQLite's VACUUM INTO, which gives a consistent snapshot even while the app is running.
const KEEP = 14;
const NAME = /^dev-\d{4}-\d{2}-\d{2}\.db$/;

// DATABASE_URL looks like file:C:/Users/me/OneDrive/productivity-app-data/dev.db (relative paths are relative to prisma/)
function databaseFile(): string | null {
  const url = process.env.DATABASE_URL ?? '';
  if (!url.startsWith('file:')) return null;
  const file = decodeURIComponent(url.slice('file:'.length).split('?')[0]);
  return path.isAbsolute(file) ? file : path.resolve(__dirname, '../../../prisma', file);
}

// The folder the dated copies go to (also used for the "before restore" snapshots); null when there is no database file
export function backupDirectory(): string | null {
  const dbFile = databaseFile();
  if (!dbFile || !fs.existsSync(dbFile)) return null;
  const dir = process.env.BACKUP_DIR || path.join(path.dirname(dbFile), 'backups');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function backupDatabase(): Promise<void> {
  try {
    if (process.env.BACKUP_DISABLED === 'true') return;
    const dbFile = databaseFile();
    if (!dbFile || !fs.existsSync(dbFile)) return;

    const dir = process.env.BACKUP_DIR || path.join(path.dirname(dbFile), 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const target = path.join(dir, `dev-${dayjs().format('YYYY-MM-DD')}.db`);

    if (!fs.existsSync(target)) {
      await prisma.$executeRawUnsafe(`VACUUM INTO '${target.replace(/\\/g, '/').replace(/'/g, "''")}'`);
      console.log(`Database backup written to ${target}`);
    }

    // Keep the newest KEEP copies
    const old = fs.readdirSync(dir).filter((f) => NAME.test(f)).sort().reverse().slice(KEEP);
    for (const f of old) fs.unlinkSync(path.join(dir, f));
  } catch (err) {
    console.error('Database backup failed:', err instanceof Error ? err.message : err);
  }
}

// Once at start-up and then every few hours, so a server left running for days still gets one copy per day
export function startBackups(): void {
  void backupDatabase();
  setInterval(() => void backupDatabase(), 6 * 60 * 60 * 1000).unref();
}
