import type { IncomingMessage, ServerResponse } from 'node:http';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { Pool } from 'pg';
import type {
  AnalystProfile,
  DocumentAttachment,
  SupplementarySubmission,
} from '../src/types/grant.ts';
import { DEFAULT_MRANTI_ANALYSTS } from '../src/constants/defaultAnalysts.ts';
import { pickBalancedAnalystReviewers } from '../src/services/reviewerAssignment.ts';
import {
  buildForm1ApplicationInput,
  buildForm2SupplementaryPayload,
  extractIncomingApplicationId,
  extractJotformRawAnswers,
  isJotformForm2Submission,
} from '../src/services/jotformParser.ts';
import { sendGoogleChatNotification } from './googleChatNotifier.ts';
import { inferOriginFromRequest } from './notifyChatHandler.ts';
import { createReviewTokenPair } from '../src/services/reviewTokens.ts';

const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB cap

let pgPool: Pool | null = null;

function getPgPool(): Pool | null {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (!dbUrl) return null;
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: dbUrl,
      ssl: dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1') ? false : { rejectUnauthorized: false },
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

function readRawBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const existingBody = (req as any).body;
    if (existingBody !== undefined && existingBody !== null && typeof existingBody === 'object' && !Buffer.isBuffer(existingBody)) {
      resolve(Buffer.from(JSON.stringify(existingBody), 'utf8'));
      return;
    }
    if (typeof existingBody === 'string') {
      resolve(Buffer.from(existingBody, 'utf8'));
      return;
    }

    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Webhook payload exceeds 2 MB limit.'));
        req.destroy();
        return;
      }
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseMultipartFormData(raw: string, contentType: string): Record<string, any> {
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  const boundary = match?.[1] || match?.[2];
  if (!boundary) return {};

  const result: Record<string, any> = {};
  const parts = raw.split(`--${boundary}`);

  for (const part of parts) {
    if (!part || part === '--\r\n' || part === '--' || part.trim() === '--') continue;
    const headerEnd = part.indexOf('\r\n\r\n');
    const altEnd = headerEnd === -1 ? part.indexOf('\n\n') : headerEnd;
    if (altEnd === -1) continue;

    const sepLen = headerEnd !== -1 ? 4 : 2;
    const headersBlock = part.slice(0, altEnd);
    let value = part.slice(altEnd + sepLen);
    if (value.endsWith('\r\n')) value = value.slice(0, -2);
    else if (value.endsWith('\n')) value = value.slice(0, -1);

    const nameMatch = headersBlock.match(/name="([^"]+)"/i);
    if (!nameMatch) continue;
    const fieldName = nameMatch[1];

    // If rawRequest is JSON string, parse it cleanly
    if (fieldName === 'rawRequest') {
      try {
        result[fieldName] = JSON.parse(value);
      } catch {
        result[fieldName] = value;
      }
    } else {
      result[fieldName] = value;
    }
  }

  return result;
}

function normalizeParsedObject(obj: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = { ...obj };
  if (typeof out.rawRequest === 'string') {
    try {
      out.rawRequest = JSON.parse(out.rawRequest);
    } catch {
      // keep raw string if not JSON
    }
  }
  return out;
}

function parseWebhookBody(rawBuf: Buffer, contentType: string): Record<string, any> {
  const text = rawBuf.toString('utf8').trim();
  if (!text) return {};

  const lowerCt = (contentType || '').toLowerCase();
  if (lowerCt.includes('multipart/form-data')) {
    return parseMultipartFormData(rawBuf.toString('utf8'), contentType);
  }
  if (lowerCt.includes('application/x-www-form-urlencoded')) {
    const params = new URLSearchParams(text);
    const obj: Record<string, any> = {};
    for (const [k, v] of params.entries()) {
      obj[k] = v;
    }
    return normalizeParsedObject(obj);
  }

  try {
    return normalizeParsedObject(JSON.parse(text));
  } catch {
    // Attempt URL-encoded fallback if Jotform omitted Content-Type
    if (text.includes('rawRequest=') || text.includes('submissionID=')) {
      const params = new URLSearchParams(text);
      const obj: Record<string, any> = {};
      for (const [k, v] of params.entries()) {
        obj[k] = v;
      }
      return normalizeParsedObject(obj);
    }
    throw new Error('Unsupported or malformed webhook payload format.');
  }
}

function verifyWebhookSecret(req: IncomingMessage): boolean {
  const configuredSecret = process.env.JOTFORM_WEBHOOK_SECRET?.trim();
  if (!configuredSecret) return true;

  const headerSecret = String(req.headers['x-jotform-webhook-secret'] || '').trim();
  let queryToken = '';
  try {
    const urlObj = new URL(req.url || '/', 'http://localhost');
    queryToken = (
      urlObj.searchParams.get('token') ||
      urlObj.searchParams.get('secret') ||
      ''
    ).trim();
  } catch {
    queryToken = '';
  }

  const candidate = headerSecret || queryToken;
  if (!candidate) return false;

  const expectedBuf = Buffer.from(configuredSecret, 'utf8');
  const candidateBuf = Buffer.from(candidate, 'utf8');
  if (expectedBuf.length !== candidateBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, candidateBuf);
}

function sendJson(res: ServerResponse, statusCode: number, body: Record<string, any>) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

async function saveViaSupabaseClient(
  payload: any,
  rawAnswers: Record<string, any>,
  incomingAppId?: string,
  appBaseUrl?: string
): Promise<{
  applicationId: string;
  isForm2: boolean;
  companyName: string;
  productName: string;
  documentsCount: number;
  assignedReviewer1Id?: string;
  assignedReviewer2Id?: string;
}> {
  const client = getServerSupabaseClient();
  if (!client) {
    throw new Error('Supabase client is not configured on server.');
  }

  const isForm2 = isJotformForm2Submission(payload, rawAnswers, incomingAppId);

  if (isForm2 && incomingAppId) {
    const { data: existingRows, error: findErr } = await client
      .from('applications')
      .select('id, status, documents, supplementary_submissions, analyst_notes, assigned_analyst_name, product_name, company_id')
      .ilike('id', incomingAppId)
      .limit(1);

    if (findErr) throw new Error(`Supabase query failed: ${findErr.message}`);
    const existing = existingRows?.[0];

    if (existing) {
      const { supplementaryItem, newDocs } = buildForm2SupplementaryPayload(payload, rawAnswers);
      const existingDocs: DocumentAttachment[] = Array.isArray(existing.documents)
        ? existing.documents
        : [];
      const existingSupp: SupplementarySubmission[] = Array.isArray(
        existing.supplementary_submissions
      )
        ? existing.supplementary_submissions
        : [];

      const nextStatus =
        existing.status === 'shortlisted' || existing.status === 'screening'
          ? 'analyst_due_diligence'
          : existing.status;

      const noteLine = `[${new Date().toLocaleDateString()}] Form 2 Received via Jotform Webhook: Market traction & future plans submitted.`;
      const nextNotes = existing.analyst_notes
        ? `${existing.analyst_notes}\n${noteLine}`
        : noteLine;

      const mergedDocs = [...existingDocs, ...newDocs];

      const { error: updateErr } = await client
        .from('applications')
        .update({
          documents: mergedDocs,
          supplementary_submissions: [...existingSupp, supplementaryItem],
          status: nextStatus,
          analyst_notes: nextNotes,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id);

      if (updateErr) throw new Error(`Supabase update failed: ${updateErr.message}`);

      if (newDocs.length > 0) {
        await client.from('application_documents').insert(
          newDocs.map((d) => ({
            application_id: existing.id,
            file_name: d.name,
            file_type: d.type,
            file_size: d.size,
            file_url: d.url || '',
            storage_provider: 'jotform',
          }))
        );
      }

      let companyName = 'Applicant Company';
      if (existing.company_id) {
        const { data: comp } = await client
          .from('companies')
          .select('name')
          .eq('id', existing.company_id)
          .maybeSingle();
        if (comp?.name) companyName = comp.name;
      }

      await client.from('email_notifications').insert({
        id: `email-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        application_id: existing.id,
        company_name: companyName,
        recipient_email: 'analyst@mranti.my',
        recipient_name: existing.assigned_analyst_name || 'Lead Grant Analyst',
        recipient_role: 'analyst',
        subject: `Stage 2 Due Diligence Form Submitted: ${companyName} [${existing.id}]`,
        body: `Stage 2 Form 2 submission received via Jotform Webhook for Application ID ${existing.id}.`,
        template_type: 'SHORTLIST_ANALYST_ALERT',
        status: 'delivered',
      });

      try {
        await sendGoogleChatNotification({
          event: 'form2_received',
          applicationId: existing.id,
          companyName,
          productName: existing.product_name || 'Grant Application',
          appUrl: appBaseUrl,
        });
      } catch {
        // Never fail Jotform webhook response if Google Chat is unavailable
      }

      return {
        applicationId: existing.id,
        isForm2: true,
        companyName,
        productName: existing.product_name || 'Grant Application',
        documentsCount: mergedDocs.length,
      };
    }
  }

  // Form 1 Intake Flow
  const form1 = buildForm1ApplicationInput(payload, rawAnswers, incomingAppId);
  const appId = (form1.id && form1.id.trim()) || `CRG-2026-${Date.now().toString().slice(-5)}`;

  // Upsert company by SSM number
  const { data: companyRow, error: companyErr } = await client
    .from('companies')
    .upsert(
      {
        name: form1.company.name,
        ssm_number: form1.company.ssmNumber,
        incorporation_year: form1.company.incorporationYear,
        state: form1.company.state,
        city: form1.company.city,
        annual_turnover: form1.company.annualTurnover,
        turnover_tier: form1.company.turnoverTier,
        paid_up_capital: form1.company.paidUpCapital,
        employee_count: form1.company.employeeCount,
        sector: form1.company.sector,
        industry: form1.company.industry || null,
        organization_category: form1.company.organizationCategory || null,
        incorporation_date: form1.company.incorporationDate || null,
        bumiputera_status: form1.company.bumiputeraStatus || null,
        ownership_data: {
          ...(form1.company.ownership || {}),
          registeredStateRaw: form1.company.registeredStateRaw,
        },
        website: form1.company.website || null,
        address: form1.company.address || null,
      },
      { onConflict: 'ssm_number' }
    )
    .select('id')
    .single();

  if (companyErr) throw new Error(`Supabase company upsert failed: ${companyErr.message}`);

  const { data: existingApp } = await client
    .from('applications')
    .select('id, status, supplementary_submissions, assigned_reviewer_1_id, assigned_reviewer_2_id, form_data')
    .ilike('id', appId)
    .maybeSingle();

  const targetId = existingApp?.id || appId;

  // Fetch active analysts & existing review workloads for even auto-assignment (Reviewer 1 !== Reviewer 2)
  let analystPool: AnalystProfile[] = DEFAULT_MRANTI_ANALYSTS;
  try {
    let { data: analystRows, error: analystErr } = await client
      .from('analysts')
      .select('id, name, email, specialization, active_cases_count, is_active, google_chat_webhook_url')
      .order('id', { ascending: true });
    if (analystErr && analystErr.message.toLowerCase().includes('google_chat_webhook_url')) {
      const fallback = await client
        .from('analysts')
        .select('id, name, email, specialization, active_cases_count, is_active')
        .order('id', { ascending: true });
      analystRows = fallback.data as any;
      analystErr = fallback.error;
    }
    if (!analystErr && Array.isArray(analystRows) && analystRows.length > 0) {
      analystPool = analystRows.map((a: any) => ({
        id: a.id,
        name: a.name,
        email: a.email,
        specialization: a.specialization || 'MRANTI Grant Analyst',
        activeCasesCount: Number(a.active_cases_count || 0),
        isActive: a.is_active !== false,
        googleChatWebhookUrl: a.google_chat_webhook_url || undefined,
      }));
    }
  } catch {
    analystPool = DEFAULT_MRANTI_ANALYSTS;
  }

  const existingValidPair =
    existingApp?.assigned_reviewer_1_id &&
    existingApp?.assigned_reviewer_2_id &&
    existingApp.assigned_reviewer_1_id !== existingApp.assigned_reviewer_2_id;

  let assignedReviewer1Id = existingApp?.assigned_reviewer_1_id || '';
  let assignedReviewer2Id = existingApp?.assigned_reviewer_2_id || '';

  if (!existingValidPair) {
    const { data: appReviewerRows } = await client
      .from('applications')
      .select('id, assigned_reviewer_1_id, assigned_reviewer_2_id')
      .neq('id', targetId);

    const balanced = pickBalancedAnalystReviewers(analystPool, appReviewerRows || []);
    assignedReviewer1Id = balanced.reviewer1Id;
    assignedReviewer2Id = balanced.reviewer2Id;
  }

  const existingPrescreening =
    existingApp?.form_data &&
    typeof existingApp.form_data === 'object' &&
    (existingApp.form_data as any).__prescreening
      ? (existingApp.form_data as any).__prescreening
      : {};
  const reviewTokens =
    existingPrescreening.reviewTokens?.r1 && existingPrescreening.reviewTokens?.r2
      ? existingPrescreening.reviewTokens
      : createReviewTokenPair();

  const mergedFormData = {
    ...(form1.formData || {}),
    __prescreening: {
      ...existingPrescreening,
      reviewTokens,
    },
  };

  const { error: appErr } = await client.from('applications').upsert(
    {
      id: targetId,
      company_id: companyRow.id,
      submission_source: 'jotform_webhook',
      jotform_submission_id: form1.jotformSubmissionId || null,
      status: existingApp?.status || form1.status,
      applicant_name: form1.applicant.fullName,
      applicant_designation: form1.applicant.designation,
      applicant_email: form1.applicant.email,
      applicant_phone: form1.applicant.phone,
      identification_no: form1.applicant.identificationNo,
      product_name: form1.technology.productName,
      tagline: form1.technology.tagline,
      trl_level: form1.technology.trlLevel,
      crl_level: form1.technology.crlValidation?.crlLevel || 5,
      product_description: form1.technology.productDescription,
      has_ip: form1.technology.hasIp !== 'Tidak',
      ip_owner: form1.technology.ipOwner || null,
      ip_status: form1.technology.ipStatus,
      production_readiness: form1.technology.productionReadiness,
      current_capacity: form1.technology.currentCapacity,
      trl_validation: form1.technology.trlValidation || {},
      crl_validation: form1.technology.crlValidation || {},
      target_market: form1.market.targetMarket,
      tam_sam_som: form1.market.tamSamSom,
      funding_requested: form1.market.fundingRequested,
      budget_allocation: form1.market.utilizationBreakdown || [],
      funding_justification: form1.market.justification || {},
      declarations: form1.declarations || {},
      revenue_model: form1.market.revenueModel,
      export_potential: form1.market.exportPotential,
      assigned_reviewer_1_id: assignedReviewer1Id || null,
      assigned_reviewer_2_id: assignedReviewer2Id || null,
      form_data: mergedFormData,
      supplementary_submissions: existingApp?.supplementary_submissions || [],
      documents: form1.documents || [],
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );

  if (appErr) throw new Error(`Supabase application upsert failed: ${appErr.message}`);

  if (form1.documents && form1.documents.length > 0 && !existingApp) {
    await client.from('application_documents').insert(
      form1.documents.map((d) => ({
        application_id: targetId,
        file_name: d.name,
        file_type: d.type,
        file_size: d.size,
        file_url: d.url || '',
        storage_provider: 'jotform',
      }))
    );
  }

  if (!existingApp) {
    const r1Obj = analystPool.find((a) => a.id === assignedReviewer1Id);
    const r2Obj = analystPool.find((a) => a.id === assignedReviewer2Id);

    const notificationsToInsert = [
      {
        id: `email-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        application_id: targetId,
        company_name: form1.company.name,
        recipient_email: form1.applicant.email,
        recipient_name: form1.applicant.fullName,
        recipient_role: 'applicant',
        subject: `Commercialize Grant Application Received: ${form1.company.name} [${targetId}]`,
        body: `Application ${targetId} received from Jotform 263282989040060 for ${form1.company.name}.`,
        template_type: 'SUBMISSION_CONFIRMATION',
        status: 'delivered',
      },
    ];

    if (r1Obj) {
      notificationsToInsert.push({
        id: `email-r1-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        application_id: targetId,
        company_name: form1.company.name,
        recipient_email: r1Obj.email,
        recipient_name: r1Obj.name,
        recipient_role: 'reviewer',
        subject: `[Auto-Assigned Form 1 Review] Reviewer 1: ${form1.company.name} (${targetId})`,
        body: `Dear ${r1Obj.name}, you have been evenly assigned as Reviewer 1 for Form 1 review of ${targetId} (${form1.company.name}).`,
        template_type: 'REVIEWER_ASSIGNMENT',
        status: 'delivered',
      });
    }

    if (r2Obj && r2Obj.id !== r1Obj?.id) {
      notificationsToInsert.push({
        id: `email-r2-${Date.now() + 1}-${Math.floor(Math.random() * 1000)}`,
        application_id: targetId,
        company_name: form1.company.name,
        recipient_email: r2Obj.email,
        recipient_name: r2Obj.name,
        recipient_role: 'reviewer',
        subject: `[Auto-Assigned Form 1 Review] Reviewer 2: ${form1.company.name} (${targetId})`,
        body: `Dear ${r2Obj.name}, you have been evenly assigned as Reviewer 2 for Form 1 review of ${targetId} (${form1.company.name}).`,
        template_type: 'REVIEWER_ASSIGNMENT',
        status: 'delivered',
      });
    }

    await client.from('email_notifications').insert(notificationsToInsert);

    try {
      await sendGoogleChatNotification({
        event: 'new_assignment',
        applicationId: targetId,
        companyName: form1.company.name,
        productName: form1.technology.productName,
        fundingRequested: form1.market.fundingRequested,
        trlLevel: form1.technology.trlLevel,
        crlLevel: form1.technology.crlValidation?.crlLevel,
        reviewer1: r1Obj
          ? {
              id: r1Obj.id,
              name: r1Obj.name,
              email: r1Obj.email,
              voted: false,
              webhookUrl: r1Obj.googleChatWebhookUrl,
              reviewToken: reviewTokens.r1,
            }
          : undefined,
        reviewer2: r2Obj
          ? {
              id: r2Obj.id,
              name: r2Obj.name,
              email: r2Obj.email,
              voted: false,
              webhookUrl: r2Obj.googleChatWebhookUrl,
              reviewToken: reviewTokens.r2,
            }
          : undefined,
        appUrl: appBaseUrl,
      });
    } catch {
      // Never fail Jotform webhook response if Google Chat is unavailable
    }
  }

  return {
    applicationId: targetId,
    isForm2: false,
    companyName: form1.company.name,
    productName: form1.technology.productName,
    documentsCount: form1.documents?.length || 0,
    assignedReviewer1Id,
    assignedReviewer2Id,
  };
}

async function saveViaDirectPostgres(
  payload: any,
  rawAnswers: Record<string, any>,
  incomingAppId?: string,
  appBaseUrl?: string
): Promise<{
  applicationId: string;
  isForm2: boolean;
  companyName: string;
  productName: string;
  documentsCount: number;
  assignedReviewer1Id?: string;
  assignedReviewer2Id?: string;
}> {
  const pool = getPgPool();
  if (!pool) throw new Error('DATABASE_URL is not configured on server.');

  const isForm2 = isJotformForm2Submission(payload, rawAnswers, incomingAppId);

  if (isForm2 && incomingAppId) {
    const res = await pool.query(
      `SELECT id, status, documents, supplementary_submissions, analyst_notes, assigned_analyst_name, product_name, company_id
       FROM applications WHERE LOWER(id) = LOWER($1) LIMIT 1`,
      [incomingAppId]
    );
    const existing = res.rows[0];
    if (existing) {
      const { supplementaryItem, newDocs } = buildForm2SupplementaryPayload(payload, rawAnswers);
      const existingDocs: DocumentAttachment[] = Array.isArray(existing.documents)
        ? existing.documents
        : [];
      const existingSupp: SupplementarySubmission[] = Array.isArray(
        existing.supplementary_submissions
      )
        ? existing.supplementary_submissions
        : [];

      const nextStatus =
        existing.status === 'shortlisted' || existing.status === 'screening'
          ? 'analyst_due_diligence'
          : existing.status;

      const noteLine = `[${new Date().toLocaleDateString()}] Form 2 Received via Jotform Webhook: Market traction & future plans submitted.`;
      const nextNotes = existing.analyst_notes
        ? `${existing.analyst_notes}\n${noteLine}`
        : noteLine;

      const mergedDocs = [...existingDocs, ...newDocs];

      await pool.query(
        `UPDATE applications
         SET documents = $1::jsonb,
             supplementary_submissions = $2::jsonb,
             status = $3,
             analyst_notes = $4,
             updated_at = NOW()
         WHERE id = $5`,
        [
          JSON.stringify(mergedDocs),
          JSON.stringify([...existingSupp, supplementaryItem]),
          nextStatus,
          nextNotes,
          existing.id,
        ]
      );

      for (const d of newDocs) {
        await pool.query(
          `INSERT INTO application_documents (application_id, file_name, file_type, file_size, file_url, storage_provider)
           VALUES ($1, $2, $3, $4, $5, 'jotform')`,
          [existing.id, d.name, d.type, d.size, d.url || '']
        );
      }

      try {
        await sendGoogleChatNotification({
          event: 'form2_received',
          applicationId: existing.id,
          companyName: 'Applicant Company',
          productName: existing.product_name || 'Grant Application',
          appUrl: appBaseUrl,
        });
      } catch {
        // silent
      }

      return {
        applicationId: existing.id,
        isForm2: true,
        companyName: 'Applicant Company',
        productName: existing.product_name || 'Grant Application',
        documentsCount: mergedDocs.length,
      };
    }
  }

  const form1 = buildForm1ApplicationInput(payload, rawAnswers, incomingAppId);
  const appId = (form1.id && form1.id.trim()) || `CRG-2026-${Date.now().toString().slice(-5)}`;

  const compRes = await pool.query(
    `INSERT INTO companies (
       name, ssm_number, incorporation_year, state, city, annual_turnover, turnover_tier,
       paid_up_capital, employee_count, sector, industry, organization_category, incorporation_date,
       bumiputera_status, ownership_data, website, address
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16,$17)
     ON CONFLICT (ssm_number) DO UPDATE SET
       name = EXCLUDED.name,
       state = EXCLUDED.state,
       industry = EXCLUDED.industry,
       organization_category = EXCLUDED.organization_category,
       ownership_data = EXCLUDED.ownership_data
     RETURNING id`,
    [
      form1.company.name,
      form1.company.ssmNumber,
      form1.company.incorporationYear,
      form1.company.state,
      form1.company.city,
      form1.company.annualTurnover,
      form1.company.turnoverTier,
      form1.company.paidUpCapital,
      form1.company.employeeCount,
      form1.company.sector,
      form1.company.industry || null,
      form1.company.organizationCategory || null,
      form1.company.incorporationDate || null,
      form1.company.bumiputeraStatus || null,
      JSON.stringify({
        ...(form1.company.ownership || {}),
        registeredStateRaw: form1.company.registeredStateRaw,
      }),
      form1.company.website || null,
      form1.company.address || null,
    ]
  );

  const companyId = compRes.rows[0].id;

  const existingAppRes = await pool.query(
    `SELECT id, assigned_reviewer_1_id, assigned_reviewer_2_id, form_data
     FROM applications WHERE LOWER(id) = LOWER($1) LIMIT 1`,
    [appId]
  );
  const existingRow = existingAppRes.rows[0];
  const targetId = existingRow?.id || appId;

  let pgAnalysts: AnalystProfile[] = DEFAULT_MRANTI_ANALYSTS;
  try {
    let aRes;
    try {
      aRes = await pool.query(
        `SELECT id, name, email, specialization, active_cases_count, is_active, google_chat_webhook_url FROM analysts ORDER BY id ASC`
      );
    } catch {
      aRes = await pool.query(
        `SELECT id, name, email, specialization, active_cases_count, is_active FROM analysts ORDER BY id ASC`
      );
    }
    if (aRes.rows.length > 0) {
      pgAnalysts = aRes.rows.map((a: any) => ({
        id: a.id,
        name: a.name,
        email: a.email,
        specialization: a.specialization || 'MRANTI Grant Analyst',
        activeCasesCount: Number(a.active_cases_count || 0),
        isActive: a.is_active !== false,
        googleChatWebhookUrl: a.google_chat_webhook_url || undefined,
      }));
    }
  } catch {
    pgAnalysts = DEFAULT_MRANTI_ANALYSTS;
  }

  let pgReviewer1Id = existingRow?.assigned_reviewer_1_id || '';
  let pgReviewer2Id = existingRow?.assigned_reviewer_2_id || '';
  if (!pgReviewer1Id || !pgReviewer2Id || pgReviewer1Id === pgReviewer2Id) {
    const appLoadRes = await pool.query(
      `SELECT id, assigned_reviewer_1_id, assigned_reviewer_2_id FROM applications WHERE id <> $1`,
      [targetId]
    );
    const balanced = pickBalancedAnalystReviewers(pgAnalysts, appLoadRes.rows);
    pgReviewer1Id = balanced.reviewer1Id;
    pgReviewer2Id = balanced.reviewer2Id;
  }

  const pgExistingPrescreening =
    existingRow?.form_data &&
    typeof existingRow.form_data === 'object' &&
    existingRow.form_data.__prescreening
      ? existingRow.form_data.__prescreening
      : {};
  const pgReviewTokens =
    pgExistingPrescreening.reviewTokens?.r1 && pgExistingPrescreening.reviewTokens?.r2
      ? pgExistingPrescreening.reviewTokens
      : createReviewTokenPair();

  const pgMergedFormData = {
    ...(form1.formData || {}),
    __prescreening: {
      ...pgExistingPrescreening,
      reviewTokens: pgReviewTokens,
    },
  };

  await pool.query(
    `INSERT INTO applications (
       id, company_id, submission_source, jotform_submission_id, status,
       applicant_name, applicant_designation, applicant_email, applicant_phone, identification_no,
       product_name, tagline, trl_level, crl_level, product_description, has_ip, ip_owner, ip_status,
       production_readiness, current_capacity, trl_validation, crl_validation,
       target_market, tam_sam_som, funding_requested, budget_allocation, funding_justification,
       declarations, revenue_model, export_potential, assigned_reviewer_1_id, assigned_reviewer_2_id,
       form_data, documents
     ) VALUES (
       $1,$2,'jotform_webhook',$3,$4,$5,$6,$7,$8,$9,
       $10,$11,$12,$13,$14,$15,$16,$17,
       $18,$19,$20::jsonb,$21::jsonb,
       $22,$23,$24,$25::jsonb,$26::jsonb,
       $27::jsonb,$28,$29,$30,$31,
       $32::jsonb,$33::jsonb
     )
     ON CONFLICT (id) DO UPDATE SET
       jotform_submission_id = EXCLUDED.jotform_submission_id,
       applicant_name = EXCLUDED.applicant_name,
       applicant_email = EXCLUDED.applicant_email,
       product_name = EXCLUDED.product_name,
       trl_level = EXCLUDED.trl_level,
       crl_level = EXCLUDED.crl_level,
       funding_requested = EXCLUDED.funding_requested,
       budget_allocation = EXCLUDED.budget_allocation,
       funding_justification = EXCLUDED.funding_justification,
       declarations = EXCLUDED.declarations,
       form_data = EXCLUDED.form_data,
       documents = EXCLUDED.documents,
       updated_at = NOW()`,
    [
      targetId,
      companyId,
      form1.jotformSubmissionId || null,
      form1.status,
      form1.applicant.fullName,
      form1.applicant.designation,
      form1.applicant.email,
      form1.applicant.phone,
      form1.applicant.identificationNo,
      form1.technology.productName,
      form1.technology.tagline,
      form1.technology.trlLevel,
      form1.technology.crlValidation?.crlLevel || 5,
      form1.technology.productDescription,
      form1.technology.hasIp !== 'Tidak',
      form1.technology.ipOwner || null,
      form1.technology.ipStatus,
      form1.technology.productionReadiness,
      form1.technology.currentCapacity,
      JSON.stringify(form1.technology.trlValidation || {}),
      JSON.stringify(form1.technology.crlValidation || {}),
      form1.market.targetMarket,
      form1.market.tamSamSom,
      form1.market.fundingRequested,
      JSON.stringify(form1.market.utilizationBreakdown || []),
      JSON.stringify(form1.market.justification || {}),
      JSON.stringify(form1.declarations || {}),
      form1.market.revenueModel,
      form1.market.exportPotential,
      pgReviewer1Id || null,
      pgReviewer2Id || null,
      JSON.stringify(pgMergedFormData),
      JSON.stringify(form1.documents || []),
    ]
  );

  if (!existingRow) {
    const r1Obj = pgAnalysts.find((a) => a.id === pgReviewer1Id);
    const r2Obj = pgAnalysts.find((a) => a.id === pgReviewer2Id);
    try {
      await sendGoogleChatNotification({
        event: 'new_assignment',
        applicationId: targetId,
        companyName: form1.company.name,
        productName: form1.technology.productName,
        fundingRequested: form1.market.fundingRequested,
        trlLevel: form1.technology.trlLevel,
        crlLevel: form1.technology.crlValidation?.crlLevel,
        reviewer1: r1Obj
          ? {
              id: r1Obj.id,
              name: r1Obj.name,
              email: r1Obj.email,
              voted: false,
              webhookUrl: r1Obj.googleChatWebhookUrl,
              reviewToken: pgReviewTokens.r1,
            }
          : undefined,
        reviewer2: r2Obj
          ? {
              id: r2Obj.id,
              name: r2Obj.name,
              email: r2Obj.email,
              voted: false,
              webhookUrl: r2Obj.googleChatWebhookUrl,
              reviewToken: pgReviewTokens.r2,
            }
          : undefined,
        appUrl: appBaseUrl,
      });
    } catch {
      // silent
    }
  }

  return {
    applicationId: targetId,
    isForm2: false,
    companyName: form1.company.name,
    productName: form1.technology.productName,
    documentsCount: form1.documents?.length || 0,
    assignedReviewer1Id: pgReviewer1Id,
    assignedReviewer2Id: pgReviewer2Id,
  };
}

export async function handleJotformWebhookNodeRequest(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'GET') {
    const hasSupabase = Boolean(getServerSupabaseClient());
    const hasPg = Boolean(process.env.DATABASE_URL?.trim());
    sendJson(res, 200, {
      ok: true,
      endpoint: '/api/jotform-webhook',
      ready: hasSupabase || hasPg,
      storageBackend: hasSupabase ? 'supabase_rest' : hasPg ? 'postgres_direct' : 'unconfigured',
      message:
        hasSupabase || hasPg
          ? 'Jotform webhook endpoint is live and connected to Supabase.'
          : 'Webhook endpoint is running, but server environment variables (VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY or DATABASE_URL) are not set yet.',
    });
    return;
  }

  if (method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed. Use POST for Jotform webhooks.' });
    return;
  }

  if (!verifyWebhookSecret(req)) {
    sendJson(res, 401, { ok: false, error: 'Invalid webhook secret token.' });
    return;
  }

  try {
    const existingBody = (req as any).body;
    let payload: Record<string, any>;
    if (
      existingBody !== undefined &&
      existingBody !== null &&
      typeof existingBody === 'object' &&
      !Buffer.isBuffer(existingBody)
    ) {
      payload = normalizeParsedObject(existingBody);
    } else {
      const rawBuf = await readRawBody(req);
      const contentType = String(req.headers['content-type'] || '');
      payload = parseWebhookBody(rawBuf, contentType);
    }
    const rawAnswers = extractJotformRawAnswers(payload);
    const incomingAppId = extractIncomingApplicationId(payload, rawAnswers);

    const supabaseClient = getServerSupabaseClient();
    const pgConfigured = Boolean(process.env.DATABASE_URL?.trim());
    const appBaseUrl = inferOriginFromRequest(req);

    if (supabaseClient) {
      const saved = await saveViaSupabaseClient(payload, rawAnswers, incomingAppId, appBaseUrl);
      sendJson(res, 200, {
        ok: true,
        persistedTo: 'supabase',
        ...saved,
      });
      return;
    }

    if (pgConfigured) {
      const saved = await saveViaDirectPostgres(payload, rawAnswers, incomingAppId, appBaseUrl);
      sendJson(res, 200, {
        ok: true,
        persistedTo: 'postgresql',
        ...saved,
      });
      return;
    }

    // Parse anyway so caller can verify payload mapping, and return clear 503 diagnostic
    const form1Preview = buildForm1ApplicationInput(payload, rawAnswers, incomingAppId);
    sendJson(res, 503, {
      ok: false,
      persistedTo: 'none',
      parsedApplicationId: incomingAppId || null,
      companyName: form1Preview.company.name,
      error:
        'Server database environment variables are missing. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (or DATABASE_URL) in Vercel Environment Variables / Secrets.',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected webhook error';
    sendJson(res, 400, { ok: false, error: message });
  }
}
