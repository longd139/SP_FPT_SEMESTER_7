-- Cố định search_path cho trigger function để xử lý cảnh báo function_search_path_mutable
-- Thân hàm chỉ tham chiếu pg_catalog (pg_advisory_xact_lock, hashtextextended) và public.schedule_events (đã schema-qualified)
alter function public.enforce_single_in_progress_schedule_event()
  set search_path = '';
