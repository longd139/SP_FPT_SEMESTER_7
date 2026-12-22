-- Keep PostgREST relationship/constraint names and the original DELETE behavior.
-- PostgreSQL 15+ supports SET NULL (column), preserving the NOT NULL user_id.
set local lock_timeout = '5s';

do $migration$
declare
  fk record;
  unique_name text;
  delete_action text;
begin
  for fk in
    select c.conrelid, c.confrelid, c.conname, c.confdeltype,
           child.relname as child_table, parent.relname as parent_table,
           col.attname as child_column
    from pg_constraint c
    join pg_class child on child.oid = c.conrelid
    join pg_class parent on parent.oid = c.confrelid
    join pg_attribute col on col.attrelid = c.conrelid and col.attnum = c.conkey[1]
    join pg_attribute ref on ref.attrelid = c.confrelid and ref.attnum = c.confkey[1]
    where c.contype = 'f' and cardinality(c.conkey) = 1
      and c.connamespace = 'public'::regnamespace
      and parent.relnamespace = 'public'::regnamespace and ref.attname = 'id'
      and exists (select 1 from pg_attribute a where a.attrelid = c.conrelid and a.attname = 'user_id' and not a.attisdropped)
      and exists (select 1 from pg_attribute a where a.attrelid = c.confrelid and a.attname = 'user_id' and not a.attisdropped)
    order by child.relname, c.conname
  loop
    unique_name := fk.parent_table || '_owner_id_key';
    if not exists (select 1 from pg_constraint where conrelid = fk.confrelid and conname = unique_name) then
      execute format('alter table public.%I add constraint %I unique (user_id, id)', fk.parent_table, unique_name);
    end if;
    delete_action := case fk.confdeltype
      when 'c' then 'CASCADE'
      when 'n' then format('SET NULL (%I)', fk.child_column)
      when 'r' then 'RESTRICT'
      when 'a' then 'NO ACTION'
      else null end;
    if delete_action is null then raise exception 'Unsupported FK delete action: %', fk.conname; end if;
    execute format('alter table public.%I drop constraint %I', fk.child_table, fk.conname);
    execute format(
      'alter table public.%I add constraint %I foreign key (user_id, %I) references public.%I (user_id, id) on delete %s',
      fk.child_table, fk.conname, fk.child_column, fk.parent_table, delete_action
    );
  end loop;
end
$migration$;

-- These rows contain server provenance and workflow state. Users retain only
-- SELECT under existing owner RLS; all writes go through authenticated backend.
drop policy if exists mcp_audit_logs_insert_own on public.mcp_audit_logs;
drop policy if exists mcp_proposals_insert_own on public.mcp_proposals;
drop policy if exists mcp_proposals_update_own on public.mcp_proposals;
drop policy if exists mcp_proposals_delete_own on public.mcp_proposals;
drop policy if exists deadline_plan_drafts_all_own on public.deadline_plan_drafts;
create policy deadline_plan_drafts_select_own on public.deadline_plan_drafts
  for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.mcp_audit_logs, public.mcp_proposals, public.deadline_plan_drafts from public, anon, authenticated;
grant select on public.mcp_audit_logs, public.mcp_proposals, public.deadline_plan_drafts to authenticated;
grant select, insert, update, delete on public.mcp_proposals, public.deadline_plan_drafts to service_role;
grant select, insert on public.mcp_audit_logs to service_role;

notify pgrst, 'reload schema';
