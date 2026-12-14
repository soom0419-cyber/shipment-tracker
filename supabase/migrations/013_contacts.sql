-- 013: 업무 가이드 > 연락처 표. SQL Editor 에서 한 번 실행합니다.
-- 공개 저장소이므로 연락처 데이터는 이 파일에 넣지 않습니다. 데이터는 저장소 밖의 입력 SQL로 따로 넣습니다.
-- 팀 접속 코드로 들어온 사람(is_member)만 읽을 수 있고, 화면에서는 고칠 수 없습니다.
create table if not exists contacts (
  id      serial primary key,
  org     text not null,             -- 'SAMC 관세법인', '일양 익스프레스(포워더)', 'DHL'
  role    text not null,             -- 구분: 통관담당, 해상, 요금문의(영업) …
  name    text not null,
  phone   text,
  email   text,
  sort    int not null default 0
);
alter table contacts enable row level security;
revoke all on contacts from anon, authenticated;
grant select on contacts to authenticated;
drop policy if exists member_read on contacts;
create policy member_read on contacts for select to authenticated using (is_member());
