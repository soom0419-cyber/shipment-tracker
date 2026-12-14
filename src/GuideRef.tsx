// 업무 가이드 > CONTACT & REFERENCE 의 용어·인코텀즈·연락처. 수입 인계서 엑셀 '용어정리'·'incoterms'·'연락처' 시트를 옮김.
// 연락처는 개인정보라 코드에 두지 않고 DB(contacts, 팀원만 읽기)에서 읽음.
import { useEffect, useState } from 'react';
import { listContacts, type Contact } from './api';

// ── 용어 ──
const PARTIES: [string, string?][] = [
  ['수출자 (Exporter)'], ['수입자 / 바이어 (Importer / Buyer)'], ['제조사 / 공급업체 (Factory / Supplier)'],
  ['포워더 (Forwarder)', '일양 익스프레스'], ['운송사 / 특송사 (DHL 등)', 'DHL'], ['관세사 (Customs Broker)', 'SAMC 관세법인'],
  ['선사 / 항공사 (Carrier)'], ['롯데물류센터', '재고양수도 진행: SJ그룹 → SJ키즈'],
];
const TERMS: [string, string][] = [
  ['Export / Import', '수출자 / 수입자'],
  ['Shipper / Consignee', '수출업체(물품을 보내는 대상) / 수입업체(물품을 받는 대상)'],
  ['NOTIFY', '수입업체의 화물을 통지받는 곳 (= Same as consignee)'],
  ['Buyer / Seller', '구매자(매수인) / 판매자(매도인)'],
  ['Factory / Supplier', '공장 / 공급업체'],
  ['Port of Loading (POL)', '화물을 배에 싣는 선적항'],
  ['Port of Discharge (POD)', '화물이 도착하는 도착항'],
  ['ETD / ETA', '배가 떠나는 출항예정일 / 배가 도착하는 입항예정일'],
  ['Vessel / Flight', '선박 / 항공편'],
  ['Booking', '예약'],
  ['B/L / AWB', '선하증권 / 운송장번호'],
  ['Invoice / Commercial Invoice / Packing List', '송장 / 상업송장 / 패킹리스트'],
  ['HS CODE', '상품마다 붙는 국제적인 분류번호. 이 번호에 따라 관세율·통관요건 등이 결정'],
  ['C/O', '원산지증명서'],
  ['FTA (Free Trade Agreement)', '자유무역협정: 협정을 맺은 국가끼리 관세를 낮추거나 없애주는 것'],
];
// 인코텀즈 2020 참조표(엑셀 이미지)를 옮김. 구간 0~10, cost/risk/ins = 매수인 부담이 시작되는 구간
const SEG = ['매도인 창고', '수출통관', '내륙운송(~항구)', '출발항 선측', '출발항 선박내', '해상/항공', '목적항 선박내', '목적항 선측', '수입통관', '내륙운송(~도착지)', '매수인'];
const INCO: { k: string; en: string; place: string; cost: number; risk: number; ins: number; sea?: boolean; d: string[] }[] = [
  { k: 'EXW', en: 'Ex Works', place: '인도 장소', cost: 1, risk: 1, ins: 1, d: ['매도인은 자신의 사업장에서 물품을 이용할 수 있도록 하는 책임만 집니다.', '해당 지점부터 목적지까지의 모든 위험은 매수인이 부담합니다.'] },
  { k: 'FCA', en: 'Free Carrier', place: '인도 장소', cost: 2, risk: 2, ins: 2, d: ['매도인은 매수인이 지정한 운송인의 관리하에 물품을 인도할 책임이 있습니다.', '위험은 적재가 완료되는 즉시 이전됩니다. 인도 장소는 매도인의 사업장 또는 합의된 다른 장소로 명시되어야 합니다.'] },
  { k: 'CPT', en: 'Carriage Paid To', place: '목적지', cost: 8, risk: 8, ins: 0, d: ['매도인은 합의된 인도 장소에서 운송인에게 물품을 인도하고 지정 목적지까지의 운송 비용을 부담합니다.', '위험은 인도 장소에서 이전되지만, 목적지까지의 운송 비용은 매도인이 부담합니다.'] },
  { k: 'CIP', en: 'Carriage & Insurance Paid To', place: '목적지', cost: 8, risk: 8, ins: 8, d: ['매도인은 합의된 인도 장소에서 운송인에게 물품을 인도하고, 지정 목적지까지의 운송비와 전위험 담보 보험료를 부담합니다.', '위험은 인도 장소에서 이전되지만, 목적지까지의 운송비와 보험료는 매도인이 부담합니다.', '예시에서는 목적지를 터미널(부두)로 설정하고 있습니다.'] },
  { k: 'DAP', en: 'Delivered at Place', place: '목적지', cost: 8, risk: 8, ins: 8, d: ['매도인은 합의된 장소에 도착한 운송수단 위에서 매수인이 처분할 수 있도록 물품을 인도합니다.', '매도인은 도착한 운송수단으로부터 물품을 하역하기 위해 적재 준비가 완료될 때까지 위험을 부담합니다.', '예시에서는 합의된 장소를 터미널(부두)로 설정하고 있습니다.'] },
  { k: 'DDP', en: 'Delivered Duty Paid', place: '목적지', cost: 10, risk: 10, ins: 10, d: ['매도인은 물품을 목적지까지 운송하고 관세를 납부하며, 물품을 매수인이 이용할 수 있도록 해야 합니다.', '위험은 합의된 목적지에서 양하 준비가 완료된 물품에 대해 매수인이 접근할 수 있게 되는 시점에 이전됩니다.'] },
  { k: 'DPU', en: 'Delivered at Place Unloaded', place: '목적지', cost: 10, risk: 10, ins: 10, d: ['매도인은 지정된 인도 장소(매수인의 사업장) 또는 목적지에서 물품을 하역하여 인도합니다.', '물품의 하역이 완료되는 즉시 위험이 이전됩니다.'] },
  { k: 'FAS', en: 'Free Alongside Ship', place: '선적항', cost: 3, risk: 3, ins: 3, sea: true, d: ['매도인은 선박 옆 터미널(부두)까지 물품을 인도할 책임이 있습니다. 이 시점부터는 위험 부담이 구매자에게 있습니다.'] },
  { k: 'FOB', en: 'Free On Board', place: '선적항', cost: 5, risk: 5, ins: 5, sea: true, d: ['매도인은 선박에 적재된 물품을 인도할 책임이 있습니다. 물품이 선박에 적재되는 즉시 위험이 이전됩니다.'] },
  { k: 'CFR', en: 'Cost & Freight', place: '목적항', cost: 6, risk: 4, ins: 4, sea: true, d: ['매도인은 지정된 목적항까지의 운송비를 부담하되, 수입 관세는 부담하지 않습니다.', '위험은 물품이 선박에 적재되는 즉시 이전됩니다.'] },
  { k: 'CIF', en: 'Cost, Insurance & Freight', place: '목적항', cost: 6, risk: 4, ins: 6, sea: true, d: ['매도인은 지정된 목적항까지의 보험료와 운임을 부담하되, 수입 관세는 부담하지 않습니다.', '물품이 선박에 적재되는 즉시 위험이 매수인에게 이전됩니다.'] },
];

export function TermsTab() {
  return (
    <div className="g-terms">
      <div className="banner note">★ 물품공급계약은 BOLLMAN ↔ SJ그룹이 체결했습니다. SJ KIDS는 BOLLMAN과 계약을 체결하지 않았습니다.</div>
      <h3>1. 수출입 업무의 주요 관계자</h3>
      <table className="g-table"><tbody>{PARTIES.map(([a, b]) => <tr key={a}><th>{a}</th><td>{b ?? ''}</td></tr>)}</tbody></table>
      <h3>2-1. 수출입 기본 용어</h3>
      <table className="g-table"><tbody>{TERMS.map(([a, b]) => <tr key={a}><th>{a}</th><td>{b}</td></tr>)}</tbody></table>
      <h3>2-2. 인코텀즈 (Incoterms® 2020)</h3>
      <p className="muted small">물품을 넘길 때 비용·위험·보험을 매도인(판매자)과 매수인(구매자) 중 누가 어디까지 지는지 정한 국제 규칙입니다. 칸 색이 진하면 매수인 부담입니다.</p>
      <div className="g-inco-wrap"><table className="g-inco">
        <thead><tr><th />{SEG.map((s) => <th key={s}>{s}</th>)}</tr></thead>
        <tbody>{INCO.map((c) => (
          <tr key={c.k}>
            <th><b>{c.k}</b><span>{c.en}</span><span className="muted">(지정 {c.place}){c.sea && ' · 해상 전용'}</span></th>
            {SEG.map((_, i) => (
              <td key={i}><i className={i >= c.cost ? 'b' : ''} title="비용" /><i className={`r ${i >= c.risk ? 'b' : ''}`} title="위험" /><i className={`n ${i >= c.ins ? 'b' : ''}`} title="보험" /></td>
            ))}
          </tr>
        ))}</tbody>
      </table></div>
      <div className="g-legend"><span><i />비용</span><span><i className="r" />위험</span><span><i className="n" />보험</span><span className="muted">회색 = 매도인, 색 = 매수인</span></div>
      <table className="g-table"><tbody>{INCO.map((c) => <tr key={c.k}><th>{c.k}</th><td>{c.d.map((x) => <div key={x}>{x}</div>)}</td></tr>)}</tbody></table>
      <p className="muted small">* 이 인코텀즈 참조표는 해석을 위한 자료일 뿐이며, 완전한 정의는 ICC에서 확인할 수 있습니다. FAS·FOB·CFR·CIF는 해상 운송 및 내륙수로 운송에만 적용됩니다. FCA는 인도 장소가 (a) 매도인 사업장 / (b) 그 밖의 지정 장소인 두 경우가 있고, CIF·CIP는 매도인이 운송보험을 부담합니다.</p>
      <h3>2-3. 운송 방식</h3>
      <table className="g-table"><tbody>
        <tr><th>SEA</th><td>해상. LCL(Less than Container Load): 컨테이너 일부만 사용, 소량 화물(15 CBM 미만) / FCL(Full Container Load): 컨테이너 단독 사용, 대량 화물(15~20 CBM 이상)</td></tr>
        <tr><th>AIR</th><td>항공</td></tr>
        <tr><th>DHL / 특송</th><td>특송 (DHL 등)</td></tr>
      </tbody></table>
      <h3>업무 사이트</h3>
      <table className="g-table"><tbody>
        <tr><th><a href="https://unipass.customs.go.kr/csp/index.do" target="_blank" rel="noreferrer">UNI-PASS (관세청)</a></th><td>수출 선적일자 확인, 수입 입항 후 진행상황 확인 (화물진행정보 비로그인 조회 가능)</td></tr>
        <tr><th><a href="https://mydhl.express.dhl/kr/ko/home.html" target="_blank" rel="noreferrer">MyDHL</a></th><td>운송 내역 조회(운송 Tracking), 비회원 조회 가능</td></tr>
      </tbody></table>
      <p className="muted small">로그인 정보·계정번호는 이 화면에 두지 않습니다. 원본 인계서 엑셀을 확인하세요.</p>
    </div>
  );
}

export function ContactsTab() {
  const [list, setList] = useState<Contact[] | null | undefined>(undefined);
  useEffect(() => { void listContacts().then(setList); }, []);
  if (list === undefined) return <p className="muted">불러오는 중…</p>;
  if (list === null) return <div className="banner note">연락처 표가 아직 없습니다. Supabase에서 013_contacts.sql과 연락처 입력 SQL을 실행해 주세요.</div>;
  const orgs = [...new Set(list.map((c) => c.org))];
  return (
    <div className="g-contacts">
      {orgs.map((o) => (
        <section key={o}>
          <h3>{o}</h3>
          <table className="g-table"><thead><tr><th>구분</th><th>담당자</th><th>전화번호</th><th>메일주소</th></tr></thead>
            <tbody>{list.filter((c) => c.org === o).map((c) => (
              <tr key={c.id} id={`contact-${c.id}`}><td>{c.role}</td><td>{c.name}</td>
                <td>{c.phone && <a href={`tel:${c.phone}`}>{c.phone}</a>}</td>
                <td>{c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}</td></tr>
            ))}</tbody></table>
        </section>
      ))}
      {!list.length && <p className="muted">등록된 연락처가 없습니다.</p>}
    </div>
  );
}
