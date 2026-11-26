CREATE TABLE IF NOT EXISTS testimonials (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  role VARCHAR(120) NOT NULL DEFAULT '',
  organization VARCHAR(160) NOT NULL DEFAULT '',
  quote VARCHAR(2000) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS testimonials_public_order
  ON testimonials (approved_at DESC)
  WHERE status = 'approved';

CREATE INDEX IF NOT EXISTS testimonials_admin_order
  ON testimonials (created_at DESC);
