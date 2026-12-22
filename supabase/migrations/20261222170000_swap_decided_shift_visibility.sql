-- =============================================================================
-- SHIFT SWAPS — both people keep seeing a decided swap
-- -----------------------------------------------------------------------------
-- Employees see only their own published shifts (scheduled_select); the extra
-- policy from 20261222030001 opens a colleague's shift behind a LIVE swap.
-- Once an admin decides, that stopped too soon:
--   • approved: the shift now belongs to the taker — the person who offered it
--     could no longer read it, so their "Approved" entry vanished from
--     Requests (the list drops swaps whose shift came back null);
--   • declined: the shift stays the offerer's — the taker lost their
--     "Declined" entry the same way.
-- Now a decided (approved / declined) swap also opens its shift to its two
-- people: the one who offered it and the one who took it. Live swaps keep the
-- rules of 20261222030001; drafts, withdrawn swaps and everyone else stay out.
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
        AND (
          (w.status = 'open' AND w.from_user <> (SELECT auth.uid())
             AND (w.to_user IS NULL OR w.to_user = (SELECT auth.uid())))
          OR (w.status = 'taken' AND w.from_user <> (SELECT auth.uid()) AND w.taker_id = (SELECT auth.uid()))
          OR (w.status IN ('approved', 'declined')
             AND (w.from_user = (SELECT auth.uid()) OR w.taker_id = (SELECT auth.uid())))
        )
    )
  );

NOTIFY pgrst, 'reload schema';
