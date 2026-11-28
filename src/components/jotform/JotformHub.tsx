import React, { useEffect, useState } from 'react';
import { GrantApplication } from '../../types/grant';
import {
  JOTFORM_FORM_1_ID,
  JOTFORM_FORM_1_URL,
  JOTFORM_FORM_1_TITLE,
} from '../../constants/form1Config';
import {
  Webhook,
  Play,
  CheckCircle2,
  Copy,
  ExternalLink,
  Code,
  ArrowRight,
  Paperclip,
  AlertCircle,
  Send,
  RefreshCw,
  Server,
} from 'lucide-react';

interface JotformHubProps {
  onProcessWebhook: (payload: any) => GrantApplication;
  onViewApplication: (app: GrantApplication) => void;
  onSyncFromSupabase?: () => Promise<any> | void;
}

const FORM_1_INTAKE_PAYLOAD = {
  submissionID: '5982104928104821',
  formID: JOTFORM_FORM_1_ID,
  ip: '175.143.28.19',
  rawRequest: {
    applicationId: 'DP-2026-849201',
    q5_namaPermohon: 'Dr. Raymond Tan Choo Hock',
    q9_namaOrganisasi: 'NanoCarbon Membrane Systems Sdn Bhd',
    q10_jawatan: 'Ketua Pegawai Teknologi (CTO)',
    q11_alamatEmel: 'raymond.tan@nanocarbon.my',
    q12_nomborTelefon: '+60 12-482 9910',
    q13_kategoriOrganisasi: 'Syarikat Pemula (Startup)',
    q14_nomborPendaftaran: '202301048920 (1489021-T)',
    q15_tarikhPenubuhan: { day: '12', month: '04', year: '2023' },
    q16_alamatBerdaftar: 'Plot 21, Bayan Lepas Free Industrial Zone, 11900 Pulau Pinang',
    q17_alamatNegeri: 'Pulau Pinang',
    q18_lamanSesawang: 'https://nanocarbon.my',
    q19_industri: 'Alam Sekitar dan Teknologi Hijau',
    q21_statusBumiputera: 'Ya',
    q22_adakahAnda: 'Ya',
    q23_siapakahPemilik: 'NanoCarbon Membrane Systems Sdn Bhd (MyIPO PI2024001829)',
    q36_kategoriPemegang: {
      'Pemegang saham individu warganegara Malaysia': ['75'],
      'Pemegang saham individu warga asing': ['5'],
      'Pemegang saham korporat': ['20'],
    },
    q38_jumlah38: '100',
    q40_namaPemegang: 'Penang GreenTech Ventures Sdn Bhd',
    q41_negaraPemerbadanan: 'Malaysia',
    q42_nomborPendaftaran42: '202001014210 (1370530-A)',
    q43_peratusanPegangan: '20',
    q44_adakahPemegang: 'Tidak',
    q45_adakahSyarikat: 'Ya',
    q48_adakahPrototaip: 'Ya',
    q49_diManakah: 'Persekitaran operasi',
    q50_bilakahDemonstrasi: { day: '18', month: '09', year: '2026' },
    q51_siapakahYang: 'Rakan industri',
    q52_apakahYang:
      'Kartrij penyahgaraman membran grafena-oksida diuji di 2 loji air sisa semikonduktor di Bayan Lepas dengan pengurangan penggunaan tenaga sebanyak 38%.',
    q53_dokumenSokongan: [
      'https://files.jotform.com/uploads/NanoCarbon_TRL7_Operational_Test_Report.pdf',
    ],
    q54_apakahTahap: 'TRL 7: Beroperasi sepenuhnya dalam persekitaran sebenar',
    q56_adakahAnda56: 'Ya',
    q57_adakahPenyelesaian: 'Ya',
    q58_bilanganBakal: '6',
    q59_apakahAktiviti: 'Projek rintis',
    q60_apakahHasil:
      '3 kilang semikonduktor telah mengesahkan kejayaan projek rintis dan mengeluarkan LOI bagi perolehan 400 modul penapis komersial.',
    q61_dokumenSokongan61: [
      'https://files.jotform.com/uploads/NanoCarbon_Customer_LOI_Pilot_Summary.pdf',
    ],
    q63_apakahTahap63: 'CRL 7: Pengujian lanjutan atau jualan percubaan pertama',
    q65_kategoriPerbelanjaan: {
      'Pembangunan Projek': ['380000', 'Peningkatan mesin penyalutan membran komersial', 'Sebut harga vendor diperoleh'],
      'Pengkomersialan': ['220000', 'Pemasangan rintis di 3 kilang semikonduktor', 'Fokus Pulau Pinang & Kulim'],
      'Pelesenan dan Pensijilan': ['140000', 'Pensijilan ISO 14001 & ujian kualiti air SIRIM', 'Fasa 1 2026'],
      'Pembantu Penyelidik Siswazah (GRA)': ['30000', '1 GRA Kejuruteraan Kimia (12 bulan)', 'USM'],
      'Pemecut Pengkomersialan Berstruktur (SCA)': ['15000', 'Program kesediaan eksport ke Singapura', ''],
      'Perkhidmatan Inovasi (IS)': ['15000', 'Khidmat nasihat pemfailan paten PCT', 'MyIPO'],
    },
    q66_jumlahPembiayaan: '800000',
    q68_terangkanTeknologi:
      'Teknologi kartrij elektrodialisis membran grafena-oksida NanoCarbon menyingkirkan garam terlarut dan logam berat daripada air sisa semikonduktor dengan penjimatan tenaga 38%. Dana DP diperlukan untuk menaik taraf talian pengeluaran membran dan pensijilan SIRIM.',
    q69_huraikanJurang:
      'Jurang utama adalah kos peralatan penyalutan skala industri serta pensijilan pematuhan alam sekitar sebelum pembekalan kontrak berulang kepada kilang multinasional dapat dimulakan.',
    q71_hakUntuk: ['Disahkan'],
    q72_konflikKepentingan: ['Disahkan'],
    q73_tuntutanPembiayaan: ['Disahkan'],
    q74_usahaWajar: ['Disahkan'],
    q75_pengisytiharanKetepatan: ['Disahkan'],
    q77_persetujuanPdpa: ['Disahkan'],
    q78_penandatanganYang: ['Disahkan'],
    q80_tarikh: { day: '20', month: '11', year: '2026' },
    q81_copSyarikat: [
      'https://files.jotform.com/uploads/NanoCarbon_Cop_Syarikat_Kebenaran.pdf',
    ],
    product_name: 'Graphene-Oxide Electrodialysis Water Desalination Cartridge',
  },
};

const FORM_1_INTAKE_PAYLOAD_EN = {
  submissionID: '5982104928109902',
  formID: JOTFORM_FORM_1_ID,
  ip: '175.143.28.44',
  rawRequest: {
    applicationId: 'DP-2026-849902',
    q5_namaPermohon: 'Sarah Lim Mei Ling',
    q9_namaOrganisasi: 'MediPulse Diagnostics Sdn Bhd',
    q10_jawatan: 'Chief Executive Officer (CEO)',
    q11_alamatEmel: 'sarah.lim@medipulse.my',
    q12_nomborTelefon: '+60 17-331 8400',
    q13_kategoriOrganisasi: 'Startup Company',
    q14_nomborPendaftaran: '202401012881 (1549012-K)',
    q15_tarikhPenubuhan: { day: '03', month: '02', year: '2024' },
    q16_alamatBerdaftar: 'Suite 12-04, Bio-X Centre, Cyberjaya, 63000 Selangor',
    q17_alamatNegeri: 'Selangor',
    q18_lamanSesawang: 'https://medipulse.my',
    q19_industri: 'Medical and Healthcare',
    q21_statusBumiputera: 'No',
    q22_adakahAnda: 'Yes',
    q23_siapakahPemilik: 'MediPulse Diagnostics Sdn Bhd (MyIPO Patent Filed)',
    q36_kategoriPemegang: {
      'Malaysian individual shareholders': ['85'],
      'Foreign individual shareholders': ['15'],
      'Corporate shareholders': ['0'],
    },
    q38_jumlah38: '100',
    q40_namaPemegang: '',
    q41_negaraPemerbadanan: 'Malaysia',
    q42_nomborPendaftaran42: '',
    q43_peratusanPegangan: '0',
    q44_adakahPemegang: 'No',
    q45_adakahSyarikat: 'Yes',
    q48_adakahPrototaip: 'Yes',
    q49_diManakah: 'Operational environment',
    q50_bilakahDemonstrasi: { day: '10', month: '10', year: '2026' },
    q51_siapakahYang: 'Customers',
    q52_apakahYang:
      'Point-of-care sepsis microfluidic diagnostic reader demonstrated across 2 private hospital emergency wards with 96.4% clinical sensitivity.',
    q53_dokumenSokongan: [
      'https://files.jotform.com/uploads/MediPulse_TRL7_Clinical_Validation.pdf',
    ],
    q54_apakahTahap: 'TRL 7: System prototype demonstration in operational environment',
    q56_adakahAnda56: 'Yes',
    q57_adakahPenyelesaian: 'Yes',
    q58_bilanganBakal: '8',
    q59_apakahAktiviti: 'Pilot project',
    q60_apakahHasil:
      '3 hospital groups completed 60-day bedside trials and requested MDA-certified commercial units for Q2 2027 procurement.',
    q61_dokumenSokongan61: [
      'https://files.jotform.com/uploads/MediPulse_Hospital_Pilot_Evaluation.pdf',
    ],
    q63_apakahTahap63: 'CRL 7: Extended trials or first pilot sales',
    q65_kategoriPerbelanjaan: {
      'Project Development': ['350000', 'GMP cartridge molding & reader firmware hardening', 'Vendor quotes attached'],
      Commercialization: ['200000', 'Multi-hospital pilot rollout & KOL onboarding', 'Klang Valley & Penang'],
      'Licensing and Certification': ['180000', 'MDA Class C registration & ISO 13485 audit', 'SIRIM / MDA'],
      'Graduate Research Assistant (GRA)': ['25000', '1 Biomedical GRA (12 months)', 'UPM'],
      'Structured Commercialization Accelerator (SCA)': ['15000', 'ASEAN MedTech market access bootcamp', ''],
      'Innovation Services (IS)': ['10000', 'Freedom-to-operate IP review', 'MyIPO'],
    },
    q66_jumlahPembiayaan: '780000',
    q68_terangkanTeknologi:
      'MediPulse delivers a rapid 12-minute point-of-care sepsis biomarker cartridge. DP funding is required to complete ISO 13485 manufacturing transfer and MDA regulatory approval.',
    q69_huraikanJurang:
      'Commercialization gap lies in cleanroom injection molding tooling and clinical regulatory certification required before hospital tender procurement.',
    q71_hakUntuk: ['Confirmed'],
    q72_konflikKepentingan: ['Confirmed'],
    q73_tuntutanPembiayaan: ['Confirmed'],
    q74_usahaWajar: ['Confirmed'],
    q75_pengisytiharanKetepatan: ['Confirmed'],
    q77_persetujuanPdpa: ['Confirmed'],
    q78_penandatanganYang: ['Confirmed'],
    q80_tarikh: { day: '24', month: '11', year: '2026' },
    q81_copSyarikat: [
      'https://files.jotform.com/uploads/MediPulse_Company_Stamp.pdf',
    ],
    product_name: 'MediPulse 12-Minute Sepsis Point-of-Care Cartridge',
  },
};

const FORM_2_DUE_DILIGENCE_PAYLOAD = {
  submissionID: '6019283948102941',
  formID: '24108849201902',
  applicationId: 'CRG-2026-0101',
  ip: '175.143.28.19',
  rawRequest: {
    applicationId: 'CRG-2026-0101',
    form_title: 'Stage 2 Supplementary Due Diligence (Market Traction & Future Plans)',
    market_traction_summary:
      'Achieved RM 480,000 in early commercial membrane cartridges delivered across 3 semiconductor fabrication cleanrooms in Bayan Lepas, Penang. 100% pilot retention.',
    future_plan_summary:
      '3-Year Commercial Expansion: Scaled production to 5,000 modular cartridges/quarter, regional sales channel in Singapore & Indonesia, target ARR RM 5.8M by 2028.',
    attachment_market_traction:
      'https://files.jotform.com/uploads/NanoCarbon_Audited_Traction_Report_2026.pdf',
    attachment_market_traction_name: 'Audited_Market_Traction_Report_2026.pdf',
    attachment_future_plans:
      'https://files.jotform.com/uploads/3Year_Commercialization_Financial_Projections.xlsx',
    attachment_future_plans_name: '3Year_Expansion_Financial_Model.xlsx',
    attachment_loi:
      'https://files.jotform.com/uploads/Customer_LOIs_Semiconductor_Fabs.pdf',
    attachment_loi_name: 'Customer_Binding_LOIs_2026.pdf',
  },
};

export const JotformHub: React.FC<JotformHubProps> = ({
  onProcessWebhook,
  onViewApplication,
  onSyncFromSupabase,
}) => {
  const [activeFormPreset, setActiveFormPreset] = useState<'form1_bm' | 'form1_en' | 'form2'>('form1_bm');
  const [payloadText, setPayloadText] = useState(
    JSON.stringify(FORM_1_INTAKE_PAYLOAD, null, 2)
  );
  const [testResult, setTestResult] = useState<GrantApplication | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [endpointHealth, setEndpointHealth] = useState<{
    checked: boolean;
    ready: boolean;
    storageBackend: string;
    message: string;
  }>({
    checked: false,
    ready: false,
    storageBackend: 'checking',
    message: 'Checking /api/jotform-webhook status...',
  });
  const [isSendingLive, setIsSendingLive] = useState(false);
  const [liveResponse, setLiveResponse] = useState<{
    ok: boolean;
    status: number;
    data: any;
  } | null>(null);

  const webhookEndpointUrl = `${window.location.origin}/api/jotform-webhook`;

  const checkEndpointHealth = async () => {
    try {
      const resp = await fetch('/api/jotform-webhook', { method: 'GET' });
      const data = await resp.json();
      setEndpointHealth({
        checked: true,
        ready: Boolean(data?.ready),
        storageBackend: data?.storageBackend || 'unknown',
        message: data?.message || 'Endpoint responded.',
      });
    } catch {
      setEndpointHealth({
        checked: true,
        ready: false,
        storageBackend: 'unreachable',
        message: 'Could not reach /api/jotform-webhook on this origin.',
      });
    }
  };

  useEffect(() => {
    void checkEndpointHealth();
  }, []);

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(webhookEndpointUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleRunSimulator = () => {
    setJsonError(null);
    setLiveResponse(null);
    try {
      const parsed = JSON.parse(payloadText);
      const app = onProcessWebhook(parsed);
      setTestResult(app);
    } catch (e: any) {
      setJsonError(`Invalid JSON format: ${e.message}`);
    }
  };

  const handleSendToLiveEndpoint = async () => {
    setJsonError(null);
    setLiveResponse(null);
    let parsed: any;
    try {
      parsed = JSON.parse(payloadText);
    } catch (e: any) {
      setJsonError(`Invalid JSON format: ${e.message}`);
      return;
    }

    setIsSendingLive(true);
    try {
      const resp = await fetch('/api/jotform-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const data = await resp.json().catch(() => ({ error: 'Non-JSON response received' }));
      setLiveResponse({ ok: resp.ok, status: resp.status, data });

      if (resp.ok && onSyncFromSupabase) {
        await onSyncFromSupabase();
      }
    } catch (err: unknown) {
      setLiveResponse({
        ok: false,
        status: 0,
        data: { error: err instanceof Error ? err.message : 'Network error calling /api/jotform-webhook' },
      });
    } finally {
      setIsSendingLive(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-wider font-bold text-sky-700">
            Third-Party Intake Integration · Form ID {JOTFORM_FORM_1_ID}
          </span>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            Jotform Webhook Integration Hub
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Synchronized with live Form 1 (<strong>{JOTFORM_FORM_1_TITLE}</strong>) and Stage 2 Due Diligence linkage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={JOTFORM_FORM_1_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open Live Form 1 ({JOTFORM_FORM_1_ID})
          </a>
          <div className="text-xs font-mono bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg text-slate-700 max-w-xs truncate">
            {webhookEndpointUrl}
          </div>
          <button
            type="button"
            onClick={handleCopyUrl}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1 shadow-2xs"
          >
            <Copy className="w-3.5 h-3.5 text-slate-500" />
            {copiedUrl ? 'Copied!' : 'Copy Endpoint'}
          </button>
        </div>

        {/* Live Endpoint Readiness Strip */}
        <div
          className={`w-full mt-1 px-3.5 py-2.5 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
            endpointHealth.ready
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2">
            <Server className="w-3.5 h-3.5 shrink-0" />
            <span>
              <strong>Live Endpoint Status:</strong> {endpointHealth.message}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void checkEndpointHealth()}
            className="px-2.5 py-1 rounded bg-white/80 hover:bg-white border border-current/20 text-[11px] font-semibold flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            Recheck
          </button>
        </div>
      </div>

      {/* Multi-Form Linking Architecture Banner */}
      <div className="bg-linear-to-r from-sky-900 via-indigo-900 to-slate-900 text-white rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-sky-500/30 text-sky-200 border border-sky-400/30">
              Architecture Explained
            </span>
            <h3 className="font-bold text-sm">How Multiple Jotform Forms Link Together</h3>
          </div>
          <span className="text-xs text-sky-200/80">Form 1 ({JOTFORM_FORM_1_ID}) &rarr; Form 2 Auto-Merge</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs pt-1">
            <div className="p-3 bg-white/10 rounded-lg border border-white/10 space-y-1">
              <div className="font-bold text-sky-300 flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-sky-400 text-slate-900 flex items-center justify-center text-[10px] font-bold">1</span>
                Form 1: Pra-Saringan
              </div>
              <p className="text-slate-300 text-[11px] leading-relaxed">
                Applicant submits Sections A–G on Jotform <code>{JOTFORM_FORM_1_ID}</code>. Hidden field <code>applicationId</code> becomes the single Application ID in CRM.
              </p>
            </div>

            <div className="p-3 bg-white/10 rounded-lg border border-white/10 space-y-1">
              <div className="font-bold text-sky-300 flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-sky-400 text-slate-900 flex items-center justify-center text-[10px] font-bold">2</span>
                Reviewer Scoring
              </div>
              <p className="text-slate-300 text-[11px] leading-relaxed">
                Independent reviewers score TRL/CRL, equity, budget & justification across 5 rubric criteria with comments.
              </p>
            </div>

            <div className="p-3 bg-white/10 rounded-lg border border-white/10 space-y-1">
              <div className="font-bold text-sky-300 flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-sky-400 text-slate-900 flex items-center justify-center text-[10px] font-bold">3</span>
                Analyst Form 2
              </div>
              <p className="text-slate-300 text-[11px] leading-relaxed">
                Analyst sends prefilled Form 2 link carrying the same <code>?applicationId=...</code>.
              </p>
            </div>

            <div className="p-3 bg-white/10 rounded-lg border border-white/10 space-y-1">
              <div className="font-bold text-sky-300 flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-sky-400 text-slate-900 flex items-center justify-center text-[10px] font-bold">4</span>
                Auto Merging
              </div>
              <p className="text-slate-300 text-[11px] leading-relaxed">
                Webhook matches <code>applicationId</code> and merges market traction, future plans & files right into the dossier.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* SETUP INSTRUCTIONS & FIELD MAPPING */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3 text-xs">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Webhook className="w-4 h-4 text-sky-600" />
                Webhook Configuration (Form {JOTFORM_FORM_1_ID})
              </h3>

              <ol className="list-decimal list-inside space-y-2 text-slate-600 leading-relaxed">
                <li>
                  In Jotform <strong>{JOTFORM_FORM_1_ID}</strong> &amp; Form 2, add Webhook URL: <code>{webhookEndpointUrl}</code>.
                </li>
                <li>
                  Form 1's hidden field <code>applicationId</code> (including <code>qXX_applicationId</code>) is automatically saved as the primary <strong>Application ID</strong> in the CRM.
                </li>
                <li>
                  In <strong>Form 2 (Due Diligence)</strong>, keep the matching hidden field named <code>applicationId</code> and prefill it: <br />
                  <code className="text-[10px] bg-slate-100 p-1 rounded block mt-1 text-indigo-700">
                    https://form.jotform.com/YOUR_FORM_2?applicationId=DP-2026-849201
                  </code>
                </li>
                <li>
                  When submitted, Form 1 creates the dossier using its <code>applicationId</code>, and Form 2 links directly to that exact same <code>applicationId</code>.
                </li>
              </ol>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3 text-xs">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                Form 1 ({JOTFORM_FORM_1_ID}) &amp; Form 2 Field Mapping
              </h3>

              <div className="border border-slate-200 rounded-md overflow-hidden max-h-80 overflow-y-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0">
                    <tr>
                      <th className="p-2">Jotform Field Key</th>
                      <th className="p-2">CRM Section &amp; Destination</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700 font-mono">
                    <tr className="bg-sky-50/60">
                      <td className="p-2 text-sky-800 font-bold">applicationId / qXX_applicationId</td>
                      <td className="p-2 text-sky-950 font-semibold font-sans">Primary Application ID (used end-to-end from Form 1 to Form 2)</td>
                    </tr>
                    <tr>
                      <td className="p-2 text-sky-700">q5_namaPermohon .. q19_industri</td>
                      <td className="p-2 text-slate-900 font-sans">Sec A: Pemohon, SSM, Kategori, Negeri, Industri (35)</td>
                    </tr>
                  <tr>
                    <td className="p-2 text-sky-700">q21_statusBumiputera, q22..q23</td>
                    <td className="p-2 text-slate-900 font-sans">Sec A: Status Bumiputera &amp; Pemilik Sah IP</td>
                  </tr>
                  <tr>
                    <td className="p-2 text-sky-700">q36_kategoriPemegang .. q45</td>
                    <td className="p-2 text-slate-900 font-sans">Sec B: Pemilikan Saham Tempatan (&gt;51%) &amp; Korporat</td>
                  </tr>
                  <tr>
                    <td className="p-2 text-sky-700">q48 .. q54_apakahTahap</td>
                    <td className="p-2 text-slate-900 font-sans">Sec C: TRL 1–9, Demo Persekitaran &amp; Bukti (q53)</td>
                  </tr>
                  <tr>
                    <td className="p-2 text-sky-700">q56 .. q63_apakahTahap63</td>
                    <td className="p-2 text-slate-900 font-sans">Sec D: CRL 1–9, Pelanggan Sasaran &amp; Bukti (q61)</td>
                  </tr>
                  <tr>
                    <td className="p-2 text-sky-700">q65_kategoriPerbelanjaan, q66</td>
                    <td className="p-2 text-slate-900 font-sans">Sec E: 6 Kategori Bajet DP (&le;RM1M)</td>
                  </tr>
                  <tr>
                    <td className="p-2 text-sky-700">q68_terangkanTeknologi, q69</td>
                    <td className="p-2 text-slate-900 font-sans">Sec F: Justifikasi Pembiayaan (Funding Justification)</td>
                  </tr>
                  <tr>
                    <td className="p-2 text-sky-700">q71..q81_copSyarikat</td>
                    <td className="p-2 text-slate-900 font-sans">Sec G: 7 Perakuan, Tarikh &amp; Cop Syarikat</td>
                  </tr>
                  <tr>
                    <td className="p-2 text-indigo-700 font-bold">applicationId</td>
                    <td className="p-2 text-indigo-900 font-semibold font-sans">Form 2: Matches &amp; Links to Form 1's Application ID</td>
                  </tr>
                  <tr>
                    <td className="p-2 text-slate-500 italic">any custom / new field</td>
                    <td className="p-2 text-slate-600 font-sans">Stored safely in <code>form_data</code> JSONB</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* File Storage Architecture Callout */}
            <div className="p-4 bg-sky-50 border border-sky-200 rounded-xl space-y-2 text-xs">
              <h4 className="font-bold text-sky-950 flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-sky-600" />
                How Jotform Uploaded Files Are Stored
              </h4>
              <p className="text-sky-900 text-[11px] leading-relaxed">
                Uploads from <code>q53_dokumenSokongan</code> (TRL), <code>q61_dokumenSokongan61</code> (CRL), and <code>q81_copSyarikat</code> (Cop Syarikat) are automatically tagged by section and saved to <code>documents[]</code>.
              </p>
            </div>
          </div>
        </div>

        {/* WEBHOOK SIMULATOR & TEST RUNNER */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Code className="w-4 h-4 text-emerald-600" />
              Interactive Multi-Form Webhook Simulator
            </h3>
            <span className="text-[11px] text-slate-500 font-medium">
              Uses live Jotform {JOTFORM_FORM_1_ID} keys
            </span>
          </div>

          {/* Form Preset Selector */}
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setActiveFormPreset('form1_bm');
                setPayloadText(JSON.stringify(FORM_1_INTAKE_PAYLOAD, null, 2));
                setTestResult(null);
                setJsonError(null);
              }}
              className={`flex-1 py-1.5 px-2.5 rounded-md transition-all whitespace-nowrap ${
                activeFormPreset === 'form1_bm'
                  ? 'bg-white text-slate-900 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Form 1 (BM): Bahasa Melayu
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveFormPreset('form1_en');
                setPayloadText(JSON.stringify(FORM_1_INTAKE_PAYLOAD_EN, null, 2));
                setTestResult(null);
                setJsonError(null);
              }}
              className={`flex-1 py-1.5 px-2.5 rounded-md transition-all whitespace-nowrap ${
                activeFormPreset === 'form1_en'
                  ? 'bg-sky-700 text-white shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Form 1 (EN): English Submission
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveFormPreset('form2');
                setPayloadText(JSON.stringify(FORM_2_DUE_DILIGENCE_PAYLOAD, null, 2));
                setTestResult(null);
                setJsonError(null);
              }}
              className={`flex-1 py-1.5 px-2.5 rounded-md transition-all whitespace-nowrap ${
                activeFormPreset === 'form2'
                  ? 'bg-indigo-600 text-white shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Form 2: Due Diligence (CRG-2026-0101)
            </button>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            {activeFormPreset === 'form2'
              ? 'Form 2 carries the hidden applicationId ("CRG-2026-0101"). The webhook finds the matching record and appends market traction, future plans, and new files without duplicating!'
              : `Uses Jotform ${JOTFORM_FORM_1_ID}'s hidden applicationId as the CRM Application ID and supports BOTH Bahasa Melayu & English submissions (Ya/Tidak & Yes/No, BM & EN industries, shareholding & 6-row DP budget matrices).`}
          </p>

          {jsonError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{jsonError}</span>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Inbound HTTP POST Body (JSON):</span>
              <button
                type="button"
                onClick={() => {
                  const target =
                    activeFormPreset === 'form1_bm'
                      ? FORM_1_INTAKE_PAYLOAD
                      : activeFormPreset === 'form1_en'
                      ? FORM_1_INTAKE_PAYLOAD_EN
                      : FORM_2_DUE_DILIGENCE_PAYLOAD;
                  setPayloadText(JSON.stringify(target, null, 2));
                  setJsonError(null);
                }}
                className="text-sky-700 hover:underline text-[11px]"
              >
                Reset Payload
              </button>
            </div>
            <textarea
              rows={14}
              value={payloadText}
              onChange={(e) => setPayloadText(e.target.value)}
              className="w-full text-xs font-mono p-3 border border-slate-200 rounded-lg bg-slate-900 text-emerald-400 focus:outline-none focus:ring-1 focus:ring-sky-500 leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={handleRunSimulator}
              className={`px-4 py-2 text-xs font-semibold text-white rounded-lg shadow-sm flex items-center gap-1.5 transition-colors ${
                activeFormPreset === 'form2'
                  ? 'bg-indigo-600 hover:bg-indigo-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              {activeFormPreset === 'form2'
                ? 'Simulate Form 2 & Link (CRM)'
                : activeFormPreset === 'form1_en'
                ? 'Simulate Form 1 (EN) in CRM'
                : 'Simulate Form 1 (BM) in CRM'}
            </button>

            <button
              type="button"
              onClick={() => void handleSendToLiveEndpoint()}
              disabled={isSendingLive}
              className="px-4 py-2 text-xs font-semibold text-sky-900 bg-sky-100 hover:bg-sky-200 border border-sky-300 rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              {isSendingLive ? 'Posting to /api/jotform-webhook...' : 'Send POST to Live /api/jotform-webhook'}
            </button>
          </div>

          {liveResponse && (
            <div
              className={`p-4 rounded-lg text-xs space-y-2 border ${
                liveResponse.ok
                  ? 'bg-sky-50 border-sky-200 text-sky-950'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold flex items-center gap-1.5">
                  {liveResponse.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-sky-600" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                  )}
                  Live Endpoint Response (HTTP {liveResponse.status})
                </span>
                {liveResponse.data?.applicationId && (
                  <span className="font-mono font-bold bg-white border border-sky-200 px-2 py-0.5 rounded">
                    {liveResponse.data.applicationId}
                  </span>
                )}
              </div>
              <pre className="text-[11px] font-mono bg-slate-900 text-sky-300 p-2.5 rounded overflow-x-auto">
                {JSON.stringify(liveResponse.data, null, 2)}
              </pre>
            </div>
          )}

          {/* Test Result Display */}
          {testResult && (
            <div
              className={`p-4 rounded-lg text-xs space-y-2 border ${
                activeFormPreset === 'form2'
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-950'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-950'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold flex items-center gap-1.5">
                  <CheckCircle2
                    className={`w-4 h-4 ${
                      activeFormPreset === 'form2' ? 'text-indigo-600' : 'text-emerald-600'
                    }`}
                  />
                  {activeFormPreset === 'form2'
                    ? 'Form 2 Successfully Linked to Existing Application!'
                    : 'Form 1 Webhook Ingested & New Dossier Created!'}
                </span>
                <span className="font-mono font-bold text-sky-800 bg-white border border-sky-200 px-2 py-0.5 rounded">
                  {testResult.id}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] pt-1">
                <div>Organization: <strong>{testResult.company.name}</strong></div>
                <div>TRL / CRL: <strong>TRL {testResult.technology.trlLevel} / CRL {testResult.technology.crlValidation?.crlLevel || '-'}</strong></div>
                <div>DP Requested: <strong>RM {testResult.market.fundingRequested.toLocaleString()}</strong></div>
                <div>Industry: <strong>{testResult.company.industry || testResult.company.sector}</strong></div>
                <div>Local Equity &gt;51%: <strong>{testResult.company.ownership?.majorityMalaysianOwned || 'Ya'}</strong></div>
                <div>Attached Files: <strong>{testResult.documents?.length || 0} files</strong></div>
              </div>
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => onViewApplication(testResult)}
                  className={`px-3 py-1 font-semibold text-xs text-white rounded shadow-2xs flex items-center gap-1 ${
                    activeFormPreset === 'form2'
                      ? 'bg-indigo-700 hover:bg-indigo-800'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  View Linked Dossier in CRM
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
