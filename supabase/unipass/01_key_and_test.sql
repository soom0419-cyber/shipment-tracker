-- 관세청 UNI-PASS 연동 시험 (SQL Editor에서 실행)
-- 키는 Supabase Vault(암호화 저장소)에만 넣고, 코드·채팅에는 넣지 않습니다.

-- ① 처음 한 번: 아래 줄 맨 앞의 "--" 두 글자를 지우고, '여기에_키' 자리에 발급받은 키를 넣어 실행
--    실행 후 이 쿼리는 왼쪽 목록에서 지워 주세요(편집기 기록에 키가 남지 않게).
-- select vault.create_secret('여기에_키', 'unipass_key');

-- ② 조회 시험: 'BL번호'와 연도를 실제 값으로 바꿔 실행 (H B/L이면 hblNo, 안 나오면 mblNo로 바꿔 시험)
create extension if not exists http with schema extensions;

with k as (select decrypted_secret as key from vault.decrypted_secrets where name = 'unipass_key'),
r as (
  select (extensions.http_get(
    'https://unipass.customs.go.kr:38010/ext/rest/cargCsclPrgsInfoQry/retrieveCargCsclPrgsInfo'
    || '?crkyCn=' || key || '&hblNo=' || 'BL번호' || '&blYy=' || '2026')).*
  from k
)
select status as http_status,
       (xpath('//tCnt/text()', content::xml))[1]::text                                  as 건수,
       (xpath('//ntceInfo/text()', content::xml))[1]::text                              as 안내,
       (xpath('//cargCsclPrgsInfoQryVo/csclPrgsStts/text()', content::xml))[1]::text    as 통관진행상태,
       (xpath('//cargCsclPrgsInfoQryVo/prgsStts/text()', content::xml))[1]::text        as 진행상태,
       (xpath('//cargCsclPrgsInfoQryVo/etprDt/text()', content::xml))[1]::text          as 입항일,
       content                                                                          as 원문
from r;
