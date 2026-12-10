-- 관세청 자동 조회 켜기 (Supabase SQL Editor 전용, 011 실행 후 한 번)
-- 1분마다: BL이 새로 입력·변경된 건, 또는 3시간 넘게 확인 안 한 건을 최대 5건씩 조회해서 반영
-- 대상: 목록(보관함·휴지통 제외)에 있고, 운송 방식 SEA/AIR, BL 있음, 입고 완료 전
create extension if not exists http with schema extensions;
create extension if not exists pg_cron;

-- 관세청 1회 조회 (키는 Vault의 unipass_key)
create or replace function unipass_fetch(p_bl text, p_year int, p_param text,
  out cscl text, out prgs text, out arrival date, out notice text)
language plpgsql security definer set search_path = public, extensions as $$
declare key text; body text; x xml; d text;
begin
  select decrypted_secret into key from vault.decrypted_secrets where name = 'unipass_key';
  if key is null then notice := 'Vault에 unipass_key가 없습니다'; return; end if;
  perform http_set_curlopt('CURLOPT_TIMEOUT_MS', '15000');
  select content into body from http_get(
    'https://unipass.customs.go.kr:38010/ext/rest/cargCsclPrgsInfoQry/retrieveCargCsclPrgsInfo?crkyCn='
    || urlencode(key) || '&' || p_param || '=' || urlencode(p_bl) || '&blYy=' || p_year);
  x := body::xml;
  cscl := (xpath('//cargCsclPrgsInfoQryVo/csclPrgsStts/text()', x))[1]::text;
  prgs := (xpath('//cargCsclPrgsInfoQryVo/prgsStts/text()', x))[1]::text;
  d := (xpath('//cargCsclPrgsInfoQryVo/etprDt/text()', x))[1]::text;
  arrival := case when d ~ '^\d{8}$' then to_date(d, 'YYYYMMDD') end;
  notice := nullif((xpath('//ntceInfo/text()', x))[1]::text, '');
end $$;

-- 조회 대상 처리: H B/L → M B/L 순서, BL 연도(출항 예정일 기준) → 전년도 순서로 찾음
create or replace function unipass_sync_due(p_limit int default 5) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare s record; bl text; yr int; y int; p text; n int := 0;
        c text; pr text; a date; nt text; err text;
begin
  for s in
    select sh.id, sh.bl_awb_no, sh.etd, sh.eta
    from shipments sh left join unipass_sync u on u.shipment_id = sh.id
    where sh.location = 'active' and sh.ship_mode in ('SEA', 'AIR') and sh.status <> '입고 완료'
      and sh.bl_awb_no ~ '[A-Za-z0-9]'   -- '-' 같은 빈칸 표시는 제외
      and (u.shipment_id is null or u.bl is distinct from sh.bl_awb_no or u.checked_at < now() - interval '3 hours')
    order by u.checked_at nulls first
    limit p_limit
  loop
    bl := regexp_replace(s.bl_awb_no, '[\s-]', '', 'g');
    yr := extract(year from coalesce(s.etd, s.eta, current_date))::int;
    c := null; pr := null; a := null; nt := null; err := null;
    begin
      <<search>>
      foreach y in array array[yr, yr - 1] loop
        foreach p in array array['hblNo', 'mblNo'] loop
          select f.cscl, f.prgs, f.arrival, f.notice into c, pr, a, nt from unipass_fetch(bl, y, p) f;
          exit search when c is not null or a is not null or nt like '%인증키%';
        end loop;
      end loop;
      if c is null and a is null then err := coalesce(nt, '조회 결과 없음'); end if;
    exception when others then
      err := '조회 실패: ' || sqlerrm;
    end;
    perform unipass_apply(s.id, s.bl_awb_no, c, pr, a, err);
    n := n + 1;
  end loop;
  return n;
end $$;

revoke execute on function unipass_fetch(text, int, text) from public, anon, authenticated;
revoke execute on function unipass_sync_due(int) from public, anon, authenticated;

-- BL이 '-' 처럼 비어 있던 건의 조회 기록 정리
delete from unipass_sync u using shipments s where s.id = u.shipment_id and s.bl_awb_no !~ '[A-Za-z0-9]';

-- 1분마다 실행 (같은 이름의 예약이 있으면 바꿔 끼움)
select cron.unschedule(jobid) from cron.job where jobname = 'unipass-sync';
select cron.schedule('unipass-sync', '* * * * *', 'select public.unipass_sync_due(5)');

-- 지금 바로 한 번 돌려서 결과 확인
select unipass_sync_due(20) as 조회한_건수;
select s.shipment_no as 선적번호, s.bl_awb_no as bl, s.status as 진행상태, s.eta as 도착예정일,
       u.cscl_status as 관세청_통관진행상태, u.arrival as 입항일, u.error as 오류
from unipass_sync u join shipments s on s.id = u.shipment_id
order by s.shipment_no;
