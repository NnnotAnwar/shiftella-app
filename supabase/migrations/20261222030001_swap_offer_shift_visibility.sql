-- =============================================================================
-- SHIFT SWAPS — let members see the shift behind an offer they may take.
-- -----------------------------------------------------------------------------
-- scheduled_select (20261107100100_custom_roles_rls.sql) only shows a member
-- their OWN published shifts; rota readers see the whole organization. The swap
-- list embeds the offered shift (shift:scheduled_shifts(...)), so for an
-- employee every colleague's offer came back with shift = null and the
-- "Swap offers" card filtered them all out.
--
-- This extra SELECT policy (OR-ed with scheduled_select) opens exactly the rows
-- an employee needs, and nothing else:
--   • a published shift in my organization,
--   • offered by someone else through a LIVE swap, that is
--       - open, to anyone or to me, or
--       - taken by me (waiting for an admin).
-- Decided / withdrawn swaps, drafts, other organizations and offers aimed at
-- someone else stay hidden. Writes are unchanged (rota 'write' only).
-- The subquery reads shift_swaps under its own RLS (shift_swaps_select allows
-- every row it matches) and can use the shift_swaps_one_active partial index.
-- =============================================================================

DROP POLICY IF EXISTS "scheduled_select_swap_offer" ON public.scheduled_shifts;
CREATE POLICY "scheduled_select_swap_offer" ON public.scheduled_shifts FOR SELECT TO authenticated
  USING (
    published
    AND organization_id = (SELECT public.get_my_org_id())
    AND EXISTS (
      SELECT 1 FROM public.shift_swaps w
      WHERE w.shift_id = scheduled_shifts.id
        AND w.organization_id = scheduled_shifts.organization_id
        AND w.status IN ('open', 'taken')
        AND w.from_user <> (SELECT auth.uid())
        AND (
          (w.status = 'open' AND (w.to_user IS NULL OR w.to_user = (SELECT auth.uid())))
          OR (w.status = 'taken' AND w.taker_id = (SELECT auth.uid()))
        )
    )
  );

NOTIFY pgrst, 'reload schema';
