import {
  GrantApplication,
  GrantStatus,
  EmailNotification,
  AnalystPrescreeningVote,
  PrescreeningChecklist,
  PrescreeningVoteOption,
  PrescreeningOutcome,
  TRLLevel,
  CRLLevel,
  OrganizationCategory,
  IndustrySector,
  MalaysianState,
  TurnoverTier,
  AnalystProfile,
  IPStatus,
} from '../types/grant';
import {
  INITIAL_APPLICATIONS,
  INITIAL_NOTIFICATIONS,
  MOCK_ANALYSTS,
} from '../data/mockData';
import { getSupabaseClient, isSupabaseConfigured } from './supabase';
import { evaluatePrescreeningOutcome } from './prescreeningOutcome';
import {
  buildForm1ApplicationInput,
  buildForm2SupplementaryPayload,
  extractIncomingApplicationId,
  extractJotformRawAnswers,
  isJotformForm2Submission,
} from './jotformParser';
import {
  pickBalancedAnalystReviewers,
  resolveReviewerIdentity,
} from './reviewerAssignment';
import {
  createReviewTokenPair,
  generateReviewerToken,
  type ReviewTokenPair,
} from './reviewTokens';
import { validateGoogleChatWebhookUrl } from './googleChatWebhook';

const STORAGE_KEYS = {
  APPLICATIONS: 'crg_grant_applications_v1',
  NOTIFICATIONS: 'crg_grant_notifications_v1',
  ANALYSTS: 'crg_grant_analysts_v1',
};

export class GrantStore {
  static getApplications(): GrantApplication[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.APPLICATIONS);
      if (data) {
        const parsed: GrantApplication[] = JSON.parse(data);
        let needsSave = false;
        const crg101 = parsed.find((a) => a.id === 'CRG-2026-0101');
        if (crg101 && (!crg101.supplementarySubmissions || crg101.supplementarySubmissions.length === 0)) {
          const initial101 = INITIAL_APPLICATIONS.find((a) => a.id === 'CRG-2026-0101');
          if (initial101) {
            crg101.supplementarySubmissions = initial101.supplementarySubmissions;
            crg101.formData = initial101.formData;
            needsSave = true;
          }
        }
        // Ensure criterionRemarks & Form 1 263282989040060 fields exist on existing localStorage records
        parsed.forEach((app) => {
          const initApp = INITIAL_APPLICATIONS.find((i) => i.id === app.id);
          if (initApp) {
            if (!app.company.ownership && initApp.company.ownership) {
              app.company.organizationCategory = initApp.company.organizationCategory;
              app.company.incorporationDate = initApp.company.incorporationDate;
              app.company.registeredStateRaw = initApp.company.registeredStateRaw;
              app.company.industry = initApp.company.industry;
              app.company.bumiputeraStatus = initApp.company.bumiputeraStatus;
              app.company.ownership = initApp.company.ownership;
              needsSave = true;
            }
            if (!app.technology.trlValidation && initApp.technology.trlValidation) {
              app.technology.hasIp = initApp.technology.hasIp;
              app.technology.ipOwner = initApp.technology.ipOwner;
              app.technology.trlValidation = initApp.technology.trlValidation;
              app.technology.crlValidation = initApp.technology.crlValidation;
              needsSave = true;
            }
            if (!app.market.justification && initApp.market.justification) {
              app.market.utilizationBreakdown = initApp.market.utilizationBreakdown;
              app.market.justification = initApp.market.justification;
              needsSave = true;
            }
            if (!app.declarations && initApp.declarations) {
              app.declarations = initApp.declarations;
              needsSave = true;
            }
          }
          if (app.documents && app.documents.some((d) => d.section === 'Company Stamp (Section F)')) {
            app.documents = app.documents.map((d) =>
              d.section === 'Company Stamp (Section F)'
                ? { ...d, section: 'Company Stamp (Section G)' as const }
                : d
            );
            needsSave = true;
          }
          if (app.assignedAnalystName === 'Nurul Huda Binti Azman') {
            app.assignedAnalystName = 'Muhammad Hafiz Hamzah';
            needsSave = true;
          } else if (app.assignedAnalystName === 'Marcus Lee Wei Jun') {
            app.assignedAnalystName = 'Nur Alya Batrisya Ismail';
            needsSave = true;
          }
          if ((app.status as string) === 'scoring_review') {
            app.status = 'prescreening_review';
            needsSave = true;
          }
          if (app.assignedReviewers?.some((rid) => rid.startsWith('rev-'))) {
            const legacyMap: Record<string, { id: string; name: string }> = {
              'rev-01': { id: 'ana-01', name: 'Muhammad Hafiz Hamzah' },
              'rev-02': { id: 'ana-02', name: 'Nur Alya Batrisya Ismail' },
              'rev-03': { id: 'ana-03', name: 'Badzlan Aiman Khan Beramkhan' },
              'rev-04': { id: 'ana-04', name: 'Suriana Hamzah' },
            };
            const mappedR1 = legacyMap[app.assignedReviewers[0]]?.id || initApp?.assignedReviewers?.[0] || 'ana-01';
            let mappedR2 = legacyMap[app.assignedReviewers[1]]?.id || initApp?.assignedReviewers?.[1] || 'ana-02';
            if (mappedR2 === mappedR1) {
              mappedR2 = mappedR1 === 'ana-01' ? 'ana-02' : 'ana-01';
            }
            app.assignedReviewers = [mappedR1, mappedR2];
            if (app.reviewer1Vote && legacyMap[app.reviewer1Vote.reviewerId]) {
              const repl = legacyMap[app.reviewer1Vote.reviewerId];
              app.reviewer1Vote.reviewerId = repl.id;
              app.reviewer1Vote.reviewerName = repl.name;
            }
            if (app.reviewer2Vote && legacyMap[app.reviewer2Vote.reviewerId]) {
              const repl = legacyMap[app.reviewer2Vote.reviewerId];
              app.reviewer2Vote.reviewerId = repl.id;
              app.reviewer2Vote.reviewerName = repl.name;
            }
            needsSave = true;
          }
          if (!app.reviewTokens?.r1 || !app.reviewTokens?.r2) {
            app.reviewTokens = {
              r1: app.reviewTokens?.r1 || generateReviewerToken(1),
              r2: app.reviewTokens?.r2 || generateReviewerToken(2),
            };
            needsSave = true;
          }
        });
        if (needsSave) {
          this.saveApplications(parsed);
        }
        return parsed;
      }
    } catch (e) {
      console.warn('Failed to parse applications from storage, using initial data', e);
    }
    this.saveApplications(INITIAL_APPLICATIONS);
    return INITIAL_APPLICATIONS;
  }

  static saveApplications(apps: GrantApplication[]) {
    try {
      localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(apps));
    } catch (e) {
      console.error('Failed to save applications to storage', e);
    }
  }

  static async syncApplicationToSupabase(app: GrantApplication): Promise<boolean> {
    if (!isSupabaseConfigured()) return false;
    const client = getSupabaseClient();
    if (!client) return false;

    try {
      const { data: companyRow, error: compErr } = await client
        .from('companies')
        .upsert(
          {
            name: app.company.name,
            ssm_number: app.company.ssmNumber,
            incorporation_year: app.company.incorporationYear,
            state: app.company.state,
            city: app.company.city,
            annual_turnover: app.company.annualTurnover,
            turnover_tier: app.company.turnoverTier,
            paid_up_capital: app.company.paidUpCapital,
            employee_count: app.company.employeeCount,
            sector: app.company.sector,
            industry: app.company.industry || null,
            organization_category: app.company.organizationCategory || null,
            incorporation_date: app.company.incorporationDate || null,
            bumiputera_status: app.company.bumiputeraStatus || null,
            ownership_data: {
              ...(app.company.ownership || {}),
              registeredStateRaw: app.company.registeredStateRaw,
            },
            website: app.company.website || null,
            address: app.company.address || null,
          },
          { onConflict: 'ssm_number' }
        )
        .select('id')
        .single();

      if (compErr) {
        console.warn('Supabase company upsert failed:', compErr.message);
        return false;
      }

      const formDataToPersist = {
        ...(app.formData || {}),
        __prescreening: {
          reviewer1Vote: app.reviewer1Vote || null,
          reviewer2Vote: app.reviewer2Vote || null,
          prescreeningOutcome: app.prescreeningOutcome || 'pending',
          rejectionReason: app.rejectionReason || null,
          reviewTokens: app.reviewTokens || createReviewTokenPair(),
        },
      };

      const { error: appErr } = await client.from('applications').upsert(
        {
          id: app.id,
          company_id: companyRow.id,
          submission_source: app.submissionSource,
          jotform_submission_id: app.jotformSubmissionId || null,
          status: app.status,
          applicant_name: app.applicant.fullName,
          applicant_designation: app.applicant.designation,
          applicant_email: app.applicant.email,
          applicant_phone: app.applicant.phone,
          identification_no: app.applicant.identificationNo,
          product_name: app.technology.productName,
          tagline: app.technology.tagline,
          trl_level: app.technology.trlLevel,
          crl_level: app.technology.crlValidation?.crlLevel || 5,
          product_description: app.technology.productDescription,
          has_ip: app.technology.hasIp !== 'Tidak',
          ip_owner: app.technology.ipOwner || null,
          ip_status: app.technology.ipStatus,
          production_readiness: app.technology.productionReadiness,
          current_capacity: app.technology.currentCapacity,
          trl_validation: app.technology.trlValidation || {},
          crl_validation: app.technology.crlValidation || {},
          target_market: app.market.targetMarket,
          tam_sam_som: app.market.tamSamSom,
          funding_requested: app.market.fundingRequested,
          budget_allocation: app.market.utilizationBreakdown || [],
          funding_justification: app.market.justification || {},
          declarations: app.declarations || {},
          revenue_model: app.market.revenueModel,
          export_potential: app.market.exportPotential,
          assigned_reviewer_1_id: app.assignedReviewers?.[0] || null,
          assigned_reviewer_2_id: app.assignedReviewers?.[1] || null,
          assigned_analyst_id: app.assignedAnalystId || null,
          assigned_analyst_name: app.assignedAnalystName || null,
          analyst_notes: app.analystNotes || null,
          form_data: formDataToPersist,
          supplementary_submissions: app.supplementarySubmissions || [],
          documents: app.documents || [],
          committee_decision: app.committeeDecision || null,
          updated_at: app.updatedAt || new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

      if (appErr) {
        console.warn('Supabase application upsert failed:', appErr.message);
        return false;
      }

      return true;
    } catch (e) {
      console.warn('Failed to sync application to Supabase:', e);
      return false;
    }
  }

  static async syncNotificationToSupabase(email: EmailNotification): Promise<void> {
    if (!isSupabaseConfigured()) return;
    const client = getSupabaseClient();
    if (!client) return;
    try {
      await client.from('email_notifications').upsert(
        {
          id: email.id,
          application_id: email.applicationId,
          company_name: email.companyName,
          recipient_email: email.recipientEmail,
          recipient_name: email.recipientName,
          recipient_role: email.recipientRole,
          subject: email.subject,
          body: email.body,
          template_type: email.templateType,
          sent_at: email.sentAt,
          status: email.status,
        },
        { onConflict: 'id' }
      );
    } catch (e) {
      console.warn('Failed to sync email notification to Supabase:', e);
    }
  }

  static async syncApplicationsFromSupabase(): Promise<{
    applications: GrantApplication[];
    notifications: EmailNotification[];
    syncedFromDb: boolean;
    dbCount: number;
    error?: string;
  }> {
    const localApps = this.getApplications();
    const localNotes = this.getNotifications();

    let dbRows: any[] = [];
    let nextNotes = localNotes;
    let dbReached = false;
    let lastError: string | undefined;

    try {
      const client = isSupabaseConfigured() ? getSupabaseClient() : null;
      if (client) {
        const [appsRes, notesRes] = await Promise.all([
          client
            .from('applications')
            .select('*, company:companies(*)')
            .order('created_at', { ascending: false }),
          client
            .from('email_notifications')
            .select('*')
            .order('sent_at', { ascending: false })
            .limit(100),
        ]);

        if (!appsRes.error) {
          dbReached = true;
          dbRows = appsRes.data || [];
          if (!notesRes.error && Array.isArray(notesRes.data)) {
            nextNotes = notesRes.data.map((n: any) => ({
              id: n.id,
              applicationId: n.application_id,
              companyName: n.company_name,
              recipientEmail: n.recipient_email,
              recipientName: n.recipient_name,
              recipientRole: n.recipient_role,
              subject: n.subject,
              body: n.body,
              templateType: n.template_type,
              sentAt: n.sent_at,
              status: n.status || 'delivered',
            }));
            this.saveNotifications(nextNotes);
          }
        } else {
          lastError = appsRes.error.message;
        }
      }

      // Server API fallback (uses server-side Supabase/PostgreSQL credentials)
      if (!dbReached && typeof window !== 'undefined') {
        try {
          const resp = await fetch('/api/applications', { method: 'GET' });
          if (resp.ok) {
            const payload = await resp.json();
            if (payload?.ok) {
              dbReached = true;
              dbRows = Array.isArray(payload.applications) ? payload.applications : [];
              if (Array.isArray(payload.notifications)) {
                nextNotes = payload.notifications.map((n: any) => ({
                  id: n.id,
                  applicationId: n.application_id,
                  companyName: n.company_name,
                  recipientEmail: n.recipient_email,
                  recipientName: n.recipient_name,
                  recipientRole: n.recipient_role,
                  subject: n.subject,
                  body: n.body,
                  templateType: n.template_type,
                  sentAt: n.sent_at,
                  status: n.status || 'delivered',
                }));
                this.saveNotifications(nextNotes);
              }
            }
          }
        } catch {
          // ignore server fallback error if offline
        }
      }

      if (!dbReached) {
        return {
          applications: localApps,
          notifications: localNotes,
          syncedFromDb: false,
          dbCount: 0,
          error: lastError,
        };
      }

      if (dbRows.length === 0) {
        this.saveApplications([]);
        return {
          applications: [],
          notifications: nextNotes,
          syncedFromDb: true,
          dbCount: 0,
        };
      }

      const mappedApps: GrantApplication[] = dbRows.map((row: any) => {
        const comp = row.company || {};
        const ownership = comp.ownership_data || {};
        const fallbackPair = pickBalancedAnalystReviewers(this.getAnalysts(), dbRows);
        const r1Id = row.assigned_reviewer_1_id || fallbackPair.reviewer1Id;
        let r2Id = row.assigned_reviewer_2_id || fallbackPair.reviewer2Id;
        if (r2Id && r2Id === r1Id) {
          r2Id =
            fallbackPair.reviewer2Id && fallbackPair.reviewer2Id !== r1Id
              ? fallbackPair.reviewer2Id
              : fallbackPair.reviewer1Id !== r1Id
              ? fallbackPair.reviewer1Id
              : '';
        }

        const rawFormData = row.form_data && typeof row.form_data === 'object' ? { ...row.form_data } : {};
        const prescreeningMeta =
          rawFormData.__prescreening && typeof rawFormData.__prescreening === 'object'
            ? rawFormData.__prescreening
            : {};
        delete rawFormData.__prescreening;

        const r1Vote: AnalystPrescreeningVote | undefined = prescreeningMeta.reviewer1Vote || undefined;
        const r2Vote: AnalystPrescreeningVote | undefined = prescreeningMeta.reviewer2Vote || undefined;
        const evaluated = evaluatePrescreeningOutcome(r1Vote, r2Vote);
        const prescreeningOutcome: PrescreeningOutcome =
          prescreeningMeta.prescreeningOutcome || evaluated.outcome;

        const rawStatus = String(row.status || 'submitted');
        const normalizedStatus: GrantStatus =
          rawStatus === 'scoring_review'
            ? 'prescreening_review'
            : (rawStatus as GrantStatus);

        const trlLevel = (Number(row.trl_level) || 6) as TRLLevel;
        const crlLevel = (Number(row.crl_level) ||
          Number(row.crl_validation?.crlLevel) ||
          5) as CRLLevel;

        return {
          id: row.id,
          submissionSource:
            row.submission_source === 'jotform_webhook' ? 'jotform_webhook' : 'portal',
          jotformSubmissionId: row.jotform_submission_id || undefined,
          status: normalizedStatus,
          company: {
            name: comp.name || 'Applicant Organization',
            ssmNumber: comp.ssm_number || '-',
            incorporationYear: Number(comp.incorporation_year || 2022),
            incorporationDate: comp.incorporation_date || undefined,
            organizationCategory: (comp.organization_category ||
              'Syarikat Pemula (Startup)') as OrganizationCategory,
            state: (comp.state || 'Selangor') as MalaysianState,
            registeredStateRaw: ownership.registeredStateRaw || comp.state || 'Selangor',
            city: comp.city || comp.state || 'Kuala Lumpur',
            annualTurnover: Number(comp.annual_turnover || 0),
            turnoverTier: (comp.turnover_tier || '< RM500K') as TurnoverTier,
            paidUpCapital: Number(comp.paid_up_capital || 0),
            employeeCount: Number(comp.employee_count || 0),
            sector: (comp.sector || 'Deep Tech & AI') as IndustrySector,
            industry: comp.industry || undefined,
            website: comp.website || undefined,
            address: comp.address || '',
            bumiputeraStatus:
              comp.bumiputera_status === 'Tidak'
                ? 'Tidak'
                : comp.bumiputera_status === 'Ya'
                ? 'Ya'
                : undefined,
            ownership:
              ownership.malaysianIndividualPct !== undefined ? ownership : undefined,
          },
          applicant: {
            fullName: row.applicant_name || '',
            designation: row.applicant_designation || '',
            email: row.applicant_email || '',
            phone: row.applicant_phone || '',
            identificationNo: row.identification_no || '',
          },
          technology: {
            productName: row.product_name || 'Commercialization Project',
            tagline: row.tagline || '',
            trlLevel,
            productDescription: row.product_description || '',
            hasIp: row.has_ip === false ? 'Tidak' : 'Ya',
            ipOwner: row.ip_owner || undefined,
            ipStatus: (row.ip_status || 'None') as IPStatus,
            productionReadiness: row.production_readiness || '',
            currentCapacity: row.current_capacity || '',
            targetMilestones: Array.isArray(row.budget_allocation)
              ? row.budget_allocation
                  .filter((b: any) => b?.plannedActivities)
                  .map((b: any) => `${b.category}: ${b.plannedActivities}`)
              : [],
            trlValidation:
              row.trl_validation && Object.keys(row.trl_validation).length > 0
                ? row.trl_validation
                : undefined,
            crlValidation:
              row.crl_validation && Object.keys(row.crl_validation).length > 0
                ? { ...row.crl_validation, crlLevel }
                : undefined,
          },
          market: {
            targetMarket: row.target_market || '',
            targetCustomerProfile: '',
            tamSamSom: row.tam_sam_som || '',
            fundingRequested: Number(row.funding_requested || 0),
            utilizationBreakdown: Array.isArray(row.budget_allocation)
              ? row.budget_allocation
              : [],
            justification:
              row.funding_justification && Object.keys(row.funding_justification).length > 0
                ? row.funding_justification
                : undefined,
            revenueModel: row.revenue_model || '',
            exportPotential: Boolean(row.export_potential),
            exportTargetCountries: ['Singapore', 'Indonesia'],
          },
          documents: Array.isArray(row.documents) ? row.documents : [],
          declarations:
            row.declarations && Object.keys(row.declarations).length > 0
              ? row.declarations
              : undefined,
          assignedReviewers: [r1Id, r2Id],
          reviewTokens:
            prescreeningMeta.reviewTokens?.r1 && prescreeningMeta.reviewTokens?.r2
              ? (prescreeningMeta.reviewTokens as ReviewTokenPair)
              : createReviewTokenPair(),
          reviewer1Vote: r1Vote,
          reviewer2Vote: r2Vote,
          prescreeningOutcome,
          rejectionReason: prescreeningMeta.rejectionReason || undefined,
          assignedAnalystId: row.assigned_analyst_id || undefined,
          assignedAnalystName: row.assigned_analyst_name || undefined,
          analystNotes: row.analyst_notes || undefined,
          committeeDecision: row.committee_decision || undefined,
          formData: rawFormData,
          supplementarySubmissions: Array.isArray(row.supplementary_submissions)
            ? row.supplementary_submissions
            : [],
          createdAt: row.created_at || new Date().toISOString(),
          updatedAt: row.updated_at || new Date().toISOString(),
        };
      });

      this.saveApplications(mappedApps);
      return {
        applications: mappedApps,
        notifications: nextNotes,
        syncedFromDb: true,
        dbCount: mappedApps.length,
      };
    } catch (err: unknown) {
      return {
        applications: localApps,
        notifications: localNotes,
        syncedFromDb: false,
        dbCount: 0,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  static getAnalysts(): AnalystProfile[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.ANALYSTS);
      if (data) {
        const parsed: AnalystProfile[] = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const hasLegacyDemoOnly =
            parsed.some((a) => a.email === 'nurul.huda@mranti.my' || a.email === 'marcus.lee@mranti.my') &&
            !parsed.some((a) => a.email === 'muhammadhafiz.h@mranti.my');
          if (!hasLegacyDemoOnly) {
            return parsed.map((a) => ({
              ...a,
              isActive: a.isActive !== false,
            }));
          }
        }
      }
    } catch (e) {
      console.warn('Failed to parse analysts from storage, using defaults', e);
    }
    this.saveAnalysts(MOCK_ANALYSTS);
    return MOCK_ANALYSTS;
  }

  static saveAnalysts(analystsList: AnalystProfile[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.ANALYSTS, JSON.stringify(analystsList));
    } catch (e) {
      console.error('Failed to save analysts to storage', e);
    }
  }

  static async syncAnalystsFromSupabase(): Promise<{
    analysts: AnalystProfile[];
    syncedFromDb: boolean;
    error?: string;
  }> {
    const localList = this.getAnalysts();
    if (!isSupabaseConfigured()) {
      return { analysts: localList, syncedFromDb: false };
    }
    const client = getSupabaseClient();
    if (!client) {
      return { analysts: localList, syncedFromDb: false };
    }

    const mergeLocalWebhooks = (rows: AnalystProfile[]): AnalystProfile[] =>
      rows.map((row) => {
        if (row.googleChatWebhookUrl) return row;
        const localMatch = localList.find(
          (l) => l.id === row.id || l.email.toLowerCase() === row.email.toLowerCase()
        );
        return localMatch?.googleChatWebhookUrl
          ? { ...row, googleChatWebhookUrl: localMatch.googleChatWebhookUrl }
          : row;
      });

    try {
      let supportsWebhookCol = true;
      let { data, error } = await client
        .from('analysts')
        .select('id, name, email, specialization, active_cases_count, is_active, google_chat_webhook_url, created_at')
        .order('created_at', { ascending: true });

      if (error && error.message.toLowerCase().includes('google_chat_webhook_url')) {
        supportsWebhookCol = false;
        const fallback = await client
          .from('analysts')
          .select('id, name, email, specialization, active_cases_count, is_active, created_at')
          .order('created_at', { ascending: true });
        data = fallback.data as any;
        error = fallback.error;
      }

      if (error) {
        return { analysts: localList, syncedFromDb: false, error: error.message };
      }

      if (data && data.length > 0) {
        const mapped: AnalystProfile[] = data.map((row: any) => ({
          id: row.id,
          name: row.name,
          email: row.email,
          specialization: row.specialization || 'Commercial & Technical Due Diligence',
          activeCasesCount: Number(row.active_cases_count || 0),
          isActive: row.is_active !== false,
          googleChatWebhookUrl: row.google_chat_webhook_url || undefined,
          createdAt: row.created_at,
        }));
        const finalMapped = supportsWebhookCol ? mapped : mergeLocalWebhooks(mapped);
        this.saveAnalysts(finalMapped);
        return { analysts: finalMapped, syncedFromDb: true };
      }

      // If Supabase table exists and is empty, seed local analysts into it
      const seedRows = localList.map((a) => ({
        id: a.id,
        name: a.name,
        email: a.email,
        specialization: a.specialization,
        active_cases_count: a.activeCasesCount || 0,
        is_active: a.isActive !== false,
        ...(supportsWebhookCol ? { google_chat_webhook_url: a.googleChatWebhookUrl || null } : {}),
      }));
      const { error: upsertErr } = await client
        .from('analysts')
        .upsert(seedRows, { onConflict: 'email' });

      if (upsertErr) {
        return { analysts: localList, syncedFromDb: false, error: upsertErr.message };
      }

      return { analysts: localList, syncedFromDb: true };
    } catch (err: unknown) {
      return {
        analysts: localList,
        syncedFromDb: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  static async createAnalyst(input: {
    name: string;
    email: string;
    specialization?: string;
    googleChatWebhookUrl?: string;
  }): Promise<{
    analyst?: AnalystProfile;
    analysts: AnalystProfile[];
    syncedToSupabase: boolean;
    error?: string;
  }> {
    const cleanName = input.name.trim();
    const cleanEmail = input.email.trim().toLowerCase();
    const cleanSpec =
      (input.specialization || '').trim() || 'Commercial & Technical Due Diligence';
    const webhookCheck = validateGoogleChatWebhookUrl(input.googleChatWebhookUrl);

    const current = this.getAnalysts();
    if (!cleanName || !cleanEmail) {
      return { analysts: current, syncedToSupabase: false, error: 'Name and email are required.' };
    }
    if (!webhookCheck.valid) {
      return {
        analysts: current,
        syncedToSupabase: false,
        error: webhookCheck.error || 'Invalid Google Chat webhook URL.',
      };
    }
    if (current.some((a) => a.email.toLowerCase() === cleanEmail)) {
      return {
        analysts: current,
        syncedToSupabase: false,
        error: `Analyst with email ${cleanEmail} already exists.`,
      };
    }

    const newAnalyst: AnalystProfile = {
      id: `ana-${Date.now().toString(36)}`,
      name: cleanName,
      email: cleanEmail,
      specialization: cleanSpec,
      activeCasesCount: 0,
      isActive: true,
      googleChatWebhookUrl: webhookCheck.normalized,
      createdAt: new Date().toISOString(),
    };

    const updated = [...current, newAnalyst];
    this.saveAnalysts(updated);

    if (isSupabaseConfigured()) {
      const client = getSupabaseClient();
      if (client) {
        try {
          const baseRow = {
            id: newAnalyst.id,
            name: newAnalyst.name,
            email: newAnalyst.email,
            specialization: newAnalyst.specialization,
            active_cases_count: 0,
            is_active: true,
          };
          const { error } = await client.from('analysts').insert({
            ...baseRow,
            google_chat_webhook_url: newAnalyst.googleChatWebhookUrl || null,
          });
          if (error && error.message.toLowerCase().includes('google_chat_webhook_url')) {
            const fallback = await client.from('analysts').insert(baseRow);
            if (!fallback.error) {
              return {
                analyst: newAnalyst,
                analysts: updated,
                syncedToSupabase: true,
                error: newAnalyst.googleChatWebhookUrl
                  ? 'Saved analyst to Supabase & webhook locally. Run Safe Upgrade Migration in SQL / DB Setup so private webhook URLs sync across devices.'
                  : undefined,
              };
            }
          }
          if (error) {
            return {
              analyst: newAnalyst,
              analysts: updated,
              syncedToSupabase: false,
              error: `Saved locally, but Supabase sync failed: ${error.message}`,
            };
          }
          return { analyst: newAnalyst, analysts: updated, syncedToSupabase: true };
        } catch (err: unknown) {
          return {
            analyst: newAnalyst,
            analysts: updated,
            syncedToSupabase: false,
            error: `Saved locally, but Supabase sync failed: ${err instanceof Error ? err.message : String(err)}`,
          };
        }
      }
    }

    return { analyst: newAnalyst, analysts: updated, syncedToSupabase: false };
  }

  static async updateAnalyst(
    id: string,
    updates: {
      name: string;
      email: string;
      specialization?: string;
      isActive?: boolean;
      googleChatWebhookUrl?: string;
    }
  ): Promise<{
    analyst?: AnalystProfile;
    analysts: AnalystProfile[];
    syncedToSupabase: boolean;
    error?: string;
  }> {
    const cleanName = updates.name.trim();
    const cleanEmail = updates.email.trim().toLowerCase();
    const cleanSpec =
      (updates.specialization || '').trim() || 'Commercial & Technical Due Diligence';

    const current = this.getAnalysts();
    const existing = current.find((a) => a.id === id);
    if (!existing) {
      return { analysts: current, syncedToSupabase: false, error: 'Analyst record not found.' };
    }
    if (!cleanName || !cleanEmail) {
      return { analysts: current, syncedToSupabase: false, error: 'Name and email are required.' };
    }
    if (current.some((a) => a.id !== id && a.email.toLowerCase() === cleanEmail)) {
      return {
        analysts: current,
        syncedToSupabase: false,
        error: `Another analyst already uses email ${cleanEmail}.`,
      };
    }

    let nextWebhookUrl = existing.googleChatWebhookUrl;
    if (updates.googleChatWebhookUrl !== undefined) {
      const webhookCheck = validateGoogleChatWebhookUrl(updates.googleChatWebhookUrl);
      if (!webhookCheck.valid) {
        return {
          analysts: current,
          syncedToSupabase: false,
          error: webhookCheck.error || 'Invalid Google Chat webhook URL.',
        };
      }
      nextWebhookUrl = webhookCheck.normalized;
    }

    const nextActive = updates.isActive !== undefined ? updates.isActive : existing.isActive !== false;
    const updatedAnalyst: AnalystProfile = {
      ...existing,
      name: cleanName,
      email: cleanEmail,
      specialization: cleanSpec,
      isActive: nextActive,
      googleChatWebhookUrl: nextWebhookUrl,
    };

    const updatedList = current.map((a) => (a.id === id ? updatedAnalyst : a));
    this.saveAnalysts(updatedList);

    // Keep assignedAnalystName aligned on existing dossiers if the analyst's name was updated
    if (cleanName !== existing.name) {
      const apps = this.getApplications();
      let appsChanged = false;
      const syncedApps = apps.map((app) => {
        if (
          app.assignedAnalystId === id ||
          app.assignedAnalystName?.toLowerCase() === existing.name.toLowerCase()
        ) {
          appsChanged = true;
          return { ...app, assignedAnalystId: id, assignedAnalystName: cleanName };
        }
        return app;
      });
      if (appsChanged) {
        this.saveApplications(syncedApps);
      }
    }

    if (isSupabaseConfigured()) {
      const client = getSupabaseClient();
      if (client) {
        try {
          const baseUpdate = {
            name: updatedAnalyst.name,
            email: updatedAnalyst.email,
            specialization: updatedAnalyst.specialization,
            is_active: updatedAnalyst.isActive,
          };
          const { error } = await client
            .from('analysts')
            .update({
              ...baseUpdate,
              google_chat_webhook_url: updatedAnalyst.googleChatWebhookUrl || null,
            })
            .eq('id', id);
          if (error && error.message.toLowerCase().includes('google_chat_webhook_url')) {
            const fallback = await client.from('analysts').update(baseUpdate).eq('id', id);
            if (!fallback.error) {
              return {
                analyst: updatedAnalyst,
                analysts: updatedList,
                syncedToSupabase: true,
                error: updatedAnalyst.googleChatWebhookUrl
                  ? 'Saved locally & updated profile in Supabase. Run Safe Upgrade Migration in SQL / DB Setup so private webhook URLs sync across devices.'
                  : undefined,
              };
            }
          }
          if (error) {
            return {
              analyst: updatedAnalyst,
              analysts: updatedList,
              syncedToSupabase: false,
              error: `Updated locally, but Supabase sync failed: ${error.message}`,
            };
          }
          return { analyst: updatedAnalyst, analysts: updatedList, syncedToSupabase: true };
        } catch (err: unknown) {
          return {
            analyst: updatedAnalyst,
            analysts: updatedList,
            syncedToSupabase: false,
            error: `Updated locally, but Supabase sync failed: ${err instanceof Error ? err.message : String(err)}`,
          };
        }
      }
    }

    return { analyst: updatedAnalyst, analysts: updatedList, syncedToSupabase: false };
  }

  static async setAnalystStatus(
    id: string,
    isActive: boolean
  ): Promise<{
    analyst?: AnalystProfile;
    analysts: AnalystProfile[];
    syncedToSupabase: boolean;
    error?: string;
  }> {
    const current = this.getAnalysts();
    const existing = current.find((a) => a.id === id);
    if (!existing) {
      return { analysts: current, syncedToSupabase: false, error: 'Analyst record not found.' };
    }

    const updatedAnalyst: AnalystProfile = {
      ...existing,
      isActive,
    };
    const updatedList = current.map((a) => (a.id === id ? updatedAnalyst : a));
    this.saveAnalysts(updatedList);

    if (isSupabaseConfigured()) {
      const client = getSupabaseClient();
      if (client) {
        try {
          const { error } = await client
            .from('analysts')
            .update({ is_active: isActive })
            .eq('id', id);
          if (error) {
            return {
              analyst: updatedAnalyst,
              analysts: updatedList,
              syncedToSupabase: false,
              error: `Status updated locally, but Supabase update failed: ${error.message}`,
            };
          }
          return { analyst: updatedAnalyst, analysts: updatedList, syncedToSupabase: true };
        } catch (err: unknown) {
          return {
            analyst: updatedAnalyst,
            analysts: updatedList,
            syncedToSupabase: false,
            error: `Status updated locally, but Supabase update failed: ${err instanceof Error ? err.message : String(err)}`,
          };
        }
      }
    }

    return { analyst: updatedAnalyst, analysts: updatedList, syncedToSupabase: false };
  }

  static getNotifications(): EmailNotification[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS);
      if (data) return JSON.parse(data);
    } catch (e) {
      console.warn('Failed to parse notifications, using defaults', e);
    }
    this.saveNotifications(INITIAL_NOTIFICATIONS);
    return INITIAL_NOTIFICATIONS;
  }

  static saveNotifications(notifications: EmailNotification[]) {
    try {
      localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(notifications));
    } catch (e) {
      console.error('Failed to save notifications', e);
    }
  }

  static dispatchEmail(email: Omit<EmailNotification, 'id' | 'sentAt' | 'status'>): EmailNotification {
    const notifications = this.getNotifications();
    const newEmail: EmailNotification = {
      ...email,
      id: `email-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      sentAt: new Date().toISOString(),
      status: 'delivered',
    };
    const updated = [newEmail, ...notifications];
    this.saveNotifications(updated);
    void this.syncNotificationToSupabase(newEmail);
    return newEmail;
  }

  static getNextBalancedReviewers(excludeAppId?: string): [string, string] {
    const apps = this.getApplications().filter((a) => !excludeAppId || a.id !== excludeAppId);
    const pair = pickBalancedAnalystReviewers(this.getAnalysts(), apps);
    return [pair.reviewer1Id, pair.reviewer2Id];
  }

  static createApplication(
    appData: Omit<GrantApplication, 'id' | 'createdAt' | 'updatedAt' | 'assignedReviewers'> & {
      id?: string;
      assignedReviewers?: [string, string];
    }
  ): GrantApplication {
    const apps = this.getApplications();
    const analysts = this.getAnalysts();
    const nextNum = 100 + apps.length + 1;
    const { id: providedId, assignedReviewers: providedReviewers, ...restAppData } = appData;
    const cleanProvidedId = providedId ? String(providedId).trim() : '';
    const newId = cleanProvidedId || `CRG-2026-0${nextNum}`;

    const balancedPair = pickBalancedAnalystReviewers(analysts, apps);
    const hasValidProvidedPair =
      providedReviewers &&
      providedReviewers[0] &&
      providedReviewers[1] &&
      providedReviewers[0] !== providedReviewers[1];

    const assignedReviewers: [string, string] = hasValidProvidedPair
      ? [providedReviewers[0], providedReviewers[1]]
      : [balancedPair.reviewer1Id, balancedPair.reviewer2Id];

    const newApp: GrantApplication = {
      ...restAppData,
      id: newId,
      assignedReviewers,
      reviewTokens: createReviewTokenPair(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated = [newApp, ...apps];
    this.saveApplications(updated);
    void this.syncApplicationToSupabase(newApp);

    // Auto dispatch confirmation email to applicant
    this.dispatchEmail({
      applicationId: newId,
      companyName: newApp.company.name,
      recipientEmail: newApp.applicant.email,
      recipientName: newApp.applicant.fullName,
      recipientRole: 'applicant',
      subject: `Commercialize Grant Application Received: ${newApp.company.name} [${newId}]`,
      body: `Dear ${newApp.applicant.fullName},\n\nWe confirm receipt of your application for the Commercialize Grant (Dana Pengkomersialan) on behalf of ${newApp.company.name}.\n\nApplication ID: ${newId}\nProduct/Service: ${newApp.technology.productName}\nFunding Requested: RM ${newApp.market.fundingRequested.toLocaleString()}\n\nNext Steps:\n1. Secretariat Completeness Check (1-3 working days)\n2. Independent Two-Analyst Prescreening (Sections A–F)\n3. Prescreening Decision & Due Diligence Shortlisting\n\nYou can track the progress using your Application ID in the Grant Portal.\n\nBest regards,\nGrant Secretariat Desk`,
      templateType: 'SUBMISSION_CONFIRMATION',
    });

    // Notify the two evenly auto-assigned Form 1 reviewers (analysts)
    const r1 = resolveReviewerIdentity(assignedReviewers[0], analysts);
    const r2 = resolveReviewerIdentity(assignedReviewers[1], analysts);

    if (r1) {
      this.dispatchEmail({
        applicationId: newId,
        companyName: newApp.company.name,
        recipientEmail: r1.email,
        recipientName: r1.name,
        recipientRole: 'reviewer',
        subject: `[Auto-Assigned Form 1 Review] Reviewer 1: ${newApp.company.name} (${newId})`,
        body: `Dear ${r1.name},\n\nYou have been automatically assigned as Reviewer 1 for Form 1 review of grant application ${newId} (${newApp.company.name} - "${newApp.technology.productName}").\n\nPlease log in to the CRM to complete your Form 1 review.\n\nGrant Secretariat`,
        templateType: 'REVIEWER_ASSIGNMENT',
      });
    }

    if (r2 && r2.id !== r1?.id) {
      this.dispatchEmail({
        applicationId: newId,
        companyName: newApp.company.name,
        recipientEmail: r2.email,
        recipientName: r2.name,
        recipientRole: 'reviewer',
        subject: `[Auto-Assigned Form 1 Review] Reviewer 2: ${newApp.company.name} (${newId})`,
        body: `Dear ${r2.name},\n\nYou have been automatically assigned as Reviewer 2 for Form 1 review of grant application ${newId} (${newApp.company.name} - "${newApp.technology.productName}").\n\nPlease log in to the CRM to complete your Form 1 review.\n\nGrant Secretariat`,
        templateType: 'REVIEWER_ASSIGNMENT',
      });
    }

    return newApp;
  }

  static updateApplication(id: string, updates: Partial<GrantApplication>): GrantApplication | null {
    const apps = this.getApplications();
    const index = apps.findIndex((a) => a.id === id);
    if (index === -1) return null;

    const updatedApp = {
      ...apps[index],
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    apps[index] = updatedApp;
    this.saveApplications(apps);
    void this.syncApplicationToSupabase(updatedApp);
    return updatedApp;
  }

  static assignReviewers(appId: string, reviewer1Id: string, reviewer2Id: string): GrantApplication | null {
    if (!reviewer1Id || !reviewer2Id || reviewer1Id === reviewer2Id) {
      return null;
    }

    const apps = this.getApplications();
    const app = apps.find((a) => a.id === appId);
    if (!app) return null;

    const analysts = this.getAnalysts();
    const r1 = resolveReviewerIdentity(reviewer1Id, analysts);
    const r2 = resolveReviewerIdentity(reviewer2Id, analysts);

    const prevR1 = app.assignedReviewers?.[0];
    const prevR2 = app.assignedReviewers?.[1];
    const nextR1Vote = prevR1 === reviewer1Id ? app.reviewer1Vote : undefined;
    const nextR2Vote = prevR2 === reviewer2Id ? app.reviewer2Vote : undefined;
    const nextTokens: ReviewTokenPair = {
      r1: prevR1 === reviewer1Id && app.reviewTokens?.r1 ? app.reviewTokens.r1 : generateReviewerToken(1),
      r2: prevR2 === reviewer2Id && app.reviewTokens?.r2 ? app.reviewTokens.r2 : generateReviewerToken(2),
    };
    const reEvaluated = evaluatePrescreeningOutcome(nextR1Vote, nextR2Vote);
    const nextStatus =
      app.status === 'submitted' || app.status === 'screening' || !reEvaluated.bothSubmitted
        ? 'prescreening_review'
        : reEvaluated.suggestedStatus;

    const updatedApp = this.updateApplication(appId, {
      assignedReviewers: [reviewer1Id, reviewer2Id],
      reviewTokens: nextTokens,
      reviewer1Vote: nextR1Vote,
      reviewer2Vote: nextR2Vote,
      prescreeningOutcome: reEvaluated.outcome,
      rejectionReason: reEvaluated.outcome === 'rejected' ? app.rejectionReason : undefined,
      status: nextStatus,
    });

    if (r1) {
      this.dispatchEmail({
        applicationId: appId,
        companyName: app.company.name,
        recipientEmail: r1.email,
        recipientName: r1.name,
        recipientRole: 'reviewer',
        subject: `[Action Required] Prescreening Assignment (Analyst 1): ${app.company.name} (${appId})`,
        body: `Dear ${r1.name},\n\nYou have been assigned as Analyst 1 for Form 1 prescreening of grant application ${appId} (${app.company.name} - "${app.technology.productName}").\n\nPlease log in to the CRM to evaluate Sections A–F and submit your Shortlist / Do not shortlist vote.\n\nGrant Secretariat`,
        templateType: 'REVIEWER_ASSIGNMENT',
      });
    }

    if (r2) {
      this.dispatchEmail({
        applicationId: appId,
        companyName: app.company.name,
        recipientEmail: r2.email,
        recipientName: r2.name,
        recipientRole: 'reviewer',
        subject: `[Action Required] Prescreening Assignment (Analyst 2): ${app.company.name} (${appId})`,
        body: `Dear ${r2.name},\n\nYou have been assigned as Analyst 2 for Form 1 prescreening of grant application ${appId} (${app.company.name} - "${app.technology.productName}").\n\nPlease log in to the CRM to evaluate Sections A–F and submit your Shortlist / Do not shortlist vote.\n\nGrant Secretariat`,
        templateType: 'REVIEWER_ASSIGNMENT',
      });
    }

    return updatedApp;
  }

  static submitPrescreeningVote(
    appId: string,
    reviewerId: string,
    voteData: {
      reviewerName: string;
      reviewerRole: string;
      checklist: PrescreeningChecklist;
      overallVote: PrescreeningVoteOption;
      justification: string;
      slot?: 'r1' | 'r2';
    }
  ): GrantApplication | null {
    const apps = this.getApplications();
    const app = apps.find((a) => a.id === appId);
    if (!app) return null;

    const voteRecord: AnalystPrescreeningVote = {
      reviewerId,
      reviewerName: voteData.reviewerName,
      reviewerRole: voteData.reviewerRole,
      checklist: voteData.checklist,
      overallVote: voteData.overallVote,
      justification: voteData.justification.trim(),
      evaluatedAt: new Date().toISOString().split('T')[0],
    };

    let v1 = app.reviewer1Vote;
    let v2 = app.reviewer2Vote;

    if (voteData.slot === 'r1') {
      v1 = voteRecord;
    } else if (voteData.slot === 'r2') {
      v2 = voteRecord;
    } else if (
      app.assignedReviewers[0] === reviewerId ||
      (!app.reviewer1Vote && app.assignedReviewers[1] !== reviewerId)
    ) {
      v1 = voteRecord;
    } else {
      v2 = voteRecord;
    }

    const decision = evaluatePrescreeningOutcome(v1, v2);

    const updates: Partial<GrantApplication> = {
      reviewer1Vote: v1,
      reviewer2Vote: v2,
      prescreeningOutcome: decision.outcome,
    };

    if (!decision.bothSubmitted) {
      if (app.status === 'submitted' || app.status === 'screening') {
        updates.status = 'prescreening_review';
      }
      updates.rejectionReason = undefined;
    } else if (decision.outcome === 'shortlisted') {
      updates.status = 'shortlisted';
      updates.rejectionReason = undefined;

      const currentAnalysts = this.getAnalysts();
      const r1Info = resolveReviewerIdentity(app.assignedReviewers?.[0], currentAnalysts);
      const r2Info = resolveReviewerIdentity(app.assignedReviewers?.[1], currentAnalysts);

      this.dispatchEmail({
        applicationId: app.id,
        companyName: app.company.name,
        recipientEmail: app.applicant.email,
        recipientName: app.applicant.fullName,
        recipientRole: 'applicant',
        subject: `Grant Application Shortlisted: ${app.company.name} [${app.id}]`,
        body: `Dear ${app.applicant.fullName},\n\nWe are pleased to inform you that following independent prescreening across Sections A–F by two MRANTI analysts, your proposal "${app.technology.productName}" received unanimous support (2 Shortlist votes) and has been Shortlisted for Stage 2 due diligence.\n\nWarm regards,\nCommercialization Grant Secretariat`,
        templateType: 'APPLICANT_SHORTLISTED',
      });

      const alertRecipient = r1Info || r2Info;
      if (alertRecipient) {
        this.dispatchEmail({
          applicationId: app.id,
          companyName: app.company.name,
          recipientEmail: alertRecipient.email,
          recipientName: alertRecipient.name,
          recipientRole: 'analyst',
          subject: `New Shortlisted Dossier Ready for Due Diligence: ${app.company.name} [${app.id}]`,
          body: `Hi Team,\n\nApplication ${app.id} (${app.company.name}) received 2/2 Shortlist votes during prescreening (Sections A–F) and is now Shortlisted for Coordinator due diligence assignment.\n\nGrant Operations Desk`,
          templateType: 'SHORTLIST_ANALYST_ALERT',
        });
      }
    } else if (decision.outcome === 'group_discussion') {
      updates.status = 'group_deliberation';
      updates.rejectionReason = undefined;

      const reason1 = v1
        ? `${v1.reviewerName} (${v1.overallVote === 'shortlist' ? 'Shortlist' : 'Do not shortlist'}): "${v1.justification}"`
        : '';
      const reason2 = v2
        ? `${v2.reviewerName} (${v2.overallVote === 'shortlist' ? 'Shortlist' : 'Do not shortlist'}): "${v2.justification}"`
        : '';

      this.dispatchEmail({
        applicationId: app.id,
        companyName: app.company.name,
        recipientEmail: 'deliberation@mranti.my',
        recipientName: 'Team Deliberation Panel',
        recipientRole: 'committee',
        subject: `[Split Vote - Discuss in Group] ${app.company.name} [${app.id}]`,
        body: `Team Deliberation Alert,\n\nApplication ${app.id} (${app.company.name} - "${app.technology.productName}") received a split prescreening vote (1 Shortlist + 1 Do not shortlist) and has been flagged for group discussion.\n\nBoth Reasons:\n- ${reason1}\n- ${reason2}\n\nPlease schedule team deliberation to determine whether the applicant is invited to interview.\n\nGrant Operations Desk`,
        templateType: 'CLARIFICATION_REQUIRED',
      });
    } else {
      // 2 Do not shortlist votes -> Rejected
      updates.status = 'rejected';
      const firstLine = (v1?.justification || v2?.justification || 'Application did not meet minimum prescreening requirements across Sections A–F.')
        .replace(/\s+/g, ' ')
        .trim();
      const oneLineReason = firstLine.length > 180 ? `${firstLine.slice(0, 177)}...` : firstLine;
      updates.rejectionReason = oneLineReason;

      this.dispatchEmail({
        applicationId: app.id,
        companyName: app.company.name,
        recipientEmail: app.applicant.email,
        recipientName: app.applicant.fullName,
        recipientRole: 'applicant',
        subject: `Commercialize Grant Prescreening Outcome: ${app.company.name} [${app.id}]`,
        body: `Dear ${app.applicant.fullName},\n\nThank you for submitting your application "${app.technology.productName}" (${app.id}) for the Commercialize Grant (Dana Pengkomersialan).\n\nFollowing independent prescreening across Sections A–F by two analysts (2 Do not shortlist votes), we regret to inform you that your application has not been shortlisted at this stage.\n\nPrescreening decision reason: ${oneLineReason}\n\nWe encourage you to address the above area and welcome future submissions.\n\nWarm regards,\nCommercialization Grant Secretariat`,
        templateType: 'APPLICATION_REJECTED',
      });
    }

    return this.updateApplication(appId, updates);
  }

  static assignAnalyst(appId: string, analystId: string): GrantApplication | null {
    const analyst = this.getAnalysts().find((a) => a.id === analystId);
    if (!analyst) return null;

    const updated = this.updateApplication(appId, {
      assignedAnalystId: analyst.id,
      assignedAnalystName: analyst.name,
      status: 'analyst_due_diligence',
    });

    return updated;
  }

  static getApplicationById(id: string): GrantApplication | undefined {
    const apps = this.getApplications();
    const cleanId = id.trim().toLowerCase();
    return apps.find((a) => a.id.toLowerCase() === cleanId || a.company.name.toLowerCase() === cleanId);
  }

  static parseJotformWebhookPayload(payload: any): GrantApplication {
    const rawAnswers = extractJotformRawAnswers(payload);
    const incomingAppId = extractIncomingApplicationId(payload, rawAnswers);
    const isForm2Submission = isJotformForm2Submission(payload, rawAnswers, incomingAppId);

    // 1. Check if this is Form 2 (supplementary submission) linked to an existing application via applicationId
    if (isForm2Submission && incomingAppId) {
      const existingApp = this.getApplicationById(incomingAppId);
      if (existingApp) {
        const { supplementaryItem, newDocs } = buildForm2SupplementaryPayload(payload, rawAnswers);
        const existingDocs = existingApp.documents || [];
        const existingSupp = existingApp.supplementarySubmissions || [];

        const updated = this.updateApplication(existingApp.id, {
          documents: [...existingDocs, ...newDocs],
          supplementarySubmissions: [...existingSupp, supplementaryItem],
          status:
            existingApp.status === 'shortlisted' || existingApp.status === 'screening'
              ? 'analyst_due_diligence'
              : existingApp.status,
          analystNotes: existingApp.analystNotes
            ? `${existingApp.analystNotes}\n[${new Date().toLocaleDateString()}] Form 2 Received: Market traction & future plans submitted.`
            : `[${new Date().toLocaleDateString()}] Form 2 Received: Market traction & future plans submitted.`,
        });

        this.dispatchEmail({
          applicationId: existingApp.id,
          companyName: existingApp.company.name,
          recipientEmail: 'analyst@mranti.my',
          recipientName: existingApp.assignedAnalystName || 'Lead Grant Analyst',
          recipientRole: 'analyst',
          subject: `Stage 2 Due Diligence Form Submitted: ${existingApp.company.name} [${existingApp.id}]`,
          body: `Dear ${existingApp.assignedAnalystName || 'Lead Grant Analyst'},\n\nThe applicant for ${existingApp.company.name} (${existingApp.id}) has successfully completed and submitted Form 2 (Supplementary Due Diligence).\n\nKey Information Captured in Form 2:\n- Commercial Market Traction: ${rawAnswers.market_traction_summary || 'Submitted with verified metrics'}\n- 3-Year Future Revenue Target: ${rawAnswers.future_plan_summary || 'Detailed expansion roadmap provided'}\n- Supplementary Attachments: ${newDocs.length > 0 ? newDocs.map((d) => d.name).join(', ') : 'Direct upload attachments'}\n\nThe dossier has been automatically updated and linked to their primary Form 1 record.\n\nCommercialize Grant Operations Desk`,
          templateType: 'SHORTLIST_ANALYST_ALERT',
        });

        return updated || existingApp;
      }
    }

    // 2. Form 1 New Intake Application (Jotform 263282989040060 + legacy fallback)
    const form1Payload = buildForm1ApplicationInput(payload, rawAnswers, incomingAppId);

    if (incomingAppId) {
      const existingSameId = this.getApplications().find(
        (a) => a.id.toLowerCase() === incomingAppId.toLowerCase()
      );
      if (existingSameId) {
        return (
          this.updateApplication(existingSameId.id, {
            ...form1Payload,
            id: existingSameId.id,
            status: existingSameId.status,
            supplementarySubmissions: existingSameId.supplementarySubmissions,
          }) || existingSameId
        );
      }
    }

    return this.createApplication(form1Payload);
  }

  static async clearAllApplications(): Promise<{
    ok: boolean;
    deletedApplications: number;
    remainingApplications: number;
    error?: string;
  }> {
    this.saveApplications([]);
    this.saveNotifications([]);

    let deletedApplications = 0;
    let remainingApplications = 0;
    let serverCleared = false;
    let serverError: string | undefined;

    if (typeof window !== 'undefined') {
      try {
        const resp = await fetch('/api/applications', { method: 'DELETE' });
        const data = await resp.json().catch(() => null);
        if (resp.ok && data?.ok) {
          serverCleared = true;
          deletedApplications = Number(data.deletedApplications || 0);
          remainingApplications = Number(data.remainingApplications || 0);
        } else if (data?.error) {
          serverError = data.error;
        }
      } catch (err: unknown) {
        serverError = err instanceof Error ? err.message : String(err);
      }
    }

    if (!serverCleared && isSupabaseConfigured()) {
      const client = getSupabaseClient();
      if (client) {
        try {
          await client.from('reviews').delete().gte('id', 0);
          await client.from('application_documents').delete().gte('id', 0);
          const { error: appErr } = await client.from('applications').delete().neq('id', '');
          if (appErr) throw new Error(appErr.message);
          await client.from('companies').delete().gte('id', 0);
          await client.from('email_notifications').delete().neq('id', '');
          await client.from('analysts').update({ active_cases_count: 0 }).neq('id', '');
          return { ok: true, deletedApplications: 0, remainingApplications: 0 };
        } catch (err: unknown) {
          return {
            ok: false,
            deletedApplications: 0,
            remainingApplications: 0,
            error: err instanceof Error ? err.message : String(err),
          };
        }
      }
    }

    if (!serverCleared && serverError) {
      return {
        ok: false,
        deletedApplications,
        remainingApplications,
        error: serverError,
      };
    }

    return {
      ok: true,
      deletedApplications,
      remainingApplications,
    };
  }

  static resetToDefault(): void {
    localStorage.removeItem(STORAGE_KEYS.APPLICATIONS);
    localStorage.removeItem(STORAGE_KEYS.NOTIFICATIONS);
    localStorage.removeItem(STORAGE_KEYS.ANALYSTS);
    this.saveApplications(INITIAL_APPLICATIONS);
    this.saveNotifications(INITIAL_NOTIFICATIONS);
    this.saveAnalysts(MOCK_ANALYSTS);
  }
}
