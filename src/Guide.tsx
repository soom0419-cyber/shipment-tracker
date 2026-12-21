// 업무 가이드 (수입 업무 인수인계 대시보드): MASTER WORKFLOW / CONTACT & REFERENCE.
// 업무 내용은 guideTasks.ts(수입 인계서 엑셀 기준), 용어·연락처는 GuideRef.tsx. 업무 카드를 누르면 오른쪽에 상세 패널.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { listContacts, type Contact } from './api';
import { ContactsTab, TermsTab } from './GuideRef';
import { KIND, LANES, MODE_LABEL, MY_TURN, PHASES, STATUS_PHASE, TASKS, TEMPLATES, whereNow, type Kind, type LaneId, type Mode, type Task } from './guideTasks';
import { STATUS_TONE } from './Cell';
import { STATUSES, type Customs, type Shipment } from './types';

const TABS = { wf: 'MASTER WORKFLOW', ref: 'CONTACT & REFERENCE' } as const;
type Tab = keyof typeof TABS;
const NEED = '확인 필요';
const laneName = (id: LaneId, m: Mode) => LANES.find((l) => l.id === id)!.label(m);
const isDec = (t: Task) => !!t.branches;
const isPrac = (t: Task, k: keyof Task) => t.prac === true || !!t.prac?.includes(k);
const PRAC = <span className="g-tag prac" title="엑셀에는 없고 실제 선적 메일 흐름에서 확인해 보강한 내용">실무</span>;
const inMode = (m: Mode, t: Task) => !t.modes || t.modes.includes(m);
const shipInMode = (m: Mode, s: Shipment) => (m === 'dhl' ? s.ship_mode === 'DHL' : s.ship_mode !== 'DHL');
// 이 선적에서 지금 내가 할 업무 카드 (진행 상태 기준, 지금 보기에 있는 것만)
const turnIds = (s: Shipment, vis: Map<string, Task>) => (MY_TURN[s.status]?.ids ?? []).filter((id) => vis.has(id));
// 차수 딱지가 붙을 카드: 진행 상태·체크·관세청 상태로 고른 카드 (지금 보기에 없으면 내 할 일 첫 카드)
const posOf = (s: Shipment, vis: Map<string, Task>, customs?: Map<string, Customs>) => {
  const id = whereNow(s, customs?.get(s.id)?.cscl_status);
  return id && vis.has(id) ? id : turnIds(s, vis)[0] ?? null;
};
const shipLabel = (s: Shipment) => [s.shipment_no, s.ship_mode === 'DHL' ? '특송' : s.ship_mode].filter(Boolean).join(' ');
const text = (t: Task) => [t.id, t.title, t.owner, t.target, t.collab, t.mail, t.mailIn, t.purpose, t.issue, t.done, ...(t.steps ?? []), ...(t.star ?? []), ...(t.files ?? []), ...(t.checks ?? [])].join(' ').toLowerCase();

// 화살표 대상: next 는 보이는 것 전부, 분기는 각 가지에서 보이는 첫 업무
function targets(t: Task, vis: Map<string, Task>): string[] {
  const nx = (t.next ?? []).filter((id) => vis.has(id));
  const br = (t.branches ?? []).map((b) => b.to.find((id) => vis.has(id))).filter(Boolean) as string[];
  return [...new Set([...nx, ...br])];
}

function useChecks(mode: Mode) {
  const key = `guide-done-${mode}`;
  const [done, setDone] = useState<Record<string, boolean>>({});
  useLayoutEffect(() => { setDone(JSON.parse(localStorage.getItem(key) ?? '{}')); }, [key]);
  const toggle = (id: string) => { const n = { ...done, [id]: !done[id] }; setDone(n); localStorage.setItem(key, JSON.stringify(n)); };
  const reset = () => { if (confirm('완료 체크를 모두 지울까요? (이 브라우저에만 저장된 체크입니다)')) { setDone({}); localStorage.removeItem(key); } };
  return { done, toggle, reset };
}

export function Guide({ rows, customs }: { rows: Shipment[]; customs?: Map<string, Customs> }) {
  const [tab, setTab] = useState<Tab>('wf');
  const [mode, setMode] = useState<Mode>('fwd');
  const [q, setQ] = useState('');
  const [kinds, setKinds] = useState<Kind[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [ship, setShip] = useState<string | null>(null);   // 흐름도에서 고른 선적(차수 딱지)
  const { done, toggle, reset } = useChecks(mode);

  const vis = useMemo(() => new Map(TASKS.filter((t) => inMode(mode, t)).map((t) => [t.id, t])), [mode]);
  const pre = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const t of vis.values()) for (const to of targets(t, vis)) m.set(to, [...(m.get(to) ?? []), t.id]);
    return m;
  }, [vis]);
  const hit = (t: Task) => (!q || text(t).includes(q.toLowerCase())) && (!kinds.length || (!!t.kind && kinds.includes(t.kind)));
  const work = [...vis.values()].filter((t) => !isDec(t));
  const nDone = work.filter((t) => done[t.id]).length;
  const open = (id: string) => { setSel(id); setTab('wf'); };
  const cur = sel && vis.has(sel) ? sel : null;
  const goContact = (cid?: number) => {
    setTab('ref');
    // 탭이 바뀐 직후엔 연락처를 아직 불러오는 중일 수 있어 그 줄이 생길 때까지 잠깐 기다림 (최대 3초)
    let tries = 0;
    const go = () => {
      const el = (cid && document.getElementById(`contact-${cid}`)) || (tries > 30 || !cid ? document.getElementById('g-contacts-top') : null);
      if (!el) { tries++; setTimeout(go, 100); return; }
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1600);
    };
    setTimeout(go, 60);
  };

  return (
    <section className="guide">
      <div className="g-top">
        <input className="search" placeholder="업무·파일·담당 검색 (예: CO, 필증, 포워더)" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="g-mode">{(Object.keys(MODE_LABEL) as Mode[]).map((m) => <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{MODE_LABEL[m]}</button>)}</div>
        <div className="g-prog" title="완료 체크는 이 브라우저에만 저장됩니다">
          <span>진행률 {nDone}/{work.length}</span><i><b style={{ width: `${work.length ? (nDone / work.length) * 100 : 0}%` }} /></i>
          <button className="mini" onClick={reset}>초기화</button>
        </div>
      </div>
      <div className="g-kinds">
        {(Object.keys(KIND) as Kind[]).map((k) => (
          <button key={k} className={`g-k k-${k} ${kinds.includes(k) ? 'picked' : ''}`}
            onClick={() => setKinds(kinds.includes(k) ? kinds.filter((x) => x !== k) : [...kinds, k])}>{KIND[k]}</button>
        ))}
        <span className="g-k k-dec">◇ 의사결정</span>
        {kinds.length > 0 && <button className="link small" onClick={() => setKinds([])}>필터 해제</button>}
        <span className="grow" />
        <span className="g-legend-note">{PRAC} 실제 메일 흐름으로 보강 · <span className="g-tag est">추정</span> 엑셀에서 추론한 내용 · <span className="g-tag need">{NEED}</span> 엑셀에 없는 내용 · ✉ 시작 메일 있음</span>
      </div>
      <nav className="g-tabs">{(Object.keys(TABS) as Tab[]).map((t, i) => <a key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{'①②'[i]} {TABS[t]}</a>)}</nav>

      {tab === 'wf' && (
        <div className={`g-wf-wrap ${cur ? 'has-detail' : ''}`}>
          <Workflow mode={mode} vis={vis} hit={hit} done={done} rows={rows} sel={cur} onOpen={(id) => setSel(id === cur ? null : id)} customs={customs}
            ship={ship} onShip={(s, id) => { if (ship === s) { setShip(null); return; } setShip(s); setSel(id); }} />
          {cur && <Detail mode={mode} vis={vis} t={vis.get(cur)!} setSel={setSel} pre={pre} done={done} toggle={toggle} onContact={goContact}
            ship={rows.find((s) => s.id === ship)} pos={(() => { const s = rows.find((x) => x.id === ship); return s ? posOf(s, vis, customs) : null; })()} onShipClose={() => setShip(null)} />}
        </div>
      )}
      {tab === 'ref' && <Reference mode={mode} vis={vis} onOpen={open} onContact={goContact} />}
    </section>
  );
}

// ── ① MASTER WORKFLOW: 세로 = 단계(시간, 위→아래), 가로 = 담당 열. 화살표는 카드 위치를 재서 SVG로 그림 ──
function Workflow({ mode, vis, hit, done, rows, sel, onOpen, ship, onShip, customs }: { mode: Mode; vis: Map<string, Task>; hit: (t: Task) => boolean; done: Record<string, boolean>; rows: Shipment[]; sel: string | null; onOpen: (id: string) => void; ship: string | null; onShip: (shipId: string, taskId: string) => void; customs?: Map<string, Customs> }) {
  const box = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<{ d: string; hand: boolean }[]>([]);
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const draw = () => {
      const o = el.getBoundingClientRect();
      const r = (id: string) => el.querySelector(`[data-id="${id}"]`)?.getBoundingClientRect();
      const out: { d: string; hand: boolean }[] = [];
      for (const t of vis.values()) {
        const a = r(t.id); if (!a) continue;
        for (const id of targets(t, vis)) {
          const b = r(id); if (!b) continue;
          const hand = t.lane !== vis.get(id)!.lane;
          if (b.top > a.bottom - 4) {   // 아래로: 아래 가운데 → 위 가운데
            const x1 = a.left + a.width / 2 - o.left, y1 = a.bottom - o.top, x2 = b.left + b.width / 2 - o.left, y2 = b.top - o.top - 3, my = (y1 + y2) / 2;
            out.push({ d: `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`, hand });
          } else {                      // 같은 높이: 옆으로
            const right = b.left > a.left;
            const x1 = (right ? a.right : a.left) - o.left, y1 = a.top + a.height / 2 - o.top;
            const x2 = (right ? b.left - 3 : b.right + 3) - o.left, y2 = b.top + b.height / 2 - o.top, mx = (x1 + x2) / 2;
            out.push({ d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`, hand });
          }
        }
      }
      setPaths(out);
    };
    draw();
    const ro = new ResizeObserver(draw); ro.observe(el);
    return () => ro.disconnect();
  }, [vis]);

  const count = (st: string) => rows.filter((s) => s.status === st && shipInMode(mode, s)).length;
  const [mine, setMine] = useState(false);
  const turn = rows.filter((s) => shipInMode(mode, s) && MY_TURN[s.status]);
  // 차수 딱지: 진행 중 선적을 지금 그 건이 있는 업무 카드 위에 표시
  const chips = new Map<string, Shipment[]>();
  for (const s of turn) { const id = posOf(s, vis, customs); if (id) chips.set(id, [...(chips.get(id) ?? []), s]); }
  const picked = rows.find((s) => s.id === ship);
  const mineIds = new Set(picked ? [posOf(picked, vis, customs)] : []);
  return (
    <div className="g-wf-page">
      <div className="g-now">
        <span className="muted small">선적 관리 현황 ({MODE_LABEL[mode]})</span>
        {STATUSES.map((st) => <span key={st} className={`badge ${STATUS_TONE[st]}`} title={`업무 단계: ${STATUS_PHASE[st].map((p) => PHASES[p]).join(', ')}`}>{st} {count(st)}</span>)}
        <button className={`mini ${mine ? 'on' : ''}`} onClick={() => setMine(!mine)}>{mine ? '내 차례 닫기' : `지금 내 차례인 건 ${turn.length}`}</button>
      </div>
      {mine && (
        <div className="g-mine">
          {turn.length ? (
            <table className="g-table">
              <thead><tr><th>선적</th><th>진행 상태</th><th>지금 내 할 일</th><th>업무 카드</th></tr></thead>
              <tbody>{turn.map((s) => (
                <tr key={s.id}>
                  <td><b>{s.shipment_no}</b> <span className="muted small">{[s.origin_country, s.ship_mode, s.bl_awb_no].filter(Boolean).join(' · ')}</span></td>
                  <td><span className={`badge ${STATUS_TONE[s.status]}`}>{s.status}</span></td>
                  <td>{MY_TURN[s.status].what}</td>
                  <td className="g-links">{[...new Set([posOf(s, vis, customs), ...turnIds(s, vis)].filter(Boolean) as string[])].map((id, i) => <a key={id} className={i === 0 ? 'on' : ''} onClick={() => onShip(s.id, id)}><span className="g-id">{id}</span> {vis.get(id)!.title}</a>)}</td>
                </tr>
              ))}</tbody>
            </table>
          ) : <p className="muted small">지금 {MODE_LABEL[mode]} 중 내 차례인 진행 건이 없습니다.</p>}
          <p className="muted small">진행 상태 기준으로 다음 내 할 일을 보여 줍니다. 입고 완료 건은 빠집니다. 실제 메일에서 이미 처리했으면 선적 목록에서 상태를 바꿔 주세요.</p>
        </div>
      )}
      <div className="g-wf-scroll">
        <div className="g-wf" ref={box}>
          <svg className="g-arrows" aria-hidden="true">
            <defs><marker id="g-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" strokeWidth="1.6" /></marker></defs>
            {paths.map((p, i) => <path key={i} d={p.d} className={p.hand ? 'hand' : ''} markerEnd="url(#g-arr)" />)}
          </svg>
          <div className="g-corner">단계 \ 담당</div>
          {LANES.map((l) => <div key={l.id} className={`g-ln lane-${l.id}`}>{l.label(mode)}</div>)}
          {PHASES.map((p, pi) => (
            <div key={p} className="g-row">
              <div className="g-ph">{pi + 1}. {p}</div>
              {LANES.map((l) => (
                <div key={l.id} className="g-cell">
                  {[...vis.values()].filter((t) => t.lane === l.id && t.phase === pi).map((t) => (
                    <div key={t.id} className="g-cardwrap">
                    {chips.get(t.id) && <div className="g-ships">{chips.get(t.id)!.map((s) => (
                      <button key={s.id} className={`g-ship badge ${STATUS_TONE[s.status]} ${ship === s.id ? 'on' : ''}`} title={[s.status, customs?.get(s.id)?.cscl_status].filter(Boolean).join(' · 관세청: ')}
                        onClick={() => onShip(s.id, t.id)}>{shipLabel(s)}</button>
                    ))}</div>}
                    <button data-id={t.id} onClick={() => onOpen(t.id)}
                      className={`g-card ${isDec(t) ? 'dec' : `k-${t.kind}`} ${hit(t) ? '' : 'dim'} ${done[t.id] ? 'done' : ''} ${sel === t.id ? 'sel' : ''} ${mineIds.has(t.id) ? 'mine' : ''}`}>
                      <span className="g-id">{t.id}{t.mailIn && ' ✉'}{done[t.id] && ' ✓'}</span>
                      <b>{isDec(t) ? '◇ ' : ''}{t.title}</b>
                      {t.branches && <span className="g-br">{t.branches.map((b) => <em key={b.label}>{b.label.split(':')[0]}</em>)}</span>}
                      {t.par && <span className="g-par">∥ {t.par}</span>}
                    </button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="muted small">카드 위 딱지 = 지금 그 업무에 와 있는 선적(진행 상태, 선적·호주서류·통관요청·물류공유·입고일 컨펌·전산등록 체크, 관세청 통관 상태로 판단). 딱지를 누르면 그 카드 요약과 메일 초안이 열립니다. 다시 누르면 해제.<br />시간은 위에서 아래로 흐릅니다. 화살표: 회색 = 같은 담당 안에서 이어지는 업무, <b className="hand-c">주황 = 담당이 바뀌는 업무 이관 지점</b>. 카드를 누르면 오른쪽에 상세 내용이 열립니다.</p>
    </div>
  );
}

// ── 업무 상세 패널 ──
const Val = ({ t, k, v }: { t: Task; k: keyof Task; v?: string | string[] }) => {
  const est = <>{t.est?.includes(k) && <span className="g-tag est">추정</span>}{isPrac(t, k) && PRAC}</>;
  if (v == null || (Array.isArray(v) && !v.length)) return <span className="g-tag need">{NEED}</span>;
  return Array.isArray(v) ? <>{est}<ul className="g-sub">{v.map((x) => <li key={x}>{x}</li>)}</ul></> : <>{v} {est}</>;
};

function Detail({ mode, vis, t, setSel, pre, done, toggle, onContact, ship, pos, onShipClose }: { mode: Mode; vis: Map<string, Task>; t: Task; setSel: (id: string | null) => void; pre: Map<string, string[]>; done: Record<string, boolean>; toggle: (id: string) => void; onContact: (cid?: number) => void; ship?: Shipment; pos: string | null; onShipClose: () => void }) {
  const link = (ids: string[]) => (ids.length ? <span className="g-links">{ids.map((id) => <a key={id} onClick={() => setSel(id)}><span className="g-id">{id}</span> {vis.get(id)!.title}</a>)}</span> : <span className="muted">없음</span>);
  const tpl = t.template ? TEMPLATES[t.template] : undefined;
  const rows: [string, React.ReactNode][] = [
    ...(t.mailIn ? [['✉ 이 메일이 오면 시작', <Val t={t} k="mailIn" v={t.mailIn} />] as [string, React.ReactNode]] : []),
    ['업무 목적', <Val t={t} k="purpose" v={t.purpose} />],
    ['시작 조건 (Trigger)', pre.get(t.id)?.length && !t.trigger ? <>선행 업무 완료 <span className="g-tag est">추정</span></> : <Val t={t} k="trigger" v={t.trigger} />],
    ['진행 시점', <>{t.phase + 1}단계 · {PHASES[t.phase]}{t.par && <> · ∥ {t.par}</>}{t.timing && <> · {t.timing}</>}</>],
    ['선행 업무', link(pre.get(t.id) ?? [])],
    ['후속 업무', t.branches ? <div>{t.branches.map((b) => <div key={b.label}>{b.label} → {link(b.to.filter((id) => vis.has(id)).slice(0, 1))}</div>)}</div> : link(t.next?.filter((id) => vis.has(id)) ?? [])],
    ['세부 실행 절차', t.steps ? <>{isPrac(t, 'steps') && PRAC}<ol className="g-sub">{t.steps.map((s) => <li key={s}>{s}</li>)}</ol></> : <Val t={t} k="steps" />],
    ['★ 주의', t.star ? <div className="g-star">{isPrac(t, 'star') && PRAC}{t.star.map((s) => <div key={s}>★ {s}</div>)}</div> : <span className="muted">없음</span>],
    ['담당자', <Val t={t} k="owner" v={t.owner} />],
    ['요청 대상', <Val t={t} k="target" v={t.target} />],
    ['협업 부서', <Val t={t} k="collab" v={t.collab} />],
    ['준비 자료·참고 파일', t.files ? <div className="g-files">{t.files.map((f) => <span key={f}>📎 {f}</span>)}</div> : <Val t={t} k="files" />],
    ['이메일 커뮤니케이션 대상', <Val t={t} k="mail" v={t.mail} />],
    ['검수 체크리스트', <Val t={t} k="checks" v={t.checks} />],
    ['결과물', <Val t={t} k="output" v={t.output} />],
    ['저장 위치', <Val t={t} k="store" v={t.store} />],
    ['완료 기준', <Val t={t} k="done" v={t.done} />],
    ['예외 상황·대응', <Val t={t} k="issue" v={t.issue} />],
  ];
  return (
    <article className="g-detail">
      <header>
        <span className="g-id">{t.id}</span>
        <h2>{isDec(t) ? '◇ ' : ''}{t.title}</h2>
        <span className="grow" />
        <button className="mini" onClick={() => setSel(null)} aria-label="닫기">✕</button>
      </header>
      <div className="g-dmeta">
        {t.kind && <span className={`g-k k-${t.kind}`}>{KIND[t.kind]}</span>}
        <span className="muted small">담당 열: {laneName(t.lane, mode)}</span>
        <span className="grow" />
        {!isDec(t) && <label className="g-donechk"><input type="checkbox" checked={!!done[t.id]} onChange={() => toggle(t.id)} /> 완료</label>}
      </div>
      {ship && (
        <div className="g-shipbox">
          <div><b>{shipLabel(ship)}</b> <span className={`badge ${STATUS_TONE[ship.status]}`}>{ship.status}</span> <span className="muted small">{[ship.origin_country, ship.bl_awb_no].filter(Boolean).join(' · ')}</span>
            <button className="mini" onClick={onShipClose} aria-label="선적 선택 해제">✕</button></div>
          <div className="small">지금 위치: {pos ? <a className="g-links" onClick={() => setSel(pos)}><span className="g-id">{pos}</span> {vis.get(pos)!.title}</a> : '없음'}</div>
          <div className="small muted">이어서 할 일: {MY_TURN[ship.status]?.what ?? '없음'}</div>
        </div>
      )}
      <table className="g-table g-mtable g-quick"><tbody>
        {t.quick ? (<>
          <tr><th>언제</th><td>{t.quick.when}</td></tr>
          <tr><th>누구에게</th><td>{t.quick.to}</td></tr>
          <tr><th>무엇을</th><td>{t.quick.what}</td></tr>
          <tr><th>어떻게</th><td>{t.quick.how}</td></tr>
        </>) : (<>
          <tr><th>언제</th><td>{t.mailIn ?? t.trigger ?? t.timing ?? ((pre.get(t.id) ?? []).length ? <>앞 업무({(pre.get(t.id) ?? []).join(', ')})가 끝나면</> : '-')}</td></tr>
          <tr><th>누가</th><td>{t.lane === 'me' ? '나' : laneName(t.lane, mode)}{t.lane !== 'me' && <span className="muted small"> · 내가 보낼 메일 없음, 상대 회신을 기다리는 단계</span>}</td></tr>
          {t.steps && <tr><th>할 일</th><td>{t.steps.slice(0, 3).join(' → ')}</td></tr>}
        </>)}
      </tbody></table>
      {tpl ? (
        <section className="g-tpl">
          <b>이메일 초안: {tpl.title} {tpl.prac ? PRAC : <span className="g-tag est">초안·추정</span>}</b>
          <Template id={t.template!} onContact={onContact} />
        </section>
      ) : <p className="muted small">이 단계는 보낼 메일 초안이 없습니다.</p>}
      <details className="g-more">
        <summary>자세히 보기 (체크리스트·예외·완료 기준)</summary>
        <table className="g-table g-mtable"><tbody>{rows.map(([label, v]) => <tr key={label}><th>{label}</th><td>{v}</td></tr>)}</tbody></table>
      </details>
    </article>
  );
}

// 연락처는 화면에서 한 번만 불러와 템플릿끼리 같이 씀 (팀원만 읽기 가능, 실패하면 null)
let contactsP: Promise<Contact[] | null> | null = null;
function useContacts() {
  const [list, setList] = useState<Contact[] | null | undefined>(undefined);
  useEffect(() => { void (contactsP ??= listContacts()).then(setList); }, []);
  return list;
}

function Template({ id, onContact }: { id: string; onContact: (cid?: number) => void }) {
  const t = TEMPLATES[id];
  const list = useContacts();
  const found = (t.rcpt ?? []).flatMap((r) => (list ?? []).filter((c) => c.org === r.org && c.role === r.role));
  const all = `제목: ${t.subject}\n\n${t.body}`;
  const [copied, setCopied] = useState<string | null>(null);
  const copyMail = (m: string) => { void navigator.clipboard.writeText(m); setCopied(m); setTimeout(() => setCopied(null), 1500); };
  return (
    <div className="g-tplbox">
      <div className="small">
        <span className="muted">받는 사람: </span>
        {found.length ? found.map((c) => (
          <span key={c.id} className="g-rcpt">{c.org} {c.role} · {c.name}{' '}
            <button className="link g-mail" title="연락처로 이동" onClick={() => onContact(c.id)}>{c.email ?? '연락처 보기'}</button>
            {c.email && <button className="mini" onClick={() => copyMail(c.email!)}>{copied === c.email ? '복사됨' : '이메일 복사'}</button>}</span>
        )) : <span className="muted">{t.to}{t.rcpt && list === null && ' (연락처를 불러오지 못했습니다)'} <button className="mini" onClick={() => onContact()}>연락처 보기</button></span>}
        {t.rcptEst && <span className="g-tag est">추정</span>}
        {t.cc && <span className="muted"> · 참조: {t.cc}</span>}
      </div>
      <pre>{all}</pre>
      <div className="g-tplbtns">
        <button className="mini" onClick={() => void navigator.clipboard.writeText(all)}>복사</button>
      </div>
    </div>
  );
}

// ── ② CONTACT & REFERENCE ──
const SCOPE: { lane: LaneId; scope: string; est?: boolean }[] = [
  { lane: 'hq', scope: '시즌오더 물량 소통·오더마감, 생산스케줄·출하 가능일, 출발지 정보·INV/PL, DAFT CO·원본 CO 발행. 본사 담당자별 담당 업무는 ' + NEED },
  { lane: 'samc', scope: '통관담당: 수입통관신고 / HS 코드문의: HS CODE 회신 / 원산지증명서 오류 확인' },
  { lane: 'fwd', scope: '일양: [신규부킹] 진행 여부 문의, 해상·항공 부킹, 적하보험(인보이스 요청), B/L·최종 스케줄, 선적 진행리스트 업데이트, 물류창고 이송, 포워더 청구서 / DHL·FedEx: 통관정보 제출 요청 메일, 배송' },
  { lane: 'lotte', scope: '창고입고일 조율, 최종 배차시간·배차차량번호·기사님 연락처. 재고양수도 진행(SJ그룹 → SJ키즈)' },
  { lane: 'acct', scope: '관부가세·관세법인·포워더·DHL 운송료 지급전표. 최종 선적서류 취합(메일 참조 요청)' },
];

function Reference({ mode, vis, onOpen, onContact }: { mode: Mode; vis: Map<string, Task>; onOpen: (id: string) => void; onContact: (cid?: number) => void }) {
  const files = new Map<string, string[]>();
  for (const t of vis.values()) for (const f of t.files ?? []) files.set(f, [...(files.get(f) ?? []), t.id]);
  return (
    <div className="g-ref">
      <h3>담당 주체별 업무 범위</h3>
      <table className="g-table"><tbody>{SCOPE.map((s) => <tr key={s.lane}><th>{laneName(s.lane, mode)}</th><td>{s.scope}</td></tr>)}</tbody></table>
      <h3 id="g-contacts-top">담당자 연락처 <span className="muted small">(팀원만 볼 수 있음)</span></h3>
      <ContactsTab />
      <h3>업무별 참고 파일</h3>
      <table className="g-table"><thead><tr><th>파일</th><th>쓰는 업무</th><th>저장 경로</th></tr></thead>
        <tbody>{[...files].map(([f, ids]) => (
          <tr key={f}><td>📎 {f}</td><td className="g-links">{ids.map((id) => <a key={id} onClick={() => onOpen(id)}>{id}</a>)}</td><td><span className="g-tag need">{NEED}</span></td></tr>
        ))}</tbody></table>
      <h3>자주 쓰는 이메일 템플릿</h3>
      <p className="muted small">{PRAC} 표시는 실제 주고받은 메일 형식을 따른 템플릿입니다. <span className="g-tag est">초안·추정</span> 표시는 엑셀의 전달 파일·요청 내용으로 만든 초안이므로 실제 쓰던 문구로 바꿔 주세요. ( ) 안은 그때그때 채우는 자리입니다.</p>
      <div className="g-tpls">{Object.entries(TEMPLATES).map(([id, t]) => <section key={id} className="g-stage"><b>{t.title} {t.prac ? PRAC : <span className="g-tag est">초안·추정</span>}</b><Template id={id} onContact={onContact} /></section>)}</div>
      <h3>용어 정리 · 인코텀즈 · 업무 사이트</h3>
      <TermsTab />
    </div>
  );
}
