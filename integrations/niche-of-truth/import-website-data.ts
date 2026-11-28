import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { z } from 'zod';
import { phone, uuid } from '../../packages/uam-contracts/index.ts';
import { required } from '../../packages/uam-neon/db.ts';
import { guideIntentions, guideLanguages } from './config.ts';

const timestamp = z.iso.datetime({ offset: true });
const feedbackRow = z.strictObject({ id: uuid, created_at: timestamp, name: z.string().nullable(), phone: z.string().nullable(),
  district: z.string().nullable(), message: z.string(), source: z.string(), status: z.string(),
  follow_up_notes: z.string().nullable(), contacted_at: timestamp.nullable() });
const guideRow = z.strictObject({ id: uuid, created_at: timestamp, name: z.string().trim().min(1).max(160),
  phone: z.string().regex(/^\+?\d+$/).transform(value => value.startsWith('+') ? value : `+${value}`).pipe(phone),
  languages: z.array(z.enum(guideLanguages)).min(1), intentions: z.array(z.enum(guideIntentions)).min(1), is_active: z.boolean() });
const exportSchema = z.strictObject({ feedback_entries: z.array(feedbackRow), guide_numbers: z.array(guideRow) });

async function main() {
  const [file, mode] = process.argv.slice(2);
  if (!file || (mode !== '--validate' && mode !== '--apply') || process.argv.length !== 4) {
    throw new Error('Provide an export file and either --validate or --apply');
  }
  const raw: unknown = JSON.parse(await readFile(file, 'utf8'));
  const parsed = exportSchema.safeParse(raw);
  if (!parsed.success) throw new Error('Export schema validation failed');
  for (const rows of Object.values(parsed.data)) {
    if (new Set(rows.map(row => row.id)).size !== rows.length) throw new Error('Export contains duplicate IDs');
  }
  const totals = { feedback: parsed.data.feedback_entries.length, guides: parsed.data.guide_numbers.length };
  if (mode === '--validate') {
    console.log('Export validated.', totals);
    return;
  }

  const pool = new Pool({ connectionString: required('DATABASE_MIGRATION_URL'), max: 1, connectionTimeoutMillis: 5000 });
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('LOCK TABLE niche.feedback_entries, niche.guide_numbers IN ACCESS EXCLUSIVE MODE');
      const existing = await client.query(`SELECT EXISTS (SELECT 1 FROM niche.feedback_entries UNION ALL SELECT 1 FROM niche.guide_numbers) AS occupied`);
      if (existing.rows[0].occupied) throw new Error('Destination already has website data');
      for (const row of parsed.data.feedback_entries) await client.query(`INSERT INTO niche.feedback_entries
        (id,created_at,name,phone,district,message,source,status,follow_up_notes,contacted_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [row.id, row.created_at, row.name, row.phone, row.district, row.message, row.source, row.status, row.follow_up_notes, row.contacted_at]);
      for (const row of parsed.data.guide_numbers) await client.query(`INSERT INTO niche.guide_numbers
        (id,created_at,name,phone,languages,intentions,is_active) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [row.id, row.created_at, row.name, row.phone, row.languages, row.intentions, row.is_active]);
      const counts = (await client.query(`SELECT (SELECT count(*) FROM niche.feedback_entries)::int AS feedback,
        (SELECT count(*) FROM niche.guide_numbers)::int AS guides`)).rows[0];
      if (counts.feedback !== totals.feedback || counts.guides !== totals.guides) throw new Error('Counts did not reconcile');
      await client.query('COMMIT');
      console.log('Website data imported.', totals);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  } finally { await pool.end(); }
}

main().catch(() => {
  console.error('Website import did not complete. Check file format, duplicate IDs, destination emptiness, and migration configuration.');
  process.exitCode = 1;
});
