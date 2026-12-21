-- 金杏福外送茶 — Supabase / Postgres schema（原型）
-- 在 Supabase SQL Editor 整段執行即可。

-- ---------------------------------------------------------------------------
-- members：對應 js 會員物件（active / heat / views / photos 等）
-- ---------------------------------------------------------------------------
create table if not exists public.members (
  id text primary key,
  name text not null,
  age integer not null default 22 check (age >= 22),
  city text not null default '',
  gender text not null default '女',
  bio text not null default '',
  interests jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  avatar_hue integer not null default 210,
  created_days_ago integer not null default 0,
  heat integer not null default 50,
  views integer not null default 0,
  photos jsonb not null default '[]'::jsonb,
  photo text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists members_active_idx on public.members (active);
create index if not exists members_city_idx on public.members (city);
create index if not exists members_heat_idx on public.members (heat desc);
create index if not exists members_views_idx on public.members (views desc);
create index if not exists members_created_days_ago_idx on public.members (created_days_ago);

comment on table public.members is '金杏福外送茶會員；active=啟用；photos 可為 data URL 或 Storage 公開 URL';
comment on column public.members.active is '對應前台 active；未啟用者前台不顯示';
comment on column public.members.photos is '最多 6 張；jsonb 字串陣列';
comment on column public.members.heat is '熱門分數';
comment on column public.members.views is '瀏覽次數';
comment on column public.members.created_days_ago is '相對「幾天前建立」排序用（與既有 demo 相容）';

-- ---------------------------------------------------------------------------
-- reviews：評價獨立表（對應 member.reviews[]）
-- body ↔ text；images ↔ photos；at 為顯示用時間字串
-- ---------------------------------------------------------------------------
create table if not exists public.reviews (
  id text primary key,
  member_id text not null references public.members (id) on delete cascade,
  body text not null default '',
  images jsonb not null default '[]'::jsonb,
  at text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists reviews_member_id_idx on public.reviews (member_id);
create index if not exists reviews_created_at_idx on public.reviews (created_at desc);

comment on table public.reviews is '會員評價；images 最多 4 張';
comment on column public.reviews.body is '評價文字（前端欄位名 text）';
comment on column public.reviews.images is '評價圖片（前端欄位名 photos）';
comment on column public.reviews.at is '顯示用時間，例如 2026/09/22 17:04';

-- ---------------------------------------------------------------------------
-- 只供新專案初始化。現有部署不可重跑。請先換成專用連結中 43 字元金鑰的 SHA-256 十六進位摘要，切勿提交金鑰。
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('photos','photos',true,5242880,array['image/jpeg','image/png','image/webp','image/gif']) on conflict do nothing;
create schema if not exists jj_private;
revoke all on schema jj_private from public,anon,authenticated;
create table jj_private.editor (digest text primary key);
insert into jj_private.editor values ('REPLACE_WITH_PRIVATE_SHA256');
create function public.jj_can_edit() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from jj_private.editor where digest=encode(sha256(convert_to(current_setting('request.headers',true)::json->>'x-jj-edit','UTF8')),'hex'))
$$;
revoke all on function public.jj_can_edit() from public;
grant execute on function public.jj_can_edit() to anon,authenticated;
alter table public.members enable row level security;
revoke all on public.members from public,anon,authenticated;
grant select,insert,update,delete on public.members to anon,authenticated;
drop policy if exists "members_select_all_anon" on public.members;
drop policy if exists "members_insert_anon" on public.members;
drop policy if exists "members_update_anon" on public.members;
drop policy if exists "members_delete_anon" on public.members;
create policy jj_editor on public.members for all to anon,authenticated using ((select public.jj_can_edit())) with check ((select public.jj_can_edit()));
alter table public.reviews enable row level security;
revoke all on public.reviews from public,anon,authenticated;
grant select,insert,update,delete on public.reviews to anon,authenticated;
drop policy if exists "reviews_select_all_anon" on public.reviews;
drop policy if exists "reviews_insert_anon" on public.reviews;
drop policy if exists "reviews_update_anon" on public.reviews;
drop policy if exists "reviews_delete_anon" on public.reviews;
create policy jj_editor on public.reviews for all to anon,authenticated using ((select public.jj_can_edit())) with check ((select public.jj_can_edit()));
create policy jj_visible on public.members for select to anon,authenticated using(active);
create policy jj_visible on public.reviews for select to anon,authenticated using(exists(select 1 from public.members m where m.id=member_id and m.active));
create function public.jj_view(mid text) returns integer language sql security definer set search_path='' as $$
update public.members set views=views+1 where id=mid and active and views<2147483647 returning views
$$;
create table jj_private.uploads(path text primary key, expires timestamptz not null);
create function public.jj_photo_path(ext text) returns text language plpgsql security definer set search_path='' as $$
declare p text;
begin
 if not public.jj_can_edit() or ext is null or ext not in ('jpg','png','webp','gif') then raise exception 'Unauthorized'; end if;
 delete from jj_private.uploads where expires < now();
 p:='images/'||gen_random_uuid()::text||'.'||ext;
 insert into jj_private.uploads values(p,now()+interval '5 minutes');
 return p;
end $$;
create function jj_private.upload_allowed(p text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from jj_private.uploads where path=p and expires>now())
$$;
revoke all on function public.jj_photo_path(text),public.jj_view(text) from public;
grant execute on function public.jj_photo_path(text),public.jj_view(text) to anon,authenticated;
drop policy if exists photos_public_read on storage.objects;
drop policy if exists photos_anon_upload on storage.objects;
drop policy if exists photos_anon_update on storage.objects;
drop policy if exists photos_anon_delete on storage.objects;
create policy jj_issue_upload on storage.objects for insert to anon,authenticated with check(bucket_id='photos' and jj_private.upload_allowed(name));
notify pgrst, 'reload schema';
