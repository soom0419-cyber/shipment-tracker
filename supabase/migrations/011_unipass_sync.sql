-- 011: 관세청(UNI-PASS) 조회 결과 저장 + 선적 반영 규칙
-- 매핑(확정): 입항일 ≤ 오늘(한국 시간) → 통관 중, 아니면 운송 중. 상태는 앞으로만 이동하고 입고 완료는 건드리지 않음.
--            입항일 → 도착 예정일(물류 예상 입고일 +5는 기존 규칙이 따라감). 변경 이력의 수정자는 '관세청 연동'.
-- 관세청 호출·주기 실행은 supabase/unipass/02_sync.sql (Supabase 전용).
begin;

-- 조회 결과는 선적 표와 따로 둔다(3시간마다 확인해도 '최종 수정'·변경 이력이 매번 바뀌지 않게)
create table if not exists unipass_sync (
  shipment_id  uuid primary key references shipments (id) on delete cascade,
  bl           text,           -- 조회한 BL (선적의 BL이 바뀌면 다시 조회)
  cscl_status  text,           -- 통관진행상태 원문 (예: 수입신고전)
  prgs_status  text,           -- 진행상태 원문
  arrival      date,           -- 입항일
  error        text,           -- 조회 실패·결과 없음 사유
  checked_at   timestamptz not null default now()
);
alter table unipass_sync enable row level security;
revoke all on unipass_sync from anon, authenticated;
grant select on unipass_sync to authenticated;
drop policy if exists member_read on unipass_sync;
create policy member_read on unipass_sync for select to authenticated using (is_member());

create or replace function unipass_apply(p_id uuid, p_bl text, p_cscl text, p_prgs text, p_arrival date, p_error text)
returns void language plpgsql security definer set search_path = public as $$
declare target ship_status;
begin
  if p_error is not null then   -- 실패: 이전에 받은 결과는 남기고 사유만 기록
    insert into unipass_sync (shipment_id, bl, error) values (p_id, p_bl, p_error)
      on conflict (shipment_id) do update set bl = excluded.bl, error = excluded.error, checked_at = now();
    return;
  end if;
  insert into unipass_sync (shipment_id, bl, cscl_status, prgs_status, arrival)
    values (p_id, p_bl, p_cscl, p_prgs, p_arrival)
    on conflict (shipment_id) do update set bl = excluded.bl, cscl_status = excluded.cscl_status,
      prgs_status = excluded.prgs_status, arrival = excluded.arrival, error = null, checked_at = now();
  if p_arrival is null then return; end if;

  target := case when p_arrival <= (now() at time zone 'Asia/Seoul')::date then '통관 중' else '운송 중' end;
  update shipments
     set status = greatest(status, target),   -- 진행 단계는 앞으로만
         eta = p_arrival,
         updated_by = '관세청 연동'
   where id = p_id and status <> '입고 완료'
     and (status < target or eta is distinct from p_arrival);
end $$;

revoke execute on function unipass_apply(uuid, text, text, text, date, text) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'unipass_sync') then
    alter publication supabase_realtime add table unipass_sync;
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
