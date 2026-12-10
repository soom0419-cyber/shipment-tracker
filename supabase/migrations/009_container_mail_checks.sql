-- 009: 컨테이너 규격(20FT/40FT), 메일 체인(물류), 체크 3종(호주서류·전산등록·물류공유)
-- 기존 데이터는 바뀌지 않습니다(새 칸은 빈 값/체크 안 됨으로 시작). SQL Editor 에서 한 번 실행합니다.
begin;
alter table shipments add column if not exists container text check (container in ('20FT', '40FT'));
alter table shipments add column if not exists logistics_links text[] not null default '{}';
alter table shipments add column if not exists chk_docs_au boolean not null default false;
alter table shipments add column if not exists chk_erp boolean not null default false;
alter table shipments add column if not exists chk_logistics_shared boolean not null default false;

create or replace function update_shipment(p_id uuid, p_expected jsonb, p_new jsonb, p_actor text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  allowed text[] := array['shipment_no', 'origin_country', 'ship_mode', 'shipment_type', 'seasons', 'cartons',
    'pcs', 'content', 'etd', 'eta', 'status', 'exception_id', 'bl_awb_no', 'remark', 'mail_links',
    'delay_confirmed', 'delay_reason', 'delay_stage', 'inbound_date', 'location', 'priority', 'logistics_eta',
    'container', 'logistics_links', 'chk_docs_au', 'chk_erp', 'chk_logistics_shared'];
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
-- 결과 확인: 아래에 '5'가 나오면 정상
select count(*) as new_columns from information_schema.columns
where table_name = 'shipments' and column_name in ('container', 'logistics_links', 'chk_docs_au', 'chk_erp', 'chk_logistics_shared');
commit;
