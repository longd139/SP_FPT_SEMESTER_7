-- Mở rộng bảng notes để hỗ trợ loại ghi chú 'free' (Tự do) và nội dung rich-text
alter table public.notes
  drop constraint if exists notes_note_type_check;

alter table public.notes
  add constraint notes_note_type_check
  check (note_type in ('session', 'discovery', 'free'));

alter table public.notes
  add column if not exists content jsonb;
