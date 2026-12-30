-- 017: 운임 비교 > 출발지별 단가표. SQL Editor 에서 한 번 실행합니다. 다시 실행해도 안전합니다.
-- 공개 저장소이므로 단가 값은 이 파일에 넣지 않습니다. 단가는 화면(운임 비교 탭)에서 입력·수정합니다.
-- 팀 접속 코드로 들어온 사람(is_member)만 읽고 고칠 수 있습니다. 삭제는 화면에서 하지 않습니다.
begin;
create table if not exists freight_rates (
  origin          text primary key check (btrim(origin) <> ''),   -- 출발지: 스리랑카, 베트남 …
  air_usd_per_kg  numeric check (air_usd_per_kg >= 0),            -- 항공 USD/kg (청구중량 기준)
  sea_usd_per_cbm numeric check (sea_usd_per_cbm >= 0),           -- 해상 USD/CBM
  sort            int not null default 0,
  updated_by      text not null default '',
  updated_at      timestamptz not null default now()
);

create or replace function freight_rates_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists freight_rates_touch on freight_rates;
create trigger freight_rates_touch before update on freight_rates for each row execute function freight_rates_touch();

alter table freight_rates enable row level security;
revoke all on freight_rates from anon, authenticated;
grant select, insert, update on freight_rates to authenticated;
drop policy if exists member_read on freight_rates;
drop policy if exists member_insert on freight_rates;
drop policy if exists member_update on freight_rates;
create policy member_read   on freight_rates for select to authenticated using (is_member());
create policy member_insert on freight_rates for insert to authenticated with check (is_member());
create policy member_update on freight_rates for update to authenticated using (is_member()) with check (is_member());

-- 출발지 두 곳은 단가 없이 이름만 만들어 둠
insert into freight_rates (origin, sort) values ('스리랑카', 1), ('베트남', 2) on conflict (origin) do nothing;
commit;
