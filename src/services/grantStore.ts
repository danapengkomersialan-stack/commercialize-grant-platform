import {
  GrantApplication,
  EmailNotification,
  ReviewerScore,
  RubricCriteriaScores,
  DocumentAttachment,
  SupplementarySubmission,
  TRLLevel,
  CRLLevel,
  OrganizationCategory,
  FundBreakdownItem,
} from '../types/grant';
import {
  INITIAL_APPLICATIONS,
  INITIAL_NOTIFICATIONS,
  MOCK_REVIEWERS,
  MOCK_ANALYSTS,
} from '../data/mockData';
import {
  normalizeMalaysianState,
  mapIndustryToMacroSector,
  TRL_LEVEL_OPTIONS,
  CRL_LEVEL_OPTIONS,
  DP_BUDGET_CATEGORIES,
} from '../constants/form1Config';
import { calculateWeightedScore, calculateCompositeScore } from './rubricMath';

const STORAGE_KEYS = {
  APPLICATIONS: 'crg_grant_applications_v1',
  NOTIFICATIONS: 'crg_grant_notifications_v1',
  BASELINE: 'crg_grant_baseline_threshold_v1',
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
    return newEmail;
  }

  static createApplication(
    appData: Omit<GrantApplication, 'id' | 'createdAt' | 'updatedAt' | 'assignedReviewers'>
  ): GrantApplication {
    const apps = this.getApplications();
    const nextNum = 100 + apps.length + 1;
    const newId = `CRG-2026-0${nextNum}`;
    const assignedReviewers: [string, string] = ['rev-01', 'rev-02'];

    const newApp: GrantApplication = {
      ...appData,
      id: newId,
      assignedReviewers,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated = [newApp, ...apps];
    this.saveApplications(updated);

    // Auto dispatch confirmation email to applicant
    this.dispatchEmail({
      applicationId: newId,
      companyName: newApp.company.name,
      recipientEmail: newApp.applicant.email,
      recipientName: newApp.applicant.fullName,
      recipientRole: 'applicant',
      subject: `Commercialize Grant Application Received: ${newApp.company.name} [${newId}]`,
      body: `Dear ${newApp.applicant.fullName},\n\nWe confirm receipt of your application for the Commercialize Grant (Dana Pengkomersialan) on behalf of ${newApp.company.name}.\n\nReference ID: ${newId}\nProduct/Service: ${newApp.technology.productName}\nFunding Requested: RM ${newApp.market.fundingRequested.toLocaleString()}\n\nNext Steps:\n1. Secretariat Completeness Check (1-3 working days)\n2. Dual-Reviewer Technical & Market Scoring\n3. Shortlist Baseline Review (Baseline: ${this.getBaselineThreshold()}%)\n\nYou can track the progress using your Reference ID in the Grant Portal.\n\nBest regards,\nGrant Secretariat Desk`,
      templateType: 'SUBMISSION_CONFIRMATION',
    });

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
    return updatedApp;
  }

  static assignReviewers(appId: string, reviewer1Id: string, reviewer2Id: string): GrantApplication | null {
    const apps = this.getApplications();
    const app = apps.find((a) => a.id === appId);
    if (!app) return null;

    const r1 = MOCK_REVIEWERS.find((r) => r.id === reviewer1Id);
    const r2 = MOCK_REVIEWERS.find((r) => r.id === reviewer2Id);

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
      updates.status = 'shortlisted';
      if (!app.assignedAnalystId) {
        updates.assignedAnalystId = MOCK_ANALYSTS[0].id;
        updates.assignedAnalystName = MOCK_ANALYSTS[0].name;
      }

      this.dispatchEmail({
        applicationId: app.id,
        companyName: app.company.name,
        recipientEmail: app.applicant.email,
        recipientName: app.applicant.fullName,
        recipientRole: 'applicant',
        subject: `Grant Application Shortlisted: ${app.company.name} [${app.id}]`,
        body: `Dear ${app.applicant.fullName},\n\nWe are pleased to inform you that your proposal "${app.technology.productName}" has achieved a composite evaluation score of ${composite}%, passing the commercialization baseline threshold (${baseline}%).\n\nYour application has been assigned to Lead Grant Analyst ${MOCK_ANALYSTS[0].name} for financial and commercial due diligence.\n\nWarm regards,\nCommercialization Grant Secretariat`,
        templateType: 'APPLICANT_SHORTLISTED',
      });

      this.dispatchEmail({
        applicationId: app.id,
        companyName: app.company.name,
        recipientEmail: MOCK_ANALYSTS[0].email,
        recipientName: MOCK_ANALYSTS[0].name,
        recipientRole: 'analyst',
        subject: `New Shortlisted Dossier Assigned: ${app.company.name} (${composite}%)`,
        body: `Hi ${MOCK_ANALYSTS[0].name},\n\nApplication ${app.id} (${app.company.name}) has met the shortlist threshold with a composite score of ${composite}% from Reviewers 1 & 2.\n\nPlease initiate due diligence checks.\n\nGrant Operations Desk`,
        templateType: 'SHORTLIST_ANALYST_ALERT',
      });
    }

    return this.updateApplication(appId, updates);
  }

  static assignAnalyst(appId: string, analystId: string): GrantApplication | null {
    const analyst = MOCK_ANALYSTS.find((a) => a.id === analystId);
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
    const rawAnswers = payload?.rawRequest || payload || {};

    // 1. Check if this is Form 2 (or supplementary submission) linked to an existing application
    const linkedAppId =
      rawAnswers.application_id ||
      rawAnswers.applicationId ||
      rawAnswers.app_id ||
      rawAnswers.ref_id ||
      payload?.application_id ||
      payload?.applicationId;

    if (linkedAppId) {
      const existingApp = this.getApplicationById(String(linkedAppId));
      if (existingApp) {
        // Collect any newly attached files from Form 2 (Market traction, future projections, customer LOIs, etc.)
        const newDocs: DocumentAttachment[] = [];
        if (rawAnswers.attachment_market_traction) {
          newDocs.push({
            id: `jf-supp-traction-${Date.now()}`,
            name: rawAnswers.attachment_market_traction_name || 'Form2_Market_Traction_Audit.pdf',
            type: 'application/pdf',
            size: '2.8 MB',
            url: rawAnswers.attachment_market_traction,
            uploadedAt: new Date().toISOString().split('T')[0],
          });
        }
        if (rawAnswers.attachment_future_plans || rawAnswers.attachment_financial_model) {
          newDocs.push({
            id: `jf-supp-plans-${Date.now()}`,
            name: rawAnswers.attachment_future_plans_name || 'Form2_3Year_Commercial_Plan_Financials.xlsx',
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            size: '1.9 MB',
            url: rawAnswers.attachment_future_plans || rawAnswers.attachment_financial_model,
            uploadedAt: new Date().toISOString().split('T')[0],
          });
        }
        if (rawAnswers.attachment_loi || rawAnswers.attachment_customer_validation) {
          newDocs.push({
            id: `jf-supp-loi-${Date.now()}`,
            name: rawAnswers.attachment_loi_name || 'Form2_Customer_LOIs_Contracts.pdf',
            type: 'application/pdf',
            size: '1.4 MB',
            url: rawAnswers.attachment_loi || rawAnswers.attachment_customer_validation,
            uploadedAt: new Date().toISOString().split('T')[0],
          });
        }

        const supplementaryItem: SupplementarySubmission = {
          id: `supp-${Date.now()}`,
          formId: payload?.formID || 'jf-stage-2-due-diligence',
          formTitle: rawAnswers.form_title || 'Stage 2 Supplementary Due Diligence (Market Traction & Future Plans)',
          submittedAt: new Date().toISOString(),
          data: rawAnswers,
          documents: newDocs,
        };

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

        // Dispatch alert email to assigned analyst
        this.dispatchEmail({
          applicationId: existingApp.id,
          companyName: existingApp.company.name,
          recipientEmail: 'analyst@mranti.my',
          recipientName: existingApp.assignedAnalystName || 'Lead Grant Analyst',
          recipientRole: 'analyst',
          subject: `Stage 2 Due Diligence Form Submitted: ${existingApp.company.name} [${existingApp.id}]`,
          body: `Dear ${existingApp.assignedAnalystName || 'Lead Grant Analyst'},\n\nThe applicant for ${existingApp.company.name} (${existingApp.id}) has successfully completed and submitted Form 2 (Supplementary Due Diligence).\n\nKey Information Captured in Form 2:\n- Commercial Market Traction: ${rawAnswers.market_traction_summary || 'Submitted with verified metrics'}\n- 3-Year Future Revenue Target: ${rawAnswers.future_plan_summary || 'Detailed expansion roadmap provided'}\n- Supplementary Attachments: ${newDocs.length > 0 ? newDocs.map(d => d.name).join(', ') : 'Direct upload attachments'}\n\nThe dossier has been automatically updated and linked to their primary Form 1 record.\n\nCommercialize Grant Operations Desk`,
          templateType: 'SHORTLIST_ANALYST_ALERT',
        });

        return updated || existingApp;
      }
    }

    // 2. Otherwise: Form 1 New Intake Application (Jotform 263282989040060 + legacy fallback)
    const parseJotformDate = (val: any, fallback: string): string => {
      if (!val) return fallback;
      if (typeof val === 'string') return val;
      if (typeof val === 'object') {
        const y = String(val.year || '2026').padStart(4, '0');
        const m = String(val.month || '01').padStart(2, '0');
        const d = String(val.day || '01').padStart(2, '0');
        return `${y}-${m}-${d}`;
      }
      return fallback;
    };

    const parseNumber = (val: any, fallback = 0): number => {
      if (val === undefined || val === null || val === '') return fallback;
      const cleaned = String(val).replace(/[^0-9.-]/g, '');
      const num = parseFloat(cleaned);
      return Number.isFinite(num) ? num : fallback;
    };

    const extractLevel = (val: any, min: number, max: number, fallback: number): number => {
      if (typeof val === 'number' && val >= min && val <= max) return val;
      if (typeof val === 'string') {
        const match = val.match(/\b([1-9])\b/);
        if (match) {
          const n = parseInt(match[1], 10);
          if (n >= min && n <= max) return n;
        }
      }
      return fallback;
    };

    const extractUploadDocs = (
      val: any,
      section: DocumentAttachment['section'],
      defaultPrefix: string
    ): DocumentAttachment[] => {
      if (!val) return [];
      const urls = Array.isArray(val) ? val : [val];
      return urls
        .filter((u) => typeof u === 'string' && u.trim().length > 0)
        .map((url, idx) => {
          const rawName = decodeURIComponent(url.split('/').pop() || `${defaultPrefix}_${idx + 1}.pdf`);
          return {
            id: `jf-doc-${Date.now()}-${Math.floor(Math.random() * 10000)}-${idx}`,
            name: rawName,
            type: rawName.toLowerCase().endsWith('.xlsx')
              ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
              : 'application/pdf',
            size: 'Uploaded via Jotform',
            section,
            url,
            uploadedAt: new Date().toISOString().split('T')[0],
          };
        });
    };

    // Section A: Pemohon & Organisasi
    const applicantName =
      rawAnswers.q5_namaPermohon ||
      rawAnswers.applicant_name ||
      rawAnswers.fullName ||
      'Azizul Bin Rahim';
    const companyName =
      rawAnswers.q9_namaOrganisasi ||
      rawAnswers.company_name ||
      rawAnswers.companyName ||
      rawAnswers.q3_companyName ||
      'Jotform Applicant Enterprise';
    const designation = rawAnswers.q10_jawatan || rawAnswers.designation || 'Managing Director & Lead Innovator';
    const email = rawAnswers.q11_alamatEmel || rawAnswers.email || 'azizul@enterprise-demo.my';
    const phone = rawAnswers.q12_nomborTelefon || rawAnswers.phone || '+60 12-984 2190';
    const organizationCategory = (rawAnswers.q13_kategoriOrganisasi ||
      rawAnswers.organization_category ||
      'Syarikat Pemula (Startup)') as OrganizationCategory;
    const ssm =
      rawAnswers.q14_nomborPendaftaran ||
      rawAnswers.ssm_number ||
      rawAnswers.ssmNumber ||
      '202401099231 (1509281-U)';
    const incorporationDate = parseJotformDate(rawAnswers.q15_tarikhPenubuhan, '2022-05-15');
    const incorporationYear = parseInt(incorporationDate.slice(0, 4), 10) || 2022;
    const address =
      rawAnswers.q16_alamatBerdaftar ||
      rawAnswers.address ||
      'Level 5, Menara Innovation, Jalan Tun Razak, 50400 Kuala Lumpur';
    const registeredStateRaw = rawAnswers.q17_alamatNegeri || rawAnswers.state || 'Selangor';
    const state = normalizeMalaysianState(registeredStateRaw);
    const website = rawAnswers.q18_lamanSesawang || rawAnswers.website || '';
    const industry = rawAnswers.q19_industri || rawAnswers.industry || 'Pertanian';
    const sector = rawAnswers.sector || mapIndustryToMacroSector(industry);
    const bumiputeraStatus: 'Ya' | 'Tidak' =
      rawAnswers.q21_statusBumiputera === 'Tidak' ? 'Tidak' : 'Ya';
    const hasIp: 'Ya' | 'Tidak' = rawAnswers.q22_adakahAnda === 'Tidak' ? 'Tidak' : 'Ya';
    const ipOwner = rawAnswers.q23_siapakahPemilik || rawAnswers.ip_owner || companyName;

    // Section B: Entiti Tempatan - Pemilikan Saham
    const shareMatrix = rawAnswers.q36_kategoriPemegang || {};
    const getShareRowVal = (rowIdx: number, rowLabel: string): number => {
      if (Array.isArray(shareMatrix)) {
        return parseNumber(shareMatrix[rowIdx]?.[0] ?? shareMatrix[rowIdx], 0);
      }
      if (shareMatrix && typeof shareMatrix === 'object') {
        const byLabel = shareMatrix[rowLabel];
        if (byLabel !== undefined) {
          return parseNumber(Array.isArray(byLabel) ? byLabel[0] : Object.values(byLabel)[0], 0);
        }
        const byIndex = shareMatrix[String(rowIdx)];
        if (byIndex !== undefined) {
          return parseNumber(Array.isArray(byIndex) ? byIndex[0] : Object.values(byIndex)[0], 0);
        }
      }
      return 0;
    };

    const malaysianIndividualPct = getShareRowVal(0, 'Pemegang saham individu warganegara Malaysia') || 80;
    const foreignIndividualPct = getShareRowVal(1, 'Pemegang saham individu warga asing');
    const corporateShareholderPct = getShareRowVal(2, 'Pemegang saham korporat') || 20;
    const totalShareholdingPct = parseNumber(
      rawAnswers.q38_jumlah38,
      malaysianIndividualPct + foreignIndividualPct + corporateShareholderPct
    );
    const corpShareName = rawAnswers.q40_namaPemegang || '';
    const corpShareCountry = rawAnswers.q41_negaraPemerbadanan || 'Malaysia';
    const corpShareReg = rawAnswers.q42_nomborPendaftaran42 || '';
    const corpSharePct = parseNumber(rawAnswers.q43_peratusanPegangan, corporateShareholderPct);
    const corpHasControl: 'Ya' | 'Tidak' = rawAnswers.q44_adakahPemegang === 'Ya' ? 'Ya' : 'Tidak';
    const majorityMalaysianOwned: 'Ya' | 'Tidak' =
      rawAnswers.q45_adakahSyarikat === 'Tidak' ? 'Tidak' : 'Ya';

    // Section C: Kesediaan Teknologi (TRL)
    const demonstratedInOperationalEnv: 'Ya' | 'Tidak' =
      rawAnswers.q48_adakahPrototaip === 'Tidak' ? 'Tidak' : 'Ya';
    const demoLocation = rawAnswers.q49_diManakah || 'Persekitaran operasi';
    const demoDate = parseJotformDate(rawAnswers.q50_bilakahDemonstrasi, new Date().toISOString().split('T')[0]);
    const demoWitnesses = rawAnswers.q51_siapakahYang || 'Pelanggan';
    const demoOutcome =
      rawAnswers.q52_apakahYang ||
      rawAnswers.description ||
      'Demonstrasi prototaip dijalankan bersama rakan industri dan disahkan berfungsi dalam persekitaran operasi.';
    const trl = extractLevel(rawAnswers.q54_apakahTahap || rawAnswers.trl, 1, 9, 7) as TRLLevel;
    const trlMeta = TRL_LEVEL_OPTIONS.find((t) => t.level === trl);
    const trlStatement =
      typeof rawAnswers.q54_apakahTahap === 'string' && rawAnswers.q54_apakahTahap.includes('TRL')
        ? rawAnswers.q54_apakahTahap
        : trlMeta?.fullJotformValue || `TRL ${trl}`;

    // Section D: Kesediaan Komersial (CRL)
    const identifiedTargetSegment: 'Ya' | 'Tidak' =
      rawAnswers.q56_adakahAnda56 === 'Tidak' ? 'Tidak' : 'Ya';
    const testedWithCustomers: 'Ya' | 'Tidak' =
      rawAnswers.q57_adakahPenyelesaian === 'Tidak' ? 'Tidak' : 'Ya';
    const customersEngagedCount = parseNumber(rawAnswers.q58_bilanganBakal, 5);
    const marketValidationActivity = rawAnswers.q59_apakahAktiviti || 'Projek rintis';
    const marketValidationOutcome =
      rawAnswers.q60_apakahHasil ||
      'Pengesahan keperluan pasaran diperoleh daripada bakal pelanggan dan ujian rintis awal.';
    const crl = extractLevel(rawAnswers.q63_apakahTahap63 || rawAnswers.crl, 1, 9, 6) as CRLLevel;
    const crlMeta = CRL_LEVEL_OPTIONS.find((c) => c.level === crl);
    const crlStatement =
      typeof rawAnswers.q63_apakahTahap63 === 'string' && rawAnswers.q63_apakahTahap63.includes('CRL')
        ? rawAnswers.q63_apakahTahap63
        : crlMeta?.fullJotformValue || `CRL ${crl}`;

    // Section E: Anggaran Peruntukan Pembiayaan & Justifikasi
    const budgetMatrix = rawAnswers.q65_kategoriPerbelanjaan || {};
    const parsedBudgetRows: FundBreakdownItem[] = [];
    DP_BUDGET_CATEGORIES.forEach((catName, idx) => {
      let rowVal: any = null;
      if (Array.isArray(budgetMatrix)) {
        rowVal = budgetMatrix[idx];
      } else if (budgetMatrix && typeof budgetMatrix === 'object') {
        rowVal = budgetMatrix[catName] || budgetMatrix[String(idx)];
      }
      if (rowVal) {
        const cols = Array.isArray(rowVal) ? rowVal : Object.values(rowVal);
        const amt = parseNumber(cols[0], 0);
        const planned = String(cols[1] || '').trim();
        const notes = String(cols[2] || '').trim();
        if (amt > 0 || planned || notes) {
          parsedBudgetRows.push({
            category: catName,
            amount: amt,
            percentage: 0,
            plannedActivities: planned,
            notes,
          });
        }
      }
    });

    const sumFromMatrix = parsedBudgetRows.reduce((s, r) => s + r.amount, 0);
    const fundingRequested = parseNumber(
      rawAnswers.q66_jumlahPembiayaan || rawAnswers.funding_requested || rawAnswers.grant_amount,
      sumFromMatrix > 0 ? sumFromMatrix : 650000
    );

    const finalBreakdown: FundBreakdownItem[] =
      parsedBudgetRows.length > 0
        ? parsedBudgetRows.map((item) => ({
            ...item,
            percentage: fundingRequested > 0 ? Math.round((item.amount / fundingRequested) * 100) : 0,
          }))
        : [
            {
              category: 'Pembangunan Projek',
              amount: Math.round(fundingRequested * 0.45),
              percentage: 45,
              plannedActivities: 'Penambahbaikan prototaip & peralatan pengkomersialan',
            },
            {
              category: 'Pengkomersialan',
              amount: Math.round(fundingRequested * 0.30),
              percentage: 30,
              plannedActivities: 'Ujian rintis komersial & kemasukan pasaran',
            },
            {
              category: 'Pelesenan dan Pensijilan',
              amount: Math.round(fundingRequested * 0.25),
              percentage: 25,
              plannedActivities: 'Pematuhan standard & pensijilan SIRIM / pengawal selia',
            },
          ];

    const techAndReasonDP =
      rawAnswers.q68_terangkanTeknologi ||
      rawAnswers.description ||
      'Teknologi dibangunkan bagi keperluan industri tempatan dan memerlukan Dana Pengkomersialan (DP) untuk peningkatan kapasiti pengeluaran serta pensijilan komersial.';
    const commercializationGap =
      rawAnswers.q69_huraikanJurang ||
      'Jurang pengkomersialan merangkumi kos pensijilan standard industri serta pelesenan sebelum produk dapat dipasarkan secara meluas.';

    // Section F: Perakuan & Upload Files
    const declarationDate = parseJotformDate(
      rawAnswers.q80_tarikh,
      new Date().toISOString().split('T')[0]
    );
    const declarations = {
      rightToSubmitTech: Boolean(rawAnswers.q71_hakUntuk ?? true),
      conflictOfInterest: Boolean(rawAnswers.q72_konflikKepentingan ?? true),
      noDoubleFunding: Boolean(rawAnswers.q73_tuntutanPembiayaan ?? true),
      dueDiligenceConsent: Boolean(rawAnswers.q74_usahaWajar ?? true),
      accuracyDeclaration: Boolean(rawAnswers.q75_pengisytiharanKetepatan ?? true),
      pdpaConsent: Boolean(rawAnswers.q77_persetujuanPdpa ?? true),
      authorizedSignatory: Boolean(rawAnswers.q78_penandatanganYang ?? true),
      declarationDate,
    };

    const uploadedDocs: DocumentAttachment[] = [
      ...extractUploadDocs(rawAnswers.q53_dokumenSokongan, 'TRL (Section C)', 'TRL_Bukti_Sokongan'),
      ...extractUploadDocs(rawAnswers.q61_dokumenSokongan61, 'CRL (Section D)', 'CRL_Bukti_Pasaran'),
      ...extractUploadDocs(rawAnswers.q81_copSyarikat, 'Company Stamp (Section F)', 'Cop_Syarikat_Kebenaran'),
      ...extractUploadDocs(rawAnswers.attachment_pitch_deck, 'General', 'Jotform_PitchDeck'),
      ...extractUploadDocs(rawAnswers.attachment_ssm, 'General', 'Jotform_SSM'),
    ];

    if (uploadedDocs.length === 0) {
      uploadedDocs.push(
        {
          id: `jf-doc-${Date.now()}`,
          name: 'Dokumen_Sokongan_TRL_Form1.pdf',
          type: 'application/pdf',
          size: '3.1 MB',
          section: 'TRL (Section C)',
          url: 'https://files.jotform.com/uploads/TRL_Supporting_Report.pdf',
          uploadedAt: new Date().toISOString().split('T')[0],
        },
        {
          id: `jf-doc-crl-${Date.now() + 1}`,
          name: 'Dokumen_Pengesahan_Pasaran_CRL.pdf',
          type: 'application/pdf',
          size: '2.2 MB',
          section: 'CRL (Section D)',
          url: 'https://files.jotform.com/uploads/CRL_Customer_Validation.pdf',
          uploadedAt: new Date().toISOString().split('T')[0],
        },
        {
          id: `jf-doc-stamp-${Date.now() + 2}`,
          name: 'Cop_Syarikat_Pengesahan_Rasmi.pdf',
          type: 'application/pdf',
          size: '0.8 MB',
          section: 'Company Stamp (Section F)',
          url: 'https://files.jotform.com/uploads/Company_Stamp_Auth.pdf',
          uploadedAt: new Date().toISOString().split('T')[0],
        }
      );
    }

    const turnover = parseNumber(rawAnswers.annual_turnover || rawAnswers.turnover, 850000);
    let tier: any = '< RM500K';
    if (turnover >= 5000000) tier = '> RM5M';
    else if (turnover >= 2000000) tier = 'RM2M - RM5M';
    else if (turnover >= 500000) tier = 'RM500K - RM2M';

    const productName =
      rawAnswers.product_name ||
      rawAnswers.innovationTitle ||
      `${companyName} — ${industry} Innovation`;

    return this.createApplication({
      submissionSource: 'jotform_webhook',
      jotformSubmissionId: payload?.submissionID || `JF-${Date.now()}`,
      status: 'submitted',
      company: {
        name: companyName,
        ssmNumber: ssm,
        incorporationYear,
        incorporationDate,
        organizationCategory,
        state,
        registeredStateRaw,
        city: rawAnswers.city || state,
        annualTurnover: turnover,
        turnoverTier: tier,
        paidUpCapital: Math.round(turnover * 0.25),
        employeeCount: parseNumber(rawAnswers.employee_count, 10),
        sector: sector as any,
        industry,
        website,
        address,
        bumiputeraStatus,
        ownership: {
          malaysianIndividualPct,
          foreignIndividualPct,
          corporateShareholderPct,
          totalShareholdingPct,
          majorityMalaysianOwned,
          corporateShareholder: corpShareName
            ? {
                name: corpShareName,
                countryOfIncorporation: corpShareCountry,
                registrationNo: corpShareReg,
                equityPercent: corpSharePct,
                hasControlOverApplicant: corpHasControl,
              }
            : undefined,
        },
      },
      applicant: {
        fullName: applicantName,
        designation,
        email,
        phone,
        identificationNo: rawAnswers.identification_no || 'Verified via Jotform',
      },
      technology: {
        productName,
        tagline: `${organizationCategory} · ${industry}`,
        trlLevel: trl,
        productDescription: techAndReasonDP,
        hasIp,
        ipOwner,
        ipStatus: hasIp === 'Ya' ? 'Patent Pending' : 'None',
        productionReadiness: demoOutcome,
        currentCapacity: `Demonstrated at ${demoLocation} (${demoDate})`,
        targetMilestones: finalBreakdown
          .filter((b) => b.plannedActivities)
          .map((b) => `${b.category}: ${b.plannedActivities}`),
        trlValidation: {
          demonstratedInOperationalEnv,
          demoLocation,
          demoDate,
          demoWitnesses,
          demoOutcome,
          trlStatement,
        },
        crlValidation: {
          crlLevel: crl,
          crlStatement,
          identifiedTargetSegment,
          testedWithCustomers,
          customersEngagedCount,
          marketValidationActivity,
          marketValidationOutcome,
        },
      },
      market: {
        targetMarket: marketValidationActivity,
        targetCustomerProfile: `${customersEngagedCount} bakal pelanggan terlibat (${marketValidationActivity})`,
        tamSamSom: `CRL ${crl} · Disahkan bersama ${customersEngagedCount} pelanggan sasaran`,
        fundingRequested,
        utilizationBreakdown: finalBreakdown,
        justification: {
          techAndReasonDP,
          commercializationGap,
        },
        revenueModel: commercializationGap,
        exportPotential: true,
        exportTargetCountries: ['Singapore', 'Indonesia'],
      },
      declarations,
      documents: uploadedDocs,
      formData: rawAnswers,
    });
  }

  static resetToDefault(): void {
    localStorage.removeItem(STORAGE_KEYS.APPLICATIONS);
    localStorage.removeItem(STORAGE_KEYS.NOTIFICATIONS);
    localStorage.removeItem(STORAGE_KEYS.BASELINE);
    this.saveApplications(INITIAL_APPLICATIONS);
    this.saveNotifications(INITIAL_NOTIFICATIONS);
    this.setBaselineThreshold(DEFAULT_BASELINE);
  }
}
