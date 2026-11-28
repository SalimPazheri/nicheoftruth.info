import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { createHmac } from 'node:crypto';

type Database = Pick<PoolClient, 'query'>;
let pool: Pool | undefined;

export function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing configuration: ${name}`);
  return value;
}

export function database() {
  return pool ??= new Pool({ connectionString: required('DATABASE_URL'), max: 4, connectionTimeoutMillis: 5000, statement_timeout: 5000 });
}

export async function transaction<T>(work: (client: PoolClient) => Promise<T>) {
  const client = await database().connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function one<T extends QueryResultRow>(db: Database, sql: string, parameters: unknown[]) {
  return (await db.query<T>(sql, parameters)).rows[0];
}

export function digest(secret: string, value: string) {
  const key = required(secret);
  if (Buffer.byteLength(key) < 32) throw new Error(`Configuration key is too short: ${secret}`);
  return createHmac('sha256', key).update(value).digest('base64url');
}

export async function allowRate(db: Database, key: string, seconds: number, maximum: number) {
  const result = await one<{ hits: number }>(db, `INSERT INTO uam.rate_limits AS limits (bucket, window_start, hits)
    VALUES ($1, to_timestamp(floor(extract(epoch FROM now()) / $2) * $2), 1)
    ON CONFLICT (bucket, window_start) DO UPDATE SET hits = limits.hits + 1 WHERE limits.hits < $3 RETURNING hits`,
  [digest('RATE_LIMIT_HMAC_KEY', key), seconds, maximum]);
  return !!result;
}
