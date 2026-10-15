begin;

create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  display_order integer not null unique check (display_order > 0),
  joined_on date not null default (timezone('Asia/Seoul', now()))::date,
  is_active boolean not null default true
);

create table public.wake_deadline_history (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete restrict,
  deadline_time time not null,
  effective_from date not null,
  changed_at timestamptz not null default clock_timestamp(),
  quota_month date,
  unique (member_id, effective_from),
  check (extract(second from deadline_time) = 0),
  check (quota_month is null or extract(day from quota_month) = 1)
);

create unique index wake_deadline_history_member_quota_month_key
  on public.wake_deadline_history(member_id, quota_month)
  where quota_month is not null;

create index wake_deadline_history_member_effective_idx
  on public.wake_deadline_history(member_id, effective_from desc);

create or replace function public.is_wake_checkin_late(
  p_recorded_at timestamptz,
  p_date date,
  p_deadline time
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_recorded_at > ((p_date + p_deadline) at time zone 'Asia/Seoul') + interval '5 minutes';
$$;

create table public.wake_checkins (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete restrict,
  date date not null,
  recorded_at timestamptz not null,
  deadline_time time not null,
  is_late boolean not null,
  unique (member_id, date),
  check (is_late = public.is_wake_checkin_late(recorded_at, date, deadline_time))
);

create table public.study_checkins (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete restrict,
  date date not null,
  image_path text not null check (length(image_path) > 0),
  submitted_at timestamptz not null,
  updated_at timestamptz not null,
  request_id uuid not null unique,
  version integer not null default 1 check (version > 0),
  unique (member_id, date)
);

insert into public.members (name, display_order)
values
  ('윤서', 1),
  ('승원', 2),
  ('정연', 3),
  ('도훈', 4),
  ('형미', 5),
  ('정훈', 6),
  ('훈진', 7),
  ('하은', 8),
  ('윤지', 9),
  ('다현', 10);

insert into public.wake_deadline_history (member_id, deadline_time, effective_from)
select m.id, deadlines.deadline_time::time, m.joined_on
from public.members as m
join (
  values
    ('윤서', '07:30'),
    ('승원', '08:00'),
    ('정연', '10:30'),
    ('도훈', '06:30'),
    ('형미', '08:00'),
    ('정훈', '11:00'),
    ('훈진', '06:30'),
    ('하은', '11:00'),
    ('윤지', '08:00'),
    ('다현', '13:00')
) as deadlines(name, deadline_time) using (name);

alter table public.members enable row level security;
alter table public.wake_deadline_history enable row level security;
alter table public.wake_checkins enable row level security;
alter table public.study_checkins enable row level security;

grant usage on schema public to anon, authenticated, service_role;

revoke all on table public.members, public.wake_deadline_history, public.wake_checkins, public.study_checkins
  from public, anon, authenticated, service_role;

grant select (id, name, display_order, joined_on, is_active)
  on public.members to anon, authenticated;
grant select (id, member_id, deadline_time, effective_from, changed_at)
  on public.wake_deadline_history to anon, authenticated;
grant select (id, member_id, date, recorded_at, deadline_time, is_late)
  on public.wake_checkins to anon, authenticated;
grant select (id, member_id, date, image_path, submitted_at, updated_at, version)
  on public.study_checkins to anon, authenticated;

drop policy if exists members_public_read on public.members;
create policy members_public_read on public.members
  for select to anon, authenticated using (true);

drop policy if exists wake_deadline_history_public_read on public.wake_deadline_history;
create policy wake_deadline_history_public_read on public.wake_deadline_history
  for select to anon, authenticated using (true);

drop policy if exists wake_checkins_public_read on public.wake_checkins;
create policy wake_checkins_public_read on public.wake_checkins
  for select to anon, authenticated using (true);

drop policy if exists study_checkins_public_read on public.study_checkins;
create policy study_checkins_public_read on public.study_checkins
  for select to anon, authenticated using (true);

create or replace function public.get_server_clock()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  return jsonb_build_object(
    'serverNow', v_now,
    'date', (v_now at time zone 'Asia/Seoul')::date
  );
end;
$$;

create or replace function public.get_member_deadline_status(p_member_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.members%rowtype;
  v_now timestamptz := clock_timestamp();
  v_today date := (v_now at time zone 'Asia/Seoul')::date;
  v_month date := date_trunc('month', v_today)::date;
  v_current_time time;
  v_next_time time;
  v_next_effective_from date;
  v_changed_this_month boolean;
begin
  if p_member_id is null then
    raise exception using errcode = '22023', message = 'INVALID_INPUT';
  end if;

  select * into v_member
  from public.members
  where id = p_member_id and is_active;

  if not found or v_today < v_member.joined_on then
    raise exception using errcode = 'P0001', message = 'MEMBER_NOT_ACTIVE';
  end if;

  select deadline_time into v_current_time
  from public.wake_deadline_history
  where member_id = p_member_id and effective_from <= v_today
  order by effective_from desc
  limit 1;

  select deadline_time, effective_from into v_next_time, v_next_effective_from
  from public.wake_deadline_history
  where member_id = p_member_id and effective_from = v_today + 1
  limit 1;

  select exists (
    select 1 from public.wake_deadline_history
    where member_id = p_member_id and quota_month = v_month
  ) into v_changed_this_month;

  if v_current_time is null then
    raise exception using errcode = 'P0001', message = 'SAVE_FAILED';
  end if;

  return jsonb_build_object(
    'currentTime', to_char(v_current_time, 'HH24:MI'),
    'nextTime', case when v_next_effective_from is not null then to_char(v_next_time, 'HH24:MI') else null end,
    'effectiveFrom', v_next_effective_from,
    'canChange', not v_changed_this_month,
    'changedThisMonth', v_changed_this_month,
    'date', v_today,
    'serverNow', v_now
  );
end;
$$;

create or replace function public.record_wake_checkin(p_member_id uuid)
returns public.wake_checkins
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.members%rowtype;
  v_now timestamptz;
  v_date date;
  v_deadline time;
  v_checkin public.wake_checkins%rowtype;
begin
  if p_member_id is null then
    raise exception using errcode = '22023', message = 'INVALID_INPUT';
  end if;

  select * into v_member
  from public.members
  where id = p_member_id and is_active
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'MEMBER_NOT_ACTIVE';
  end if;

  v_now := clock_timestamp();
  v_date := (v_now at time zone 'Asia/Seoul')::date;

  if v_date < v_member.joined_on then
    raise exception using errcode = 'P0001', message = 'MEMBER_NOT_ACTIVE';
  end if;

  select deadline_time into v_deadline
  from public.wake_deadline_history
  where member_id = p_member_id and effective_from <= v_date
  order by effective_from desc
  limit 1;

  if v_deadline is null then
    raise exception using errcode = 'P0001', message = 'SAVE_FAILED';
  end if;

  insert into public.wake_checkins (member_id, date, recorded_at, deadline_time, is_late)
  values (
    p_member_id,
    v_date,
    v_now,
    v_deadline,
    public.is_wake_checkin_late(v_now, v_date, v_deadline)
  )
  on conflict (member_id, date) do nothing;

  select * into v_checkin
  from public.wake_checkins
  where member_id = p_member_id and date = v_date;

  return v_checkin;
end;
$$;

create or replace function public.change_wake_deadline(
  p_member_id uuid,
  p_deadline_time time
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.members%rowtype;
  v_now timestamptz;
  v_today date;
  v_month date;
  v_current_time time;
  v_next_time time;
  v_next_effective_from date;
  v_changed_this_month boolean;
begin
  if p_member_id is null or p_deadline_time is null or extract(second from p_deadline_time) <> 0 then
    raise exception using errcode = '22023', message = 'INVALID_INPUT';
  end if;

  select * into v_member
  from public.members
  where id = p_member_id and is_active
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'MEMBER_NOT_ACTIVE';
  end if;

  v_now := clock_timestamp();
  v_today := (v_now at time zone 'Asia/Seoul')::date;
  v_month := date_trunc('month', v_today)::date;

  if v_today < v_member.joined_on then
    raise exception using errcode = 'P0001', message = 'MEMBER_NOT_ACTIVE';
  end if;

  select deadline_time into v_current_time
  from public.wake_deadline_history
  where member_id = p_member_id and effective_from <= v_today
  order by effective_from desc
  limit 1;

  select deadline_time, effective_from into v_next_time, v_next_effective_from
  from public.wake_deadline_history
  where member_id = p_member_id and effective_from <= v_today + 1
  order by effective_from desc
  limit 1;

  if v_current_time is null or v_next_time is null then
    raise exception using errcode = 'P0001', message = 'SAVE_FAILED';
  end if;

  select exists (
    select 1 from public.wake_deadline_history
    where member_id = p_member_id and quota_month = v_month
  ) into v_changed_this_month;

  if p_deadline_time = v_current_time or p_deadline_time = v_next_time then
    return jsonb_build_object(
      'currentTime', to_char(v_current_time, 'HH24:MI'),
      'nextTime', case when v_next_effective_from > v_today then to_char(v_next_time, 'HH24:MI') else null end,
      'effectiveFrom', case when v_next_effective_from > v_today then v_next_effective_from::text else null end,
      'canChange', not v_changed_this_month,
      'changedThisMonth', v_changed_this_month,
      'date', v_today,
      'serverNow', v_now
    );
  end if;

  if v_changed_this_month then
    raise exception using errcode = 'P0001', message = 'MONTHLY_CHANGE_LIMIT';
  end if;

  insert into public.wake_deadline_history (
    member_id, deadline_time, effective_from, changed_at, quota_month
  ) values (
    p_member_id, p_deadline_time, v_today + 1, v_now, v_month
  );

  return jsonb_build_object(
    'currentTime', to_char(v_current_time, 'HH24:MI'),
    'nextTime', to_char(p_deadline_time, 'HH24:MI'),
    'effectiveFrom', (v_today + 1)::text,
    'canChange', false,
    'changedThisMonth', true,
    'date', v_today,
    'serverNow', v_now
  );
end;
$$;

create or replace function public.save_study_checkin(
  p_member_id uuid,
  p_upload_date date,
  p_image_path text,
  p_request_id uuid,
  p_expected_version integer default null
)
returns public.study_checkins
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.members%rowtype;
  v_existing public.study_checkins%rowtype;
  v_saved public.study_checkins%rowtype;
  v_now timestamptz;
  v_today date;
begin
  if p_member_id is null or p_upload_date is null or p_image_path is null or p_request_id is null then
    raise exception using errcode = '22023', message = 'INVALID_INPUT';
  end if;

  if p_image_path !~ (
    '^' || p_member_id::text || '/' || p_upload_date::text ||
    '/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$'
  ) then
    raise exception using errcode = '22023', message = 'INVALID_INPUT';
  end if;

  select * into v_member
  from public.members
  where id = p_member_id and is_active
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'MEMBER_NOT_ACTIVE';
  end if;

  select * into v_existing
  from public.study_checkins
  where request_id = p_request_id;

  if found then
    if v_existing.member_id <> p_member_id then
      raise exception using errcode = '22023', message = 'INVALID_INPUT';
    end if;
    return v_existing;
  end if;

  v_now := clock_timestamp();
  v_today := (v_now at time zone 'Asia/Seoul')::date;

  if v_today < v_member.joined_on then
    raise exception using errcode = 'P0001', message = 'MEMBER_NOT_ACTIVE';
  end if;

  if p_upload_date <> v_today then
    raise exception using errcode = 'P0001', message = 'DATE_CHANGED';
  end if;

  select * into v_existing
  from public.study_checkins
  where member_id = p_member_id and date = v_today
  for update;

  if found then
    if p_expected_version is null or p_expected_version <> v_existing.version then
      raise exception using errcode = 'P0001', message = 'VERSION_CONFLICT';
    end if;

    update public.study_checkins
    set image_path = p_image_path,
        updated_at = v_now,
        request_id = p_request_id,
        version = v_existing.version + 1
    where id = v_existing.id
    returning * into v_saved;
  else
    if p_expected_version is not null then
      raise exception using errcode = 'P0001', message = 'VERSION_CONFLICT';
    end if;

    insert into public.study_checkins (
      member_id, date, image_path, submitted_at, updated_at, request_id, version
    ) values (
      p_member_id, v_today, p_image_path, v_now, v_now, p_request_id, 1
    ) returning * into v_saved;
  end if;

  return v_saved;
end;
$$;

revoke all on function public.get_server_clock() from public, anon, authenticated;
revoke all on function public.get_member_deadline_status(uuid) from public, anon, authenticated;
revoke all on function public.is_wake_checkin_late(timestamptz, date, time) from public, anon, authenticated, service_role;
revoke all on function public.record_wake_checkin(uuid) from public, anon, authenticated;
revoke all on function public.change_wake_deadline(uuid, time) from public, anon, authenticated;
revoke all on function public.save_study_checkin(uuid, date, text, uuid, integer) from public, anon, authenticated;

grant execute on function public.get_server_clock() to anon, authenticated, service_role;
grant execute on function public.get_member_deadline_status(uuid) to service_role;
grant execute on function public.record_wake_checkin(uuid) to service_role;
grant execute on function public.change_wake_deadline(uuid, time) to service_role;
grant execute on function public.save_study_checkin(uuid, date, text, uuid, integer) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'study-checkins',
  'study-checkins',
  true,
  3145728,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists study_checkins_public_read on storage.objects;
create policy study_checkins_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'study-checkins');

commit;
