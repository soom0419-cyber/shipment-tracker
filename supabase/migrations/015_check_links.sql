-- 015: 체크칸 '선적'·'입고일 컨펌' 추가, 체크칸별 메일 링크(check_links) 추가.
-- check_links: {"체크 칸 이름": ["https://...", ...]}. 선적·물류공유 칸 링크는 기존 메일 체인(mail_links·logistics_links)을 그대로 씀.
-- 서류대사·CO 칸(chk_docs_match·chk_co)은 화면에서만 뺌. 데이터는 지우지 않음.
-- 기존 데이터는 바뀌지 않습니다. SQL Editor 에서 한 번 실행합니다. 다시 실행해도 안전합니다.
begin;
alter table shipments add column if not exists chk_shipment boolean not null default false;         -- 선적
alter table shipments add column if not exists chk_inbound_confirm boolean not null default false;  -- 입고일 컨펌
alter table shipments add column if not exists check_links jsonb not null default '{}'::jsonb;     -- 체크칸별 메일 링크

create or replace function update_shipment(p_id uuid, p_expected jsonb, p_new jsonb, p_actor text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  allowed text[] := array['shipment_no', 'origin_country', 'ship_mode', 'shipment_type', 'seasons', 'cartons',
    'pcs', 'content', 'etd', 'eta', 'status', 'exception_id', 'bl_awb_no', 'remark', 'mail_links',
    'delay_confirmed', 'delay_reason', 'delay_stage', 'inbound_date', 'location', 'priority', 'logistics_eta',
    'container', 'logistics_links', 'chk_docs_au', 'chk_erp', 'chk_logistics_shared',
    'chk_docs_match', 'chk_co', 'chk_customs_req', 'chk_shipment', 'chk_inbound_confirm', 'check_links'];
  cur jsonb; k text; sets text := '';
begin
  if not is_member() then raise exception 'not a member' using errcode = '42501'; end if;
  if coalesce(btrim(p_actor), '') = '' then raise exception '수정자 이름이 필요합니다'; end if;

  select to_jsonb(s) into cur from shipments s where id = p_id for update;
  if cur is null then return jsonb_build_object('status', 'not_found'); end if;

  for k in select jsonb_object_keys(p_new) loop
    if not k = any (allowed) then raise exception '수정할 수 없는 필드: %', k; end if;
    if not p_expected ? k then raise exception '편집 전 값이 없습니다: %', k; end if;
    if (cur -> k) is distinct from (p_expected -> k) then
      return jsonb_build_object('status', 'conflict', 'field', k, 'current', cur -> k,
                                'by', cur ->> 'updated_by', 'at', cur ->> 'updated_at');
    end if;
    sets := sets || format('%I = (x.r).%I, ', k, k);
  end loop;
  if sets = '' then return jsonb_build_object('status', 'ok', 'row', cur); end if;

  execute format('update shipments s set %s updated_by = $2 from (select jsonb_populate_record(null::shipments, $1) r) x where s.id = $3',
                 sets) using p_new, p_actor, p_id;
  select to_jsonb(s) into cur from shipments s where id = p_id;
  return jsonb_build_object('status', 'ok', 'row', cur);
end $$;

notify pgrst, 'reload schema';
-- 결과 확인: 아래에 '3'이 나오면 정상
select count(*) as new_columns from information_schema.columns
where table_name = 'shipments' and column_name in ('chk_shipment', 'chk_inbound_confirm', 'check_links');
commit;
