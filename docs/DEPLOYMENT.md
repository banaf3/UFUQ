# Hosting the full UFUQ application

The root Dockerfile builds the current React client, Express API and domain packages.
Express serves the compiled client and API on the same origin. MySQL 8.4 runs on a
private connection and retains accounts, assessments and skill progress.

## Service configuration

- Build the root Dockerfile from the intended Git commit. Start with one app instance.
  Issued lesson state is held in that process, while submitted evidence is stored in MySQL.
- Configure `UFUQ_MYSQL_URL` as a service secret pointing to a fresh, persistent
  MySQL 8.4 database. Database migrations run at startup. Expose only the web
  service through the hosting platform's TLS endpoint. The container serves port
  `8080` by default and accepts the platform's `PORT`. Use `/health` as the startup
  check. The image enables secure cookies.
- Keep development identity disabled. Create reviewer accounts against the hosted
  database with the existing account tools. Use a separate database from local
  development, demonstration accounts and participant records.

The same image can run on Railway with a private persistent MySQL service, or on
a VM behind a TLS reverse proxy. Verify sign-in, an assessment, saved progress
after restart, and database restore before replacing the portfolio URL.

## Scientific data and release

`npm run approvals:status` reports the current data and content reviews.
Strict scope remains the default. The real-sky release needs approved artifacts
and the approved server-side Earth-orientation artifact in the configured data
directory. Local-only artifacts are excluded from the image. Mount any authorised
additional data privately with `UFUQ_DATA_DIR`. That directory must contain the
complete dataset expected by the API.

The existing opt-in review scope is for controlled review. Public learner
registration and open access to the full application remain subject to the
[security and privacy release requirements](governance/SECURITY_AND_PRIVACY.md).
The public portfolio remains on its existing deployment until the replacement
passes its end-to-end checks.
