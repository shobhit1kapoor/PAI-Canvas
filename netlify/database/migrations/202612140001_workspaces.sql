CREATE TABLE IF NOT EXISTS pai_guest_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 days'
);

CREATE TABLE IF NOT EXISTS pai_cloud_boards (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES pai_guest_sessions(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  envelope jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pai_cloud_boards_owner ON pai_cloud_boards(owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS pai_board_shares (
  token_hash text PRIMARY KEY,
  board_id uuid NOT NULL REFERENCES pai_cloud_boards(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES pai_guest_sessions(id) ON DELETE CASCADE,
  title text NOT NULL,
  envelope jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS pai_board_shares_board ON pai_board_shares(board_id);

CREATE TABLE IF NOT EXISTS pai_ai_usage (
  scope text NOT NULL,
  day date NOT NULL,
  calls integer NOT NULL CHECK (calls > 0),
  PRIMARY KEY (scope, day)
);
