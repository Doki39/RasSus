CREATE TABLE IF NOT EXISTS tickets (
  id SERIAL PRIMARY KEY,
  narudzba_id INTEGER NOT NULL UNIQUE,
  ime_stola TEXT NOT NULL,
  stavke JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'NOVO' CHECK (status IN ('NOVO', 'U_PRIPREMI', 'GOTOVO')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets (status);
CREATE INDEX IF NOT EXISTS idx_tickets_narudzba_id ON tickets (narudzba_id);