// Starts the built API with the REVIEW_PREVIEW scope enabled plus the built web app, for
// local reviewer inspection of real ScientificProfileV1 data that is still
// REVIEW_REQUIRED. Results are labelled unreviewed and are never learner content.
// Stop with Ctrl+C.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { join, resolve } from 'node:path';

import { mysqlHome } from './mysql-home.mjs';

const root = resolve(import.meta.dirname, '..', '..');
const fail = (message) => {
  console.error(`\n${message}`);
  process.exit(1);
};

// A port still held by an older preview must stop us first: on Windows a second server may
// report that it is listening on the busy port and then never receive a request.
const inUse = (port) =>
  new Promise((done) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    socket.once('connect', () => (socket.destroy(), done(true)));
    socket.once('error', () => done(false));
  });
for (const port of [4173, 4174]) {
  if (await inUse(port))
    fail(
      `Port ${port} is already in use (an older preview or API is still running). Close it ` +
        '(Ctrl+C in its terminal, or end that node.exe), then run npm run preview:review again.',
    );
}

// Accounts and saved progress use the local MySQL server when it has been set up
// (npm run db:local -- init); otherwise the preview runs with the in-memory learner only.
const mysqlConfig = join(mysqlHome().home, 'ufuq-dev.json');
let mysqlUrl = process.env.UFUQ_MYSQL_URL;
if (!mysqlUrl && existsSync(mysqlConfig)) {
  spawnSync(process.execPath, [join(root, 'scripts/dev/mysql-local.mjs'), 'start'], {
    stdio: 'inherit',
  });
  mysqlUrl = JSON.parse(readFileSync(mysqlConfig, 'utf8')).url;
}
// Demo accounts (admin1/admin2/user1/user2 @ufuq.test, password 1234567): local database only.
// This is also the first use of the database, so a refused password stops here.
if (mysqlUrl && !process.env.UFUQ_NO_DEMO_ACCOUNTS) {
  const seeded = spawnSync(process.execPath, [join(root, 'apps/api/dist/seed-demo.js')], {
    stdio: 'inherit',
    env: { ...process.env, UFUQ_MYSQL_URL: mysqlUrl },
  });
  if (seeded.status !== 0)
    fail(
      `The local database could not be used (see the error above; data folder ${mysqlHome().home}). ` +
        'If it is "Access denied", the MySQL on port 3307 belongs to another copy of the data ' +
        'folder: stop it (npm run db:local -- stop, or end mysqld.exe), then run this again. ' +
        'If your own server refuses its passwords, run npm run db:local -- repair.',
    );
}

const children = [
  spawn(process.execPath, [join(root, 'apps/api/dist/server.js')], {
    cwd: root,
    env: {
      ...process.env,
      UFUQ_ENABLE_REVIEW_PREVIEW: '1',
      UFUQ_ENABLE_DEVELOPMENT_IDENTITY: '1',
      ...(mysqlUrl ? { UFUQ_MYSQL_URL: mysqlUrl } : {}),
    },
    stdio: 'inherit',
    windowsHide: true,
  }),
  spawn(
    process.execPath,
    [
      join(root, 'node_modules/vite/bin/vite.js'),
      'preview',
      'apps/web',
      '--host',
      '127.0.0.1',
      '--port',
      '4173',
      '--strictPort',
    ],
    { cwd: root, stdio: 'inherit', windowsHide: true },
  ),
];
console.log(
  'Review preview: open http://127.0.0.1:4173 and choose "Review preview" as the execution scope.',
);
let stopping = false;
const stop = () => {
  stopping = true;
  for (const child of children) child.kill('SIGTERM');
  process.exit(0);
};
// Without its API the web page only shows proxy errors (ECONNREFUSED 127.0.0.1:4174), so
// stop the whole preview and say why instead of leaving the web server running alone.
children[0]?.once('exit', (code) => {
  if (stopping) return;
  for (const child of children.slice(1)) child.kill('SIGTERM');
  fail(
    `The UFUQ API stopped (exit code ${code ?? 'none'}); see its error above. Common causes: ` +
      'port 4174 is still used by an older preview (close it), or MySQL is not running ' +
      '(npm run db:local -- start; if it refuses its passwords, npm run db:local -- repair).',
  );
});
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
