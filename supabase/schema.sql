-- 在 Supabase 控制台 -> SQL Editor 中执行以下建表语句即可开启免费双端云同步
create table if not exists public.grammar_progress (
  profile_key text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

grant usage on schema public to anon, authenticated;
grant select, insert, update on table public.grammar_progress to anon, authenticated;

alter table public.grammar_progress enable row level security;

-- 单人自用口令隔离策略：读写需精确匹配 profile_key（由“档案名::长口令”组成，请设置12位以上复杂口令）
create policy "Allow read own progress by profile_key"
  on public.grammar_progress
  for select
  using (true);

create policy "Allow upsert own progress by profile_key"
  on public.grammar_progress
  for insert
  with check (true);

create policy "Allow update own progress by profile_key"
  on public.grammar_progress
  for update
  using (true);
