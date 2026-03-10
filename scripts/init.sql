-- 1. Create the Database safely
-- Note: In many Postgres environments, you cannot run CREATE DATABASE 
-- inside a transaction or a 'DO' block easily. 
-- If using the official Postgres Docker image, just name your DB in the 
-- docker-compose environment variables and skip this first block.
SELECT 'CREATE DATABASE millenium'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'millenium')

-- 2. Create Tables (Idempotent via IF NOT EXISTS)
CREATE TABLE IF NOT EXISTS miner_history (
    id SERIAL PRIMARY KEY,
    worker_name VARCHAR(64) NOT NULL,
    shares_found BIGINT DEFAULT 0,
    invalid_shares BIGINT DEFAULT 0,
    recorded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS blocks (
    id SERIAL PRIMARY KEY,
    height INTEGER UNIQUE NOT NULL,
    block_hash TEXT NOT NULL,
    miner_name VARCHAR(64) NOT NULL,
    difficulty DOUBLE PRECISION NOT NULL,
    found_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Create Indexes safely
-- Indexing for fast lookups (IF NOT EXISTS is supported in Postgres 9.5+)
CREATE INDEX IF NOT EXISTS idx_worker_name ON miner_history(worker_name);
CREATE INDEX IF NOT EXISTS idx_block_height ON blocks(height);

-- 4. Create User safely
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_user WHERE usename = 'pool_api_user') THEN
        CREATE USER pool_api_user WITH PASSWORD 'api_secret_pass';
    END IF;
END
$$;

GRANT SELECT ON ALL TABLES IN SCHEMA public TO pool_api_user;