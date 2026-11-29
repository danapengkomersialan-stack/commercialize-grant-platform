-- ==============================================================================
-- Commercialize Grant Management Platform (Dana Pengkomersialan)
-- PostgreSQL Initial Seed Data
-- Run this in Supabase SQL Editor after running db/schema.sql
-- ==============================================================================

-- 1. Insert Companies
INSERT INTO companies (id, name, ssm_number, incorporation_year, state, city, annual_turnover, turnover_tier, paid_up_capital, employee_count, sector, website, address)
VALUES
(1, 'Aerodyne Robotics Sdn Bhd', '201801045231', 2018, 'Selangor', 'Cyberjaya', 3800000.00, 'RM2M - RM5M', 500000.00, 42, 'Deep Tech & AI', 'https://aerodyne-robotics.my', 'Persiaran APEC, 63000 Cyberjaya, Selangor'),
(2, 'AgroBio Precision Systems', '202001019842', 2020, 'Johor', 'Kulai', 1200000.00, 'RM500K - RM2M', 250000.00, 18, 'AgriTech & Food Security', 'https://agrobioprecision.com', 'Kulai Senai Innovation Hub, 81400 Kulai, Johor'),
(3, 'NanoShield Nanomaterials Sdn Bhd', '201901032114', 2019, 'Penang', 'Bayan Lepas', 4950000.00, 'RM2M - RM5M', 750000.00, 31, 'Smart Manufacturing & Materials', 'https://nanoshield.com.my', 'Phase 4, Free Industrial Zone, 11900 Bayan Lepas, Penang'),
(4, 'VoltaCell Energy Solutions', '202101008745', 2021, 'Sarawak', 'Kuching', 420000.00, '< RM500K', 150000.00, 12, 'Clean Energy & Greentech', 'https://voltacellenergy.my', 'Samariang Eco-Tech Park, 93050 Kuching, Sarawak'),
(5, 'CardioSense BioMed Diagnostics', '202201011234', 2022, 'Kuala Lumpur', 'Bangsar South', 850000.00, 'RM500K - RM2M', 300000.00, 15, 'Digital Health & MedTech', 'https://cardiosense.health', 'The Horizon, Bangsar South, 59200 Kuala Lumpur')
ON CONFLICT (id) DO NOTHING;

-- Reset sequence for companies id
SELECT setval('companies_id_seq', (SELECT MAX(id) FROM companies));

-- 2. Insert Grant Applications
INSERT INTO applications (
    id, company_id, submission_source, status,
    applicant_name, applicant_designation, applicant_email, applicant_phone, identification_no,
    product_name, tagline, trl_level, product_description, ip_status, production_readiness, current_capacity,
    target_market, tam_sam_som, funding_requested, revenue_model, export_potential,
    assigned_reviewer_1_id, assigned_reviewer_2_id, prescreening_outcome, rejection_reason,
    assigned_analyst_id, assigned_analyst_name, analyst_notes
)
VALUES
(
    'CRG-2026-0101', 1, 'portal', 'analyst_due_diligence',
    'Ir. Kamarul Bahrin', 'Chief Technology Officer', 'kamarul@aerodyne-robotics.my', '+6012-3849102', '840912-10-5541',
    'VertiScan Autonomous LiDAR Drone', 'Sub-millimeter aerial structural inspection for power transmission grid corridors.', 7,
    'High-altitude autonomous UAS equipped with edge-AI computing for real-time corridor defect classification and live digital twin synchronization.', 'Granted Patent',
    'Pilot batch produced (15 units field deployed across Tenaga Nasional grid lines).', '50 units / month capacity with local contract manufacturer in Shah Alam.',
    'ASEAN utility operators, civil engineering asset owners, and high-voltage transmission authorities.',
    'TAM: RM 1.4B ASEAN | SAM: RM 320M Malaysia/Indonesia | SOM: RM 45M within 36 months.',
    500000.00, 'Hardware unit sales (RM120k/drone) plus recurring SaaS subscription for anomaly detection platform.', TRUE,
    'ana-01', 'ana-02', 'shortlisted', NULL,
    'ana-01', 'Muhammad Hafiz Hamzah', '2/2 Shortlist votes in prescreening. Site inspection completed on 12 Oct.'
),
(
    'CRG-2026-0102', 2, 'portal', 'prescreening_review',
    'Dr. Sivakumar Ramanathan', 'Founding Director', 'siva@agrobioprecision.com', '+6019-7128345', '781105-01-6323',
    'BioEnzyme Soil Vitality Enhancer', 'Biological soil microbial formulation reducing synthetic fertilizer dependency by 40%.', 8,
    'Proprietary bacterial consortia isolated from virgin tropical peat forests, stabilized into granular dissolvable micro-pellets.', 'Patent Pending',
    'Full industrial batch test completed in collaboration with MPOB and FELDA smallholders (120 hectares trial).', '10 tons formulation / month.',
    'Oil palm plantations, durian commercial estates, and smallholder vegetable collectives across Malaysia & Indonesia.',
    'TAM: RM 950M Malaysia | SAM: RM 280M plantation estates | SOM: RM 28M year 1-2.',
    350000.00, 'Direct B2B bulk distribution through agricultural cooperatives at RM 45/hectare application rate.', TRUE,
    'ana-03', 'ana-04', 'pending', NULL,
    NULL, NULL, NULL
),
(
    'CRG-2026-0103', 3, 'portal', 'prescreening_review',
    'Wong Chee Kong', 'Managing Director', 'ckwong@nanoshield.com.my', '+6016-4491029', '810324-07-5291',
    'ThermalBarrier Graphene Coating', 'Sub-micron graphene thermal dissipation barrier for automotive electric battery enclosures.', 7,
    'Sprayable nanostructured carbon formulation dissipating thermal spikes up to 45% faster than standard copper heat spreaders.', 'Trade Secret',
    'Lab prototypes tested in climatic chambers up to 250C with Proton R&D engineers.', 'Lab scale (500 liters/batch). Seeking capex grant for 5,000L continuous mixing reactor.',
    'Tier-1 automotive component suppliers and battery pack assemblers in Malaysia, Thailand, and Vietnam.',
    'TAM: RM 2.1B Regional EV Supply Chain | SAM: RM 450M | SOM: RM 60M.',
    750000.00, 'Volume chemical coating supply contracts with Tier-1 OEMs under 3-year supply agreements.', TRUE,
    'ana-05', 'ana-06', 'pending', NULL,
    NULL, NULL, NULL
),
(
    'CRG-2026-0104', 4, 'jotform_webhook', 'submitted',
    'Grace Dayang Anak Henry', 'Lead Engineer & Co-Founder', 'grace@voltacellenergy.my', '+6013-8023910', '920614-13-5892',
    'HydroFlow Micro-Kinetic River Turbine', 'Sub-surface river generator providing 24/7 baseline electrification for remote Borneo settlements.', 7,
    'Ultra-low flow kinetic hydro turbine operating at water velocities down to 0.8 m/s with zero damming requirements.', 'Patent Pending',
    'Demonstration prototype functioning continuously for 9 months in Upper Baram, Sarawak.', '3 units custom assembled.',
    'Off-grid indigenous communities, rural eco-resorts, and remote agricultural research stations.',
    'TAM: RM 180M East Malaysia | SAM: RM 65M | SOM: RM 12M.',
    280000.00, 'Government rural electrification turnkey contracts and NGO utility procurement grants.', FALSE,
    'ana-01', 'ana-03', 'pending', NULL,
    NULL, NULL, NULL
),
(
    'CRG-2026-0105', 5, 'portal', 'analyst_due_diligence',
    'Nurul Izzati Zakaria', 'Chief Executive Officer', 'izzati@cardiosense.health', '+6012-9018442', '891018-14-6104',
    'AI-ECG 12-Lead Point-of-Care Patch', 'Wearable wireless 12-lead ECG monitor with embedded on-chip arrhythmia predictive neural network.', 8,
    'Medical-grade disposable adhesive patch with 7-day battery life, continuously streaming to hospital cardiology monitoring portals.', 'Granted Patent',
    'MDA (Medical Device Authority Malaysia) Class B certification achieved; clinical trial completed at Hospital Canselor Tuanku Muhriz.', '5,000 patches/month contract manufacturing partner in Penang.',
    'Private hospital networks, government health clinics (Klinik Kesihatan), and home cardiology rehabilitation clinics.',
    'TAM: RM 820M ASEAN | SAM: RM 210M Malaysia & Singapore | SOM: RM 35M within 24 months.',
    600000.00, 'Per-patient monitoring kit fee (RM 180) + hospital cloud analysis dashboard subscription (RM 1,200/month).', TRUE,
    'ana-02', 'ana-04', 'shortlisted', NULL,
    'ana-01', 'Muhammad Hafiz Hamzah', '2/2 Shortlist votes. Clinical MDA approval validated.'
)
ON CONFLICT (id) DO NOTHING;

-- 3. Insert Analyst Prescreening Votes (Sections A–F)
INSERT INTO reviews (
    application_id, reviewer_id, reviewer_name, reviewer_role,
    prescreening_checklist, overall_vote, justification
)
VALUES
(
    'CRG-2026-0101', 'ana-01', 'Muhammad Hafiz Hamzah', 'MRANTI Grant Analyst',
    '{"sectionA":"Meets","sectionB":"Meets","sectionC":"Meets","sectionD":"Meets","sectionE":"Sufficient","sectionF":"Sufficient"}'::jsonb,
    'shortlist',
    'All Sections A–D meet requirements (TRL 7 demonstrated with TNB, CRL 6 validated) and E–F budget and commercialisation outcome are clear.'
),
(
    'CRG-2026-0101', 'ana-02', 'Nur Alya Batrisya Ismail', 'MRANTI Grant Analyst',
    '{"sectionA":"Meets","sectionB":"Meets","sectionC":"Meets","sectionD":"Meets","sectionE":"Sufficient","sectionF":"Sufficient"}'::jsonb,
    'shortlist',
    'Strong ownership compliance (>51% Malaysian), RM 500k within cap, clear commercialisation path with utility LOIs.'
),
(
    'CRG-2026-0102', 'ana-03', 'Badzlan Aiman Khan Beramkhan', 'MRANTI Grant Analyst',
    '{"sectionA":"Meets","sectionB":"Meets","sectionC":"Meets","sectionD":"Meets","sectionE":"Sufficient","sectionF":"Sufficient"}'::jsonb,
    'shortlist',
    'TRL 8 field formulation verified with FELDA estates and RM 350k budget breakdown is well defined.'
),
(
    'CRG-2026-0105', 'ana-02', 'Nur Alya Batrisya Ismail', 'MRANTI Grant Analyst',
    '{"sectionA":"Meets","sectionB":"Meets","sectionC":"Meets","sectionD":"Meets","sectionE":"Sufficient","sectionF":"Sufficient"}'::jsonb,
    'shortlist',
    'MDA Class B clinical trial validates TRL 8 and strong hospital customer demand.'
),
(
    'CRG-2026-0105', 'ana-04', 'Suriana Hamzah', 'MRANTI Grant Analyst',
    '{"sectionA":"Meets","sectionB":"Meets","sectionC":"Meets","sectionD":"Meets","sectionE":"Sufficient","sectionF":"Sufficient"}'::jsonb,
    'shortlist',
    'Clear funding need within RM1M limit and strong ASEAN medtech commercialisation plan.'
)
ON CONFLICT (application_id, reviewer_id) DO NOTHING;
