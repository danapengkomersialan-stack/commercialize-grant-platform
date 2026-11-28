import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';
import { Pool } from 'pg';

let pgPool: Pool | null = null;

function getPgPool(): Pool | null {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (!dbUrl) return null;
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: dbUrl,
      ssl:
        dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1')
          ? false
          : { rejectUnauthorized: false },
      max: 3,
    });
  }
  return pgPool;
}

function getServerSupabaseClient() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (
    !url ||
    !key ||
    url.includes('your-project-id') ||
    key.includes('your-anon-public-key')
  ) {
    return null;
  }

  return createClient(url, key, {
    auth: { persistSession: false },
  });
}

function sendJson(res: ServerResponse, statusCode: number, body: Record<string, unknown>) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export async function handleApplicationsAdminRequest(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();
  const supabase = getServerSupabaseClient();
  const pool = getPgPool();

  if (method === 'GET') {
    try {
      if (supabase) {
        const [appsRes, reviewsRes, settingsRes, notesRes, analystsRes] = await Promise.all([
          supabase
            .from('applications')
            .select('*, company:companies(*)')
            .order('created_at', { ascending: false }),
          supabase.from('reviews').select('*'),
          supabase
            .from('grant_settings')
            .select('baseline_threshold')
            .eq('key', 'global')
            .maybeSingle(),
          supabase
            .from('email_notifications')
            .select('*')
            .order('sent_at', { ascending: false })
            .limit(100),
          supabase
            .from('analysts')
            .select('id, name, email, specialization, active_cases_count, is_active, created_at')
            .order('created_at', { ascending: true }),
        ]);

        if (appsRes.error) {
          sendJson(res, 500, { ok: false, error: appsRes.error.message });
          return;
        }

        sendJson(res, 200, {
          ok: true,
          backend: 'supabase_rest',
          applications: appsRes.data || [],
          reviews: reviewsRes.data || [],
          baselineThreshold:
            typeof settingsRes.data?.baseline_threshold === 'number'
              ? Number(settingsRes.data.baseline_threshold)
              : 75.0,
          notifications: notesRes.data || [],
          analysts: analystsRes.data || [],
        });
        return;
      }

      if (pool) {
        const [appsRes, reviewsRes, settingsRes, notesRes, analystsRes] = await Promise.all([
          pool.query(
            `SELECT a.*, row_to_json(c.*) AS company
             FROM applications a
             LEFT JOIN companies c ON c.id = a.company_id
             ORDER BY a.created_at DESC`
          ),
          pool.query(`SELECT * FROM reviews`),
          pool.query(`SELECT baseline_threshold FROM grant_settings WHERE key = 'global' LIMIT 1`),
          pool.query(`SELECT * FROM email_notifications ORDER BY sent_at DESC LIMIT 100`),
          pool.query(`SELECT id, name, email, specialization, active_cases_count, is_active, created_at FROM analysts ORDER BY created_at ASC`),
        ]);

        sendJson(res, 200, {
          ok: true,
          backend: 'postgres_direct',
          applications: appsRes.rows || [],
          reviews: reviewsRes.rows || [],
          baselineThreshold:
            settingsRes.rows[0]?.baseline_threshold !== undefined
              ? Number(settingsRes.rows[0].baseline_threshold)
              : 75.0,
          notifications: notesRes.rows || [],
          analysts: analystsRes.rows || [],
        });
        return;
      }

      sendJson(res, 503, {
        ok: false,
        error: 'Database is not configured on the server.',
      });
    } catch (err: unknown) {
      sendJson(res, 500, {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to load applications from database.',
      });
    }
    return;
  }

  if (method === 'DELETE' || method === 'POST') {
    try {
      if (supabase) {
        const { count: beforeCount } = await supabase
          .from('applications')
          .select('id', { count: 'exact', head: true });

        const { error: revErr } = await supabase.from('reviews').delete().gte('id', 0);
        if (revErr) throw new Error(`Failed clearing reviews: ${revErr.message}`);

        const { error: docErr } = await supabase
          .from('application_documents')
          .delete()
          .gte('id', 0);
        if (docErr) throw new Error(`Failed clearing application_documents: ${docErr.message}`);

        const { error: appErr } = await supabase.from('applications').delete().neq('id', '');
        if (appErr) throw new Error(`Failed clearing applications: ${appErr.message}`);

        const { error: compErr } = await supabase.from('companies').delete().gte('id', 0);
        if (compErr) throw new Error(`Failed clearing companies: ${compErr.message}`);

        const { error: noteErr } = await supabase
          .from('email_notifications')
          .delete()
          .neq('id', '');
        if (noteErr) throw new Error(`Failed clearing email_notifications: ${noteErr.message}`);

        await supabase.from('analysts').update({ active_cases_count: 0 }).neq('id', '');

        const { count: afterCount } = await supabase
          .from('applications')
          .select('id', { count: 'exact', head: true });

        sendJson(res, 200, {
          ok: true,
          backend: 'supabase_rest',
          deletedApplications: beforeCount ?? 0,
          remainingApplications: afterCount ?? 0,
          message:
            'All applications, companies, reviews, documents, and notification logs removed. Analysts preserved.',
        });
        return;
      }

      if (pool) {
        const countRes = await pool.query(`SELECT COUNT(*)::int AS cnt FROM applications`);
        const beforeCount = countRes.rows[0]?.cnt ?? 0;

        await pool.query(
          `TRUNCATE TABLE reviews, application_documents, applications, companies, email_notifications RESTART IDENTITY CASCADE`
        );
        await pool.query(`UPDATE analysts SET active_cases_count = 0`);

        sendJson(res, 200, {
          ok: true,
          backend: 'postgres_direct',
          deletedApplications: beforeCount,
          remainingApplications: 0,
          message:
            'All applications, companies, reviews, documents, and notification logs removed. Analysts preserved.',
        });
        return;
      }

      sendJson(res, 503, {
        ok: false,
        error: 'Database is not configured on the server.',
      });
    } catch (err: unknown) {
      sendJson(res, 500, {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to clear applications from database.',
      });
    }
    return;
  }

  sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
}
