-- Historical verified orders remain payment-only evidence.
CREATE TABLE acc_checkout_test_entitlements (
  id uuid PRIMARY KEY,
  reference text NOT NULL UNIQUE REFERENCES acc_checkout_orders(reference),
  licence_class text NOT NULL DEFAULT 'L1-TEST' CHECK (licence_class = 'L1-TEST'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE acc_checkout_test_copies (
  copy_id text PRIMARY KEY CHECK (copy_id ~ '^TEST-ACC-C-[a-f0-9-]+$'),
  entitlement_id uuid NOT NULL UNIQUE REFERENCES acc_checkout_test_entitlements(id),
  protection_version text NOT NULL DEFAULT 'ACC-E1-PROT-v1.0' CHECK (protection_version = 'ACC-E1-PROT-v1.0'),
  fulfilment_status text NOT NULL DEFAULT 'GENERATED' CHECK (fulfilment_status = 'GENERATED'),
  regeneration_count integer NOT NULL DEFAULT 0 CHECK (regeneration_count = 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE acc_checkout_jobs ADD COLUMN lease_id uuid;
