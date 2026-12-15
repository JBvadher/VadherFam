-- Vadher Parivar Directory: core schema
-- Family data is NOT stored in this repository. It is loaded into the database
-- with scripts/import.ts from a private file (see README).

create extension if not exists pg_trgm;

-- Places used for the map and for "where do they stay"
create table public.places (
  id          text primary key,              -- slug, e.g. 'anand'
  name_gu     text not null,
  name_en     text not null,
  kind        text not null default 'village' check (kind in ('village','town','city','area','country')),
  district    text,
  state       text,
  country     text not null default 'India',
  lat         double precision,
  lng         double precision,
  approximate boolean not null default false -- true when the pin is only roughly placed
);

create table public.households (
  id                 text primary key,       -- e.g. 'BHU-01'
  source             text not null,          -- which list it came from
  source_page        int,
  printed_no         text,
  native_place_id    text references public.places(id),
  residence_place_id text references public.places(id),
  residence_text     text,
  inlaws_text        text,
  occupation_text    text,
  note               text,
  created_at         timestamptz not null default now()
);

create table public.people (
  id                text primary key,        -- e.g. 'BHU-01-02'
  household_id      text references public.households(id) on delete set null,
  member_no         int,
  full_name         text not null,           -- Gujarati, as printed
  full_name_en      text,                    -- transliterated for English search
  surname           text,
  first_name        text,
  father_or_husband text,
  relation_to_head  text,
  relation_en       text,
  gender            text check (gender in ('M','F')),
  birth_text        text,                    -- exactly as printed
  birth_date        date,
  birth_year        int,
  birth_kind        text,
  education         text,
  marital_status    text check (marital_status in ('married','unmarried')),
  is_deceased       boolean not null default false,
  status            text not null default 'stub' check (status in ('stub','claimed','verified','merged')),
  search_text       text,                    -- lower-case blob used by search
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index people_household_idx on public.people(household_id);
create index people_search_trgm on public.people using gin (search_text gin_trgm_ops);

create table public.contact_points (
  id           bigserial primary key,
  household_id text references public.households(id) on delete cascade,
  person_id    text references public.people(id) on delete cascade,
  kind         text not null default 'mobile' check (kind in ('mobile','whatsapp','email','landline')),
  value        text not null,                -- as displayed, e.g. '98xxx xxxxx'
  phone_digits text,                         -- country code + number, digits only, e.g. '9198xxxxxxxx'
  visibility   text not null default 'members' check (visibility in ('members','admins'))
);
create index contact_points_phone_idx on public.contact_points(phone_digits);

-- One row per login (auth user)
create table public.members (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  phone        text,
  role         text not null default 'pending' check (role in ('pending','member','admin','blocked')),
  household_id text references public.households(id),
  person_id    text references public.people(id),
  claimed_name text,                         -- what a new person says their name is
  join_note    text,                         -- "son of X, from village Y"
  approved_by  uuid references auth.users(id),
  approved_at  timestamptz,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz
);

create table public.audit_log (
  id      bigserial primary key,
  user_id uuid default auth.uid(),
  action  text not null,                     -- 'search', 'view_person', 'approve', ...
  target  text,
  detail  jsonb,
  at      timestamptz not null default now()
);
create index audit_log_at_idx on public.audit_log(at desc);

-- Profession words and their synonyms, so "CA" or "doctor" finds the right people
create table public.profession_terms (
  code     text primary key,
  label_en text not null,
  label_gu text not null,
  synonyms text[] not null default '{}'
);

-- ---------- helpers ----------
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.members where user_id = auth.uid()
$$;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('member','admin'), false)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'admin', false)
$$;

-- New login: create the member row. Numbers already printed in a family list
-- are approved automatically and linked to their household; others wait for an admin.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  hh text;
begin
  if new.phone is not null and new.phone <> '' then
    select household_id into hh from public.contact_points
     where phone_digits = regexp_replace(new.phone, '\D', '', 'g')
     limit 1;
  end if;
  insert into public.members (user_id, phone, role, household_id)
  values (new.id, new.phone, case when hh is null then 'pending' else 'member' end, hh)
  on conflict (user_id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- A pending person tells the admins who they are
create or replace function public.submit_join_request(p_name text, p_note text) returns void
language sql security definer set search_path = public as $$
  update public.members
     set claimed_name = left(p_name, 120), join_note = left(p_note, 500)
   where user_id = auth.uid() and role = 'pending'
$$;

-- Admin decisions are recorded in the audit log
create or replace function public.set_member_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if p_role not in ('pending','member','admin','blocked') then raise exception 'bad role'; end if;
  update public.members
     set role = p_role,
         approved_by = case when p_role in ('member','admin') then auth.uid() else approved_by end,
         approved_at = case when p_role in ('member','admin') then now() else approved_at end
   where user_id = p_user;
  insert into public.audit_log(action, target, detail) values ('set_role', p_user::text, jsonb_build_object('role', p_role));
end $$;

-- Bootstrap: run once in the SQL editor to make the first admin, e.g.
--   select public.make_admin_by_phone('919xxxxxxxxx');
create or replace function public.make_admin_by_phone(p_phone text) returns void
language sql security definer set search_path = public as $$
  update public.members set role = 'admin', approved_at = now()
   where regexp_replace(phone, '\D', '', 'g') = regexp_replace(p_phone, '\D', '', 'g')
$$;
revoke execute on function public.make_admin_by_phone(text) from public, anon, authenticated;

-- People per place, for the map
create or replace view public.place_counts with (security_invoker = true) as
select pl.id, pl.name_gu, pl.name_en, pl.kind, pl.district, pl.state, pl.country,
       pl.lat, pl.lng, pl.approximate,
       count(p.id)::int as people,
       count(distinct h.id)::int as households
  from public.places pl
  join public.households h on h.residence_place_id = pl.id
  join public.people p on p.household_id = h.id and not p.is_deceased
 group by pl.id;

-- ---------- row level security ----------
alter table public.places           enable row level security;
alter table public.households       enable row level security;
alter table public.people           enable row level security;
alter table public.contact_points   enable row level security;
alter table public.members          enable row level security;
alter table public.audit_log        enable row level security;
alter table public.profession_terms enable row level security;

create policy "members read places"      on public.places           for select using (public.is_member());
create policy "members read households"  on public.households       for select using (public.is_member());
create policy "members read people"      on public.people           for select using (public.is_member());
create policy "members read terms"       on public.profession_terms for select using (public.is_member());
create policy "members read contacts"    on public.contact_points   for select
  using (public.is_member() and (visibility = 'members' or public.is_admin()));

create policy "read own member row"      on public.members for select using (user_id = auth.uid() or public.is_admin());

create policy "write own audit rows"     on public.audit_log for insert with check (user_id = auth.uid());
create policy "admins read audit"        on public.audit_log for select using (public.is_admin());

-- Admins edit the directory
create policy "admins write places"      on public.places         for all using (public.is_admin()) with check (public.is_admin());
create policy "admins write households"  on public.households     for all using (public.is_admin()) with check (public.is_admin());
create policy "admins write people"      on public.people         for all using (public.is_admin()) with check (public.is_admin());
create policy "admins write contacts"    on public.contact_points for all using (public.is_admin()) with check (public.is_admin());
