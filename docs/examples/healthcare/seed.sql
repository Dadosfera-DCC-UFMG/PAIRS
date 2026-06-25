INSERT INTO patients (
    patient_id,
    full_name,
    birth_date,
    gender,
    city,
    state_code,
    insurance_plan,
    registration_date,
    status
) VALUES
    (1, 'Ana Souza', '1987-04-12', 'female', 'Sao Paulo', 'SP', 'Premium Care', '2023-01-10', 'active'),
    (2, 'Bruno Lima', '1975-09-03', 'male', 'Campinas', 'SP', 'Essential Care', '2022-11-21', 'active'),
    (3, 'Carla Mendes', '1992-07-19', 'female', 'Rio de Janeiro', 'RJ', 'Premium Care', '2024-02-05', 'active'),
    (4, 'Diego Rocha', '1968-12-01', 'male', 'Belo Horizonte', 'MG', 'Chronic Plus', '2021-06-15', 'suspended'),
    (5, 'Elisa Martins', '2001-03-27', 'female', 'Curitiba', 'PR', 'Essential Care', '2024-08-09', 'active');

INSERT INTO providers (
    provider_id,
    provider_name,
    specialty,
    provider_type,
    city,
    state_code,
    accreditation_date,
    active
) VALUES
    (1, 'Dr. Marcelo Cardoso', 'Cardiologia', 'doctor', 'Sao Paulo', 'SP', '2020-02-01', TRUE),
    (2, 'Clinica Vida Integral', 'Clinica Geral', 'clinic', 'Campinas', 'SP', '2019-05-14', TRUE),
    (3, 'Dra. Fernanda Alves', 'Endocrinologia', 'doctor', 'Rio de Janeiro', 'RJ', '2021-09-20', TRUE),
    (4, 'Laboratorio Diagnostix', 'Patologia Clinica', 'lab', 'Belo Horizonte', 'MG', '2018-03-11', TRUE),
    (5, 'Dr. Paulo Nogueira', 'Ortopedia', 'doctor', 'Curitiba', 'PR', '2022-01-08', FALSE);

INSERT INTO facilities (
    facility_id,
    facility_name,
    facility_type,
    city,
    state_code,
    bed_capacity,
    emergency_flag
) VALUES
    (1, 'Hospital Central Sao Paulo', 'hospital', 'Sao Paulo', 'SP', 220, TRUE),
    (2, 'Clinica Vida Integral Unidade Centro', 'clinic', 'Campinas', 'SP', NULL, FALSE),
    (3, 'Hospital Carioca Sul', 'hospital', 'Rio de Janeiro', 'RJ', 180, TRUE),
    (4, 'Centro Diagnostico Minas', 'diagnostic_center', 'Belo Horizonte', 'MG', NULL, FALSE),
    (5, 'Ortho Curitiba Center', 'clinic', 'Curitiba', 'PR', NULL, FALSE);

INSERT INTO appointments (
    appointment_id,
    patient_id,
    provider_id,
    facility_id,
    appointment_timestamp,
    appointment_type,
    status,
    booking_channel,
    symptoms_summary
) VALUES
    (1, 1, 1, 1, '2025-01-15 09:00:00', 'consultation', 'completed', 'app', 'Dor no peito e falta de ar leve'),
    (2, 2, 2, 2, '2025-01-18 14:30:00', 'consultation', 'completed', 'call_center', 'Febre e mal-estar ha tres dias'),
    (3, 3, 3, 3, '2025-02-03 11:00:00', 'follow_up', 'completed', 'app', 'Acompanhamento de controle glicemico'),
    (4, 4, 4, 4, '2025-02-10 08:15:00', 'exam', 'completed', 'reception', 'Coleta para painel laboratorial'),
    (5, 5, 5, 5, '2025-02-14 16:00:00', 'consultation', 'cancelled', 'app', 'Dor no joelho apos atividade fisica'),
    (6, 1, 1, 1, '2025-03-01 10:00:00', 'emergency', 'completed', 'call_center', 'Palpitacoes e tontura');

INSERT INTO diagnoses (
    diagnosis_id,
    appointment_id,
    icd10_code,
    diagnosis_description,
    chronic_flag,
    severity_level
) VALUES
    (1, 1, 'I10', 'Hipertensao essencial primaria', TRUE, 'moderate'),
    (2, 2, 'J11', 'Influenza por virus nao identificado', FALSE, 'low'),
    (3, 3, 'E11', 'Diabetes mellitus tipo 2', TRUE, 'moderate'),
    (4, 4, 'Z01', 'Exame clinico e laboratorial de rotina', FALSE, 'low'),
    (5, 6, 'R00', 'Anormalidades do batimento cardiaco', FALSE, 'high');

INSERT INTO prescriptions (
    prescription_id,
    appointment_id,
    medication_name,
    dosage_description,
    duration_days,
    generic_allowed
) VALUES
    (1, 1, 'Losartana 50mg', '1 comprimido duas vezes ao dia', 30, TRUE),
    (2, 2, 'Paracetamol 750mg', '1 comprimido a cada 8 horas se dor ou febre', 5, TRUE),
    (3, 3, 'Metformina 850mg', '1 comprimido duas vezes ao dia', 60, TRUE),
    (4, 6, 'Propranolol 40mg', '1 comprimido duas vezes ao dia', 15, TRUE);

INSERT INTO claims (
    claim_id,
    appointment_id,
    patient_id,
    provider_id,
    claim_date,
    claim_amount,
    approved_amount,
    claim_status,
    denial_reason
) VALUES
    (1, 1, 1, 1, '2025-01-16', 450.00, 420.00, 'partially_approved', 'Coparticipacao aplicada ao beneficiario'),
    (2, 2, 2, 2, '2025-01-19', 280.00, 280.00, 'approved', NULL),
    (3, 3, 3, 3, '2025-02-04', 390.00, 390.00, 'approved', NULL),
    (4, 4, 4, 4, '2025-02-11', 520.00, 0.00, 'denied', 'Guia emitida fora da janela de cobertura'),
    (5, 6, 1, 1, '2025-03-02', 980.00, 910.00, 'partially_approved', 'Itens nao cobertos integralmente pela apolice');

SELECT setval('patients_patient_id_seq', (SELECT MAX(patient_id) FROM patients));
SELECT setval('providers_provider_id_seq', (SELECT MAX(provider_id) FROM providers));
SELECT setval('facilities_facility_id_seq', (SELECT MAX(facility_id) FROM facilities));
SELECT setval('appointments_appointment_id_seq', (SELECT MAX(appointment_id) FROM appointments));
SELECT setval('diagnoses_diagnosis_id_seq', (SELECT MAX(diagnosis_id) FROM diagnoses));
SELECT setval('prescriptions_prescription_id_seq', (SELECT MAX(prescription_id) FROM prescriptions));
SELECT setval('claims_claim_id_seq', (SELECT MAX(claim_id) FROM claims));
