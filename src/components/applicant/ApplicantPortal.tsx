import React, { useState } from 'react';
import {
  GrantApplication,
  TurnoverTier,
  IPStatus,
  OrganizationCategory,
  TRLLevel,
  CRLLevel,
  DocumentAttachment,
} from '../../types/grant';
import {
  JOTFORM_FORM_1_ID,
  JOTFORM_FORM_1_URL,
  JOTFORM_FORM_1_TITLE,
  MAX_DP_FUNDING_RM,
  ORGANIZATION_CATEGORIES,
  JOTFORM_STATES,
  JOTFORM_INDUSTRIES,
  TRL_LEVEL_OPTIONS,
  CRL_LEVEL_OPTIONS,
  DEMO_LOCATION_OPTIONS,
  DEMO_WITNESS_OPTIONS,
  MARKET_VALIDATION_ACTIVITIES,
  DP_BUDGET_CATEGORIES,
  FORM1_DECLARATION_ITEMS,
  COUNTRIES_LIST,
  normalizeMalaysianState,
  mapIndustryToMacroSector,
} from '../../constants/form1Config';
import {
  Building2,
  Cpu,
  TrendingUp,
  CheckCircle2,
  Search,
  Upload,
  ArrowRight,
  ArrowLeft,
  FileCheck,
  Clock,
  ShieldCheck,
  ExternalLink,
  AlertTriangle,
  Users,
  DollarSign,
  FileText,
} from 'lucide-react';

interface ApplicantPortalProps {
  onSubmitApplication: (appData: any) => GrantApplication;
  existingApplications: GrantApplication[];
}

interface BudgetRowState {
  category: string;
  amount: number;
  plannedActivities: string;
  notes: string;
}

const countWords = (text: string): number => {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
};

export const ApplicantPortal: React.FC<ApplicantPortalProps> = ({
  onSubmitApplication,
  existingApplications,
}) => {
  const [activeMode, setActiveMode] = useState<'apply' | 'track'>('apply');
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  // SECTION A: Pemohon & Organisasi
  const [applicantName, setApplicantName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [designation, setDesignation] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [organizationCategory, setOrganizationCategory] = useState<OrganizationCategory>(
    'Syarikat Pemula (Startup)'
  );
  const [ssmNumber, setSsmNumber] = useState('');
  const [incorporationDate, setIncorporationDate] = useState('2022-05-15');
  const [address, setAddress] = useState('');
  const [registeredStateRaw, setRegisteredStateRaw] = useState('Selangor');
  const [website, setWebsite] = useState('');
  const [industry, setIndustry] = useState(JOTFORM_INDUSTRIES[0]);
  const [bumiputeraStatus, setBumiputeraStatus] = useState<'Ya' | 'Tidak'>('Ya');
  const [hasIp, setHasIp] = useState<'Ya' | 'Tidak'>('Ya');
  const [ipOwner, setIpOwner] = useState('');
  const [productName, setProductName] = useState('');
  const [annualTurnover, setAnnualTurnover] = useState(850000);

  // SECTION B: Entiti Tempatan - Pemilikan Saham
  const [malaysianIndividualPct, setMalaysianIndividualPct] = useState(80);
  const [foreignIndividualPct, setForeignIndividualPct] = useState(0);
  const [corporateShareholderPct, setCorporateShareholderPct] = useState(20);
  const [corpShareName, setCorpShareName] = useState('');
  const [corpShareCountry, setCorpShareCountry] = useState('Malaysia');
  const [corpShareReg, setCorpShareReg] = useState('');
  const [corpShareEquity, setCorpShareEquity] = useState(20);
  const [corpHasControl, setCorpHasControl] = useState<'Ya' | 'Tidak'>('Tidak');
  const [majorityMalaysianOwned, setMajorityMalaysianOwned] = useState<'Ya' | 'Tidak'>('Ya');

  // SECTION C: Kesediaan Teknologi (TRL 1–9)
  const [demonstratedInOpEnv, setDemonstratedInOpEnv] = useState<'Ya' | 'Tidak'>('Ya');
  const [demoLocation, setDemoLocation] = useState(DEMO_LOCATION_OPTIONS[2]);
  const [demoDate, setDemoDate] = useState('2026-09-15');
  const [demoWitnesses, setDemoWitnesses] = useState(DEMO_WITNESS_OPTIONS[0]);
  const [demoOutcome, setDemoOutcome] = useState('');
  const [trlLevel, setTrlLevel] = useState<TRLLevel>(7);
  const [trlFiles, setTrlFiles] = useState<{ name: string; size: string; type: string }[]>([
    { name: 'Laporan_Ujian_Pengesahan_TRL.pdf', size: '3.2 MB', type: 'application/pdf' },
  ]);

  // SECTION D: Kesediaan Komersial (CRL 1–9)
  const [identifiedTargetSegment, setIdentifiedTargetSegment] = useState<'Ya' | 'Tidak'>('Ya');
  const [testedWithCustomers, setTestedWithCustomers] = useState<'Ya' | 'Tidak'>('Ya');
  const [customersEngagedCount, setCustomersEngagedCount] = useState(5);
  const [marketValidationActivity, setMarketValidationActivity] = useState(
    MARKET_VALIDATION_ACTIVITIES[3]
  );
  const [marketValidationOutcome, setMarketValidationOutcome] = useState('');
  const [crlLevel, setCrlLevel] = useState<CRLLevel>(6);
  const [crlFiles, setCrlFiles] = useState<{ name: string; size: string; type: string }[]>([
    { name: 'Dokumen_LOI_MaklumBalas_Pelanggan.pdf', size: '1.9 MB', type: 'application/pdf' },
  ]);

  // SECTION E: Anggaran Peruntukan & Justifikasi Pembiayaan
  const [budgetRows, setBudgetRows] = useState<BudgetRowState[]>([
    {
      category: DP_BUDGET_CATEGORIES[0],
      amount: 300000,
      plannedActivities: 'Pembangunan jig pemasangan & penambahbaikan prototaip industri',
      notes: 'Sebut harga pembekal tempatan dilampirkan',
    },
    {
      category: DP_BUDGET_CATEGORIES[1],
      amount: 200000,
      plannedActivities: 'Pemasaran B2B & penghantaran unit ujian rintis berbayar',
      notes: 'Fokus pelanggan korporat Malaysia',
    },
    {
      category: DP_BUDGET_CATEGORIES[2],
      amount: 150000,
      plannedActivities: 'Pensijilan keselamatan SIRIM / standard industri berkaitan',
      notes: 'Dijadualkan suku kedua',
    },
    {
      category: DP_BUDGET_CATEGORIES[3],
      amount: 0,
      plannedActivities: '',
      notes: '',
    },
    {
      category: DP_BUDGET_CATEGORIES[4],
      amount: 0,
      plannedActivities: '',
      notes: '',
    },
    {
      category: DP_BUDGET_CATEGORIES[5],
      amount: 0,
      plannedActivities: '',
      notes: '',
    },
  ]);
  const [techAndReasonDP, setTechAndReasonDP] = useState('');
  const [commercializationGap, setCommercializationGap] = useState('');

  // SECTION F: Perakuan & Penghantaran
  const [declarations, setDeclarations] = useState({
    rightToSubmitTech: true,
    conflictOfInterest: true,
    noDoubleFunding: true,
    dueDiligenceConsent: true,
    accuracyDeclaration: true,
    pdpaConsent: true,
    authorizedSignatory: true,
  });
  const [declarationDate, setDeclarationDate] = useState(new Date().toISOString().split('T')[0]);
  const [stampFiles, setStampFiles] = useState<{ name: string; size: string; type: string }[]>([
    { name: 'Cop_Syarikat_Surat_Kebenaran.pdf', size: '0.9 MB', type: 'application/pdf' },
  ]);

  // Tracking State
  const [searchRefId, setSearchRefId] = useState('');
  const [trackedApp, setTrackedApp] = useState<GrantApplication | null>(null);

  const totalEquityPct =
    Number(malaysianIndividualPct || 0) +
    Number(foreignIndividualPct || 0) +
    Number(corporateShareholderPct || 0);

  const totalFundingRequested = budgetRows.reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const exceedsDpCap = totalFundingRequested > MAX_DP_FUNDING_RM;

  const techWords = countWords(techAndReasonDP);
  const gapWords = countWords(commercializationGap);

  const getTurnoverTier = (amt: number): TurnoverTier => {
    if (amt >= 5000000) return '> RM5M';
    if (amt >= 2000000) return 'RM2M - RM5M';
    if (amt >= 500000) return 'RM500K - RM2M';
    return '< RM500K';
  };

  const handleBudgetRowChange = (
    idx: number,
    field: keyof BudgetRowState,
    val: string | number
  ) => {
    setBudgetRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row))
    );
  };

  const handleUploadForSection = (
    setter: React.Dispatch<React.SetStateAction<{ name: string; size: string; type: string }[]>>,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (e.target.files && e.target.files.length > 0) {
      const added = Array.from(e.target.files).map((f) => ({
        name: f.name,
        size: `${Math.max(0.1, f.size / (1024 * 1024)).toFixed(1)} MB`,
        type: f.type || 'application/pdf',
      }));
      setter((prev) => [...prev, ...added]);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (exceedsDpCap) {
      setValidationError(
        `Jumlah pembiayaan DP dipohon (RM ${totalFundingRequested.toLocaleString()}) melebihi had maksimum RM 1,000,000.`
      );
      setCurrentStep(5);
      return;
    }

    const allDeclared = Object.values(declarations).every(Boolean);
    if (!allDeclared) {
      setValidationError('Sila tanda semua 7 perakuan wajib di Bahagian G sebelum penghantaran.');
      setCurrentStep(7);
      return;
    }

    const trlMeta = TRL_LEVEL_OPTIONS.find((t) => t.level === trlLevel);
    const crlMeta = CRL_LEVEL_OPTIONS.find((c) => c.level === crlLevel);
    const finalCompanyName = companyName.trim() || 'Alpha NextGen Innovations Sdn Bhd';
    const finalTechSummary =
      techAndReasonDP.trim() ||
      'Teknologi dibangunkan untuk meningkatkan kecekapan industri tempatan dan memerlukan Dana Pengkomersialan (DP) bagi pensijilan serta skala pengeluaran komersial.';
    const finalGapSummary =
      commercializationGap.trim() ||
      'Jurang utama adalah kos pensijilan standard industri serta peralatan pengeluaran bagi memenuhi kontrak pelanggan korporat.';

    const normalizedState = normalizeMalaysianState(registeredStateRaw);
    const macroSector = mapIndustryToMacroSector(industry);
    const incYear = parseInt(incorporationDate.slice(0, 4), 10) || 2022;

    const allDocuments: DocumentAttachment[] = [
      ...trlFiles.map((f, i) => ({
        id: `doc-trl-${Date.now()}-${i}`,
        name: f.name,
        type: f.type,
        size: f.size,
        section: 'TRL (Section C)' as const,
        uploadedAt: new Date().toISOString().split('T')[0],
      })),
      ...crlFiles.map((f, i) => ({
        id: `doc-crl-${Date.now()}-${i}`,
        name: f.name,
        type: f.type,
        size: f.size,
        section: 'CRL (Section D)' as const,
        uploadedAt: new Date().toISOString().split('T')[0],
      })),
      ...stampFiles.map((f, i) => ({
        id: `doc-stamp-${Date.now()}-${i}`,
        name: f.name,
        type: f.type,
        size: f.size,
        section: 'Company Stamp (Section G)' as const,
        uploadedAt: new Date().toISOString().split('T')[0],
      })),
    ];

    const utilizationBreakdown = budgetRows
      .filter((r) => Number(r.amount) > 0 || r.plannedActivities.trim())
      .map((r) => ({
        category: r.category,
        amount: Number(r.amount || 0),
        percentage:
          totalFundingRequested > 0
            ? Math.round((Number(r.amount || 0) / totalFundingRequested) * 100)
            : 0,
        plannedActivities: r.plannedActivities,
        notes: r.notes,
      }));

    const created = onSubmitApplication({
      submissionSource: 'portal',
      status: 'submitted',
      company: {
        name: finalCompanyName,
        ssmNumber: ssmNumber.trim() || '202301049210 (1482012-P)',
        incorporationYear: incYear,
        incorporationDate,
        organizationCategory,
        state: normalizedState,
        registeredStateRaw,
        city: normalizedState,
        annualTurnover,
        turnoverTier: getTurnoverTier(annualTurnover),
        paidUpCapital: Math.round(annualTurnover * 0.25),
        employeeCount: 12,
        sector: macroSector,
        industry,
        website: website.trim(),
        address: address.trim() || `Technology Park Malaysia, ${registeredStateRaw}`,
        bumiputeraStatus,
        ownership: {
          malaysianIndividualPct,
          foreignIndividualPct,
          corporateShareholderPct,
          totalShareholdingPct: totalEquityPct,
          majorityMalaysianOwned,
          corporateShareholder: corpShareName.trim()
            ? {
                name: corpShareName.trim(),
                countryOfIncorporation: corpShareCountry,
                registrationNo: corpShareReg.trim(),
                equityPercent: corpShareEquity,
                hasControlOverApplicant: corpHasControl,
              }
            : undefined,
        },
      },
      applicant: {
        fullName: applicantName.trim() || 'Dr. Hishamudin Bin Kassim',
        designation: designation.trim() || 'Ketua Pegawai Eksekutif',
        email: email.trim() || 'hishamudin@alphanextgen.my',
        phone: phone.trim() || '+60 12-382 1092',
        identificationNo: 'Disahkan melalui Portal',
      },
      technology: {
        productName: productName.trim() || `${finalCompanyName} — ${industry} Innovation`,
        tagline: `${organizationCategory} · ${industry}`,
        trlLevel,
        productDescription: finalTechSummary,
        hasIp,
        ipOwner: hasIp === 'Ya' ? ipOwner.trim() || finalCompanyName : 'Tiada',
        ipStatus: (hasIp === 'Ya' ? 'Patent Pending' : 'None') as IPStatus,
        productionReadiness:
          demoOutcome.trim() ||
          `Didemonstrasikan di ${demoLocation} pada ${demoDate} (Disaksikan oleh: ${demoWitnesses})`,
        currentCapacity: `${demoLocation} (${demoDate})`,
        targetMilestones: utilizationBreakdown
          .filter((b) => b.plannedActivities)
          .map((b) => `${b.category}: ${b.plannedActivities}`),
        trlValidation: {
          demonstratedInOperationalEnv: demonstratedInOpEnv,
          demoLocation,
          demoDate,
          demoWitnesses,
          demoOutcome: demoOutcome.trim() || 'Prototaip disahkan dalam persekitaran operasi.',
          trlStatement: trlMeta?.fullJotformValue || `TRL ${trlLevel}`,
        },
        crlValidation: {
          crlLevel,
          crlStatement: crlMeta?.fullJotformValue || `CRL ${crlLevel}`,
          identifiedTargetSegment,
          testedWithCustomers,
          customersEngagedCount,
          marketValidationActivity,
          marketValidationOutcome:
            marketValidationOutcome.trim() ||
            `Pengesahan dijalankan bersama ${customersEngagedCount} pelanggan melalui ${marketValidationActivity}.`,
        },
      },
      market: {
        targetMarket: marketValidationActivity,
        targetCustomerProfile: `${customersEngagedCount} bakal pelanggan terlibat`,
        tamSamSom: `CRL ${crlLevel} · ${customersEngagedCount} pelanggan sasaran`,
        fundingRequested: totalFundingRequested,
        utilizationBreakdown,
        justification: {
          techAndReasonDP: finalTechSummary,
          commercializationGap: finalGapSummary,
        },
        revenueModel: finalGapSummary,
        exportPotential: true,
        exportTargetCountries: ['Singapore', 'Indonesia'],
      },
      declarations: {
        ...declarations,
        declarationDate,
      },
      documents: allDocuments,
      formData: {
        jotform_reference_form_id: JOTFORM_FORM_1_ID,
        q5_namaPermohon: applicantName.trim() || 'Dr. Hishamudin Bin Kassim',
        q9_namaOrganisasi: finalCompanyName,
        q13_kategoriOrganisasi: organizationCategory,
        q17_alamatNegeri: registeredStateRaw,
        q19_industri: industry,
        q21_statusBumiputera: bumiputeraStatus,
        q45_adakahSyarikat: majorityMalaysianOwned,
        q54_apakahTahap: trlMeta?.fullJotformValue,
        q63_apakahTahap63: crlMeta?.fullJotformValue,
        q66_jumlahPembiayaan: totalFundingRequested,
      },
    });

    setSubmittedRef(created.id);
  };

  const handleTrackSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const found = existingApplications.find(
      (a) => a.id.toLowerCase() === searchRefId.trim().toLowerCase()
    );
    setTrackedApp(found || null);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header & Mode Switcher */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-wider font-bold text-sky-700">
            Dana Pengkomersialan (DP) · Form ID {JOTFORM_FORM_1_ID}
          </span>
          <h1 className="text-xl font-bold text-slate-900 mt-1">
            {JOTFORM_FORM_1_TITLE}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Aligned 100% with Jotform Form 1 (Sections A–G) or submit directly on the official Jotform below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={JOTFORM_FORM_1_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Live Jotform ({JOTFORM_FORM_1_ID})
          </a>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveMode('apply')}
              className={`px-4 py-2 rounded-md transition-all ${
                activeMode === 'apply'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Borang Pra-Saringan (Form 1)
            </button>
            <button
              type="button"
              onClick={() => setActiveMode('track')}
              className={`px-4 py-2 rounded-md transition-all ${
                activeMode === 'track'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Track Status by Ref ID
            </button>
          </div>
        </div>
      </div>

      {activeMode === 'apply' && (
        <>
          {submittedRef ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4 shadow-sm">
              <div className="w-14 h-14 bg-emerald-50 border border-emerald-200 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">
                Borang Pra-Saringan Berjaya Dihantar!
              </h2>
              <p className="text-xs text-slate-600 max-w-lg mx-auto">
                Your Form 1 eligibility screening submission has been recorded across Sections A–G and synced with the central pipeline.
              </p>
              <div className="inline-block bg-slate-50 border border-slate-200 rounded-lg p-4 font-mono text-base font-bold text-slate-900 my-2">
                Reference ID: <span className="text-sky-700">{submittedRef}</span>
              </div>
              <div className="pt-4 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedRef(null);
                    setCurrentStep(1);
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Submit Another Proposal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchRefId(submittedRef);
                    const found = existingApplications.find((a) => a.id === submittedRef);
                    setTrackedApp(found || null);
                    setActiveMode('track');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-sm"
                >
                  Track Application Status
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              {/* 7-Step Indicator matching Sections A–G */}
              <div className="grid grid-cols-2 sm:grid-cols-7 border-b border-slate-200 bg-slate-50 text-[11px]">
                {[
                  { step: 1, label: 'A. Applicant & Org', icon: Building2 },
                  { step: 2, label: 'B. Saham Tempatan', icon: Users },
                  { step: 3, label: 'C. TRL (1–9)', icon: Cpu },
                  { step: 4, label: 'D. CRL (1–9)', icon: TrendingUp },
                  { step: 5, label: 'E. Bajet DP', icon: DollarSign },
                  { step: 6, label: 'F. Funding Justif.', icon: FileText },
                  { step: 7, label: 'G. Declaration', icon: ShieldCheck },
                ].map((s) => {
                  const Icon = s.icon;
                  const isActive = currentStep === s.step;
                  const isDone = currentStep > s.step;
                  return (
                    <button
                      key={s.step}
                      type="button"
                      onClick={() => setCurrentStep(s.step)}
                      className={`p-3 text-center border-r last:border-r-0 border-slate-200 flex flex-col items-center gap-1 transition-colors ${
                        isActive
                          ? 'bg-white text-sky-700 font-bold border-b-2 border-b-sky-600'
                          : isDone
                          ? 'text-slate-800 font-medium'
                          : 'text-slate-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="truncate w-full">{s.label}</span>
                    </button>
                  );
                })}
              </div>

              {validationError && (
                <div className="m-6 mb-0 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{validationError}</span>
                </div>
              )}

              <form onSubmit={handleFormSubmit} className="p-6 space-y-6">
                {/* STEP 1: SECTION A - APPLICANT AND ORGANISATION */}
                {currentStep === 1 && (
                  <div className="space-y-4">
                    <div className="border-b border-slate-100 pb-2">
                      <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                        A. Applicant and Organisation (Maklumat Pemohon &amp; Organisasi)
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Jotform fields q5–q23: Maklumat pegawai pemohon, pendaftaran SSM, industri, status Bumiputera &amp; pemilikan IP.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Nama Pemohon (q5_namaPermohon) *
                        </label>
                        <input
                          type="text"
                          required
                          value={applicantName}
                          onChange={(e) => setApplicantName(e.target.value)}
                          placeholder="cth. Dr. Syahril Nizam Bin Ahmad"
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 focus:ring-1 focus:ring-sky-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Nama Organisasi (q9_namaOrganisasi) *
                        </label>
                        <input
                          type="text"
                          required
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          placeholder="cth. BioHarvest Dynamics Sdn Bhd"
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 focus:ring-1 focus:ring-sky-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Jawatan (q10_jawatan) *
                        </label>
                        <input
                          type="text"
                          required
                          value={designation}
                          onChange={(e) => setDesignation(e.target.value)}
                          placeholder="cth. Ketua Pegawai Teknologi (CTO)"
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 focus:ring-1 focus:ring-sky-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Alamat E-mel (q11_alamatEmel) *
                        </label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="cth. nama@organisasi.my"
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 focus:ring-1 focus:ring-sky-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Nombor Telefon (q12_nomborTelefon) *
                        </label>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="cth. +60 12-384 9912"
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 font-mono focus:ring-1 focus:ring-sky-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Kategori Organisasi (q13_kategoriOrganisasi) *
                        </label>
                        <select
                          value={organizationCategory}
                          onChange={(e) =>
                            setOrganizationCategory(e.target.value as OrganizationCategory)
                          }
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 bg-slate-50 font-medium"
                        >
                          {ORGANIZATION_CATEGORIES.map((cat) => (
                            <option key={cat.value} value={cat.value}>
                              {cat.value}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Nombor Pendaftaran SSM (q14_nomborPendaftaran) *
                        </label>
                        <input
                          type="text"
                          required
                          value={ssmNumber}
                          onChange={(e) => setSsmNumber(e.target.value)}
                          placeholder="cth. 202101034821 (1428930-T)"
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 font-mono focus:ring-1 focus:ring-sky-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Tarikh Penubuhan Syarikat (q15_tarikhPenubuhan) *
                        </label>
                        <input
                          type="date"
                          required
                          value={incorporationDate}
                          onChange={(e) => setIncorporationDate(e.target.value)}
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 font-mono focus:ring-1 focus:ring-sky-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Alamat Negeri Berdaftar (q17_alamatNegeri) *
                        </label>
                        <select
                          value={registeredStateRaw}
                          onChange={(e) => setRegisteredStateRaw(e.target.value)}
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 bg-slate-50 font-medium"
                        >
                          {JOTFORM_STATES.map((st) => (
                            <option key={st.raw} value={st.raw}>
                              {st.raw}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Laman Sesawang (q18_lamanSesawang) *
                        </label>
                        <input
                          type="url"
                          value={website}
                          onChange={(e) => setWebsite(e.target.value)}
                          placeholder="https://abc.com"
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 focus:ring-1 focus:ring-sky-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Industri (q19_industri — 35 Pilihan) *
                        </label>
                        <select
                          value={industry}
                          onChange={(e) => setIndustry(e.target.value)}
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 bg-slate-50 font-medium"
                        >
                          {JOTFORM_INDUSTRIES.map((ind) => (
                            <option key={ind} value={ind}>
                              {ind}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Status Bumiputera (q21_statusBumiputera) *
                        </label>
                        <div className="flex gap-3 pt-1">
                          {(['Ya', 'Tidak'] as const).map((opt) => (
                            <label
                              key={opt}
                              className={`flex-1 flex items-center justify-center gap-2 p-2 rounded-md border text-xs font-semibold cursor-pointer ${
                                bumiputeraStatus === opt
                                  ? 'bg-sky-50 border-sky-500 text-sky-900'
                                  : 'bg-white border-slate-200 text-slate-600'
                              }`}
                            >
                              <input
                                type="radio"
                                name="bumiputeraStatus"
                                checked={bumiputeraStatus === opt}
                                onChange={() => setBumiputeraStatus(opt)}
                                className="accent-sky-600"
                              />
                              {opt}
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Alamat Berdaftar (q16_alamatBerdaftar) *
                      </label>
                      <textarea
                        rows={2}
                        required
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Alamat penuh berdaftar syarikat..."
                        className="w-full text-xs border border-slate-200 rounded-md p-2.5 focus:ring-1 focus:ring-sky-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Memiliki Hak Harta Intelek (IP)? (q22_adakahAnda)
                        </label>
                        <div className="flex gap-3 pt-1">
                          {(['Ya', 'Tidak'] as const).map((opt) => (
                            <label
                              key={opt}
                              className={`flex-1 flex items-center justify-center gap-2 p-2 rounded-md border text-xs font-semibold cursor-pointer ${
                                hasIp === opt
                                  ? 'bg-sky-50 border-sky-500 text-sky-900'
                                  : 'bg-white border-slate-200 text-slate-600'
                              }`}
                            >
                              <input
                                type="radio"
                                name="hasIp"
                                checked={hasIp === opt}
                                onChange={() => setHasIp(opt)}
                                className="accent-sky-600"
                              />
                              {opt}
                            </label>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Pemilik Sah Semasa IP (q23_siapakahPemilik)
                        </label>
                        <input
                          type="text"
                          value={ipOwner}
                          onChange={(e) => setIpOwner(e.target.value)}
                          placeholder="cth. Nama Syarikat / Universiti"
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 focus:ring-1 focus:ring-sky-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Nama Produk / Inovasi (Untuk Rujukan CRM)
                        </label>
                        <input
                          type="text"
                          value={productName}
                          onChange={(e) => setProductName(e.target.value)}
                          placeholder="cth. PrecisionPulse Smart Sensor"
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 focus:ring-1 focus:ring-sky-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Perolehan Tahunan Terkini (MYR - Analytics)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="10000"
                          value={annualTurnover}
                          onChange={(e) => setAnnualTurnover(Number(e.target.value))}
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 font-mono focus:ring-1 focus:ring-sky-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 2: SECTION B - ENTITI TEMPATAN */}
                {currentStep === 2 && (
                  <div className="space-y-5">
                    <div className="border-b border-slate-100 pb-2">
                      <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                        B. Entiti Tempatan – Pemilikan Saham oleh Rakyat Malaysia
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Jotform fields q36–q45: Komposisi pemilikan ekuiti, butiran pemegang saham korporat &amp; pengesahan majoriti warganegara Malaysia (&gt;51%).
                      </p>
                    </div>

                    {/* Shareholding Matrix q36 + q38 */}
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                          <tr>
                            <th className="p-3">Kategori Pemegang Saham (q36_kategoriPemegang)</th>
                            <th className="p-3 w-48 text-right">Peratusan Pemilikan (%)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          <tr>
                            <td className="p-3 font-medium">
                              Pemegang saham individu warganegara Malaysia
                            </td>
                            <td className="p-3">
                              <input
                                type="number"
                                min="0"
                                max="100"
                                value={malaysianIndividualPct}
                                onChange={(e) => setMalaysianIndividualPct(Number(e.target.value))}
                                className="w-full text-right font-mono border border-slate-200 rounded px-2.5 py-1.5"
                              />
                            </td>
                          </tr>
                          <tr>
                            <td className="p-3 font-medium">Pemegang saham individu warga asing</td>
                            <td className="p-3">
                              <input
                                type="number"
                                min="0"
                                max="100"
                                value={foreignIndividualPct}
                                onChange={(e) => setForeignIndividualPct(Number(e.target.value))}
                                className="w-full text-right font-mono border border-slate-200 rounded px-2.5 py-1.5"
                              />
                            </td>
                          </tr>
                          <tr>
                            <td className="p-3 font-medium">Pemegang saham korporat</td>
                            <td className="p-3">
                              <input
                                type="number"
                                min="0"
                                max="100"
                                value={corporateShareholderPct}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  setCorporateShareholderPct(val);
                                  setCorpShareEquity(val);
                                }}
                                className="w-full text-right font-mono border border-slate-200 rounded px-2.5 py-1.5"
                              />
                            </td>
                          </tr>
                        </tbody>
                        <tfoot className="bg-slate-50 border-t border-slate-200 font-bold">
                          <tr>
                            <td className="p-3">Jumlah % (q38_jumlah38)</td>
                            <td
                              className={`p-3 text-right font-mono ${
                                totalEquityPct === 100 ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {totalEquityPct}% {totalEquityPct !== 100 && '(Mesti 100%)'}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {/* Corporate Shareholder Details q40-q44 */}
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-4">
                      <h4 className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                        Maklumat Pemegang Saham Korporat (q40–q44)
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-semibold text-slate-700 block mb-1">
                            Nama Pemegang Saham Korporat (q40_namaPemegang)
                          </label>
                          <input
                            type="text"
                            value={corpShareName}
                            onChange={(e) => setCorpShareName(e.target.value)}
                            placeholder="cth. Malaysia Tech Ventures Sdn Bhd"
                            className="w-full text-xs border border-slate-200 rounded-md p-2.5 bg-white"
                          />
                        </div>

                        <div>
                          <label className="text-xs font-semibold text-slate-700 block mb-1">
                            Negara Pemerbadanan (q41_negaraPemerbadanan)
                          </label>
                          <select
                            value={corpShareCountry}
                            onChange={(e) => setCorpShareCountry(e.target.value)}
                            className="w-full text-xs border border-slate-200 rounded-md p-2.5 bg-white"
                          >
                            {COUNTRIES_LIST.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-xs font-semibold text-slate-700 block mb-1">
                            Nombor Pendaftaran SSM / Syarikat (q42_nomborPendaftaran42)
                          </label>
                          <input
                            type="text"
                            value={corpShareReg}
                            onChange={(e) => setCorpShareReg(e.target.value)}
                            placeholder="cth. 201801022911 (1284920-K)"
                            className="w-full text-xs border border-slate-200 rounded-md p-2.5 font-mono bg-white"
                          />
                        </div>

                        <div>
                          <label className="text-xs font-semibold text-slate-700 block mb-1">
                            Peratusan Pegangan Saham (%) (q43_peratusanPegangan)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={corpShareEquity}
                            onChange={(e) => setCorpShareEquity(Number(e.target.value))}
                            className="w-full text-xs border border-slate-200 rounded-md p-2.5 font-mono bg-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                        <div>
                          <label className="text-xs font-semibold text-slate-700 block mb-1">
                            Pemegang saham korporat mempunyai kawalan? (q44_adakahPemegang) *
                          </label>
                          <div className="flex gap-3">
                            {(['Ya', 'Tidak'] as const).map((opt) => (
                              <label
                                key={opt}
                                className={`flex-1 flex items-center justify-center gap-2 p-2 rounded-md border text-xs font-semibold cursor-pointer ${
                                  corpHasControl === opt
                                    ? 'bg-sky-50 border-sky-500 text-sky-900'
                                    : 'bg-white border-slate-200 text-slate-600'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name="corpHasControl"
                                  checked={corpHasControl === opt}
                                  onChange={() => setCorpHasControl(opt)}
                                  className="accent-sky-600"
                                />
                                {opt}
                              </label>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="text-xs font-semibold text-slate-700 block mb-1">
                            Dimiliki majoritinya (&gt;51%) oleh warganegara Malaysia? (q45_adakahSyarikat) *
                          </label>
                          <div className="flex gap-3">
                            {(['Ya', 'Tidak'] as const).map((opt) => (
                              <label
                                key={opt}
                                className={`flex-1 flex items-center justify-center gap-2 p-2 rounded-md border text-xs font-semibold cursor-pointer ${
                                  majorityMalaysianOwned === opt
                                    ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                                    : 'bg-white border-slate-200 text-slate-600'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name="majorityMalaysianOwned"
                                  checked={majorityMalaysianOwned === opt}
                                  onChange={() => setMajorityMalaysianOwned(opt)}
                                  className="accent-emerald-600"
                                />
                                {opt}
                              </label>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 3: SECTION C - KESEDIAAN TEKNOLOGI (TRL 1–9) */}
                {currentStep === 3 && (
                  <div className="space-y-4">
                    <div className="border-b border-slate-100 pb-2">
                      <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                        C. Kesediaan Teknologi (TRL 1 – 9)
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Jotform fields q48–q54: Pengesahan demonstrasi persekitaran operasi, saksi, laporan bukti &amp; tahap TRL semasa.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Prototaip ditunjukkan dalam persekitaran operasi sebenar? (q48) *
                        </label>
                        <div className="flex gap-3">
                          {(['Ya', 'Tidak'] as const).map((opt) => (
                            <label
                              key={opt}
                              className={`flex-1 flex items-center justify-center gap-2 p-2 rounded-md border text-xs font-semibold cursor-pointer ${
                                demonstratedInOpEnv === opt
                                  ? 'bg-sky-50 border-sky-500 text-sky-900'
                                  : 'bg-white border-slate-200 text-slate-600'
                              }`}
                            >
                              <input
                                type="radio"
                                name="demonstratedInOpEnv"
                                checked={demonstratedInOpEnv === opt}
                                onChange={() => setDemonstratedInOpEnv(opt)}
                                className="accent-sky-600"
                              />
                              {opt}
                            </label>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Di manakah demonstrasi dijalankan? (q49_diManakah) *
                        </label>
                        <select
                          value={demoLocation}
                          onChange={(e) => setDemoLocation(e.target.value)}
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 bg-slate-50 font-medium"
                        >
                          {DEMO_LOCATION_OPTIONS.map((loc) => (
                            <option key={loc} value={loc}>
                              {loc}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Bilakah demonstrasi dijalankan? (q50_bilakahDemonstrasi) *
                        </label>
                        <input
                          type="date"
                          value={demoDate}
                          onChange={(e) => setDemoDate(e.target.value)}
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 font-mono"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Siapakah yang terlibat atau menyaksikan? (q51_siapakahYang) *
                        </label>
                        <select
                          value={demoWitnesses}
                          onChange={(e) => setDemoWitnesses(e.target.value)}
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 bg-slate-50 font-medium"
                        >
                          {DEMO_WITNESS_OPTIONS.map((w) => (
                            <option key={w} value={w}>
                              {w}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Apakah yang telah didemonstrasikan dan apakah hasil yang diperoleh? (q52) *
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={demoOutcome}
                        onChange={(e) => setDemoOutcome(e.target.value)}
                        placeholder="Huraikan keputusan ujian, prestasi prototaip dan dapatan pengesahan..."
                        className="w-full text-xs border border-slate-200 rounded-md p-2.5 focus:ring-1 focus:ring-sky-500"
                      />
                    </div>

                    {/* TRL 1-9 Selector */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                        Apakah tahap TRL semasa bagi inovasi anda? (q54_apakahTahap — TRL 1 hingga TRL 9) *
                      </label>
                      <select
                        value={trlLevel}
                        onChange={(e) => setTrlLevel(Number(e.target.value) as TRLLevel)}
                        className="w-full text-xs border border-slate-200 rounded-md p-2.5 bg-sky-50 font-semibold text-sky-950"
                      >
                        {TRL_LEVEL_OPTIONS.map((t) => (
                          <option key={t.level} value={t.level}>
                            {t.fullJotformValue} ({t.labelEn})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* q53 Upload */}
                    <div className="p-4 border border-dashed border-slate-300 rounded-lg bg-slate-50 space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold text-slate-800 block">
                            Dokumen Sokongan TRL (q53_dokumenSokongan) *
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Laporan, keputusan ujian, laporan pengesahan atau bukti teknikal lain.
                          </span>
                        </div>
                        <label className="px-3 py-1.5 text-xs font-semibold text-sky-700 bg-white border border-sky-300 rounded-md hover:bg-sky-50 cursor-pointer flex items-center gap-1.5">
                          <Upload className="w-3.5 h-3.5" />
                          Muat Naik
                          <input
                            type="file"
                            multiple
                            onChange={(e) => handleUploadForSection(setTrlFiles, e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <div className="space-y-1">
                        {trlFiles.map((f, idx) => (
                          <div key={idx} className="text-[11px] flex items-center justify-between bg-white px-2.5 py-1.5 rounded border border-slate-200">
                            <span className="flex items-center gap-1.5 font-medium text-slate-800">
                              <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                              {f.name}
                            </span>
                            <span className="font-mono text-slate-400">{f.size}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 4: SECTION D - KESEDIAAN KOMERSIAL (CRL 1–9) */}
                {currentStep === 4 && (
                  <div className="space-y-4">
                    <div className="border-b border-slate-100 pb-2">
                      <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                        D. Kesediaan Komersial (CRL 1 – 9)
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Jotform fields q56–q63: Segmen pelanggan sasaran, penglibatan bakal pelanggan, aktiviti pengesahan pasaran &amp; tahap CRL semasa.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Telah mengenal pasti segmen pelanggan sasaran? (q56) *
                        </label>
                        <div className="flex gap-3">
                          {(['Ya', 'Tidak'] as const).map((opt) => (
                            <label
                              key={opt}
                              className={`flex-1 flex items-center justify-center gap-2 p-2 rounded-md border text-xs font-semibold cursor-pointer ${
                                identifiedTargetSegment === opt
                                  ? 'bg-sky-50 border-sky-500 text-sky-900'
                                  : 'bg-white border-slate-200 text-slate-600'
                              }`}
                            >
                              <input
                                type="radio"
                                name="identifiedTargetSegment"
                                checked={identifiedTargetSegment === opt}
                                onChange={() => setIdentifiedTargetSegment(opt)}
                                className="accent-sky-600"
                              />
                              {opt}
                            </label>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Penyelesaian diuji/disahkan bersama bakal pelanggan? (q57) *
                        </label>
                        <div className="flex gap-3">
                          {(['Ya', 'Tidak'] as const).map((opt) => (
                            <label
                              key={opt}
                              className={`flex-1 flex items-center justify-center gap-2 p-2 rounded-md border text-xs font-semibold cursor-pointer ${
                                testedWithCustomers === opt
                                  ? 'bg-sky-50 border-sky-500 text-sky-900'
                                  : 'bg-white border-slate-200 text-slate-600'
                              }`}
                            >
                              <input
                                type="radio"
                                name="testedWithCustomers"
                                checked={testedWithCustomers === opt}
                                onChange={() => setTestedWithCustomers(opt)}
                                className="accent-sky-600"
                              />
                              {opt}
                            </label>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Bilangan bakal pelanggan / pengguna yang telah terlibat (q58) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          required
                          value={customersEngagedCount}
                          onChange={(e) => setCustomersEngagedCount(Number(e.target.value))}
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 font-mono"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Aktiviti pengesahan pasaran yang telah dijalankan (q59) *
                        </label>
                        <select
                          value={marketValidationActivity}
                          onChange={(e) => setMarketValidationActivity(e.target.value)}
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 bg-slate-50 font-medium"
                        >
                          {MARKET_VALIDATION_ACTIVITIES.map((act) => (
                            <option key={act} value={act}>
                              {act}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Apakah hasil daripada aktiviti pengesahan tersebut? (q60_apakahHasil) *
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={marketValidationOutcome}
                        onChange={(e) => setMarketValidationOutcome(e.target.value)}
                        placeholder="Nyatakan maklum balas pelanggan, komitmen pembelian, LOI atau hasil ujian rintis..."
                        className="w-full text-xs border border-slate-200 rounded-md p-2.5 focus:ring-1 focus:ring-sky-500"
                      />
                    </div>

                    {/* CRL 1-9 Selector */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                        Apakah tahap CRL semasa bagi inovasi anda? (q63_apakahTahap63 — CRL 1 hingga CRL 9) *
                      </label>
                      <select
                        value={crlLevel}
                        onChange={(e) => setCrlLevel(Number(e.target.value) as CRLLevel)}
                        className="w-full text-xs border border-slate-200 rounded-md p-2.5 bg-indigo-50 font-semibold text-indigo-950"
                      >
                        {CRL_LEVEL_OPTIONS.map((c) => (
                          <option key={c.level} value={c.level}>
                            {c.fullJotformValue} ({c.labelEn})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* q61 Upload */}
                    <div className="p-4 border border-dashed border-slate-300 rounded-lg bg-slate-50 space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold text-slate-800 block">
                            Dokumen Sokongan CRL (q61_dokumenSokongan61) *
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Maklum balas pelanggan, laporan pengesahan, laporan projek rintis, LOI, MoU atau rekod jualan.
                          </span>
                        </div>
                        <label className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-white border border-indigo-300 rounded-md hover:bg-indigo-50 cursor-pointer flex items-center gap-1.5">
                          <Upload className="w-3.5 h-3.5" />
                          Muat Naik
                          <input
                            type="file"
                            multiple
                            onChange={(e) => handleUploadForSection(setCrlFiles, e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <div className="space-y-1">
                        {crlFiles.map((f, idx) => (
                          <div key={idx} className="text-[11px] flex items-center justify-between bg-white px-2.5 py-1.5 rounded border border-slate-200">
                            <span className="flex items-center gap-1.5 font-medium text-slate-800">
                              <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                              {f.name}
                            </span>
                            <span className="font-mono text-slate-400">{f.size}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 5: SECTION E - ANGGARAN PERUNTUKAN (BUDGET ALLOCATION) */}
                {currentStep === 5 && (
                  <div className="space-y-5">
                    <div className="border-b border-slate-100 pb-2">
                      <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                        E. Anggaran Peruntukan Pembiayaan DP (Budget Allocation)
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Jotform fields q65–q66: Pecahan 6 kategori perbelanjaan (had maksimum RM1,000,000).
                      </p>
                    </div>

                    {/* 6-row Budget Matrix */}
                    <div className="border border-slate-200 rounded-lg overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                          <tr>
                            <th className="p-2.5 min-w-[200px]">Kategori Perbelanjaan Utama (q65)</th>
                            <th className="p-2.5 w-36">Anggaran Jumlah (RM)</th>
                            <th className="p-2.5 min-w-[220px]">Aktiviti Utama Yang Dirancang</th>
                            <th className="p-2.5 min-w-[160px]">Catatan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {budgetRows.map((row, idx) => (
                            <tr key={row.category}>
                              <td className="p-2.5 font-semibold text-slate-800">{row.category}</td>
                              <td className="p-2.5">
                                <input
                                  type="number"
                                  min="0"
                                  step="5000"
                                  value={row.amount}
                                  onChange={(e) =>
                                    handleBudgetRowChange(idx, 'amount', Number(e.target.value))
                                  }
                                  className="w-full font-mono text-right border border-slate-200 rounded px-2 py-1.5"
                                />
                              </td>
                              <td className="p-2.5">
                                <input
                                  type="text"
                                  value={row.plannedActivities}
                                  onChange={(e) =>
                                    handleBudgetRowChange(idx, 'plannedActivities', e.target.value)
                                  }
                                  placeholder="Aktiviti utama..."
                                  className="w-full border border-slate-200 rounded px-2 py-1.5"
                                />
                              </td>
                              <td className="p-2.5">
                                <input
                                  type="text"
                                  value={row.notes}
                                  onChange={(e) =>
                                    handleBudgetRowChange(idx, 'notes', e.target.value)
                                  }
                                  placeholder="Catatan..."
                                  className="w-full border border-slate-200 rounded px-2 py-1.5"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Calculated Total q66 */}
                    <div
                      className={`p-4 rounded-lg border flex flex-wrap items-center justify-between gap-3 ${
                        exceedsDpCap
                          ? 'bg-rose-50 border-rose-300 text-rose-900'
                          : 'bg-sky-50 border-sky-200 text-sky-950'
                      }`}
                    >
                      <div>
                        <span className="font-bold text-xs block uppercase tracking-wider">
                          JUMLAH PEMBIAYAAN DP DIPOHON (RM) (q66_jumlahPembiayaan)
                        </span>
                        <span className="text-[11px] opacity-80">
                          Had maksimum pembiayaan DP: RM 1,000,000
                        </span>
                      </div>
                      <div className="font-mono text-lg font-bold">
                        RM {totalFundingRequested.toLocaleString()}
                        {exceedsDpCap && (
                          <span className="block text-[11px] text-rose-700 font-sans font-semibold">
                            Melebihi had RM 1,000,000!
                          </span>
                        )}
                      </div>
                    </div>

                  </div>
                )}

                {/* STEP 6: SECTION F - FUNDING JUSTIFICATION */}
                {currentStep === 6 && (
                  <div className="space-y-5">
                    <div className="border-b border-slate-100 pb-2">
                      <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                        F. Funding Justification (Justifikasi Pembiayaan)
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Jotform fields q68–q69: Justifikasi keperluan Dana Pengkomersialan dan jurang pengkomersialan (&lt;300 patah perkataan).
                      </p>
                    </div>

                    {/* Justifications q68 & q69 */}
                    <div className="space-y-4">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-semibold text-slate-700">
                            Terangkan teknologi anda dan sebab anda memerlukan Dana Pengkomersialan (q68) *
                          </label>
                          <span
                            className={`text-[10px] font-mono ${
                              techWords > 300 ? 'text-rose-600 font-bold' : 'text-slate-500'
                            }`}
                          >
                            {techWords} / 300 patah perkataan
                          </span>
                        </div>
                        <textarea
                          rows={4}
                          required
                          value={techAndReasonDP}
                          onChange={(e) => setTechAndReasonDP(e.target.value)}
                          placeholder="Maksimum 300 patah perkataan..."
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 focus:ring-1 focus:ring-sky-500"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-semibold text-slate-700">
                            Huraikan jurang pengkomersialan yang ingin ditangani serta bagaimana pembiayaan DP dapat membantu mengatasinya (q69) *
                          </label>
                          <span
                            className={`text-[10px] font-mono ${
                              gapWords > 300 ? 'text-rose-600 font-bold' : 'text-slate-500'
                            }`}
                          >
                            {gapWords} / 300 patah perkataan
                          </span>
                        </div>
                        <textarea
                          rows={4}
                          required
                          value={commercializationGap}
                          onChange={(e) => setCommercializationGap(e.target.value)}
                          placeholder="Maksimum 300 patah perkataan..."
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 focus:ring-1 focus:ring-sky-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 7: SECTION G - DECLARATION AND SUBMISSION */}
                {currentStep === 7 && (
                  <div className="space-y-5">
                    <div className="border-b border-slate-100 pb-2">
                      <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                        G. Declaration and Submission (Perakuan dan Penghantaran)
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Jotform fields q71–q81: 7 pengesahan wajib, tarikh pengakuan dan muat naik cop syarikat / dokumen kebenaran.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      {FORM1_DECLARATION_ITEMS.map((item) => (
                        <label
                          key={item.key}
                          className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-slate-50 cursor-pointer text-xs"
                        >
                          <input
                            type="checkbox"
                            required
                            checked={declarations[item.key]}
                            onChange={(e) =>
                              setDeclarations((prev) => ({
                                ...prev,
                                [item.key]: e.target.checked,
                              }))
                            }
                            className="mt-0.5 accent-sky-600 rounded shrink-0"
                          />
                          <div>
                            <span className="font-bold text-slate-900 block">
                              {item.title} ({item.jotformKey})
                            </span>
                            <span className="text-[11px] text-slate-600 leading-relaxed">
                              {item.text}
                            </span>
                          </div>
                        </label>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Tarikh Perakuan (q80_tarikh) *
                        </label>
                        <input
                          type="date"
                          required
                          value={declarationDate}
                          onChange={(e) => setDeclarationDate(e.target.value)}
                          className="w-full text-xs border border-slate-200 rounded-md p-2.5 font-mono"
                        />
                      </div>

                      <div className="p-3.5 border border-dashed border-slate-300 rounded-lg bg-slate-50 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800">
                            Cop Syarikat / Dokumen Kebenaran (q81_copSyarikat) *
                          </span>
                          <label className="px-2.5 py-1 text-[11px] font-semibold text-sky-700 bg-white border border-sky-300 rounded cursor-pointer hover:bg-sky-50 flex items-center gap-1">
                            <Upload className="w-3 h-3" />
                            Browse
                            <input
                              type="file"
                              multiple
                              onChange={(e) => handleUploadForSection(setStampFiles, e)}
                              className="hidden"
                            />
                          </label>
                        </div>
                        <div className="space-y-1">
                          {stampFiles.map((f, idx) => (
                            <div
                              key={idx}
                              className="text-[11px] flex items-center justify-between bg-white px-2 py-1 rounded border border-slate-200"
                            >
                              <span className="truncate font-medium text-slate-800">{f.name}</span>
                              <span className="font-mono text-slate-400 shrink-0 ml-2">{f.size}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Form Navigation Controls */}
                <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                  {currentStep > 1 ? (
                    <button
                      type="button"
                      onClick={() => setCurrentStep((prev) => prev - 1)}
                      className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Section {String.fromCharCode(63 + currentStep)}
                    </button>
                  ) : (
                    <div />
                  )}

                  {currentStep < 7 ? (
                    <button
                      type="button"
                      onClick={() => setCurrentStep((prev) => prev + 1)}
                      className="px-5 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-sm flex items-center gap-1.5 transition-colors"
                    >
                      Continue to Section {String.fromCharCode(65 + currentStep)}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="px-6 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm flex items-center gap-1.5 transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Hantar Borang Pra-Saringan (Form 1)
                    </button>
                  )}
                </div>
              </form>
            </div>
          )}
        </>
      )}

      {/* TRACKING MODE */}
      {activeMode === 'track' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900 mb-2">
              Track Grant Application by Reference ID
            </h2>
            <form onSubmit={handleTrackSearch} className="flex gap-2">
              <input
                type="text"
                value={searchRefId}
                onChange={(e) => setSearchRefId(e.target.value)}
                placeholder="Enter Reference ID, e.g. CRG-2026-0101"
                className="flex-1 text-xs border border-slate-200 rounded-md p-2.5 font-mono uppercase focus:ring-1 focus:ring-sky-500"
              />
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-sm flex items-center gap-1.5"
              >
                <Search className="w-3.5 h-3.5" />
                Track Status
              </button>
            </form>
          </div>

          {trackedApp && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between border-b border-slate-200 pb-4 gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
                    {trackedApp.id}
                  </span>
                  <h3 className="text-lg font-bold text-slate-900 mt-1">{trackedApp.company.name}</h3>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {trackedApp.technology.productName} ·{' '}
                    <span className="font-semibold">
                      {trackedApp.company.organizationCategory || trackedApp.company.sector}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xs text-slate-500 block">Requested DP Amount:</span>
                  <span className="text-base font-bold font-mono text-slate-900">
                    RM {trackedApp.market.fundingRequested.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Progress Stepper */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Pipeline Progression Tracker
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                  {[
                    { key: 'submitted', title: '1. Submitted', desc: 'Form 1 Received' },
                    { key: 'prescreening_review', title: '2. Prescreening', desc: '2 Analysts Reviewing A–F' },
                    {
                      key: 'shortlisted',
                      title:
                        trackedApp.status === 'group_deliberation'
                          ? '3. Group Discussion'
                          : trackedApp.status === 'rejected'
                          ? '3. Decision Issued'
                          : '3. Shortlisted',
                      desc:
                        trackedApp.status === 'group_deliberation'
                          ? 'Team Deliberation'
                          : trackedApp.status === 'rejected'
                          ? 'Not Shortlisted'
                          : 'Analyst Due Diligence',
                    },
                    { key: 'awarded', title: '4. Awarded', desc: 'Grant Disbursed' },
                  ].map((step, idx) => {
                    const isPassed =
                      step.key === 'submitted' ||
                      (step.key === 'prescreening_review' &&
                        trackedApp.status !== 'submitted' &&
                        trackedApp.status !== 'screening') ||
                      (step.key === 'shortlisted' &&
                        (trackedApp.status === 'group_deliberation' ||
                          trackedApp.status === 'shortlisted' ||
                          trackedApp.status === 'analyst_due_diligence' ||
                          trackedApp.status === 'awarded')) ||
                      (step.key === 'awarded' && trackedApp.status === 'awarded');

                    const isRejectedStep =
                      step.key === 'shortlisted' && trackedApp.status === 'rejected';

                    return (
                      <div
                        key={idx}
                        className={`p-3 rounded-lg border text-left ${
                          isRejectedStep
                            ? 'bg-rose-50/70 border-rose-200 text-rose-950'
                            : isPassed
                            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                            : 'bg-slate-50 border-slate-200 text-slate-400'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-bold">
                          {isPassed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>{step.title}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">{step.desc}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Detailed Evaluation State */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Current Status:</span>
                  <span className="font-semibold capitalize text-slate-800">
                    {trackedApp.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Two-Analyst Prescreening (A–F):</span>
                  <span className="font-semibold text-sky-800">
                    {trackedApp.prescreeningOutcome === 'shortlisted'
                      ? 'Shortlisted (2/2 Votes)'
                      : trackedApp.prescreeningOutcome === 'group_discussion'
                      ? 'Group Discussion (Split Vote)'
                      : trackedApp.prescreeningOutcome === 'rejected'
                      ? 'Not Shortlisted (2/2 Do Not Shortlist)'
                      : `${[trackedApp.reviewer1Vote, trackedApp.reviewer2Vote].filter(Boolean).length}/2 Analysts Voted`}
                  </span>
                </div>
                {trackedApp.rejectionReason && (
                  <div className="pt-2 border-t border-rose-200 text-rose-800">
                    <span className="font-bold block">Prescreening Decision Reason:</span>
                    <p className="mt-0.5">{trackedApp.rejectionReason}</p>
                  </div>
                )}
                {trackedApp.assignedAnalystName && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Assigned Grant Analyst:</span>
                    <span className="font-semibold text-slate-800">
                      {trackedApp.assignedAnalystName}
                    </span>
                  </div>
                )}
                {trackedApp.committeeDecision && (
                  <div className="pt-2 border-t border-slate-200 text-emerald-800">
                    <span className="font-bold block">Committee Decision:</span>
                    <p className="mt-0.5">{trackedApp.committeeDecision.memo}</p>
                  </div>
                )}
              </div>

              {/* Form 1 & Form 2 Linked Submission Panels */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 bg-sky-50/50 border border-sky-200 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between border-b border-sky-100 pb-2">
                    <span className="font-bold text-sky-950 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-sky-700" /> Form 1: Pra-Saringan ({JOTFORM_FORM_1_ID})
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-300">
                      Completed
                    </span>
                  </div>
                  <div className="space-y-1 text-slate-700">
                    <div>
                      <strong>SSM:</strong>{' '}
                      <span className="font-mono">{trackedApp.company.ssmNumber}</span>
                    </div>
                    <div>
                      <strong>Pemohon:</strong> {trackedApp.applicant.fullName} (
                      {trackedApp.applicant.designation})
                    </div>
                    <div>
                      <strong>Industri &amp; Kategori:</strong>{' '}
                      {trackedApp.company.industry || trackedApp.company.sector} ·{' '}
                      {trackedApp.company.organizationCategory || 'SME'}
                    </div>
                    <div>
                      <strong>Tahap TRL / CRL:</strong> TRL {trackedApp.technology.trlLevel} / CRL{' '}
                      {trackedApp.technology.crlValidation?.crlLevel || '-'}
                    </div>
                    <div>
                      <strong>Pemilikan Saham Tempatan (&gt;51%):</strong>{' '}
                      {trackedApp.company.ownership?.majorityMalaysianOwned || 'Ya'}
                    </div>
                    <div>
                      <strong>DP Dipohon:</strong>{' '}
                      <span className="font-mono font-bold text-sky-900">
                        RM {trackedApp.market.fundingRequested.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-indigo-50/50 border border-indigo-200 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
                    <span className="font-bold text-indigo-950 flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-indigo-700" /> Form 2: Due Diligence
                    </span>
                    {trackedApp.supplementarySubmissions &&
                    trackedApp.supplementarySubmissions.length > 0 ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                        Linked ({trackedApp.supplementarySubmissions.length})
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                        Awaiting Submission
                      </span>
                    )}
                  </div>
                  {trackedApp.supplementarySubmissions &&
                  trackedApp.supplementarySubmissions.length > 0 ? (
                    <div className="space-y-1 text-slate-700">
                      <div>
                        <strong>Submitted On:</strong>{' '}
                        {new Date(
                          trackedApp.supplementarySubmissions[0].submittedAt
                        ).toLocaleDateString()}
                      </div>
                      {trackedApp.supplementarySubmissions[0].data?.market_traction_summary && (
                        <div>
                          <strong>Market Traction:</strong>
                          <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                            "{trackedApp.supplementarySubmissions[0].data.market_traction_summary}"
                          </p>
                        </div>
                      )}
                      <div>
                        <strong>Attached Proof Files:</strong>{' '}
                        {trackedApp.supplementarySubmissions[0].documents?.length || 0} files
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 italic">
                      Stage 2 information will be requested by the assigned grant analyst after prescreening shortlisting.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
