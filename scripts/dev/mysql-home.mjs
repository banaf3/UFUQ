// Where the local UFUQ MySQL server keeps its data and credentials (outside the repository).
//
// The default is %USERPROFILE%\.ufuq\mysql-8.4. It used to be %LOCALAPPDATA%\UFUQ\mysql-8.4,
// but Windows redirects %LOCALAPPDATA% for packaged apps (MSIX, for example the Claude
// desktop app): a process started from such an app silently reads and writes a private copy
// under %LOCALAPPDATA%\Packages\<app>\LocalCache\Local. Two copies of the database then
// existed, both wanting port 3307, and each side's passwords were refused by the other's
// server (2026-11-29). The user profile itself is not redirected, so every terminal and
// every agent sees the same folder.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const SHARED_HOME = join(homedir(), '.ufuq', 'mysql-8.4');
export const LEGACY_HOME = join(
  process.env.LOCALAPPDATA ?? join(homedir(), '.local'),
  'UFUQ',
  'mysql-8.4',
);

/** UFUQ_MYSQL_HOME, else the shared home if it exists, else a legacy home, else the shared one. */
export function mysqlHome() {
  if (process.env.UFUQ_MYSQL_HOME) return { home: process.env.UFUQ_MYSQL_HOME, legacy: false };
  if (existsSync(SHARED_HOME)) return { home: SHARED_HOME, legacy: false };
  if (existsSync(LEGACY_HOME)) return { home: LEGACY_HOME, legacy: true };
  return { home: SHARED_HOME, legacy: false };
}
