CREATE TABLE patients (
    patient_id BIGSERIAL PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    birth_date DATE NOT NULL,
    gender VARCHAR(20) NOT NULL,
    city VARCHAR(100) NOT NULL,
    state_code CHAR(2) NOT NULL,
    insurance_plan VARCHAR(80) NOT NULL,
    registration_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active'
);

CREATE TABLE providers (
    provider_id BIGSERIAL PRIMARY KEY,
    provider_name VARCHAR(150) NOT NULL,
    specialty VARCHAR(100) NOT NULL,
    provider_type VARCHAR(50) NOT NULL,
    city VARCHAR(100) NOT NULL,
    state_code CHAR(2) NOT NULL,
    accreditation_date DATE NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE facilities (
    facility_id BIGSERIAL PRIMARY KEY,
    facility_name VARCHAR(150) NOT NULL,
    facility_type VARCHAR(50) NOT NULL,
    city VARCHAR(100) NOT NULL,
    state_code CHAR(2) NOT NULL,
    bed_capacity INTEGER,
    emergency_flag BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE appointments (
    appointment_id BIGSERIAL PRIMARY KEY,
    patient_id BIGINT NOT NULL REFERENCES patients(patient_id),
    provider_id BIGINT NOT NULL REFERENCES providers(provider_id),
    facility_id BIGINT REFERENCES facilities(facility_id),
    appointment_timestamp TIMESTAMP NOT NULL,
    appointment_type VARCHAR(50) NOT NULL,
    status VARCHAR(30) NOT NULL,
    booking_channel VARCHAR(30) NOT NULL,
    symptoms_summary TEXT
);

CREATE TABLE diagnoses (
    diagnosis_id BIGSERIAL PRIMARY KEY,
    appointment_id BIGINT NOT NULL REFERENCES appointments(appointment_id),
    icd10_code VARCHAR(10) NOT NULL,
    diagnosis_description VARCHAR(255) NOT NULL,
    chronic_flag BOOLEAN NOT NULL DEFAULT FALSE,
    severity_level VARCHAR(20) NOT NULL
);

CREATE TABLE prescriptions (
    prescription_id BIGSERIAL PRIMARY KEY,
    appointment_id BIGINT NOT NULL REFERENCES appointments(appointment_id),
    medication_name VARCHAR(150) NOT NULL,
    dosage_description VARCHAR(120) NOT NULL,
    duration_days INTEGER NOT NULL,
    generic_allowed BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE claims (
    claim_id BIGSERIAL PRIMARY KEY,
    appointment_id BIGINT NOT NULL REFERENCES appointments(appointment_id),
    patient_id BIGINT NOT NULL REFERENCES patients(patient_id),
    provider_id BIGINT NOT NULL REFERENCES providers(provider_id),
    claim_date DATE NOT NULL,
    claim_amount NUMERIC(12, 2) NOT NULL,
    approved_amount NUMERIC(12, 2),
    claim_status VARCHAR(30) NOT NULL,
    denial_reason VARCHAR(255)
);

CREATE INDEX idx_appointments_patient_id ON appointments(patient_id);
CREATE INDEX idx_appointments_provider_id ON appointments(provider_id);
CREATE INDEX idx_appointments_timestamp ON appointments(appointment_timestamp);
CREATE INDEX idx_claims_status ON claims(claim_status);
CREATE INDEX idx_diagnoses_icd10_code ON diagnoses(icd10_code);
