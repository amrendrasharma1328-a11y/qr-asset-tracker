DROP TABLE IF EXISTS activity_log, asset_transfers, asset_allotments, assets, users, departments CASCADE;
DROP TYPE IF EXISTS user_role, asset_status CASCADE;

CREATE TYPE user_role AS ENUM ('admin', 'department_head', 'staff');
CREATE TYPE asset_status AS ENUM ('in_use', 'in_store', 'under_repair', 'disposed');

CREATE TABLE departments (
  id SERIAL PRIMARY KEY,
  code VARCHAR(10) UNIQUE NOT NULL,
  name VARCHAR(120) UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role user_role NOT NULL,
  department_id INT REFERENCES departments(id),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (role = 'admin' OR department_id IS NOT NULL)
);

CREATE TABLE assets (
  id SERIAL PRIMARY KEY,
  asset_code VARCHAR(30) UNIQUE NOT NULL,
  name VARCHAR(160) NOT NULL,
  category VARCHAR(60) NOT NULL,
  purchase_date DATE NOT NULL,
  cost NUMERIC(12,2) NOT NULL CHECK (cost >= 0),
  department_id INT NOT NULL REFERENCES departments(id),
  room VARCHAR(40) NOT NULL,
  status asset_status NOT NULL DEFAULT 'in_store',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_assets_dept ON assets(department_id);
CREATE INDEX idx_assets_status ON assets(status);

CREATE TABLE asset_allotments (
  id SERIAL PRIMARY KEY,
  asset_id INT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id),
  allotted_by INT REFERENCES users(id),
  allotted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  returned_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_active_allotment ON asset_allotments(asset_id) WHERE returned_at IS NULL;
CREATE INDEX idx_allot_user ON asset_allotments(user_id) WHERE returned_at IS NULL;

CREATE TABLE asset_transfers (
  id SERIAL PRIMARY KEY,
  asset_id INT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  from_department_id INT REFERENCES departments(id),
  to_department_id INT REFERENCES departments(id),
  from_room VARCHAR(40),
  to_room VARCHAR(40),
  transferred_by INT REFERENCES users(id),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE activity_log (
  id SERIAL PRIMARY KEY,
  asset_id INT REFERENCES assets(id) ON DELETE SET NULL,
  user_id INT REFERENCES users(id),
  department_id INT REFERENCES departments(id),
  action VARCHAR(40) NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_activity_created ON activity_log(created_at DESC);
