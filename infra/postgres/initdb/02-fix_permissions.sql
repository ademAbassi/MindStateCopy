-- Fix permissions for mindstate user in mindstate DB

\connect mindstate;

-- Grant all privileges on existing tables
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO mindstate;

-- Grant sequences
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO mindstate;

-- Fix ownership of tables
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public'
    LOOP
        EXECUTE 'ALTER TABLE ' || quote_ident(r.tablename) || ' OWNER TO mindstate;';
    END LOOP;
END$$;

-- Fix ownership of sequences
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN SELECT sequencename FROM pg_sequences WHERE schemaname = 'public'
    LOOP
        EXECUTE 'ALTER SEQUENCE ' || quote_ident(r.sequencename) || ' OWNER TO mindstate;';
    END LOOP;
END$$;

-- Ensure all **future** tables are owned by mindstate
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO mindstate;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO mindstate;
