-- =============================================================================
-- DB HYGIENE (Supabase advisors, 2026-12-22)
-- -----------------------------------------------------------------------------
-- 1. member_documents.uploaded_by is now read by the update policy
--    (20261222050002: a member edits only documents they uploaded) and is a
--    foreign key without an index → index it.
-- 2. Two plain SQL helpers had no fixed search_path (lint 0011). Pin it.
-- =============================================================================

CREATE INDEX IF NOT EXISTS member_documents_uploaded_by_idx ON public.member_documents (uploaded_by);

ALTER FUNCTION public.document_reminder_stage(integer) SET search_path = public;
ALTER FUNCTION public._demo_kind(text, text, date) SET search_path = public;
