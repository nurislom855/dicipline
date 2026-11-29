create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'Foydalanuvchi' check (char_length(name) between 1 and 30),
  fan1 text not null default '1-fan' check (char_length(fan1) between 1 and 40),
  fan2 text not null default '2-fan' check (char_length(fan2) between 1 and 40),
  created_at timestamptz not null default now()
);

create table public.logs (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  day date not null,
  fan1_min int not null default 0 check (fan1_min between 0 and 1440),
  fan2_min int not null default 0 check (fan2_min between 0 and 1440),
  sport_min int not null default 0 check (sport_min between 0 and 1440),
  bedtime time,
  pages int not null default 0 check (pages between 0 and 2000),
  water int not null default 0 check (water between 0 and 40),
  points int generated always as (
      least(20, fan1_min / 30 * 10)
    + least(20, fan2_min / 30 * 10)
    + least(20, sport_min / 15 * 10)
    + case
        when bedtime is null then 0
        when bedtime >= time '18:00' and bedtime <= time '23:00' then 20
        when bedtime > time '23:00' or bedtime = time '00:00' then 15
        when bedtime <= time '01:00' then 5
        else 0
      end
    + least(10, pages / 10 * 5)
    + case when water >= 8 then 10 when water >= 4 then 5 else 0 end
  ) stored,
  primary key (user_id, day)
);
create index logs_day_idx on public.logs (day);

create table public.tasks (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index tasks_user_idx on public.tasks (user_id);

alter table public.profiles enable row level security;
alter table public.logs enable row level security;
alter table public.tasks enable row level security;

revoke all on public.profiles, public.logs, public.tasks from anon, authenticated;
grant select on public.profiles, public.logs to authenticated;
grant update (name, fan1, fan2) on public.profiles to authenticated;
grant insert (user_id, day, fan1_min, fan2_min, sport_min, bedtime, pages, water) on public.logs to authenticated;
grant update (user_id, day, fan1_min, fan2_min, sport_min, bedtime, pages, water) on public.logs to authenticated;
grant select, delete on public.tasks to authenticated;
grant insert (title) on public.tasks to authenticated;
grant update (done) on public.tasks to authenticated;

create policy "hamma profillarni ko'radi" on public.profiles for select to authenticated using (true);
create policy "o'z profilini o'zgartiradi" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "hamma yozuvlarni ko'radi" on public.logs for select to authenticated using (true);
create policy "o'z yozuvini qo'shadi" on public.logs for insert to authenticated
  with check ((select auth.uid()) = user_id
    and day between (now() at time zone 'Asia/Tashkent')::date - 6 and (now() at time zone 'Asia/Tashkent')::date);
create policy "o'z yozuvini tuzatadi" on public.logs for update to authenticated
  using ((select auth.uid()) = user_id
    and day between (now() at time zone 'Asia/Tashkent')::date - 6 and (now() at time zone 'Asia/Tashkent')::date)
  with check ((select auth.uid()) = user_id
    and day between (now() at time zone 'Asia/Tashkent')::date - 6 and (now() at time zone 'Asia/Tashkent')::date);

create policy "faqat o'z vazifalari" on public.tasks for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'name'), 30), ''), 'Foydalanuvchi'));
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.leaderboard(from_day date, to_day date)
returns table (user_id uuid, name text, points bigint, study_min bigint, sport_days bigint, pages bigint, avg_bed_min int)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.name,
    coalesce(sum(l.points), 0),
    coalesce(sum(l.fan1_min + l.fan2_min), 0),
    count(*) filter (where l.sport_min > 0),
    coalesce(sum(l.pages), 0),
    round(avg(
      case
        when l.bedtime >= time '18:00' then extract(hour from l.bedtime) * 60 + extract(minute from l.bedtime)
        when l.bedtime < time '12:00' then extract(hour from l.bedtime) * 60 + extract(minute from l.bedtime) + 1440
      end))::int
  from public.profiles p
  left join public.logs l on l.user_id = p.id and l.day between from_day and to_day
  group by p.id, p.name
  order by 3 desc, p.name
$$;
revoke execute on function public.leaderboard(date, date) from public, anon;
grant execute on function public.leaderboard(date, date) to authenticated;

-- Ibodat: faqat egasi ko'radi, ball va reytingga kirmaydi
create table public.worship (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  day date not null,
  bomdod boolean not null default false,
  peshin boolean not null default false,
  asr boolean not null default false,
  shom boolean not null default false,
  xufton boolean not null default false,
  salovat int not null default 0 check (salovat between 0 and 100000),
  istigfor int not null default 0 check (istigfor between 0 and 100000),
  primary key (user_id, day)
);
alter table public.worship enable row level security;
revoke all on public.worship from anon, authenticated;
grant select, insert, update on public.worship to authenticated;
create policy "faqat o'zi ko'radi" on public.worship for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "o'z ibodatini qo'shadi" on public.worship for insert to authenticated
  with check ((select auth.uid()) = user_id
    and day between (now() at time zone 'Asia/Tashkent')::date - 6 and (now() at time zone 'Asia/Tashkent')::date);
create policy "o'z ibodatini tuzatadi" on public.worship for update to authenticated
  using ((select auth.uid()) = user_id
    and day between (now() at time zone 'Asia/Tashkent')::date - 6 and (now() at time zone 'Asia/Tashkent')::date)
  with check ((select auth.uid()) = user_id
    and day between (now() at time zone 'Asia/Tashkent')::date - 6 and (now() at time zone 'Asia/Tashkent')::date);

-- Ertalab turish vaqti: uyqu balli yotish (10) va turish (10) ga bo'lindi
alter table public.logs add column wake_time time;
grant insert (wake_time), update (wake_time) on public.logs to authenticated;
alter table public.logs alter column points set expression as (
    least(20, fan1_min / 30 * 10)
  + least(20, fan2_min / 30 * 10)
  + least(20, sport_min / 15 * 10)
  + case
      when bedtime is null then 0
      when bedtime >= time '18:00' and bedtime <= time '23:00' then 10
      when bedtime > time '23:00' or bedtime = time '00:00' then 5
      else 0
    end
  + case
      when wake_time is null then 0
      when wake_time >= time '03:00' and wake_time <= time '06:00' then 10
      when wake_time > time '06:00' and wake_time <= time '07:00' then 5
      else 0
    end
  + least(10, pages / 10 * 5)
  + case when water >= 8 then 10 when water >= 4 then 5 else 0 end
);
drop function public.leaderboard(date, date);
create function public.leaderboard(from_day date, to_day date)
returns table (user_id uuid, name text, points bigint, study_min bigint, sport_days bigint, pages bigint, avg_bed_min int, avg_wake_min int)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.name,
    coalesce(sum(l.points), 0),
    coalesce(sum(l.fan1_min + l.fan2_min), 0),
    count(*) filter (where l.sport_min > 0),
    coalesce(sum(l.pages), 0),
    round(avg(
      case
        when l.bedtime >= time '18:00' then extract(hour from l.bedtime) * 60 + extract(minute from l.bedtime)
        when l.bedtime < time '12:00' then extract(hour from l.bedtime) * 60 + extract(minute from l.bedtime) + 1440
      end))::int,
    round(avg(
      case when l.wake_time >= time '03:00' and l.wake_time < time '15:00'
        then extract(hour from l.wake_time) * 60 + extract(minute from l.wake_time)
      end))::int
  from public.profiles p
  left join public.logs l on l.user_id = p.id and l.day between from_day and to_day
  group by p.id, p.name
  order by 3 desc, p.name
$$;
revoke execute on function public.leaderboard(date, date) from public, anon;
grant execute on function public.leaderboard(date, date) to authenticated;
