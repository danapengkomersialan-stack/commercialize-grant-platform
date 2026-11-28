import {
  GrantApplication,
  EmailNotification,
  ReviewerScore,
  RubricCriteriaScores,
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
import { calculateWeightedScore, calculateCompositeScore } from './rubricMath';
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

const STORAGE_KEYS = {
  APPLICATIONS: 'crg_grant_applications_v1',
  NOTIFICATIONS: 'crg_grant_notifications_v1',
  BASELINE: 'crg_grant_baseline_threshold_v1',
  ANALYSTS: 'crg_grant_analysts_v1',
};

const DEFAULT_BASELINE = 75.0;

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
            if (app.reviewer1Score && legacyMap[app.reviewer1Score.reviewerId]) {
              const repl = legacyMap[app.reviewer1Score.reviewerId];
              app.reviewer1Score.reviewerId = repl.id;
              app.reviewer1Score.reviewerName = repl.name;
            }
            if (app.reviewer2Score && legacyMap[app.reviewer2Score.reviewerId]) {
              const repl = legacyMap[app.reviewer2Score.reviewerId];
              app.reviewer2Score.reviewerId = repl.id;
              app.reviewer2Score.reviewerName = repl.name;
            }
            needsSave = true;
          }
          if (app.reviewer1Score && (!app.reviewer1Score.criterionRemarks || Object.keys(app.reviewer1Score.criterionRemarks).length === 0)) {
            if (initApp?.reviewer1Score?.criterionRemarks) {
              app.reviewer1Score.criterionRemarks = { ...initApp.reviewer1Score.criterionRemarks };
              needsSave = true;
            }
          }
          if (app.reviewer2Score && (!app.reviewer2Score.criterionRemarks || Object.keys(app.reviewer2Score.criterionRemarks).length === 0)) {
            if (initApp?.reviewer2Score?.criterionRemarks) {
              app.reviewer2Score.criterionRemarks = { ...initApp.reviewer2Score.criterionRemarks };
              needsSave = true;
            }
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

  static getBaselineThreshold(): number {
    try {
      const val = localStorage.getItem(STORAGE_KEYS.BASELINE);
      if (val) return parseFloat(val);
    } catch {
      // ignore
    }
    return DEFAULT_BASELINE;
  }

  static setBaselineThreshold(val: number): void {
    localStorage.setItem(STORAGE_KEYS.BASELINE, val.toString());
    void this.syncBaselineToSupabase(val);
  }

  static async syncBaselineToSupabase(val: number): Promise<void> {
    if (!isSupabaseConfigured()) return;
    const client = getSupabaseClient();
    if (!client) return;
    try {
      await client.from('grant_settings').upsert(
        {
          key: 'global',
          baseline_threshold: val,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' }
      );
    } catch (e) {
      console.warn('Failed to sync baseline to Supabase:', e);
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
          composite_score: app.compositeScore ?? null,
          baseline_passed: Boolean(app.baselinePassed),
          assigned_analyst_id: app.assignedAnalystId || null,
          assigned_analyst_name: app.assignedAnalystName || null,
          analyst_notes: app.analystNotes || null,
          form_data: app.formData || {},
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

  static async syncReviewToSupabase(appId: string, score: ReviewerScore): Promise<void> {
    if (!isSupabaseConfigured()) return;
    const client = getSupabaseClient();
    if (!client) return;
    try {
      await client.from('reviews').upsert(
        {
          application_id: appId,
          reviewer_id: score.reviewerId,
          reviewer_name: score.reviewerName,
          reviewer_role: score.reviewerRole,
          score_market_potential: score.scores.marketPotential,
          score_tech_feasibility: score.scores.techFeasibility,
          score_team_capability: score.scores.teamCapability,
          score_financial_soundness: score.scores.financialSoundness,
          score_ecosystem_impact: score.scores.ecosystemImpact,
          total_weighted_score: score.totalWeightedScore,
          recommendation: score.recommendation,
          remarks_market_potential: score.criterionRemarks.marketPotential,
          remarks_tech_feasibility: score.criterionRemarks.techFeasibility,
          remarks_team_capability: score.criterionRemarks.teamCapability,
          remarks_financial_soundness: score.criterionRemarks.financialSoundness,
          remarks_ecosystem_impact: score.criterionRemarks.ecosystemImpact,
          general_remarks: score.generalRemarks,
          evaluated_at: new Date().toISOString(),
        },
        { onConflict: 'application_id,reviewer_id' }
      );
    } catch (e) {
      console.warn('Failed to sync review to Supabase:', e);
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
    baselineThreshold: number;
    syncedFromDb: boolean;
    dbCount: number;
    error?: string;
  }> {
    const localApps = this.getApplications();
    const localNotes = this.getNotifications();
    const localBaseline = this.getBaselineThreshold();

    let dbRows: any[] = [];
    let reviewRows: any[] = [];
    let nextBaseline = localBaseline;
    let nextNotes = localNotes;
    let dbReached = false;
    let lastError: string | undefined;

    try {
      const client = isSupabaseConfigured() ? getSupabaseClient() : null;
      if (client) {
        const [appsRes, reviewsRes, settingsRes, notesRes] = await Promise.all([
          client
            .from('applications')
            .select('*, company:companies(*)')
            .order('created_at', { ascending: false }),
          client.from('reviews').select('*'),
          client.from('grant_settings').select('baseline_threshold').eq('key', 'global').maybeSingle(),
          client
            .from('email_notifications')
            .select('*')
            .order('sent_at', { ascending: false })
            .limit(100),
        ]);

        if (!appsRes.error) {
          dbReached = true;
          dbRows = appsRes.data || [];
          reviewRows = reviewsRes.data || [];
          if (settingsRes.data && typeof settingsRes.data.baseline_threshold === 'number') {
            nextBaseline = Number(settingsRes.data.baseline_threshold);
            localStorage.setItem(STORAGE_KEYS.BASELINE, nextBaseline.toString());
          }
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
              reviewRows = Array.isArray(payload.reviews) ? payload.reviews : [];
              if (typeof payload.baselineThreshold === 'number') {
                nextBaseline = Number(payload.baselineThreshold);
                localStorage.setItem(STORAGE_KEYS.BASELINE, nextBaseline.toString());
              }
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
          baselineThreshold: localBaseline,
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
          baselineThreshold: nextBaseline,
          syncedFromDb: true,
          dbCount: 0,
        };
      }

      const reviewsByAppId = new Map<string, ReviewerScore[]>();
      if (reviewRows.length > 0) {
        for (const r of reviewRows) {
          const list = reviewsByAppId.get(r.application_id) || [];
          list.push({
            reviewerId: r.reviewer_id,
            reviewerName: r.reviewer_name,
            reviewerRole: r.reviewer_role,
            scores: {
              marketPotential: Number(r.score_market_potential || 7),
              techFeasibility: Number(r.score_tech_feasibility || 7),
              teamCapability: Number(r.score_team_capability || 7),
              financialSoundness: Number(r.score_financial_soundness || 7),
              ecosystemImpact: Number(r.score_ecosystem_impact || 7),
            },
            criterionRemarks: {
              marketPotential: r.remarks_market_potential || '',
              techFeasibility: r.remarks_tech_feasibility || '',
              teamCapability: r.remarks_team_capability || '',
              financialSoundness: r.remarks_financial_soundness || '',
              ecosystemImpact: r.remarks_ecosystem_impact || '',
            },
            totalWeightedScore: Number(r.total_weighted_score || 0),
            recommendation: r.recommendation || 'recommend_shortlist',
            generalRemarks: r.general_remarks || '',
            evaluatedAt: r.evaluated_at ? String(r.evaluated_at).split('T')[0] : '',
          });
          reviewsByAppId.set(r.application_id, list);
        }
      }

      const mappedApps: GrantApplication[] = dbRows.map((row: any) => {
        const comp = row.company || {};
        const ownership = comp.ownership_data || {};
        const appReviews = reviewsByAppId.get(row.id) || [];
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
        const r1Score =
          appReviews.find((rv) => rv.reviewerId === r1Id) || appReviews[0] || undefined;
        const r2Score =
          appReviews.find((rv) => rv.reviewerId === r2Id && rv !== r1Score) ||
          appReviews[1] ||
          undefined;

        const trlLevel = (Number(row.trl_level) || 6) as TRLLevel;
        const crlLevel = (Number(row.crl_level) ||
          Number(row.crl_validation?.crlLevel) ||
          5) as CRLLevel;

        return {
          id: row.id,
          submissionSource:
            row.submission_source === 'jotform_webhook' ? 'jotform_webhook' : 'portal',
          jotformSubmissionId: row.jotform_submission_id || undefined,
          status: row.status || 'submitted',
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
          reviewer1Score: r1Score,
          reviewer2Score: r2Score,
          compositeScore:
            row.composite_score !== null && row.composite_score !== undefined
              ? Number(row.composite_score)
              : undefined,
          baselinePassed: Boolean(row.baseline_passed),
          assignedAnalystId: row.assigned_analyst_id || undefined,
          assignedAnalystName: row.assigned_analyst_name || undefined,
          analystNotes: row.analyst_notes || undefined,
          committeeDecision: row.committee_decision || undefined,
          formData: row.form_data || {},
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
        baselineThreshold: nextBaseline,
        syncedFromDb: true,
        dbCount: mappedApps.length,
      };
    } catch (err: unknown) {
      return {
        applications: localApps,
        notifications: localNotes,
        baselineThreshold: localBaseline,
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

    try {
      const { data, error } = await client
        .from('analysts')
        .select('id, name, email, specialization, active_cases_count, is_active, created_at')
        .order('created_at', { ascending: true });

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
          createdAt: row.created_at,
        }));
        this.saveAnalysts(mapped);
        return { analysts: mapped, syncedFromDb: true };
      }

      // If Supabase table exists and is empty, seed local analysts into it
      const seedRows = localList.map((a) => ({
        id: a.id,
        name: a.name,
        email: a.email,
        specialization: a.specialization,
        active_cases_count: a.activeCasesCount || 0,
        is_active: a.isActive !== false,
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

    const current = this.getAnalysts();
    if (!cleanName || !cleanEmail) {
      return { analysts: current, syncedToSupabase: false, error: 'Name and email are required.' };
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
      createdAt: new Date().toISOString(),
    };

    const updated = [...current, newAnalyst];
    this.saveAnalysts(updated);

    if (isSupabaseConfigured()) {
      const client = getSupabaseClient();
      if (client) {
        try {
          const { error } = await client.from('analysts').insert({
            id: newAnalyst.id,
            name: newAnalyst.name,
            email: newAnalyst.email,
            specialization: newAnalyst.specialization,
            active_cases_count: 0,
            is_active: true,
          });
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

    const nextActive = updates.isActive !== undefined ? updates.isActive : existing.isActive !== false;
    const updatedAnalyst: AnalystProfile = {
      ...existing,
      name: cleanName,
      email: cleanEmail,
      specialization: cleanSpec,
      isActive: nextActive,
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
          const { error } = await client
            .from('analysts')
            .update({
              name: updatedAnalyst.name,
              email: updatedAnalyst.email,
              specialization: updatedAnalyst.specialization,
              is_active: updatedAnalyst.isActive,
            })
            .eq('id', id);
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
      body: `Dear ${newApp.applicant.fullName},\n\nWe confirm receipt of your application for the Commercialize Grant (Dana Pengkomersialan) on behalf of ${newApp.company.name}.\n\nApplication ID: ${newId}\nProduct/Service: ${newApp.technology.productName}\nFunding Requested: RM ${newApp.market.fundingRequested.toLocaleString()}\n\nNext Steps:\n1. Secretariat Completeness Check (1-3 working days)\n2. Dual-Reviewer Technical & Market Scoring\n3. Shortlist Baseline Review (Baseline: ${this.getBaselineThreshold()}%)\n\nYou can track the progress using your Application ID in the Grant Portal.\n\nBest regards,\nGrant Secretariat Desk`,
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

    const updatedApp = this.updateApplication(appId, {
      assignedReviewers: [reviewer1Id, reviewer2Id],
      status: app.status === 'submitted' || app.status === 'screening' ? 'scoring_review' : app.status,
    });

    if (r1) {
      this.dispatchEmail({
        applicationId: appId,
        companyName: app.company.name,
        recipientEmail: r1.email,
        recipientName: r1.name,
        recipientRole: 'reviewer',
        subject: `[Action Required] Reviewer Assignment: ${app.company.name} (${appId})`,
        body: `Dear ${r1.name},\n\nYou have been assigned as Reviewer 1 for grant application ${appId} (${app.company.name} - "${app.technology.productName}").\n\nPlease log in to the Reviewer Evaluation Portal to evaluate the proposal against the 5-point weighted rubric.\n\nGrant Secretariat`,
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
        subject: `[Action Required] Reviewer Assignment: ${app.company.name} (${appId})`,
        body: `Dear ${r2.name},\n\nYou have been assigned as Reviewer 2 for grant application ${appId} (${app.company.name} - "${app.technology.productName}").\n\nPlease log in to the Reviewer Evaluation Portal to evaluate the proposal against the 5-point weighted rubric.\n\nGrant Secretariat`,
        templateType: 'REVIEWER_ASSIGNMENT',
      });
    }

    return updatedApp;
  }

  static submitReviewScore(
    appId: string,
    reviewerId: string,
    scoreData: {
      reviewerName: string;
      reviewerRole: string;
      scores: RubricCriteriaScores;
      criterionRemarks: {
        marketPotential: string;
        techFeasibility: string;
        teamCapability: string;
        financialSoundness: string;
        ecosystemImpact: string;
      };
      recommendation: 'recommend_shortlist' | 'needs_revision' | 'reject';
      generalRemarks: string;
    }
  ): GrantApplication | null {
    const apps = this.getApplications();
    const app = apps.find((a) => a.id === appId);
    if (!app) return null;

    const weightedScore = calculateWeightedScore(scoreData.scores);
    const scoreRecord: ReviewerScore = {
      ...scoreData,
      reviewerId,
      totalWeightedScore: weightedScore,
      evaluatedAt: new Date().toISOString().split('T')[0],
    };

    let r1 = app.reviewer1Score;
    let r2 = app.reviewer2Score;

    if (app.assignedReviewers[0] === reviewerId || (!app.reviewer1Score && app.assignedReviewers[1] !== reviewerId)) {
      r1 = scoreRecord;
    } else {
      r2 = scoreRecord;
    }

    const { score: composite, bothSubmitted } = calculateCompositeScore(r1, r2);
    const baseline = this.getBaselineThreshold();
    const baselinePassed = composite !== undefined && composite >= baseline;

    const updates: Partial<GrantApplication> = {
      reviewer1Score: r1,
      reviewer2Score: r2,
      compositeScore: composite,
      baselinePassed,
    };

    // If both reviewers have submitted and passed the baseline threshold:
    if (bothSubmitted && baselinePassed && app.status === 'scoring_review') {
      const currentAnalysts = this.getAnalysts();
      const defaultAnalyst = currentAnalysts.find((a) => a.isActive !== false) || currentAnalysts[0] || MOCK_ANALYSTS[0];
      updates.status = 'shortlisted';
      if (!app.assignedAnalystId && defaultAnalyst) {
        updates.assignedAnalystId = defaultAnalyst.id;
        updates.assignedAnalystName = defaultAnalyst.name;
      }

      this.dispatchEmail({
        applicationId: app.id,
        companyName: app.company.name,
        recipientEmail: app.applicant.email,
        recipientName: app.applicant.fullName,
        recipientRole: 'applicant',
        subject: `Grant Application Shortlisted: ${app.company.name} [${app.id}]`,
        body: `Dear ${app.applicant.fullName},\n\nWe are pleased to inform you that your proposal "${app.technology.productName}" has achieved a composite evaluation score of ${composite}%, passing the commercialization baseline threshold (${baseline}%).\n\nYour application has been assigned to Lead Grant Analyst ${defaultAnalyst?.name || 'MRANTI Analyst'} for financial and commercial due diligence.\n\nWarm regards,\nCommercialization Grant Secretariat`,
        templateType: 'APPLICANT_SHORTLISTED',
      });

      if (defaultAnalyst) {
        this.dispatchEmail({
          applicationId: app.id,
          companyName: app.company.name,
          recipientEmail: defaultAnalyst.email,
          recipientName: defaultAnalyst.name,
          recipientRole: 'analyst',
          subject: `New Shortlisted Dossier Assigned: ${app.company.name} (${composite}%)`,
          body: `Hi ${defaultAnalyst.name},\n\nApplication ${app.id} (${app.company.name}) has met the shortlist threshold with a composite score of ${composite}% from Reviewers 1 & 2.\n\nPlease initiate due diligence checks.\n\nGrant Operations Desk`,
          templateType: 'SHORTLIST_ANALYST_ALERT',
        });
      }
    }

    void this.syncReviewToSupabase(appId, scoreRecord);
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
    localStorage.removeItem(STORAGE_KEYS.BASELINE);
    localStorage.removeItem(STORAGE_KEYS.ANALYSTS);
    this.saveApplications(INITIAL_APPLICATIONS);
    this.saveNotifications(INITIAL_NOTIFICATIONS);
    this.setBaselineThreshold(DEFAULT_BASELINE);
    this.saveAnalysts(MOCK_ANALYSTS);
  }
}
