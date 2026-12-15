CREATE TABLE IF NOT EXISTS pai_service_credentials (name text PRIMARY KEY, token_hash text NOT NULL);
INSERT INTO pai_service_credentials (name, token_hash) VALUES ('backend', '6d0ff33ff88bf5129f5bbc04e8a32e1a27fcaf216b39d3ea359335c104eef207') ON CONFLICT (name) DO NOTHING;
