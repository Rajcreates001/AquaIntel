-- Enum Types for roles and statuses to ensure data integrity
CREATE TYPE user_role AS ENUM ('citizen', 'authority', 'admin');
CREATE TYPE report_status AS ENUM ('pending', 'approved', 'rejected', 'in_review');
CREATE TYPE water_quality_status AS ENUM ('safe', 'caution', 'unsafe');

-- Users Table: Stores login and profile information for all roles
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(255) UNIQUE NOT NULL, -- For authority/admin logins
    password_hash VARCHAR(255), -- Hashed password for authority/admin
    full_name VARCHAR(255) NOT NULL,
    phone_number VARCHAR(20) UNIQUE, -- For citizen OTP login
    email VARCHAR(255) UNIQUE, -- For authority/admin
    role user_role NOT NULL,
    aadhar_number VARCHAR(12) UNIQUE, -- Citizen specific
    address TEXT, -- Citizen specific
    profile_picture_url VARCHAR(255), -- Citizen specific
    employee_id VARCHAR(50) UNIQUE, -- Authority/Admin specific
    designation VARCHAR(100), -- Authority specific
    jurisdiction VARCHAR(100), -- Authority specific
    department VARCHAR(100), -- Admin specific
    official_id_url VARCHAR(255), -- Authority ID card URL
    is_approved BOOLEAN DEFAULT FALSE, -- For new authority/admin registrations
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Symptom Reports Table: Stores data from the citizen symptom chatbot
CREATE TABLE symptom_reports (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    symptoms_description TEXT NOT NULL,
    latitude DECIMAL(9,6),
    longitude DECIMAL(9,6),
    predicted_disease VARCHAR(100), -- Output from an AI/ML model
    risk_level VARCHAR(50), -- Output from an AI/ML model
    reported_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Incident Reports Table: Stores citizen-submitted incident reports with media
CREATE TABLE incident_reports (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    location_description TEXT NOT NULL,
    incident_description TEXT NOT NULL,
    media_url VARCHAR(255), -- URL to the uploaded photo/video
    latitude DECIMAL(9,6),
    longitude DECIMAL(9,6),
    status report_status DEFAULT 'pending',
    reported_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    reviewed_by INTEGER REFERENCES users(id), -- Admin who reviewed it
    reviewed_at TIMESTAMP WITH TIME ZONE
);

-- Water Quality Tests Table: Stores official water quality data uploaded by authorities
CREATE TABLE water_quality_tests (
    id SERIAL PRIMARY KEY,
    authority_id INTEGER REFERENCES users(id),
    location_name VARCHAR(255) NOT NULL,
    latitude DECIMAL(9,6) NOT NULL,
    longitude DECIMAL(9,6) NOT NULL,
    ph_level DECIMAL(4,2),
    turbidity_ntu DECIMAL(6,2),
    dissolved_oxygen_mg_l DECIMAL(5,2),
    e_coli_cfu_100ml INTEGER,
    status water_quality_status NOT NULL,
    tested_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- News Articles Table: For the fake news filter
CREATE TABLE news_articles (
    id SERIAL PRIMARY KEY,
    headline TEXT NOT NULL,
    source VARCHAR(255),
    is_verified BOOLEAN NOT NULL,
    published_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    verified_by INTEGER REFERENCES users(id) -- Admin who verified it
);

-- Alerts Table: Stores alerts sent by authorities
CREATE TABLE alerts (
    id SERIAL PRIMARY KEY,
    authority_id INTEGER REFERENCES users(id),
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    jurisdiction VARCHAR(100), -- District/area the alert applies to
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Awareness Content Table
CREATE TABLE awareness_content (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    language VARCHAR(10) NOT NULL DEFAULT 'en', -- e.g., 'en', 'hi'
    category VARCHAR(50), -- e.g., 'Hygiene', 'Water Purification'
    created_by INTEGER REFERENCES users(id), -- Admin who added it
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Add PostGIS extension for geospatial queries if not already enabled
-- CREATE EXTENSION IF NOT EXISTS postgis;

-- Example of how to add a geometry column if you use PostGIS:
-- ALTER TABLE incident_reports ADD COLUMN geom geometry(Point, 4326);
-- UPDATE incident_reports SET geom = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326);

-- Indexes for faster queries
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_incident_reports_status ON incident_reports(status);
