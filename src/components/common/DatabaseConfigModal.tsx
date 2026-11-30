import React, { useState, useEffect } from 'react';
import {
  Database,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  X,
  Server,
  KeyRound,
  FileCode2,
  Lock,
  ArrowRight,
  Trash2,
} from 'lucide-react';
import {
  isSupabaseConfigured,
  getSupabaseConfig,
  getActiveSupabaseAnonKey,
  setCustomSupabaseCredentials,
  clearCustomSupabaseCredentials,
  testSupabaseConnection,
} from '../../services/supabase';

interface DatabaseConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  applicationCount?: number;
  onClearAllApplications?: () => Promise<{ ok: boolean; error?: string }>;
}

export const DatabaseConfigModal: React.FC<DatabaseConfigModalProps> = ({
  isOpen,
  onClose,
  applicationCount = 0,
  onClearAllApplications,
}) => {
  const [activeModalTab, setActiveModalTab] = useState<'env' | 'schema' | 'migration'>('schema');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [inputAnonKey, setInputAnonKey] = useState<string>('');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [confirmClearApps, setConfirmClearApps] = useState(false);
  const [clearingApps, setClearingApps] = useState(false);

  const config = getSupabaseConfig();
  const configured = isSupabaseConfigured();

  const currentAnonKey = getActiveSupabaseAnonKey();

  useEffect(() => {
    if (isOpen) {
      if (currentAnonKey) {
        setInputAnonKey(currentAnonKey);
      }
      if (configured) {
        handleTestConnection();
      }
    }
  }, [isOpen]);

  const envTemplate = `# 1. Supabase Client Keys (Vite Frontend & Vercel)
VITE_SUPABASE_URL="${config.url}"
VITE_SUPABASE_ANON_KEY="${currentAnonKey || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.your-anon-public-key'}"

# 2. Supabase Direct Postgres (Database tools / migrations)
DATABASE_URL="postgresql://postgres:ZhFaTLQOt8SRUwli@db.${config.projectRef}.supabase.co:5432/postgres"`;

  const migrationSql = `-- ==============================================================================
-- SAFE NON-DESTRUCTIVE MIGRATION FOR PRODUCTION SUPABASE
-- Run this in Supabase SQL Editor: https://supabase.com/dashboard/project/${config.projectRef}/sql/new
-- Uses 'IF NOT EXISTS' so it will NOT overwrite or drop any existing tables or rows.
-- ==============================================================================

-- 1. Companies Table Upgrades (Jotform Form 1 263282989040060)
ALTER TABLE companies ADD COLUMN IF NOT EXISTS industry VARCHAR(150);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS organization_category VARCHAR(150);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS incorporation_date VARCHAR(30);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS bumiputera_status VARCHAR(20);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS ownership_data JSONB DEFAULT '{}'::jsonb;

-- 2. Applications Table Upgrades (Form 1 263282989040060, Form 2 linkage, files, award)
ALTER TABLE applications ADD COLUMN IF NOT EXISTS crl_level INTEGER DEFAULT 5;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS has_ip BOOLEAN DEFAULT TRUE;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS ip_owner VARCHAR(255);
ALTER TABLE applications ADD COLUMN IF NOT EXISTS trl_validation JSONB DEFAULT '{}'::jsonb;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS crl_validation JSONB DEFAULT '{}'::jsonb;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS budget_allocation JSONB DEFAULT '[]'::jsonb;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS funding_justification JSONB DEFAULT '{}'::jsonb;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS declarations JSONB DEFAULT '{}'::jsonb;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS form_data JSONB DEFAULT '{}'::jsonb;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS supplementary_submissions JSONB DEFAULT '[]'::jsonb;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS documents JSONB DEFAULT '[]'::jsonb;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS committee_decision JSONB DEFAULT NULL;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS assigned_reviewer_1_id VARCHAR(50);
ALTER TABLE applications ADD COLUMN IF NOT EXISTS assigned_reviewer_2_id VARCHAR(50);
ALTER TABLE applications ADD COLUMN IF NOT EXISTS prescreening_outcome VARCHAR(50) DEFAULT 'pending';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS assigned_analyst_id VARCHAR(50);
ALTER TABLE applications ADD COLUMN IF NOT EXISTS assigned_analyst_name VARCHAR(255);
ALTER TABLE applications ADD COLUMN IF NOT EXISTS analyst_notes TEXT;

-- 3. Reviews Table Upgrades (MRANTI Prescreening Sections A-F & Overall Vote)
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS prescreening_checklist JSONB DEFAULT '{}'::jsonb;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS overall_vote VARCHAR(50);
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS justification TEXT;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reviews' AND column_name = 'score_market_potential') THEN
        ALTER TABLE reviews ALTER COLUMN score_market_potential DROP NOT NULL;
        ALTER TABLE reviews ALTER COLUMN score_tech_feasibility DROP NOT NULL;
        ALTER TABLE reviews ALTER COLUMN score_team_capability DROP NOT NULL;
        ALTER TABLE reviews ALTER COLUMN score_financial_soundness DROP NOT NULL;
        ALTER TABLE reviews ALTER COLUMN score_ecosystem_impact DROP NOT NULL;
        ALTER TABLE reviews ALTER COLUMN total_weighted_score DROP NOT NULL;
        ALTER TABLE reviews ALTER COLUMN recommendation DROP NOT NULL;
    END IF;
END $$;

-- 4. Application Documents Table (Jotform upload attachments)
CREATE TABLE IF NOT EXISTS application_documents (
    id SERIAL PRIMARY KEY,
    application_id VARCHAR(50) NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_type VARCHAR(100),
    file_size VARCHAR(50),
    file_url TEXT NOT NULL,
    storage_provider VARCHAR(50) DEFAULT 'jotform' NOT NULL,
    uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- 4. Enable Supabase RLS and Permissive Policy for application_documents
ALTER TABLE application_documents ENABLE ROW LEVEL SECURITY;
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'application_documents' AND policyname = 'Allow all access to application_documents') THEN
        CREATE POLICY "Allow all access to application_documents" ON application_documents FOR ALL USING (true) WITH CHECK (true);
    END IF;
END $$;

-- 5. Grant Analysts Directory Table (MRANTI Analysts)
CREATE TABLE IF NOT EXISTS analysts (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    specialization VARCHAR(255) DEFAULT 'Commercial & Technical Due Diligence',
    active_cases_count INTEGER DEFAULT 0 NOT NULL,
    is_active BOOLEAN DEFAULT TRUE NOT NULL,
    google_chat_webhook_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE analysts ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE NOT NULL;
ALTER TABLE analysts ADD COLUMN IF NOT EXISTS google_chat_webhook_url TEXT;
CREATE INDEX IF NOT EXISTS idx_analysts_email ON analysts(email);
ALTER TABLE analysts ENABLE ROW LEVEL SECURITY;
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'analysts' AND policyname = 'Allow all access to analysts') THEN
        CREATE POLICY "Allow all access to analysts" ON analysts FOR ALL USING (true) WITH CHECK (true);
    END IF;
END $$;

-- 6. Seed Official MRANTI Analysts (Safe Idempotent Insert)
INSERT INTO analysts (id, name, email, specialization, active_cases_count)
VALUES
    ('ana-01', 'Muhammad Hafiz Hamzah', 'muhammadhafiz.h@mranti.my', 'Commercial & Technical Due Diligence', 2),
    ('ana-02', 'Nur Alya Batrisya Ismail', 'alya@mranti.my', 'Financial Modeling & Commercialization Readiness', 1),
    ('ana-03', 'Badzlan Aiman Khan Beramkhan', 'badzlan.khan@mranti.my', 'Deep Tech & Industry Validation', 0),
    ('ana-04', 'Suriana Hamzah', 'rossuriana@mranti.my', 'Grant Governance & IP Commercialization', 0),
    ('ana-05', 'Sharienna Sharman', 'sharienna@mranti.my', 'Market Expansion & Enterprise Partnerships', 0),
    ('ana-06', 'Muhammad Zulfikri bin Darus', 'zulfikri@mranti.my', 'Capex Audit & Operational Verification', 0)
ON CONFLICT (email) DO NOTHING;`;

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testSupabaseConnection();
      setTestResult(res);
    } catch (e: unknown) {
      setTestResult({
        success: false,
        message: e instanceof Error ? e.message : 'Unknown connection error',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputAnonKey.trim()) return;

    setCustomSupabaseCredentials(inputAnonKey.trim());
    setSaveSuccessMsg('Anon key saved! Testing live connection...');
    setTimeout(() => setSaveSuccessMsg(null), 3500);

    // Trigger test immediately
    await handleTestConnection();
  };

  const handleClearKey = () => {
    clearCustomSupabaseCredentials();
    setInputAnonKey('');
    setTestResult(null);
    setSaveSuccessMsg('Anon key cleared. Operating in fallback mode.');
    setTimeout(() => setSaveSuccessMsg(null), 3000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <span>Supabase PostgreSQL Schema & Configuration</span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-normal">
                  Ref: {config.projectRef}
                </span>
              </h3>
              <p className="text-xs text-slate-500">
                Connected to project <strong>db.{config.projectRef}.supabase.co</strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Tabs */}
        <div className="flex items-center gap-1 px-6 pt-2 border-b border-slate-200 bg-white text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveModalTab('schema')}
            className={`pb-2.5 px-3 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeModalTab === 'schema'
                ? 'border-sky-600 text-sky-700 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5" />
            Schema Status & Tables
          </button>
          <button
            type="button"
            onClick={() => setActiveModalTab('migration')}
            className={`pb-2.5 px-3 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeModalTab === 'migration'
                ? 'border-sky-600 text-sky-700 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Safe Upgrade Migration (ALTER TABLE)
          </button>
          <button
            type="button"
            onClick={() => setActiveModalTab('env')}
            className={`pb-2.5 px-3 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeModalTab === 'env'
                ? 'border-sky-600 text-sky-700 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Credentials & .env
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 overflow-y-auto text-xs flex-1">
          {/* TAB 1: SCHEMA STATUS & TABLES */}
          {activeModalTab === 'schema' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 text-emerald-950 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Codebase Schema is 100% Up-to-Date with Production Architecture</span>
                </div>
                <p className="text-xs leading-relaxed text-emerald-900">
                  The local Drizzle ORM definition (<code>src/db/schema.ts</code>) and PostgreSQL DDL (<code>db/schema.sql</code>) are fully synchronized to support all latest grant governance features:
                </p>
              </div>

              {/* 4 Architectural Guarantees */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 border border-slate-200 rounded-lg bg-slate-50 space-y-1">
                  <span className="font-bold text-slate-900 block flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Form 1 Dynamic Questions
                  </span>
                  <p className="text-[11px] text-slate-600">
                    <code>applications.form_data (JSONB)</code> stores arbitrary Jotform questions dynamically. Question changes will never break existing database tables.
                  </p>
                </div>

                <div className="p-3 border border-slate-200 rounded-lg bg-slate-50 space-y-1">
                  <span className="font-bold text-slate-900 block flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Form 2 Multi-Form Linkage
                  </span>
                  <p className="text-[11px] text-slate-600">
                    <code>applications.supplementary_submissions (JSONB)</code> automatically chains Stage 2 due diligence submissions directly to the primary <code>CRG-2026-XXXX</code> Ref ID.
                  </p>
                </div>

                <div className="p-3 border border-slate-200 rounded-lg bg-slate-50 space-y-1">
                  <span className="font-bold text-slate-900 block flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Prescreening Votes (A–F)
                  </span>
                  <p className="text-[11px] text-slate-600">
                    <code>reviews</code> and <code>applications.form_data</code> store each analyst&apos;s Sections A–F checklist, Overall Vote (<code>Shortlist</code> / <code>Do not shortlist</code>), and written justification.
                  </p>
                </div>

                <div className="p-3 border border-slate-200 rounded-lg bg-slate-50 space-y-1">
                  <span className="font-bold text-slate-900 block flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Committee Award & Attachments
                  </span>
                  <p className="text-[11px] text-slate-600">
                    <code>committee_decision (JSONB)</code> and <code>application_documents</code> table ensure disbursement memos and file links are permanently stored.
                  </p>
                </div>
              </div>

              {/* Table List Checklist */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 font-bold text-slate-800 text-xs flex justify-between items-center">
                  <span>Production PostgreSQL Table Catalog</span>
                  <span className="text-[11px] font-normal text-slate-500">6 Relational Tables + Supabase RLS</span>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  <div className="p-3 flex items-center justify-between">
                    <div>
                      <strong className="text-slate-900 font-mono">companies</strong>
                      <span className="text-slate-500 block text-[11px]">SSM Number, Incorporation, Paid-up Capital, Turnover Tier, Sector</span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[10px]">18 columns</span>
                  </div>
                  <div className="p-3 flex items-center justify-between">
                    <div>
                      <strong className="text-slate-900 font-mono">applications</strong>
                      <span className="text-slate-500 block text-[11px]">Ref ID, Applicant Info, TRL/CRL, Prescreening Outcome, form_data JSONB, supplementary_submissions JSONB</span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[10px]">38 columns</span>
                  </div>
                  <div className="p-3 flex items-center justify-between">
                    <div>
                      <strong className="text-slate-900 font-mono">reviews</strong>
                      <span className="text-slate-500 block text-[11px]">Prescreening Checklist (A–F JSONB), Overall Vote, Written Justification</span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[10px]">9 columns</span>
                  </div>
                  <div className="p-3 flex items-center justify-between">
                    <div>
                      <strong className="text-slate-900 font-mono">application_documents</strong>
                      <span className="text-slate-500 block text-[11px]">Pitch decks, SSM certs, audit reports, Jotform URLs, storage provider</span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[10px]">8 columns</span>
                  </div>
                  <div className="p-3 flex items-center justify-between">
                    <div>
                      <strong className="text-slate-900 font-mono">analysts</strong>
                      <span className="text-slate-500 block text-[11px]">MRANTI Analysts Directory (ID, Name, Email, Specialization, Active Status, Private Chat Webhook)</span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[10px]">8 columns</span>
                  </div>
                  <div className="p-3 flex items-center justify-between">
                    <div>
                      <strong className="text-slate-900 font-mono">email_notifications</strong>
                      <span className="text-slate-500 block text-[11px]">Dispatched email audits for confirmations, prescreening outcomes, shortlists</span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[10px]">11 columns</span>
                  </div>
                </div>
              </div>

              {/* Action row */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`https://supabase.com/dashboard/project/${config.projectRef}/sql/new`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Supabase SQL Editor</span>
                  </a>
                  {onClearAllApplications && (
                    !confirmClearApps ? (
                      <button
                        type="button"
                        onClick={() => setConfirmClearApps(true)}
                        className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear All Applications ({applicationCount})</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-300 rounded-lg px-2.5 py-1.5">
                        <span className="text-[11px] font-semibold text-rose-800">
                          Delete all applications?
                        </span>
                        <button
                          type="button"
                          disabled={clearingApps}
                          onClick={async () => {
                            setClearingApps(true);
                            try {
                              await onClearAllApplications();
                              setConfirmClearApps(false);
                            } finally {
                              setClearingApps(false);
                            }
                          }}
                          className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded text-[11px] font-bold disabled:opacity-60"
                        >
                          {clearingApps ? 'Clearing...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          disabled={clearingApps}
                          onClick={() => setConfirmClearApps(false)}
                          className="px-2 py-1 bg-white border border-slate-200 text-slate-600 rounded text-[11px] font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    )
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveModalTab('migration')}
                  className="px-3.5 py-2 bg-sky-50 text-sky-800 border border-sky-300 hover:bg-sky-100 rounded-lg font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-sky-600" />
                  <span>View Non-Destructive Migration Script &rarr;</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: SAFE UPGRADE MIGRATION */}
          {activeModalTab === 'migration' && (
            <div className="space-y-4">
              <div className="p-4 bg-sky-50/70 border border-sky-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sky-950 text-xs flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-sky-600" />
                    How to sync an existing Supabase database:
                  </span>
                  <button
                    onClick={() => copyToClipboard(migrationSql, 'migration')}
                    className="flex items-center gap-1 text-sky-700 hover:text-sky-800 font-semibold transition-colors text-xs"
                  >
                    {copiedKey === 'migration' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied to Clipboard!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Migration SQL</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  If you already executed an earlier schema version in Supabase, run this script in your Supabase SQL Editor. It uses <code>ADD COLUMN IF NOT EXISTS</code> to add any missing Form 2, reviewer comment, and attachment columns <strong>without modifying or deleting any existing rows</strong>.
                </p>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px] text-slate-500">
                  <span>SQL Script (Copy and paste into Supabase &rarr; SQL Editor &rarr; Run):</span>
                  <a
                    href={`https://supabase.com/dashboard/project/${config.projectRef}/sql/new`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sky-700 hover:underline inline-flex items-center gap-1 font-medium"
                  >
                    Launch Supabase SQL Editor <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <pre className="p-3 bg-slate-900 text-slate-100 rounded-lg font-mono text-[10px] leading-relaxed overflow-x-auto max-h-64 select-all">
                  {migrationSql}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 3: CREDENTIALS & ENV */}
          {activeModalTab === 'env' && (
            <div className="space-y-4">
              {/* Status Banner */}
              <div
                className={`p-4 rounded-xl border flex items-start gap-3.5 ${
                  configured
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50/80 border-amber-200 text-amber-900'
                }`}
              >
                {configured ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="font-semibold text-sm">
                    {configured
                      ? 'Supabase Cloud Database Ready'
                      : 'Enter your Supabase Anon (Public) Key'}
                  </div>
                  <p className="text-xs leading-relaxed opacity-90">
                    {configured
                      ? `Your project URL (${config.url}) and Anon public key are active. Your app queries the live Supabase PostgreSQL database!`
                      : `Your DATABASE_URL and Project URL are recognized. Web applications run in the browser and require the "anon" public key to communicate with Supabase via HTTPS.`}
                  </p>
                </div>
              </div>

              {/* Quick Connect Anon Key Form */}
              <div className="p-4 rounded-xl border border-sky-200 bg-sky-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-sky-700" />
                    <span className="font-bold text-sky-950 text-xs">
                      Connect Anon Key (Browser Client)
                    </span>
                  </div>
                  <a
                    href={`https://supabase.com/dashboard/project/${config.projectRef}/settings/api`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sky-700 hover:text-sky-900 font-medium inline-flex items-center gap-1 text-[11px] underline"
                  >
                    <span>Find key in Supabase API Settings</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <p className="text-[11px] text-slate-600 leading-relaxed">
                  In Supabase dashboard, go to <strong>Project Settings &rarr; API &rarr; Project API keys</strong> and copy the <strong>anon (public)</strong> key (starts with <code>eyJhbGciOi...</code>).
                </p>

                <form onSubmit={handleSaveKey} className="space-y-2.5">
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={inputAnonKey}
                      onChange={(e) => setInputAnonKey(e.target.value)}
                      placeholder="Paste your anon public key here (eyJhbGciOi...)"
                      className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                    <button
                      type="submit"
                      disabled={!inputAnonKey.trim() || testing}
                      className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg font-semibold text-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {testing ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5" />
                      )}
                      <span>Save & Connect</span>
                    </button>
                    {config.hasKey && (
                      <button
                        type="button"
                        onClick={handleClearKey}
                        title="Clear saved key"
                        className="p-2 text-slate-400 hover:text-rose-600 border border-slate-200 rounded-lg hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {saveSuccessMsg && (
                    <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{saveSuccessMsg}</span>
                    </div>
                  )}
                </form>
              </div>

              {/* Diagnostic Test Button */}
              {configured && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700">Live PostgreSQL Table Check</span>
                    <button
                      onClick={handleTestConnection}
                      disabled={testing}
                      className="px-3 py-1.5 bg-slate-900 text-white rounded-md hover:bg-slate-800 font-medium transition-colors flex items-center gap-1.5 disabled:opacity-50 text-[11px]"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
                      <span>{testing ? 'Checking...' : 'Ping Database'}</span>
                    </button>
                  </div>

                  {testResult && (
                    <div
                      className={`p-2.5 rounded text-xs border ${
                        testResult.success
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                      }`}
                    >
                      {testResult.message}
                    </div>
                  )}
                </div>
              )}

              {/* Quick Copy .env Template */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
                    <FileCode2 className="w-3.5 h-3.5 text-slate-600" />
                    Copy Ready-to-Use .env Snippet
                  </span>
                  <button
                    onClick={() => copyToClipboard(envTemplate, 'template')}
                    className="flex items-center gap-1 text-sky-700 hover:text-sky-800 font-semibold transition-colors text-xs"
                  >
                    {copiedKey === 'template' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Snippet</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3 bg-slate-900 text-slate-100 rounded-lg font-mono text-[11px] overflow-x-auto select-all">
                  {envTemplate}
                </pre>
              </div>

              {/* Vercel instructions */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <h5 className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
                  <Server className="w-3.5 h-3.5 text-slate-700" />
                  For Vercel Deployment:
                </h5>
                <ol className="list-decimal list-inside space-y-1 text-slate-600 text-[11px] leading-relaxed">
                  <li>
                    In your Vercel Project, click <strong>Settings &rarr; Environment Variables</strong>.
                  </li>
                  <li>
                    Add <code>VITE_SUPABASE_URL</code> with value <code>https://{config.projectRef}.supabase.co</code>.
                  </li>
                  <li>
                    Add <code>VITE_SUPABASE_ANON_KEY</code> with your anon key.
                  </li>
                  <li>
                    Add <code>DATABASE_URL</code> with your PostgreSQL connection string.
                  </li>
                  <li>Redeploy or push to GitHub — your production build will automatically connect!</li>
                </ol>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <a
            href={`https://supabase.com/dashboard/project/${config.projectRef}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-sky-700 hover:text-sky-900 font-medium flex items-center gap-1"
          >
            <span>Open Supabase Project ({config.projectRef})</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-900 text-white rounded-lg hover:bg-slate-800 text-xs font-semibold transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
