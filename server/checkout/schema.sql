CREATE TABLE IF NOT EXISTS acc_checkout_orders (
  reference text PRIMARY KEY,
  token_hash text NOT NULL,
  idempotency_key text UNIQUE NOT NULL,
  request_hash text NOT NULL,
  product_code text NOT NULL CHECK (product_code = 'ACC-E1'),
  buyer_name text NOT NULL,
  buyer_email text NOT NULL,
  amount integer NOT NULL CHECK (amount = 750000),
  currency text NOT NULL CHECK (currency = 'NGN'),
  mode text NOT NULL CHECK (mode = 'test'),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','CHECKOUT_READY','VERIFIED','FAILED','REJECTED')),
  authorization_url text,
  transaction_id text UNIQUE,
  gateway_status text,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz
);

CREATE TABLE IF NOT EXISTS acc_checkout_audit (
  id bigserial PRIMARY KEY,
  reference text NOT NULL REFERENCES acc_checkout_orders(reference),
  action text NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS acc_checkout_jobs (
  reference text PRIMARY KEY REFERENCES acc_checkout_orders(reference),
  attempts integer NOT NULL DEFAULT 0,
  state text NOT NULL DEFAULT 'QUEUED' CHECK (state IN ('QUEUED','PROCESSING','COMPLETE','FAILED')),
  due_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  reason text
);
