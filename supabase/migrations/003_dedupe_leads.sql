-- ============================================================
-- リード重複統合スクリプト
-- 条件: 電話番号が同じもの（会社名は対象外）
-- 方針: customer_no が最小（最古）のレコードを残す
--       通話履歴は残すレコードへ移動してから削除
-- 再実行しても安全（重複がなければ何もしない）
-- ============================================================

DO $$
DECLARE
  dup RECORD;
  moved_count INTEGER;
  deleted_count INTEGER;
  total_moved INTEGER := 0;
  total_deleted INTEGER := 0;
BEGIN

  FOR dup IN
    SELECT
      (ARRAY_AGG(id ORDER BY COALESCE(customer_no, 999999999) ASC))[1] AS keep_id,
       ARRAY_AGG(id)                                                     AS group_ids
    FROM public.leads
    WHERE phone IS NOT NULL
      AND trim(phone) != ''
    GROUP BY regexp_replace(trim(phone), '[\s\-ー－]', '', 'g')
    HAVING COUNT(*) > 1
  LOOP
    -- 通話履歴を残すレコードへ移す
    UPDATE public.call_logs
    SET lead_id = dup.keep_id
    WHERE lead_id = ANY(dup.group_ids)
      AND lead_id != dup.keep_id;
    GET DIAGNOSTICS moved_count = ROW_COUNT;
    total_moved := total_moved + moved_count;

    -- 重複レコードを削除
    DELETE FROM public.leads
    WHERE id = ANY(dup.group_ids)
      AND id != dup.keep_id;
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    total_deleted := total_deleted + deleted_count;
  END LOOP;

  RAISE NOTICE '統合完了: 通話履歴移動 % 件 / 重複リード削除 % 件',
    total_moved, total_deleted;

END;
$$;
