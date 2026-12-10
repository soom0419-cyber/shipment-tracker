-- 012: 특송을 DHL/FEDEX로 구분 (container 값에 DHL·FEDEX 허용, 특송은 ship_mode DHL 그대로). 기존 데이터는 바뀌지 않습니다.
begin;
do $$
declare c text;
begin
  for c in select conname from pg_constraint
           where conrelid = 'shipments'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%container%'
  loop execute format('alter table shipments drop constraint %I', c); end loop;
end $$;
alter table shipments add constraint shipments_container_check check (container in ('20FT', '40FT', 'LCL', 'DHL', 'FEDEX'));
-- 결과 확인: 아래에 FEDEX가 들어간 줄이 나오면 정상
select pg_get_constraintdef(oid) as container_rule from pg_constraint
where conrelid = 'shipments'::regclass and conname = 'shipments_container_check';
commit;
