export type GrantStatus =
  | 'submitted'
  | 'screening'
  | 'prescreening_review'
  | 'group_deliberation'
  | 'shortlisted'
  | 'analyst_due_diligence'
  | 'committee_approval'
  | 'awarded'
  | 'rejected';

export type IndustrySector =
  | 'AgriTech & Food Security'
  | 'Deep Tech & AI'
  | 'Clean Energy & Mobility'
  | 'Digital Health & Biotech'
  | 'Smart Manufacturing & IoT'
  | 'Creative Multimedia & FinTech';

export type OrganizationCategory =
  | 'Syarikat Pemula (Startup)'
  | 'PKS'
  | 'Syarikat Terbitan Universiti atau Institusi Penyelidikan'
  | 'Pasukan Penyelidik';

export type MalaysianState =
  | 'Selangor'
  | 'Kuala Lumpur'
  | 'Penang'
  | 'Johor'
  | 'Sarawak'
  | 'Sabah'
  | 'Perak'
  | 'Kedah'
  | 'Melaka'
  | 'Pahang'
  | 'Negeri Sembilan'
  | 'Terengganu'
  | 'Kelantan'
  | 'Perlis'
  | 'Putrajaya'
  | 'Labuan';

export type TurnoverTier =
  | '< RM500K'
  | 'RM500K - RM2M'
  | 'RM2M - RM5M'
  | '> RM5M';

export type IPStatus =
  | 'Patented'
  | 'Patent Pending'
  | 'Trade Secret'
  | 'Copyright'
  | 'None';

export type TRLLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type CRLLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface CorporateShareholderInfo {
  name: string;
  countryOfIncorporation: string;
  registrationNo: string;
  equityPercent: number;
  hasControlOverApplicant: 'Ya' | 'Tidak';
}

export interface OwnershipInfo {
  malaysianIndividualPct: number;
  foreignIndividualPct: number;
  corporateShareholderPct: number;
  totalShareholdingPct: number;
  majorityMalaysianOwned: 'Ya' | 'Tidak'; // Melebihi 51% warganegara Malaysia
  corporateShareholder?: CorporateShareholderInfo;
}

export interface CompanyInfo {
  name: string;
  ssmNumber: string;
  incorporationYear: number;
  incorporationDate?: string; // q15_tarikhPenubuhan (YYYY-MM-DD)
  organizationCategory?: OrganizationCategory; // q13_kategoriOrganisasi
  state: MalaysianState;
  registeredStateRaw?: string; // q17_alamatNegeri (e.g. Pulau Pinang / Wilayah Persekutuan Kuala Lumpur)
  city: string;
  annualTurnover: number;
  turnoverTier: TurnoverTier;
  paidUpCapital: number;
  employeeCount: number;
  sector: IndustrySector;
  industry?: string; // q19_industri (exact 35 Jotform industry options)
  website?: string; // q18_lamanSesawang
  address: string; // q16_alamatBerdaftar
  bumiputeraStatus?: 'Ya' | 'Tidak'; // q21_statusBumiputera
  ownership?: OwnershipInfo; // Section B: Entiti Tempatan
}

export interface ApplicantInfo {
  fullName: string; // q5_namaPermohon
  designation: string; // q10_jawatan
  email: string; // q11_alamatEmel
  phone: string; // q12_nomborTelefon
  identificationNo: string;
  secondaryContactName?: string;
  secondaryContactPhone?: string;
}

export interface TRLValidationInfo {
  demonstratedInOperationalEnv: 'Ya' | 'Tidak'; // q48_adakahPrototaip
  demoLocation: string; // q49_diManakah
  demoDate: string; // q50_bilakahDemonstrasi
  demoWitnesses: string; // q51_siapakahYang
  demoOutcome: string; // q52_apakahYang
  trlStatement: string; // q54_apakahTahap
}

export interface CRLValidationInfo {
  crlLevel: CRLLevel; // q63_apakahTahap63 (1-9)
  crlStatement: string;
  identifiedTargetSegment: 'Ya' | 'Tidak'; // q56_adakahAnda56
  testedWithCustomers: 'Ya' | 'Tidak'; // q57_adakahPenyelesaian
  customersEngagedCount: number; // q58_bilanganBakal
  marketValidationActivity: string; // q59_apakahAktiviti
  marketValidationOutcome: string; // q60_apakahHasil
}

export interface ProductionTechInfo {
  productName: string;
  tagline: string;
  trlLevel: TRLLevel; // q54_apakahTahap (1-9)
  productDescription: string;
  hasIp?: 'Ya' | 'Tidak'; // q22_adakahAnda
  ipOwner?: string; // q23_siapakahPemilik
  ipStatus: IPStatus;
  productionReadiness: string;
  currentCapacity: string;
  targetMilestones: string[];
  trlValidation?: TRLValidationInfo; // Section C
  crlValidation?: CRLValidationInfo; // Section D
}

export interface FundBreakdownItem {
  category: string;
  amount: number;
  percentage: number;
  plannedActivities?: string; // q65 col 1
  notes?: string; // q65 col 2
}

export interface FundingJustification {
  techAndReasonDP: string; // q68_terangkanTeknologi (<300 words)
  commercializationGap: string; // q69_huraikanJurang (<300 words)
}

export interface Form1Declarations {
  rightToSubmitTech: boolean; // q71_hakUntuk
  conflictOfInterest: boolean; // q72_konflikKepentingan
  noDoubleFunding: boolean; // q73_tuntutanPembiayaan
  dueDiligenceConsent: boolean; // q74_usahaWajar
  accuracyDeclaration: boolean; // q75_pengisytiharanKetepatan
  pdpaConsent: boolean; // q77_persetujuanPdpa
  authorizedSignatory: boolean; // q78_penandatanganYang
  declarationDate: string; // q80_tarikh
}

export interface MarketInfo {
  targetMarket: string;
  targetCustomerProfile: string;
  tamSamSom: string;
  fundingRequested: number; // q66_jumlahPembiayaan (Max RM 1,000,000)
  utilizationBreakdown: FundBreakdownItem[]; // q65_kategoriPerbelanjaan (6 categories)
  justification?: FundingJustification; // q68 & q69
  revenueModel: string;
  exportPotential: boolean;
  exportTargetCountries: string[];
}

export interface DocumentAttachment {
  id: string;
  name: string;
  type: string;
  size: string;
  section?: 'TRL (Section C)' | 'CRL (Section D)' | 'Company Stamp (Section G)' | 'Company Stamp (Section F)' | 'General';
  url?: string;
  uploadedAt: string;
}

export type ChecklistMeetChoice = 'Meets' | 'No';
export type ChecklistSufficientChoice = 'Sufficient' | 'Insufficient';

export interface PrescreeningChecklist {
  sectionA: ChecklistMeetChoice; // Eligible applicant category and organisation or team identified
  sectionB: ChecklistMeetChoice; // Declared Malaysian ownership meets programme requirements
  sectionC: ChecklistMeetChoice; // Stated TRL and demonstration indicate TRL 7 or above
  sectionD: ChecklistMeetChoice; // Stated CRL and customer validation indicate CRL 3 or above
  sectionE: ChecklistSufficientChoice; // Proposed activities and costs are clear and within RM1 million
  sectionF: ChecklistSufficientChoice; // Technology, funding need and commercialisation outcome are clear
}

export type PrescreeningVoteOption = 'shortlist' | 'do_not_shortlist';

export type PrescreeningOutcome =
  | 'pending'
  | 'shortlisted'
  | 'group_discussion'
  | 'rejected';

export interface AnalystPrescreeningVote {
  reviewerId: string;
  reviewerName: string;
  reviewerRole: string;
  checklist: PrescreeningChecklist;
  overallVote: PrescreeningVoteOption;
  justification: string;
  evaluatedAt: string;
}

export interface SupplementarySubmission {
  id: string;
  formId?: string;
  formTitle: string;
  submittedAt: string;
  data: Record<string, any>;
  documents?: DocumentAttachment[];
}

export interface GrantApplication {
  id: string; // e.g., CRG-2026-0841 or DPF00002
  submissionSource: 'portal' | 'jotform_webhook';
  jotformSubmissionId?: string;
  status: GrantStatus;
  company: CompanyInfo;
  applicant: ApplicantInfo;
  technology: ProductionTechInfo;
  market: MarketInfo;
  documents: DocumentAttachment[];
  declarations?: Form1Declarations; // Section G
  assignedReviewers: [string, string]; // [analyst1Id, analyst2Id]
  reviewTokens?: { r1: string; r2: string };
  reviewer1Vote?: AnalystPrescreeningVote;
  reviewer2Vote?: AnalystPrescreeningVote;
  prescreeningOutcome?: PrescreeningOutcome;
  rejectionReason?: string;
  assignedAnalystId?: string;
  assignedAnalystName?: string;
  analystNotes?: string;
  committeeDecision?: {
    decision: 'approved' | 'conditional' | 'rejected';
    memo: string;
    grantApprovedAmount: number;
    approvedDate: string;
  };
  formData?: Record<string, any>; // Stores arbitrary & changing form questions from Jotform/custom forms
  supplementarySubmissions?: SupplementarySubmission[]; // Form 2 (Due Diligence / Traction / Future Plans) linked via application_id
  createdAt: string;
  updatedAt: string;
}

export interface EmailNotification {
  id: string;
  applicationId: string;
  companyName: string;
  recipientEmail: string;
  recipientName: string;
  recipientRole: 'applicant' | 'reviewer' | 'analyst' | 'committee';
  subject: string;
  body: string;
  templateType:
    | 'SUBMISSION_CONFIRMATION'
    | 'REVIEWER_ASSIGNMENT'
    | 'SHORTLIST_ANALYST_ALERT'
    | 'APPLICANT_SHORTLISTED'
    | 'CLARIFICATION_REQUIRED'
    | 'GRANT_AWARD_OFFER'
    | 'APPLICATION_REJECTED';
  sentAt: string;
  status: 'delivered' | 'simulated';
}

export interface ReviewerProfile {
  id: string;
  name: string;
  email: string;
  expertise: IndustrySector[];
  organization: string;
  activeReviewsCount: number;
}

export interface AnalystProfile {
  id: string;
  name: string;
  email: string;
  specialization: string;
  activeCasesCount: number;
  isActive: boolean;
  googleChatWebhookUrl?: string;
  createdAt?: string;
}
