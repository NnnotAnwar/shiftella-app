-- =============================================================================
-- EMPLOYEE DOCUMENTS: a member edits only the files they uploaded themselves
-- -----------------------------------------------------------------------------
-- member_documents_update (20261125160000_member_documents.sql) used the
-- 'write' rule, which lets the member write anything in their own folder — so
-- a member could relabel a contract or move the valid_until of a health
-- certificate an admin had uploaded for them. Same rule as deleting: on their
-- own documents a member changes only what they uploaded (uploaded_by is kept
-- on UPDATE by member_documents_before_write). Admins with Team CHANGE over the
-- member, and the Superadmin, are unchanged.
-- =============================================================================

DROP POLICY IF EXISTS member_documents_update ON public.member_documents;
CREATE POLICY member_documents_update ON public.member_documents FOR UPDATE TO authenticated
  USING (
    (SELECT public.can_access_member_documents(user_id, organization_id, 'write'))
    AND (user_id IS DISTINCT FROM (SELECT auth.uid())
         OR uploaded_by = (SELECT auth.uid())
         OR (SELECT public.is_superadmin()))
  )
  WITH CHECK ((SELECT public.can_access_member_documents(user_id, organization_id, 'write')));
