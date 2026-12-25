-- Optional Supabase Relational Guardrails for School+ Fee Automation
-- 1. Enforce UNIQUE UTR / Transaction ID on UPI Payment Proofs so duplicate screenshots cannot be re-submitted
-- 2. Track Fee Discount Audit flags (discount_type: sibling_5th | early_10th | grace_approved | none)
-- 3. Track Promise Dates & Morning Auto-Reminders for Tagada Caller sync

CREATE TABLE IF NOT EXISTS public.upi_payment_proofs (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  class_id TEXT,
  class_name TEXT,
  month TEXT NOT NULL,
  amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  confirmed_amount NUMERIC(10, 2),
  utr TEXT,
  screenshot_hash TEXT,
  screenshot_url TEXT,
  payment_app TEXT,
  source TEXT NOT NULL DEFAULT 'student_portal', -- 'student_portal' | 'whatsapp_bot_ai'
  status TEXT NOT NULL DEFAULT 'PENDING',        -- 'PENDING' | 'APPROVED' | 'REJECTED'
  receipt_no TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);

-- Strict Case-Insensitive UNIQUE constraint on non-empty UTR per school
CREATE UNIQUE INDEX IF NOT EXISTS idx_upi_payment_proofs_school_utr_unique
  ON public.upi_payment_proofs (school_id, UPPER(TRIM(utr)))
  WHERE utr IS NOT NULL AND LENGTH(TRIM(utr)) >= 6 AND status IN ('PENDING', 'APPROVED');

-- Also add discount_type, discount_tag & promise_date indexes if using kv_documents JSONB
CREATE INDEX IF NOT EXISTS idx_kv_documents_upi_utr
  ON public.kv_documents ((UPPER(TRIM(data->>'utrNumber'))))
  WHERE collection_path LIKE 'schools/%/upi_proofs';

CREATE INDEX IF NOT EXISTS idx_kv_documents_promise_date
  ON public.kv_documents ((data->>'promiseDate'))
  WHERE collection_path LIKE 'schools/%/fee_call_followups';
