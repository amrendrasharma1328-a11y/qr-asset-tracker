DROP TABLE IF EXISTS signup_requests, activity_log, asset_transfers, asset_allotments, assets, users, departments CASCADE;
DROP TYPE IF EXISTS user_role, asset_status CASCADE;
DROP SEQUENCE IF EXISTS asset_code_seq;

CREATE TYPE user_role AS ENUM ('admin', 'department_head', 'staff');
CREATE TYPE asset_status AS ENUM ('in_use', 'in_store', 'under_repair', 'disposed');
-- this is above user_role and asset_status type creation, which is used in users and assets table respectively

CREATE TABLE departments (
  id SERIAL PRIMARY KEY,
  -- serial is used to auto increment the id for each department
  code VARCHAR(10) UNIQUE NOT NULL,
  name VARCHAR(120) UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- above is department table creation, which is used in users and assets table as foreign key

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role user_role NOT NULL,
  department_id INT REFERENCES departments(id),
  -- department_id is a foreign key referencing the departments table, which means that each user belongs to a department
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (role = 'admin' OR department_id IS NOT NULL)
);

CREATE TABLE signup_requests (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  department_id INT NOT NULL REFERENCES departments(id),
  password_hash TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  user_id INT REFERENCES users(id),
  decided_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_pending_signup_request
  ON signup_requests(department_id, lower(name))
  WHERE status='pending';

CREATE TABLE assets (
  id SERIAL PRIMARY KEY,
  asset_code VARCHAR(30) UNIQUE NOT NULL,
  qr_identifier VARCHAR(64) UNIQUE NOT NULL,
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
CREATE INDEX idx_assets_search ON assets USING gin (to_tsvector('simple', asset_code || ' ' || name || ' ' || category || ' ' || room));
CREATE SEQUENCE asset_code_seq START 1;

CREATE TABLE asset_allotments (
  id SERIAL PRIMARY KEY,
  asset_id INT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  -- asset_id is a foreign key referencing the assets table, which means that each allotment is associated with an asset also here ON DELETE CASCADE is used to delete the allotment if the asset is deleted this is beacuse due to referencial integrity we cannot delete the asset if it is allotted to a user
  user_id INT NOT NULL REFERENCES users(id),
  allotted_by INT REFERENCES users(id),
  allotted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  returned_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_active_allotment ON asset_allotments(asset_id) WHERE returned_at IS NULL;
CREATE INDEX idx_allot_user ON asset_allotments(user_id) WHERE returned_at IS NULL;

CREATE TABLE asset_transfers (
  id SERIAL PRIMARY KEY,
  asset_id INT NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  from_department_id INT REFERENCES departments(id),
  to_department_id INT REFERENCES departments(id),
  from_user_id INT REFERENCES users(id),
  to_user_id INT REFERENCES users(id),
  from_room VARCHAR(40),
  to_room VARCHAR(40),
  transferred_by INT REFERENCES users(id),
  action VARCHAR(20) NOT NULL CHECK (action IN ('allotted', 'transferred', 'returned')),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_transfers_asset ON asset_transfers(asset_id, created_at DESC);

CREATE OR REPLACE FUNCTION prevent_transfer_history_changes()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Asset transfer history is immutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER asset_transfers_immutable
BEFORE UPDATE OR DELETE ON asset_transfers
FOR EACH ROW EXECUTE FUNCTION prevent_transfer_history_changes();

CREATE TABLE activity_log (
  id SERIAL PRIMARY KEY,
  asset_id INT REFERENCES assets(id) ON DELETE SET NULL,
  -- asset_id is a foreign key referencing the assets table, which means that each activity log entry is associated with an asset also here ON DELETE SET NULL is used to set the asset_id to null if the asset is deleted this is beacuse we want to keep the activity log even if the asset is deleted
  user_id INT REFERENCES users(id),
  -- user_id is a foreign key referencing the users table, which means that each activity log entry is associated with a user
  department_id INT REFERENCES departments(id),
  -- department_id is a foreign key referencing the departments table, which means that each activity log entry is associated with a department
  action VARCHAR(40) NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_activity_created ON activity_log(created_at DESC);
-- abobe index is created on activity_log table to improve the performance of queries that filter or sort by the created_at column
-- above is activity log table creation, which is used to log the activities performed by users on assets and departments
