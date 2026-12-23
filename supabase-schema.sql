-- نفّذ هذا الملف في Supabase > SQL Editor
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  account_type text not null default 'student' check (account_type in ('student','teacher','admin')),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile" on public.profiles
for select to authenticated using (auth.uid() = id or exists (
  select 1 from public.profiles me where me.id = auth.uid() and me.account_type = 'admin' and me.status = 'approved'
));

drop policy if exists "Users can update own basic profile" on public.profiles;
create policy "Users can update own basic profile" on public.profiles
for update to authenticated using (auth.uid() = id)
with check (auth.uid() = id and account_type in ('student','teacher') and status = 'pending');

-- إنشاء ملف تلقائياً لكل مستخدم جديد. لا يمكن للمستخدم إنشاء حساب مدير بنفسه.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, account_type, status)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name',''),
    case when new.raw_user_meta_data->>'account_type' = 'teacher' then 'teacher' else 'student' end,
    'pending'
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- بعد إنشاء حسابك الأول، اجعله مديراً من SQL Editor باستبدال البريد:
-- update public.profiles p set account_type='admin', status='approved'
-- from auth.users u where p.id=u.id and u.email='YOUR-EMAIL@example.com';
