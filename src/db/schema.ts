import { pgTable, text, serial, integer, timestamp, boolean, doublePrecision, jsonb } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

/**
 * PostgreSQL Schema for Commercialize Grant Platform (Dana Pengkomersialan)
 * Fully compatible with Supabase, Neon, Cloud SQL & Jotform dynamic schema
 */

export const companies = pgTable('companies', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  ssmNumber: text('ssm_number').notNull().unique(),
  incorporationYear: integer('incorporation_year').notNull(),
  state: text('state').notNull(),
  city: text('city').notNull(),
  annualTurnover: doublePrecision('annual_turnover').notNull(),
  turnoverTier: text('turnover_tier').notNull(),
  paidUpCapital: doublePrecision('paid_up_capital').notNull(),
  employeeCount: integer('employee_count').notNull(),
  sector: text('sector').notNull(),
  industry: text('industry'),
  organizationCategory: text('organization_category'),
  incorporationDate: text('incorporation_date'),
  bumiputeraStatus: text('bumiputera_status'),
  ownershipData: jsonb('ownership_data').default({}),
  website: text('website'),
  address: text('address'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const applications = pgTable('applications', {
  id: text('id').primaryKey(), // e.g. CRG-2026-0101
  companyId: integer('company_id').references(() => companies.id),
  submissionSource: text('submission_source').notNull().default('portal'), // 'portal' | 'jotform_webhook'
  jotformSubmissionId: text('jotform_submission_id'),
  status: text('status').notNull().default('submitted'),
  // Applicant details
  applicantName: text('applicant_name').notNull(),
  applicantDesignation: text('applicant_designation').notNull(),
  applicantEmail: text('applicant_email').notNull(),
  applicantPhone: text('applicant_phone').notNull(),
  identificationNo: text('identification_no').notNull(),
  // Product / Tech / TRL / CRL
  productName: text('product_name').notNull(),
  tagline: text('tagline'),
  trlLevel: integer('trl_level').notNull(), // 1-9
  crlLevel: integer('crl_level').default(5), // 1-9
  productDescription: text('product_description').notNull(),
  hasIp: boolean('has_ip').default(true),
  ipOwner: text('ip_owner'),
  ipStatus: text('ip_status').notNull(),
  productionReadiness: text('production_readiness'),
  currentCapacity: text('current_capacity'),
  trlValidation: jsonb('trl_validation').default({}),
  crlValidation: jsonb('crl_validation').default({}),
  // Market & Funding
  targetMarket: text('target_market'),
  tamSamSom: text('tam_sam_som'),
  fundingRequested: doublePrecision('funding_requested').notNull(),
  budgetAllocation: jsonb('budget_allocation').default([]),
  fundingJustification: jsonb('funding_justification').default({}),
  declarations: jsonb('declarations').default({}),
  revenueModel: text('revenue_model'),
  exportPotential: boolean('export_potential').default(false),
  // Analysts & Prescreening Outcome (Sections A–F)
  assignedReviewer1Id: text('assigned_reviewer_1_id'),
  assignedReviewer2Id: text('assigned_reviewer_2_id'),
  prescreeningOutcome: text('prescreening_outcome').default('pending'), // 'pending' | 'shortlisted' | 'group_discussion' | 'rejected'
  rejectionReason: text('rejection_reason'),
  assignedAnalystId: text('assigned_analyst_id'),
  assignedAnalystName: text('assigned_analyst_name'),
  analystNotes: text('analyst_notes'),
  // Dynamic Jotform Form Fields & Stage 2 Linked Submissions
  formData: jsonb('form_data').default({}),
  supplementarySubmissions: jsonb('supplementary_submissions').default([]),
  documents: jsonb('documents').default([]),
  committeeDecision: jsonb('committee_decision'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  applicationId: text('application_id').notNull().references(() => applications.id),
  reviewerId: text('reviewer_id').notNull(),
  reviewerName: text('reviewer_name').notNull(),
  reviewerRole: text('reviewer_role').notNull(),
  // MRANTI Prescreening Checklist (Sections A–F) & Overall Vote
  prescreeningChecklist: jsonb('prescreening_checklist').default({}).notNull(),
  overallVote: text('overall_vote').notNull(), // 'shortlist' | 'do_not_shortlist'
  justification: text('justification').notNull(),
  evaluatedAt: timestamp('evaluated_at').defaultNow().notNull(),
});

export const applicationDocuments = pgTable('application_documents', {
  id: serial('id').primaryKey(),
  applicationId: text('application_id').notNull().references(() => applications.id),
  fileName: text('file_name').notNull(),
  fileType: text('file_type'),
  fileSize: text('file_size'),
  fileUrl: text('file_url').notNull(),
  storageProvider: text('storage_provider').notNull().default('jotform'),
  uploadedAt: timestamp('uploaded_at').defaultNow().notNull(),
});

export const emailNotifications = pgTable('email_notifications', {
  id: text('id').primaryKey(),
  applicationId: text('application_id').notNull(),
  companyName: text('company_name').notNull(),
  recipientEmail: text('recipient_email').notNull(),
  recipientName: text('recipient_name').notNull(),
  recipientRole: text('recipient_role').notNull(),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  templateType: text('template_type').notNull(),
  sentAt: timestamp('sent_at').defaultNow().notNull(),
  status: text('status').notNull().default('delivered'),
});

export const analysts = pgTable('analysts', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  specialization: text('specialization').default('Commercial & Technical Due Diligence'),
  activeCasesCount: integer('active_cases_count').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  googleChatWebhookUrl: text('google_chat_webhook_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const companiesRelations = relations(companies, ({ many }) => ({
  applications: many(applications),
}));

export const applicationsRelations = relations(applications, ({ one, many }) => ({
  company: one(companies, {
    fields: [applications.companyId],
    references: [companies.id],
  }),
  reviews: many(reviews),
  documents: many(applicationDocuments),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  application: one(applications, {
    fields: [reviews.applicationId],
    references: [applications.id],
  }),
}));

export const applicationDocumentsRelations = relations(applicationDocuments, ({ one }) => ({
  application: one(applications, {
    fields: [applicationDocuments.applicationId],
    references: [applications.id],
  }),
}));
