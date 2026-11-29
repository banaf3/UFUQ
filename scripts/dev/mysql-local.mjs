// Local MySQL 8.4 development server for UFUQ (Phase 4, IMP-015). It runs as a user
// process, not a Windows service, with its data OUTSIDE the repository so no Git command
// can touch it: %USERPROFILE%\.ufuq\mysql-8.4 (or $UFUQ_MYSQL_HOME; see mysql-home.mjs for
// why not %LOCALAPPDATA%). It listens only on 127.0.0.1:3307. The connection URL for the
// application user is written to <home>/ufuq-dev.json (never committed, never printed).
//
//   node scripts/dev/mysql-local.mjs init       # once: initialise, create the database and users
//   node scripts/dev/mysql-local.mjs start      # start the server in the background
//   node scripts/dev/mysql-local.mjs status     # also prints the data folder in use
//   node scripts/dev/mysql-local.mjs stop
//   node scripts/dev/mysql-local.mjs url        # print the env assignment for UFUQ_MYSQL_URL
//   node scripts/dev/mysql-local.mjs repair     # server stopped: reset the users to ufuq-dev.json
//   node scripts/dev/mysql-local.mjs move-home  # server stopped: move the old folder to the new
//
// `repair` is for a data folder whose users no longer match ufuq-dev.json (access denied).
// It keeps every table: MySQL runs an --init-file once at start-up that sets the root, app
// and test passwords from ufuq-dev.json and recreates missing databases, users and grants.
// `move-home` moves %LOCALAPPDATA%\UFUQ\mysql-8.4 to %USERPROFILE%\.ufuq\mysql-8.4. Run it
// from your own terminal, not through a packaged app, which would move its private copy.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createConnection } from 'node:net';
import { dirname, join } from 'node:path';
import { URL } from 'node:url';

import { LEGACY_HOME, mysqlHome, SHARED_HOME } from './mysql-home.mjs';

const PORT = 3307;
const { home, legacy } = mysqlHome();
const dataDir = join(home, 'data');
const configFile = join(home, 'ufuq-dev.json');
const logFile = join(home, 'mysqld.log');
const binary = (name) => {
  const candidates = [
    process.env.UFUQ_MYSQL_BIN && join(process.env.UFUQ_MYSQL_BIN, `${name}.exe`),
    `C:\\Program Files\\MySQL\\MySQL Server 8.4\\bin\\${name}.exe`,
  ].filter(Boolean);
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error(`${name} not found; set UFUQ_MYSQL_BIN to the MySQL bin folder.`);
  return found;
};
const serverArgs = [
  `--datadir=${dataDir}`,
  `--port=${PORT}`,
  '--bind-address=127.0.0.1',
  '--mysqlx=OFF',
  `--log-error=${logFile}`,
  '--character-set-server=utf8mb4',
  '--collation-server=utf8mb4_0900_ai_ci',
  '--default-time-zone=+00:00',
];

const listening = () =>
  new Promise((resolve) => {
    const socket = createConnection({ host: '127.0.0.1', port: PORT });
    socket.once('connect', () => (socket.end(), resolve(true)));
    socket.once('error', () => resolve(false));
  });

async function waitFor(state, seconds = 60) {
  for (let i = 0; i < seconds * 4; i += 1) {
    if ((await listening()) === state) return true;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

/**
 * The process ids in the data folder's pid files whose process is still alive. mysqld
 * closes its port before it has released its files, so "not listening" is not "stopped":
 * a second mysqld started in that moment shares the data folder and both misbehave.
 */
function runningServerPids() {
  if (!existsSync(dataDir)) return [];
  return readdirSync(dataDir)
    .filter((name) => name.endsWith('.pid'))
    .map((name) => Number.parseInt(readFileSync(join(dataDir, name), 'utf8'), 10))
    .filter((pid) => {
      if (!Number.isInteger(pid) || pid <= 0) return false;
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        return false; // a stale pid file left by a crash
      }
    });
}

async function waitForExit(seconds = 60) {
  for (let i = 0; i < seconds * 4; i += 1) {
    if (runningServerPids().length === 0) return true;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

function client(sql, password) {
  const result = spawnSync(
    binary('mysql'),
    ['--host=127.0.0.1', `--port=${PORT}`, '--user=root', '--batch', '--skip-column-names'],
    {
      input: sql,
      encoding: 'utf8',
      env: { ...process.env, MYSQL_PWD: password ?? '' },
    },
  );
  if (result.status !== 0) throw new Error(result.stderr.trim());
  return result.stdout;
}

async function start() {
  if (await listening()) return console.log(`MySQL is already listening on 127.0.0.1:${PORT}.`);
  if (!existsSync(dataDir)) throw new Error('Not initialised: run `init` first.');
  if (!(await waitForExit(30)))
    throw new Error(`A mysqld process (${runningServerPids().join(', ')}) still holds ${dataDir}.`);
  const child = spawn(binary('mysqld'), serverArgs, {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
  if (!(await waitFor(true))) throw new Error(`MySQL did not start; see ${logFile}.`);
  console.log(`MySQL started on 127.0.0.1:${PORT} (data: ${dataDir}).`);
}

async function init() {
  if (existsSync(dataDir)) throw new Error(`Already initialised: ${dataDir} exists.`);
  mkdirSync(home, { recursive: true });
  const result = spawnSync(binary('mysqld'), ['--initialize-insecure', ...serverArgs], {
    encoding: 'utf8',
  });
  if (result.status !== 0) throw new Error(`Initialisation failed; see ${logFile}.`);
  await start();
  const rootPassword = randomBytes(18).toString('base64url');
  const appPassword = randomBytes(18).toString('base64url');
  const testPassword = randomBytes(18).toString('base64url');
  client(
    [
      `ALTER USER 'root'@'localhost' IDENTIFIED BY '${rootPassword}';`,
      'CREATE DATABASE ufuq CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;',
      'CREATE DATABASE ufuq_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;',
      `CREATE USER 'ufuq_app'@'localhost' IDENTIFIED BY '${appPassword}';`,
      `GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES ON ufuq.* TO 'ufuq_app'@'localhost';`,
      `CREATE USER 'ufuq_test'@'localhost' IDENTIFIED BY '${testPassword}';`,
      `GRANT ALL PRIVILEGES ON ufuq_test.* TO 'ufuq_test'@'localhost';`,
    ].join('\n'),
  );
  const url = (user, password, database) =>
    `mysql://${user}:${password}@127.0.0.1:${PORT}/${database}`;
  writeFileSync(
    configFile,
    `${JSON.stringify(
      {
        note: 'Local UFUQ development MySQL. Never commit or share.',
        rootPassword,
        url: url('ufuq_app', appPassword, 'ufuq'),
        testUrl: url('ufuq_test', testPassword, 'ufuq_test'),
      },
      null,
      2,
    )}\n`,
    { mode: 0o600 },
  );
  console.log(`Initialised. Credentials are in ${configFile}.`);
}

async function stop() {
  if (!(await listening())) return console.log('MySQL is not running.');
  const { rootPassword } = JSON.parse(readFileSync(configFile, 'utf8'));
  const result = spawnSync(
    binary('mysqladmin'),
    ['--host=127.0.0.1', `--port=${PORT}`, '--user=root', 'shutdown'],
    { encoding: 'utf8', env: { ...process.env, MYSQL_PWD: rootPassword } },
  );
  if (result.status !== 0) throw new Error(result.stderr.trim());
  await waitFor(false);
  if (!(await waitForExit())) throw new Error('mysqld closed its port but has not exited yet.');
  console.log('MySQL stopped.');
}

/** Resets the local users to the passwords in ufuq-dev.json, keeping all data. */
async function repair() {
  if (!existsSync(dataDir)) throw new Error('Not initialised: run `init` first.');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  if (await listening()) {
    try {
      client('SELECT 1;', config.rootPassword);
      return console.log('The server accepts ufuq-dev.json: nothing to repair.');
    } catch {
      throw new Error(
        'MySQL is running with credentials that do not match ufuq-dev.json. Stop mysqld.exe ' +
          '(Task Manager, or Stop-Process -Name mysqld), then run `repair` again.',
      );
    }
  }
  if (!(await waitForExit(30)))
    throw new Error(`A mysqld process (${runningServerPids().join(', ')}) still holds ${dataDir}.`);
  const password = (url) => decodeURIComponent(new URL(url).password);
  const quote = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const app = password(config.url);
  const test = password(config.testUrl);
  const initFile = join(home, 'repair-init.sql');
  writeFileSync(
    initFile,
    [
      `ALTER USER 'root'@'localhost' IDENTIFIED BY ${quote(config.rootPassword)};`,
      'CREATE DATABASE IF NOT EXISTS ufuq CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;',
      'CREATE DATABASE IF NOT EXISTS ufuq_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;',
      `CREATE USER IF NOT EXISTS 'ufuq_app'@'localhost' IDENTIFIED BY ${quote(app)};`,
      `ALTER USER 'ufuq_app'@'localhost' IDENTIFIED BY ${quote(app)};`,
      `GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES ON ufuq.* TO 'ufuq_app'@'localhost';`,
      `CREATE USER IF NOT EXISTS 'ufuq_test'@'localhost' IDENTIFIED BY ${quote(test)};`,
      `ALTER USER 'ufuq_test'@'localhost' IDENTIFIED BY ${quote(test)};`,
      `GRANT ALL PRIVILEGES ON ufuq_test.* TO 'ufuq_test'@'localhost';`,
      '',
    ].join('\n'),
    { mode: 0o600 },
  );
  try {
    const child = spawn(binary('mysqld'), [...serverArgs, `--init-file=${initFile}`], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
    if (!(await waitFor(true))) throw new Error(`MySQL did not start; see ${logFile}.`);
    client('SELECT 1;', config.rootPassword);
  } finally {
    // The passwords must not stay on disk outside ufuq-dev.json.
    rmSync(initFile, { force: true });
  }
  console.log(`Repaired: the users match ufuq-dev.json; MySQL is running on 127.0.0.1:${PORT}.`);
}

/** Moves the old %LOCALAPPDATA% home to the shared one (server stopped). */
async function moveHome() {
  if (existsSync(SHARED_HOME)) return console.log(`Already in the shared folder: ${SHARED_HOME}.`);
  if (!existsSync(LEGACY_HOME)) throw new Error(`Nothing to move: ${LEGACY_HOME} does not exist.`);
  if ((await listening()) || runningServerPids().length > 0)
    throw new Error('Stop MySQL first: npm run db:local -- stop');
  mkdirSync(dirname(SHARED_HOME), { recursive: true });
  renameSync(LEGACY_HOME, SHARED_HOME);
  console.log(`Moved ${LEGACY_HOME} to ${SHARED_HOME}. Start it with npm run db:local -- start.`);
}

const command = process.argv[2];
// Only messages to the terminal (stderr), so `url` output stays usable in $(...).
if (legacy && command !== 'move-home')
  console.error(
    `Note: using the old folder ${LEGACY_HOME}. Programs started from a packaged app (such as ` +
      'the Claude desktop app) see a private copy of it. From your own terminal run: ' +
      'npm run db:local -- stop, then npm run db:local -- move-home.',
  );
try {
  if (command === 'init') await init();
  else if (command === 'start') await start();
  else if (command === 'stop') await stop();
  else if (command === 'repair') await repair();
  else if (command === 'move-home') await moveHome();
  else if (command === 'status')
    console.log(
      `${(await listening()) ? `Running on 127.0.0.1:${PORT}` : 'Not running'}; data folder ${home}.`,
    );
  else if (command === 'url') {
    const { url, testUrl } = JSON.parse(readFileSync(configFile, 'utf8'));
    console.log(process.argv[3] === 'test' ? testUrl : url);
  } else {
    console.error(
      'Usage: node scripts/dev/mysql-local.mjs init|start|stop|status|repair|move-home|url [test]',
    );
    process.exitCode = 2;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
