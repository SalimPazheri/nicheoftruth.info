import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { appConfig } from './config.ts';
import { uuid } from '../../packages/uam-contracts/index.ts';
import { required } from '../../packages/uam-neon/db.ts';

const member = uuid.parse(required('UAM_BOOTSTRAP_MEMBER_ID'));
const authOrigin = new URL(required('NEON_AUTH_BASE_URL'));
if (!authOrigin.pathname.endsWith('/')) authOrigin.pathname += '/';
const pool = new Pool({ connectionString: required('DATABASE_MIGRATION_URL'), max: 1, connectionTimeoutMillis: 5000 });

try {
  const connection = await pool.connect();
  try {
    await connection.query('BEGIN');
    await connection.query('SELECT app_key FROM uam.apps WHERE app_key=$1 FOR UPDATE', [appConfig.key]);
    const saved = await connection.query(`UPDATE uam.members m SET state='ACTIVE', scope='*', assigned_role='SUPER_ADMIN',
      approved_at=now(), security_version=security_version+1, updated_at=now()
      WHERE m.app_key=$1 AND m.id=$2 AND m.auth_issuer=$3 AND m.state='PENDING' AND m.mobile_verified_at IS NOT NULL
      AND EXISTS (SELECT 1 FROM neon_auth."user" u WHERE u.id::text=m.auth_subject AND lower(u.email)=m.email AND u."emailVerified")
      AND NOT EXISTS (SELECT 1 FROM uam.members existing WHERE existing.app_key=$1 AND existing.assigned_role='SUPER_ADMIN')
      RETURNING id`, [appConfig.key, member, authOrigin.href]);
    if (saved.rowCount !== 1) throw new Error('Bootstrap prerequisites not met');
    await connection.query("INSERT INTO uam.audit_events(app_key,target_id,action,trace_id) VALUES ($1,$2,'first_super_admin_initialized',$3)",
      [appConfig.key, member, randomUUID()]);
    await connection.query('COMMIT');
    console.log('First Super Admin initialized.');
  } catch {
    await connection.query('ROLLBACK');
    throw new Error('Super Admin initialization was not committed');
  } finally { connection.release(); }
} finally { await pool.end(); }
