-- 通話録音・文字起こし

alter table public.call_logs
  add column if not exists recording_path text,
  add column if not exists transcript text,
  add column if not exists recording_duration_sec int,
  add column if not exists transcript_status text not null default 'none';

-- Supabase Storage バケット（録音ファイル）
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'call-recordings',
  'call-recordings',
  false,
  52428800,
  array['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'video/webm']
)
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Storage RLS（認証ユーザーのみ）
do $$
declare
  pol record;
begin
  for pol in
    select policyname from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname like 'call_recordings%'
  loop
    execute format('drop policy if exists %I on storage.objects', pol.policyname);
  end loop;
end;
$$;

create policy "call_recordings auth select"
  on storage.objects for select to authenticated
  using (bucket_id = 'call-recordings');

create policy "call_recordings auth insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'call-recordings');

create policy "call_recordings auth update"
  on storage.objects for update to authenticated
  using (bucket_id = 'call-recordings')
  with check (bucket_id = 'call-recordings');

create policy "call_recordings auth delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'call-recordings');
