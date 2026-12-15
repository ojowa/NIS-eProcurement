import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;
const migrationBaseline = 155;
const lockId = 583746209183n;
const schemaDirectory = fileURLToPath(new URL('../../../database_schema/', import.meta.url));
const migrationsDirectory = path.join(schemaDirectory, 'migrations');

const expandSql = async (filename, ancestry = new Set()) => {
  const resolvedFilename = path.resolve(filename);
  if (ancestry.has(resolvedFilename)) {
    throw new Error(`Circular SQL include detected at ${resolvedFilename}`);
  }

  const relativePath = path.relative(schemaDirectory, resolvedFilename);
  if (relativePath === '..' || relativePath.startsWith(`..${path.sep}`) || path.isAbsolute(relativePath)) {
    throw new Error(`SQL include is outside database_schema: ${resolvedFilename}`);
  }

  const nextAncestry = new Set(ancestry);
  nextAncestry.add(resolvedFilename);
  const contents = await readFile(resolvedFilename, 'utf8');
  const expandedLines = [];

  for (const line of contents.split(/\r?\n/)) {
    const include = line.match(/^\s*\\ir\s+(.+?)\s*$/);
    if (!include) {
      expandedLines.push(line);
      continue;
    }

    const includePath = include[1].replace(/^(['"])(.*)\1$/, '$2');
    expandedLines.push(
      await expandSql(path.resolve(path.dirname(resolvedFilename), includePath), nextAncestry)
    );
  }

  return expandedLines.join('\n');
};

const getMigrations = async () => {
  const filenames = (await readdir(migrationsDirectory))
    .filter((filename) => filename.endsWith('.sql'))
    .map((filename) => {
      const match = filename.match(/^(\d+)_.*\.sql$/);
      if (!match) {
        throw new Error(`Migration filename must start with a numeric version: ${filename}`);
      }
      return { filename, version: Number(match[1]) };
    })
    .sort((left, right) => {
      if (left.version !== right.version) return left.version - right.version;
      return left.filename < right.filename ? -1 : left.filename > right.filename ? 1 : 0;
    });

  return Promise.all(
    filenames.map(async ({ filename, version }) => {
      const sql = await expandSql(path.join(migrationsDirectory, filename));
      return {
        filename,
        version,
        sql,
        checksum: createHash('sha256').update(sql).digest('hex')
      };
    })
  );
};

const getSchemaState = async (client) => {
  const result = await client.query(`
    SELECT
      to_regclass('identity.internal_users') IS NOT NULL AS internal_users,
      to_regclass('procurement_workflow.workflow_stage_catalog') IS NOT NULL AS workflow_stage_catalog,
      to_regclass('identity.compliance_document_history') IS NOT NULL AS compliance_document_history
  `);
  const values = Object.values(result.rows[0]);
  return {
    complete: values.every(Boolean),
    partial: values.some(Boolean)
  };
};

const markLegacyBaseline = async (client, migrations) => {
  const baseline = migrations.filter(({ version }) => version <= migrationBaseline);
  if (baseline.length === 0) {
    throw new Error(`No legacy migrations found for baseline ${migrationBaseline}`);
  }

  await client.query('BEGIN');
  try {
    await client.query(
      `INSERT INTO public.app_schema_migrations (filename, checksum, baseline)
       SELECT filename, checksum, true
       FROM unnest($1::text[], $2::text[]) AS legacy(filename, checksum)`,
      [baseline.map(({ filename }) => filename), baseline.map(({ checksum }) => checksum)]
    );
    await client.query('COMMIT');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      throw new AggregateError([error, rollbackError], 'Could not roll back migration baseline.');
    }
    throw error;
  }

  console.log(`Recorded ${baseline.length} existing migrations through version ${migrationBaseline}.`);
};

const applyMigration = async (client, migration) => {
  const sql = migration.sql.replace(/^[ \t]*(BEGIN|COMMIT)[ \t]*;[ \t]*$/gim, '');

  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query(
      `INSERT INTO public.app_schema_migrations (filename, checksum, baseline)
       VALUES ($1, $2, false)`,
      [migration.filename, migration.checksum]
    );
    await client.query('COMMIT');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      throw new AggregateError(
        [error, rollbackError],
        `Migration ${migration.filename} failed and could not be rolled back.`
      );
    }
    throw error;
  }

  console.log(`Applied ${migration.filename}`);
};

const run = async () => {
  if (process.env.VERCEL === '1' && process.env.VERCEL_ENV !== 'production') {
    console.log(`Skipping database migrations for Vercel ${process.env.VERCEL_ENV ?? 'non-production'} deployment.`);
    return;
  }

  const databaseUrl = process.env.DATABASE_URL ?? process.env.ConnectionStrings__Primary;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL (or ConnectionStrings__Primary) is required to run migrations.');
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: /sslmode=require|sslmode=verify-ca|sslmode=verify-full|ssl=true/i.test(databaseUrl)
      ? { rejectUnauthorized: false }
      : undefined,
    max: 1
  });

  let client;
  let lockAcquired = false;
  try {
    client = await pool.connect();
    await client.query('SELECT pg_advisory_lock($1::bigint)', [lockId.toString()]);
    lockAcquired = true;

    await client.query(`
      CREATE TABLE IF NOT EXISTS public.app_schema_migrations (
        filename TEXT PRIMARY KEY,
        checksum TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        baseline BOOLEAN NOT NULL DEFAULT false
      )
    `);

    const migrations = await getMigrations();
    const appliedResult = await client.query(
      'SELECT filename, checksum FROM public.app_schema_migrations'
    );

    if (appliedResult.rows.length === 0) {
      const schemaState = await getSchemaState(client);
      if (schemaState.complete) {
        await markLegacyBaseline(client, migrations);
      } else if (schemaState.partial) {
        throw new Error(
          'Database has a partial application schema but no migration history; refusing to run legacy migrations automatically.'
        );
      }
    }

    const recorded = await client.query(
      'SELECT filename, checksum FROM public.app_schema_migrations'
    );
    const recordedByName = new Map(recorded.rows.map((row) => [row.filename, row.checksum]));
    const migrationNames = new Set(migrations.map(({ filename }) => filename));

    for (const [filename, checksum] of recordedByName) {
      if (!migrationNames.has(filename)) {
        throw new Error(`Recorded migration is missing from the repository: ${filename}`);
      }
      const current = migrations.find((migration) => migration.filename === filename);
      if (current.checksum !== checksum) {
        throw new Error(`Applied migration was changed: ${filename}. Add a new migration instead.`);
      }
    }

    for (const migration of migrations) {
      if (!recordedByName.has(migration.filename)) {
        await applyMigration(client, migration);
      }
    }

    console.log('Database migrations are up to date.');
  } finally {
    if (client) {
      try {
        if (lockAcquired) {
          await client.query('SELECT pg_advisory_unlock($1::bigint)', [lockId.toString()]);
        }
      } finally {
        client.release();
      }
    }
    await pool.end();
  }
};

run().catch((error) => {
  console.error('Database migration failed:', error);
  process.exitCode = 1;
});
