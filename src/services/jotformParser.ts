import type {
  DocumentAttachment,
  FundBreakdownItem,
  GrantApplication,
  IPStatus,
  OrganizationCategory,
  SupplementarySubmission,
  TRLLevel,
  CRLLevel,
  TurnoverTier,
} from '../types/grant.ts';
import {
  BILINGUAL_BUDGET_CATEGORY_ALIASES,
  BILINGUAL_SHAREHOLDING_ROW_ALIASES,
  CRL_LEVEL_OPTIONS,
  DP_BUDGET_CATEGORIES,
  TRL_LEVEL_OPTIONS,
  mapIndustryToMacroSector,
  normalizeMalaysianState,
  normalizeOrganizationCategory,
  parseYesNoBilingual,
} from '../constants/form1Config.ts';

export function sanitizeHttpUrl(rawUrl: unknown): string | undefined {
  if (typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function extractJotformRawAnswers(payload: any): Record<string, any> {
  if (!payload || typeof payload !== 'object') return {};
  if (payload.rawRequest !== undefined && payload.rawRequest !== null) {
    if (typeof payload.rawRequest === 'string') {
      try {
        const parsed = JSON.parse(payload.rawRequest);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch {
        // fallback below
      }
    } else if (typeof payload.rawRequest === 'object') {
      return payload.rawRequest;
    }
  }
  return payload;
}

export function extractIncomingApplicationId(
  payload: any,
  rawAnswers: Record<string, any>
): string | undefined {
  const direct =
    rawAnswers?.applicationId ||
    rawAnswers?.application_id ||
    payload?.applicationId ||
    payload?.application_id ||
    rawAnswers?.app_id ||
    rawAnswers?.ref_id;
  if (direct && String(direct).trim()) {
    return String(direct).trim();
  }
  if (rawAnswers && typeof rawAnswers === 'object') {
    const matchedKey = Object.keys(rawAnswers).find((k) =>
      /^(q\d+_)?application_?id$/i.test(k.trim())
    );
    if (matchedKey && rawAnswers[matchedKey] && String(rawAnswers[matchedKey]).trim()) {
      return String(rawAnswers[matchedKey]).trim();
    }
  }
  return undefined;
}

export function isJotformForm2Submission(
  payload: any,
  rawAnswers: Record<string, any>,
  incomingAppId?: string
): boolean {
  const formIdStr = String(payload?.formID || rawAnswers?.formID || '').trim();
  const hasForm2Fields = Boolean(
    rawAnswers?.market_traction_summary ||
      rawAnswers?.future_plan_summary ||
      rawAnswers?.attachment_market_traction ||
      rawAnswers?.attachment_future_plans ||
      rawAnswers?.attachment_financial_model ||
      rawAnswers?.attachment_loi ||
      formIdStr.startsWith('241088492019')
  );
  const hasForm1Fields = Boolean(
    formIdStr === '263282989040060' ||
      rawAnswers?.q5_namaPermohon ||
      rawAnswers?.q9_namaOrganisasi ||
      rawAnswers?.q14_nomborPendaftaran ||
      rawAnswers?.q54_apakahTahap ||
      rawAnswers?.q65_kategoriPerbelanjaan ||
      rawAnswers?.q66_jumlahPembiayaan ||
      rawAnswers?.company_name ||
      rawAnswers?.companyName ||
      rawAnswers?.applicant_name
  );
  return hasForm2Fields || (!hasForm1Fields && Boolean(incomingAppId));
}

export function buildForm2SupplementaryPayload(
  payload: any,
  rawAnswers: Record<string, any>
): {
  supplementaryItem: SupplementarySubmission;
  newDocs: DocumentAttachment[];
} {
  const today = new Date().toISOString().split('T')[0];
  const newDocs: DocumentAttachment[] = [];

  const tractionUrl = sanitizeHttpUrl(rawAnswers.attachment_market_traction);
  if (tractionUrl) {
    newDocs.push({
      id: `jf-supp-traction-${Date.now()}`,
      name: String(rawAnswers.attachment_market_traction_name || 'Form2_Market_Traction_Audit.pdf'),
      type: 'application/pdf',
      size: '2.8 MB',
      url: tractionUrl,
      uploadedAt: today,
    });
  }

  const plansUrl = sanitizeHttpUrl(
    rawAnswers.attachment_future_plans || rawAnswers.attachment_financial_model
  );
  if (plansUrl) {
    newDocs.push({
      id: `jf-supp-plans-${Date.now()}`,
      name: String(
        rawAnswers.attachment_future_plans_name || 'Form2_3Year_Commercial_Plan_Financials.xlsx'
      ),
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      size: '1.9 MB',
      url: plansUrl,
      uploadedAt: today,
    });
  }

  const loiUrl = sanitizeHttpUrl(
    rawAnswers.attachment_loi || rawAnswers.attachment_customer_validation
  );
  if (loiUrl) {
    newDocs.push({
      id: `jf-supp-loi-${Date.now()}`,
      name: String(rawAnswers.attachment_loi_name || 'Form2_Customer_LOIs_Contracts.pdf'),
      type: 'application/pdf',
      size: '1.4 MB',
      url: loiUrl,
      uploadedAt: today,
    });
  }

  const supplementaryItem: SupplementarySubmission = {
    id: `supp-${Date.now()}`,
    formId: String(payload?.formID || 'jf-stage-2-due-diligence'),
    formTitle: String(
      rawAnswers.form_title || 'Stage 2 Supplementary Due Diligence (Market Traction & Future Plans)'
    ),
    submittedAt: new Date().toISOString(),
    data: rawAnswers,
    documents: newDocs,
  };

  return { supplementaryItem, newDocs };
}

export function buildForm1ApplicationInput(
  payload: any,
  rawAnswers: Record<string, any>,
  incomingAppId?: string
): Omit<GrantApplication, 'id' | 'createdAt' | 'updatedAt' | 'assignedReviewers'> & {
  id?: string;
} {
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

  const detectMimeType = (fileName: string): string => {
    const lower = fileName.toLowerCase();
    if (lower.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
    if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (lower.endsWith('.doc')) return 'application/msword';
    if (lower.endsWith('.pptx')) return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    return 'application/pdf';
  };

  const extractUploadDocs = (
    val: any,
    section: DocumentAttachment['section'],
    defaultPrefix: string
  ): DocumentAttachment[] => {
    if (!val) return [];
    let rawItems: unknown[] = [];
    if (Array.isArray(val)) {
      rawItems = val;
    } else if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmed);
          rawItems = Array.isArray(parsed) ? parsed : [val];
        } catch {
          rawItems = [val];
        }
      } else {
        rawItems = [val];
      }
    } else {
      rawItems = [val];
    }

    return rawItems
      .map((u) => sanitizeHttpUrl(u))
      .filter((u): u is string => Boolean(u))
      .map((url, idx) => {
        const rawSegment = url.split('/').pop() || `${defaultPrefix}_${idx + 1}.pdf`;
        let rawName = rawSegment;
        try {
          rawName = decodeURIComponent(rawSegment);
        } catch {
          rawName = rawSegment;
        }
        return {
          id: `jf-doc-${Date.now()}-${Math.floor(Math.random() * 10000)}-${idx}`,
          name: rawName,
          type: detectMimeType(rawName),
          size: 'Uploaded via Jotform',
          section,
          url,
          uploadedAt: new Date().toISOString().split('T')[0],
        };
      });
  };

  // Section A: Pemohon & Organisasi
  const applicantName = String(
    rawAnswers.q5_namaPermohon ||
      rawAnswers.applicant_name ||
      rawAnswers.fullName ||
      'Azizul Bin Rahim'
  );
  const companyName = String(
    rawAnswers.q9_namaOrganisasi ||
      rawAnswers.company_name ||
      rawAnswers.companyName ||
      rawAnswers.q3_companyName ||
      'Jotform Applicant Enterprise'
  );
  const designation = String(
    rawAnswers.q10_jawatan || rawAnswers.designation || 'Managing Director & Lead Innovator'
  );
  const email = String(
    rawAnswers.q11_alamatEmel || rawAnswers.email || 'azizul@enterprise-demo.my'
  );
  const phone = String(rawAnswers.q12_nomborTelefon || rawAnswers.phone || '+60 12-984 2190');
  const organizationCategory: OrganizationCategory = normalizeOrganizationCategory(
    rawAnswers.q13_kategoriOrganisasi || rawAnswers.organization_category
  );
  const ssm = String(
    rawAnswers.q14_nomborPendaftaran ||
      rawAnswers.ssm_number ||
      rawAnswers.ssmNumber ||
      `JF-SSM-${incomingAppId || Date.now()}`
  );
  const incorporationDate = parseJotformDate(rawAnswers.q15_tarikhPenubuhan, '2022-05-15');
  const incorporationYear = parseInt(incorporationDate.slice(0, 4), 10) || 2022;
  const address = String(
    rawAnswers.q16_alamatBerdaftar ||
      rawAnswers.address ||
      'Level 5, Menara Innovation, Jalan Tun Razak, 50400 Kuala Lumpur'
  );
  const registeredStateRaw = String(
    rawAnswers.q17_alamatNegeri || rawAnswers.state || 'Selangor'
  );
  const state = normalizeMalaysianState(registeredStateRaw);
  const website = sanitizeHttpUrl(rawAnswers.q18_lamanSesawang || rawAnswers.website) || '';
  const industry = String(rawAnswers.q19_industri || rawAnswers.industry || 'Pertanian');
  const sector = (rawAnswers.sector || mapIndustryToMacroSector(industry)) as GrantApplication['company']['sector'];
  const bumiputeraStatus: 'Ya' | 'Tidak' = parseYesNoBilingual(
    rawAnswers.q21_statusBumiputera ?? rawAnswers.bumiputera_status,
    'Ya'
  );
  const hasIp: 'Ya' | 'Tidak' = parseYesNoBilingual(
    rawAnswers.q22_adakahAnda ?? rawAnswers.has_ip,
    'Ya'
  );
  const ipOwner = String(rawAnswers.q23_siapakahPemilik || rawAnswers.ip_owner || companyName);

  // Section B: Entiti Tempatan - Pemilikan Saham
  const shareMatrix = rawAnswers.q36_kategoriPemegang || {};
  const shareKeys =
    shareMatrix && !Array.isArray(shareMatrix) && typeof shareMatrix === 'object'
      ? Object.keys(shareMatrix)
      : [];
  const hasShareMatrixData =
    (Array.isArray(shareMatrix) && shareMatrix.length > 0) || shareKeys.length > 0;

  const getShareRowVal = (
    rowIdx: number,
    rowKeyType: 'malaysianIndividual' | 'foreignIndividual' | 'corporate'
  ): number => {
    if (Array.isArray(shareMatrix)) {
      return parseNumber(shareMatrix[rowIdx]?.[0] ?? shareMatrix[rowIdx], 0);
    }
    if (shareMatrix && typeof shareMatrix === 'object') {
      const aliasCfg = BILINGUAL_SHAREHOLDING_ROW_ALIASES.find((a) => a.key === rowKeyType);
      if (aliasCfg) {
        const matchedKey = shareKeys.find((k) =>
          aliasCfg.aliases.some((alias) => k.trim().toLowerCase().includes(alias))
        );
        if (matchedKey) {
          const val = shareMatrix[matchedKey];
          return parseNumber(Array.isArray(val) ? val[0] : Object.values(val || {})[0], 0);
        }
      }
      const byIndex = shareMatrix[String(rowIdx)];
      if (byIndex !== undefined) {
        return parseNumber(
          Array.isArray(byIndex) ? byIndex[0] : Object.values(byIndex || {})[0],
          0
        );
      }
      if (shareKeys[rowIdx]) {
        const orderedVal = shareMatrix[shareKeys[rowIdx]];
        return parseNumber(
          Array.isArray(orderedVal) ? orderedVal[0] : Object.values(orderedVal || {})[0],
          0
        );
      }
    }
    return 0;
  };

  const malaysianIndividualPct = hasShareMatrixData
    ? getShareRowVal(0, 'malaysianIndividual')
    : 80;
  const foreignIndividualPct = hasShareMatrixData
    ? getShareRowVal(1, 'foreignIndividual')
    : 0;
  const corporateShareholderPct = hasShareMatrixData
    ? getShareRowVal(2, 'corporate')
    : 20;
  const totalShareholdingPct = parseNumber(
    rawAnswers.q38_jumlah38,
    malaysianIndividualPct + foreignIndividualPct + corporateShareholderPct
  );
  const corpShareName = String(rawAnswers.q40_namaPemegang || '');
  const corpShareCountry = String(rawAnswers.q41_negaraPemerbadanan || 'Malaysia');
  const corpShareReg = String(rawAnswers.q42_nomborPendaftaran42 || '');
  const corpSharePct = parseNumber(rawAnswers.q43_peratusanPegangan, corporateShareholderPct);
  const corpHasControl: 'Ya' | 'Tidak' = parseYesNoBilingual(rawAnswers.q44_adakahPemegang, 'Tidak');
  const majorityMalaysianOwned: 'Ya' | 'Tidak' = parseYesNoBilingual(
    rawAnswers.q45_adakahSyarikat,
    malaysianIndividualPct > 51 ? 'Ya' : 'Tidak'
  );

  // Section C: Kesediaan Teknologi (TRL)
  const demonstratedInOperationalEnv: 'Ya' | 'Tidak' = parseYesNoBilingual(
    rawAnswers.q48_adakahPrototaip,
    'Ya'
  );
  const demoLocation = String(rawAnswers.q49_diManakah || 'Persekitaran operasi');
  const demoDate = parseJotformDate(
    rawAnswers.q50_bilakahDemonstrasi,
    new Date().toISOString().split('T')[0]
  );
  const demoWitnesses = String(rawAnswers.q51_siapakahYang || 'Pelanggan');
  const demoOutcome = String(
    rawAnswers.q52_apakahYang ||
      rawAnswers.description ||
      'Demonstrasi prototaip dijalankan bersama rakan industri dan disahkan berfungsi dalam persekitaran operasi.'
  );
  const trl = extractLevel(rawAnswers.q54_apakahTahap || rawAnswers.trl, 1, 9, 7) as TRLLevel;
  const trlMeta = TRL_LEVEL_OPTIONS.find((t) => t.level === trl);
  const trlStatement =
    typeof rawAnswers.q54_apakahTahap === 'string' &&
    rawAnswers.q54_apakahTahap.toUpperCase().includes('TRL')
      ? rawAnswers.q54_apakahTahap
      : trlMeta?.fullJotformValue || `TRL ${trl}`;

  // Section D: Kesediaan Komersial (CRL)
  const identifiedTargetSegment: 'Ya' | 'Tidak' = parseYesNoBilingual(
    rawAnswers.q56_adakahAnda56,
    'Ya'
  );
  const testedWithCustomers: 'Ya' | 'Tidak' = parseYesNoBilingual(
    rawAnswers.q57_adakahPenyelesaian,
    'Ya'
  );
  const customersEngagedCount = parseNumber(rawAnswers.q58_bilanganBakal, 5);
  const marketValidationActivity = String(rawAnswers.q59_apakahAktiviti || 'Projek rintis');
  const marketValidationOutcome = String(
    rawAnswers.q60_apakahHasil ||
      'Pengesahan keperluan pasaran diperoleh daripada bakal pelanggan dan ujian rintis awal.'
  );
  const crl = extractLevel(rawAnswers.q63_apakahTahap63 || rawAnswers.crl, 1, 9, 6) as CRLLevel;
  const crlMeta = CRL_LEVEL_OPTIONS.find((c) => c.level === crl);
  const crlStatement =
    typeof rawAnswers.q63_apakahTahap63 === 'string' &&
    rawAnswers.q63_apakahTahap63.toUpperCase().includes('CRL')
      ? rawAnswers.q63_apakahTahap63
      : crlMeta?.fullJotformValue || `CRL ${crl}`;

  // Section E: Anggaran Peruntukan Pembiayaan
  const budgetMatrix = rawAnswers.q65_kategoriPerbelanjaan || {};
  const budgetKeys =
    budgetMatrix && !Array.isArray(budgetMatrix) && typeof budgetMatrix === 'object'
      ? Object.keys(budgetMatrix)
      : [];
  const parsedBudgetRows: FundBreakdownItem[] = [];
  DP_BUDGET_CATEGORIES.forEach((catName, idx) => {
    let rowVal: any = null;
    if (Array.isArray(budgetMatrix)) {
      rowVal = budgetMatrix[idx];
    } else if (budgetMatrix && typeof budgetMatrix === 'object') {
      const aliasEntry = BILINGUAL_BUDGET_CATEGORY_ALIASES.find((b) => b.canonical === catName);
      const matchedKey = aliasEntry
        ? budgetKeys.find((k) =>
            aliasEntry.aliases.some((alias) => k.trim().toLowerCase().includes(alias))
          )
        : undefined;
      rowVal =
        (matchedKey ? budgetMatrix[matchedKey] : undefined) ||
        budgetMatrix[catName] ||
        budgetMatrix[String(idx)] ||
        (budgetKeys[idx] ? budgetMatrix[budgetKeys[idx]] : undefined);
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
            amount: Math.round(fundingRequested * 0.3),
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

  // Section F: Funding Justification
  const techAndReasonDP = String(
    rawAnswers.q68_terangkanTeknologi ||
      rawAnswers.description ||
      'Teknologi dibangunkan bagi keperluan industri tempatan dan memerlukan Dana Pengkomersialan (DP) untuk peningkatan kapasiti pengeluaran serta pensijilan komersial.'
  );
  const commercializationGap = String(
    rawAnswers.q69_huraikanJurang ||
      'Jurang pengkomersialan merangkumi kos pensijilan standard industri serta pelesenan sebelum produk dapat dipasarkan secara meluas.'
  );

  // Section G: Declaration and Submission
  const declarationDate = parseJotformDate(
    rawAnswers.q80_tarikh,
    new Date().toISOString().split('T')[0]
  );
  const parseDeclarationFlag = (val: any): boolean => {
    if (val === undefined || val === null) return true;
    if (Array.isArray(val)) return val.length > 0;
    if (typeof val === 'string') {
      const lower = val.trim().toLowerCase();
      if (lower === 'no' || lower === 'tidak' || lower === 'false' || lower === '') return false;
      return true;
    }
    return Boolean(val);
  };
  const declarations = {
    rightToSubmitTech: parseDeclarationFlag(rawAnswers.q71_hakUntuk),
    conflictOfInterest: parseDeclarationFlag(rawAnswers.q72_konflikKepentingan),
    noDoubleFunding: parseDeclarationFlag(rawAnswers.q73_tuntutanPembiayaan),
    dueDiligenceConsent: parseDeclarationFlag(rawAnswers.q74_usahaWajar),
    accuracyDeclaration: parseDeclarationFlag(rawAnswers.q75_pengisytiharanKetepatan),
    pdpaConsent: parseDeclarationFlag(rawAnswers.q77_persetujuanPdpa),
    authorizedSignatory: parseDeclarationFlag(rawAnswers.q78_penandatanganYang),
    declarationDate,
  };

  const rawUploadedDocs: DocumentAttachment[] = [
    ...extractUploadDocs(
      rawAnswers.q53_dokumenSokongan || rawAnswers.dokumenSokongan || payload?.q53_dokumenSokongan || payload?.dokumenSokongan,
      'TRL (Section C)',
      'TRL_Bukti_Sokongan'
    ),
    ...extractUploadDocs(
      rawAnswers.q61_dokumenSokongan61 || rawAnswers.dokumenSokongan61 || payload?.q61_dokumenSokongan61 || payload?.dokumenSokongan61,
      'CRL (Section D)',
      'CRL_Bukti_Pasaran'
    ),
    ...extractUploadDocs(
      rawAnswers.q81_copSyarikat || rawAnswers.copSyarikat || payload?.q81_copSyarikat || payload?.copSyarikat,
      'Company Stamp (Section G)',
      'Cop_Syarikat_Kebenaran'
    ),
    ...extractUploadDocs(rawAnswers.attachment_pitch_deck || payload?.attachment_pitch_deck, 'General', 'Jotform_PitchDeck'),
    ...extractUploadDocs(rawAnswers.attachment_ssm || payload?.attachment_ssm, 'General', 'Jotform_SSM'),
  ];

  // Fallback scan for any additional Jotform /uploads/ URLs in other fields
  const seenUrls = new Set(rawUploadedDocs.map((d) => d.url).filter(Boolean));
  for (const [key, val] of Object.entries({ ...payload, ...rawAnswers })) {
    if (key === 'temp_upload' || key === 'uploadServerUrl' || key === 'rawRequest') continue;
    const candidates = Array.isArray(val) ? val : typeof val === 'string' ? [val] : [];
    for (const item of candidates) {
      const safeUrl = sanitizeHttpUrl(item);
      if (safeUrl && /jotform\.com\/uploads\//i.test(safeUrl) && !seenUrls.has(safeUrl)) {
        seenUrls.add(safeUrl);
        rawUploadedDocs.push(...extractUploadDocs(safeUrl, 'General', key));
      }
    }
  }

  const uploadedDocs: DocumentAttachment[] = rawUploadedDocs.filter((doc, idx, arr) => {
    if (!doc.url) return true;
    return arr.findIndex((other) => other.url === doc.url) === idx;
  });

  const turnover = parseNumber(rawAnswers.annual_turnover || rawAnswers.turnover, 850000);
  let tier: TurnoverTier = '< RM500K';
  if (turnover >= 5000000) tier = '> RM5M';
  else if (turnover >= 2000000) tier = 'RM2M - RM5M';
  else if (turnover >= 500000) tier = 'RM500K - RM2M';

  const productName = String(
    rawAnswers.product_name ||
      rawAnswers.innovationTitle ||
      `${companyName} — ${industry} Innovation`
  );

  return {
    id: incomingAppId,
    submissionSource: 'jotform_webhook',
    jotformSubmissionId: String(payload?.submissionID || `JF-${Date.now()}`),
    status: 'submitted',
    company: {
      name: companyName,
      ssmNumber: ssm,
      incorporationYear,
      incorporationDate,
      organizationCategory,
      state,
      registeredStateRaw,
      city: String(rawAnswers.city || state),
      annualTurnover: turnover,
      turnoverTier: tier,
      paidUpCapital: Math.round(turnover * 0.25),
      employeeCount: parseNumber(rawAnswers.employee_count, 10),
      sector,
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
      identificationNo: String(rawAnswers.identification_no || 'Verified via Jotform'),
    },
    technology: {
      productName,
      tagline: `${organizationCategory} · ${industry}`,
      trlLevel: trl,
      productDescription: techAndReasonDP,
      hasIp,
      ipOwner,
      ipStatus: (hasIp === 'Ya' ? 'Patent Pending' : 'None') as IPStatus,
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
  };
}
