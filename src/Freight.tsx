// 운임 비교: 화물 정보(카톤 수·박스 크기·무게)로 항공·해상 운임을 원화로 비교. 운임만 계산(고정비·보험료 제외).
// 단가는 출발지별로 DB(freight_rates, 017)에 저장. 환율·계수·화물 입력은 이 브라우저에만 저장.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { listFreightRates, saveFreightRate } from './api';
import { compare, DEFAULTS, type BoxLine, type Rate } from './freight';

const KEY = 'st-freight';
type Line = Record<keyof BoxLine, string>;
interface Saved { origin: string; fx: string; divisor: string; minCbm: string; lines: Line[] }
const EMPTY: Line = { cartons: '', l: '', w: '', h: '', kg: '' };
const START: Saved = { origin: '', fx: '', divisor: String(DEFAULTS.divisor), minCbm: String(DEFAULTS.minCbm), lines: [{ ...EMPTY }] };
const load = (): Saved => { try { return { ...START, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return START; } };
const num = (s: string) => { const n = Number(String(s).replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const won = (n: number) => `₩${Math.round(n).toLocaleString('ko-KR')}`;
const f2 = (n: number, d = 2) => n.toLocaleString('en-US', { maximumFractionDigits: d });
const FALLBACK: Rate[] = ['스리랑카', '베트남'].map((origin, i) => ({ origin, air_usd_per_kg: null, sea_usd_per_cbm: null, sort: i + 1, updated_by: '', updated_at: '' }));
const drop = <T,>(m: Record<string, T>, k: string) => { const n = { ...m }; delete n[k]; return n; };
const day = (iso: string) => (iso ? new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: '2-digit', month: 'numeric', day: 'numeric' }).format(new Date(iso)) : '');

export function Freight({ name, online }: { name: string; online: boolean }) {
  const [s, setS] = useState<Saved>(load);
  const [rates, setRates] = useState<Rate[] | null>(null);
  const [dbReady, setDbReady] = useState(true);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 저장 실패해도 계산은 됨 */ } }, [s]);

  const reload = useCallback(async () => {
    const r = await listFreightRates();
    setDbReady(r !== null);
    setRates(r ?? FALLBACK);
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const list = rates ?? [];
  const origin = list.some((r) => r.origin === s.origin) ? s.origin : list[0]?.origin ?? '';
  const rate = list.find((r) => r.origin === origin) ?? null;
  const set = (k: Exclude<keyof Saved, 'lines'>) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setS({ ...s, [k]: e.target.value });
  const setLine = (i: number, k: keyof BoxLine) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setS({ ...s, lines: s.lines.map((l, j) => (j === i ? { ...l, [k]: e.target.value } : l)) });

  const opts = { divisor: num(s.divisor) || DEFAULTS.divisor, minCbm: num(s.minCbm), fx: num(s.fx) };
  const res = useMemo(() => compare(s.lines.map((l) => ({ cartons: num(l.cartons), l: num(l.l), w: num(l.w), h: num(l.h), kg: num(l.kg) })), rate, opts),
    [s, rate]);

  const a = res?.air.krw, b = res?.sea.krw;
  const both = a != null && b != null;
  const cheaper = both ? (a < b ? 'air' : b < a ? 'sea' : null) : null;
  const missing = [!rate?.air_usd_per_kg && '항공 단가', !rate?.sea_usd_per_cbm && '해상 단가', !(opts.fx > 0) && '환율'].filter(Boolean) as string[];

  return (
    <section className="freight">
      <div className="fr-head">
        <h2>운임 비교 <span className="muted small">항공 vs 해상 · 운임만 (고정비·보험료·통관비·내륙 운송비 제외)</span></h2>
      </div>
      {!dbReady && <div className="banner note">단가표를 저장할 곳이 아직 없습니다. Supabase SQL Editor에서 017_freight_rates.sql 을 실행하면 단가를 저장할 수 있습니다. 지금은 아래 단가표에 넣은 값으로 계산만 됩니다.</div>}

      <div className="fr-grid">
        <div className="fr-card">
          <h3>화물 정보</h3>
          <div className="fr-row">
            <label>출발지<select value={origin} onChange={set('origin')}>{list.map((r) => <option key={r.origin}>{r.origin}</option>)}</select></label>
            <label>환율 (원/USD)<input inputMode="decimal" value={s.fx} onChange={set('fx')} placeholder="예: 1400" /></label>
          </div>
          <table className="fr-lines">
            <thead><tr><th>카톤 수</th><th>가로 cm</th><th>세로 cm</th><th>높이 cm</th><th>카톤당 kg</th><th /></tr></thead>
            <tbody>
              {s.lines.map((l, i) => (
                <tr key={i}>
                  {(Object.keys(EMPTY) as (keyof BoxLine)[]).map((k) => (
                    <td key={k}><input inputMode="decimal" value={l[k]} onChange={setLine(i, k)} aria-label={k} /></td>
                  ))}
                  <td>{s.lines.length > 1 && <button className="mini" title="이 줄 삭제" onClick={() => setS({ ...s, lines: s.lines.filter((_, j) => j !== i) })}>✕</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="fr-row">
            <button className="mini" onClick={() => setS({ ...s, lines: [...s.lines, { ...EMPTY }] })}>+ 박스 크기 추가</button>
            <button className="mini ghost" onClick={() => setS({ ...s, lines: [{ ...EMPTY }] })}>화물 비우기</button>
          </div>
          <details className="fr-opts">
            <summary>계산 기준</summary>
            <div className="fr-row">
              <label>항공 부피중량 계수 (cm³/kg)<input inputMode="decimal" value={s.divisor} onChange={set('divisor')} /></label>
              <label>해상 최소 CBM<input inputMode="decimal" value={s.minCbm} onChange={set('minCbm')} /></label>
            </div>
            <p className="muted small">항공 청구중량 = 실중량과 부피중량(가로×세로×높이÷계수) 중 큰 값, 0.5kg 단위 올림. 해상 = CBM 합계(최소 CBM보다 작으면 최소 CBM). 포워더 기준이 다르면 여기서 바꾸세요.</p>
          </details>
        </div>

        <div className="fr-card">
          <h3>결과</h3>
          {!res ? <p className="muted">카톤 수, 박스 크기, 카톤당 무게를 넣으면 계산합니다.</p> : <>
            <div className="fr-cargo muted small">
              {res.cargo.cartons.toLocaleString()}카톤 · 실중량 {f2(res.cargo.grossKg, 1)}kg · 부피중량 {f2(res.cargo.volKg, 1)}kg · {f2(res.cargo.cbm, 3)} CBM
            </div>
            <div className="fr-modes">
              <div className={`fr-mode ${cheaper === 'air' ? 'win' : ''}`}>
                <span>✈️ 항공</span>
                <b>{a != null ? won(a) : '-'}</b>
                <small>청구 {f2(res.air.chargeKg, 1)}kg ({res.air.byVolume ? '부피중량' : '실중량'}) × {rate?.air_usd_per_kg != null ? `$${rate.air_usd_per_kg}` : '단가 없음'}{res.air.usd != null && ` = $${f2(res.air.usd)}`}</small>
              </div>
              <div className={`fr-mode ${cheaper === 'sea' ? 'win' : ''}`}>
                <span>🚢 해상</span>
                <b>{b != null ? won(b) : '-'}</b>
                <small>청구 {f2(res.sea.chargeCbm, 3)} CBM{res.sea.byMin && ' (최소)'} × {rate?.sea_usd_per_cbm != null ? `$${rate.sea_usd_per_cbm}` : '단가 없음'}{res.sea.usd != null && ` = $${f2(res.sea.usd)}`}</small>
              </div>
            </div>
            {both && (cheaper
              ? <p className="fr-verdict"><b>{cheaper === 'sea' ? '해상' : '항공'}</b>이 {won(Math.abs(a - b))} 저렴합니다. 항공은 해상의 {f2(a / Math.max(b, 1), 1)}배입니다.</p>
              : <p className="fr-verdict">두 운임이 같습니다.</p>)}
            {missing.length > 0 && <p className="warn">{missing.join(', ')}을(를) 넣으면 원화 금액이 나옵니다.</p>}
          </>}
        </div>
      </div>

      <RateTable list={list} dbReady={dbReady} online={online} name={name} onSaved={reload} onLocal={(r) => setRates(list.map((x) => (x.origin === r.origin ? { ...x, ...r } : x)))} />
    </section>
  );
}

function RateTable({ list, dbReady, online, name, onSaved, onLocal }: {
  list: Rate[]; dbReady: boolean; online: boolean; name: string; onSaved: () => Promise<void>; onLocal: (r: Rate) => void;
}) {
  const [edit, setEdit] = useState<Record<string, { air: string; sea: string }>>({});
  const [adding, setAdding] = useState('');
  const [msg, setMsg] = useState('');
  const val = (r: Rate) => edit[r.origin] ?? { air: r.air_usd_per_kg?.toString() ?? '', sea: r.sea_usd_per_cbm?.toString() ?? '' };
  const parse = (v: string) => (v.trim() === '' ? null : num(v));
  const bad = (v: string) => v.trim() !== '' && !(num(v) >= 0 && /^[\d.,\s]+$/.test(v));

  const save = async (r: Rate) => {
    const e = val(r);
    if (bad(e.air) || bad(e.sea)) { setMsg('단가는 0 이상 숫자로 넣어 주세요'); return; }
    const next = { origin: r.origin, air_usd_per_kg: parse(e.air), sea_usd_per_cbm: parse(e.sea), sort: r.sort };
    if (!dbReady) { onLocal({ ...r, ...next }); setEdit((m) => drop(m, r.origin)); setMsg('저장되지 않고 이번 계산에만 쓰입니다 (017 실행 전)'); return; }
    try {
      await saveFreightRate(next, name);
      setEdit((m) => drop(m, r.origin));
      setMsg(`${r.origin} 단가를 저장했습니다`);
      await onSaved();
    } catch (x) { setMsg(`저장 실패: ${(x as Error).message}`); }
  };
  const add = async () => {
    const o = adding.trim();
    if (!o || list.some((r) => r.origin === o)) { setMsg(o ? '이미 있는 출발지입니다' : ''); return; }
    const sort = Math.max(0, ...list.map((r) => r.sort)) + 1;
    if (!dbReady) { setMsg('출발지 추가는 017 실행 후에 저장할 수 있습니다'); return; }
    try { await saveFreightRate({ origin: o, air_usd_per_kg: null, sea_usd_per_cbm: null, sort }, name); setAdding(''); setMsg(`${o} 출발지를 추가했습니다`); await onSaved(); }
    catch (x) { setMsg(`추가 실패: ${(x as Error).message}`); }
  };

  return (
    <div className="fr-card fr-rates">
      <h3>출발지별 단가표 <span className="muted small">USD · 바뀔 때만 고치세요</span></h3>
      <table className="fr-lines">
        <thead><tr><th>출발지</th><th>항공 USD/kg</th><th>해상 USD/CBM</th><th>마지막 수정</th><th /></tr></thead>
        <tbody>
          {list.map((r) => {
            const e = val(r), dirty = !!edit[r.origin];
            const upd = (k: 'air' | 'sea') => (ev: React.ChangeEvent<HTMLInputElement>) => setEdit({ ...edit, [r.origin]: { ...e, [k]: ev.target.value } });
            return (
              <tr key={r.origin}>
                <td><b>{r.origin}</b></td>
                <td><input inputMode="decimal" value={e.air} onChange={upd('air')} placeholder="미입력" /></td>
                <td><input inputMode="decimal" value={e.sea} onChange={upd('sea')} placeholder="미입력" /></td>
                <td className="muted small">{r.updated_by ? `${r.updated_by} · ${day(r.updated_at)}` : '-'}</td>
                <td>{dirty && <button className="mini primary" disabled={!online} onClick={() => void save(r)}>저장</button>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="fr-row">
        <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="새 출발지 이름" />
        <button className="mini" disabled={!online || !adding.trim()} onClick={() => void add()}>+ 출발지 추가</button>
        {msg && <span className="muted small">{msg}</span>}
      </div>
    </div>
  );
}
