// 업무 가이드 데이터: 수입 인계서 엑셀('수입업무흐름(포워더운송)'·'수입업무흐름(페덱스 및 특송)' 시트)을 업무 단위로 나눈 것.
// 원칙: 엑셀에 있는 내용만 그대로 적는다. 엑셀에 없는 칸은 비워 두면 화면에 '확인 필요'로 나온다.
// 엑셀에서 바로 읽히지 않고 흐름상 추론한 칸은 est 에 이름을 넣어 '추정' 표시를 붙인다.
// 공개 저장소이므로 사람 이름·연락처는 넣지 않는다(연락처는 DB). 담당은 역할로만 적는다.
// 2026-12 보강: 엑셀에 없지만 실제 선적 메일 흐름에서 확인한 내용은 prac 에 칸 이름을 넣어 '실무' 표시를 붙인다
// (prac: true 면 업무 전체가 실무 메일 기준). mailIn 은 "이 메일이 오면 시작"(보낸 쪽 역할 + 제목 키워드).
// 선적 건별 수량·번호·사람 이름은 넣지 않는다.

export type Mode = 'fwd' | 'dhl';
export type LaneId = 'hq' | 'me' | 'samc' | 'fwd' | 'lotte' | 'acct';
export type Kind = 'me' | 'hq' | 'dept' | 'ext' | 'ok';

export const MODE_LABEL: Record<Mode, string> = { fwd: '포워더 운송 (해상·항공)', dhl: 'DHL·FedEx 특송' };
export const LANES: { id: LaneId; label: (m: Mode) => string }[] = [
  { id: 'hq', label: () => '글로벌(호주 본사)' },
  { id: 'me', label: () => '사업부(나)' },
  { id: 'samc', label: () => 'SAMC 관세법인' },
  { id: 'fwd', label: (m) => (m === 'dhl' ? 'DHL·FedEx(특송사)' : '일양 익스프레스(포워더)') },
  { id: 'lotte', label: () => '롯데물류' },
  { id: 'acct', label: () => '사업지원실(전표)' },
];
export const PHASES = ['오더(발주)', '물품정보 확인', '생산·운송예약', '운송출발·FTA', '입항·통관', '국내운송·입고', '정산'];
export const KIND: Record<Kind, string> = {
  me: '직접 수행', hq: '본사 요청', dept: '타 부서 전달', ext: '외부 협력사 요청', ok: '최종 확인·승인',
};

export interface Branch { label: string; to: string[] }   // to: 앞에서부터 지금 보기에 있는 첫 업무로 연결
export interface Task {
  id: string; title: string; phase: number; lane: LaneId; kind?: Kind; modes?: Mode[];
  branches?: Branch[];          // 있으면 의사결정(분기) 노드
  next?: string[];
  par?: string;                 // 병렬 진행 설명
  purpose?: string; trigger?: string; timing?: string;
  steps?: string[]; star?: string[];   // star: 엑셀의 ★ 주의 문구
  owner?: string; target?: string; collab?: string;
  files?: string[]; mail?: string; checks?: string[];
  output?: string; store?: string; done?: string; issue?: string;
  template?: string;
  raci?: Partial<Record<LaneId, 'R' | 'A' | 'C' | 'I'>>;
  est?: (keyof Task)[];
  mailIn?: string;              // 이 메일이 오면 시작: 보낸 쪽 + 제목·본문 키워드
  quick?: { when: string; to: string; what: string; how: string };   // 카드를 누르면 먼저 보이는 요약: 언제·누구에게·무엇을·어떻게
  prac?: true | (keyof Task)[]; // 실무 메일 기준으로 보강한 칸
}

const FWD: Mode[] = ['fwd'];
const DHL: Mode[] = ['dhl'];

export const TASKS: Task[] = [
  // 1. 오더(발주)
  { id: 'T01', title: '시즌오더 물량 소통', phase: 0, lane: 'me', kind: 'hq', next: ['T02'],
    steps: ['글로벌(호주)과 시즌오더 물량 소통', '아이템 사진 및 정보 수취'],
    owner: '사업부(나)', target: '글로벌(호주)', output: '아이템 사진 및 정보', raci: { me: 'R', hq: 'C' } },
  { id: 'T02', title: '오더마감', phase: 0, lane: 'hq', kind: 'hq', next: ['T03'],
    steps: ['글로벌에서 시즌오더 물량 확정(오더마감)'], owner: '글로벌(호주)', raci: { hq: 'R', me: 'I' } },
  { id: 'T03', title: '오더리스트 작성 (오더확정 서류)', phase: 0, lane: 'me', kind: 'me', next: ['T04'],
    trigger: '글로벌 오더마감', steps: ['시즌오더 물량 확정에 따라 오더확정 서류(오더리스트) 작성'],
    owner: '사업부(나)', output: '오더리스트', raci: { me: 'R', hq: 'I' }, est: ['trigger'] },

  // 2. 물품정보 확인
  { id: 'T04', quick: { when: '시즌 오더 확정 후, 수입 전', to: 'SAMC 관세법인 HS 코드문의 담당', what: '품목 정보 엑셀', how: '새 메일, 엑셀에 HS CODE 기재해 회신 요청' }, title: 'HS CODE 확인 요청', phase: 1, lane: 'me', kind: 'ext', next: ['T05'], template: 'hs',
    purpose: '수입 물품의 HS CODE(관세율·통관요건 결정 번호) 확인',
    steps: ['HS CODE를 확인할 수 있는 기재사항들이 적힌 엑셀파일 작성', 'SAMC 관세법인에 물량정보 전달'],
    checks: ['◈ 물품의 정보가 들어갔는지', '의류: 편물 + 비편물 구분', '의류(일부): 여성 + 남성 구분', '동식물로 생산된 물품인지 확인 (종)'],
    owner: '사업부(나)', target: 'SAMC 관세법인 (HS 코드문의 담당)', files: ['물량정보 엑셀(HS CODE 확인용)'],
    mail: 'SAMC 관세법인 HS 코드문의 담당 (연락처 탭)', raci: { me: 'R', samc: 'C' } },
  { id: 'T05', title: 'HS CODE 회신', phase: 1, lane: 'samc', kind: 'ext', next: ['T06'],
    steps: ['관세법인이 엑셀파일상 HS-CODE를 기재하여 회신'], owner: 'SAMC 관세법인', target: '사업부(나)',
    output: 'HS CODE가 기재된 엑셀파일', done: 'HS CODE 기재 엑셀 회신 수취', raci: { samc: 'R', me: 'I' }, est: ['done'] },

  // 3. 생산·운송예약
  { id: 'T06', title: '생산스케줄 소통 · 출하 가능일 안내', phase: 2, lane: 'hq', kind: 'hq', next: ['P01'],
    steps: ['글로벌이 생산스케줄 소통 및 출하 가능일 안내', '사업부(나)는 생산스케줄 소통'],
    owner: '글로벌(호주)', target: '사업부(나)', raci: { hq: 'R', me: 'C' } },
  { id: 'P01', quick: { when: '본사 출하 준비 메일(ready for shipment)이 오면 바로', to: '본사 출하 담당 (영어)', what: 'PL 승인 + 운송 방식(AIR/SEA), FTA 건이면 COO 발행 요청', how: '본사 메일에 전체 답장, 기존 참조 그대로' }, title: '출하 준비 메일 · PL 승인 회신', phase: 2, lane: 'me', kind: 'ok', next: ['D1'], template: 'approve', prac: true,
    mailIn: '본사 출하 담당 · 제목 "… BULK SHIPMENT // … // EX (출발국)", 본문 "ready for shipment", "confirm your approval"',
    purpose: '본사가 보낸 패킹리스트(PL)와 요약표(SO·수량·카톤·CBM·운송 방식)를 승인하고 운송 방식을 정해 회신',
    steps: ['PL·요약표 확인', '운송 방식(해상/항공) 정하기 (◇ 운송 방식 선택)', '본사 메일에 전체 답장으로 승인·운송 방식 회신', '쉽먼트 트래커에 "선적 예정" 행 만들기'],
    checks: ['PL 수량이 그 SO의 발주 수량보다 많지 않은지 (바잉 마스터파일)', '해상은 출항부터 출고 가능까지 약 60일, 항공은 약 21일: 출고월을 못 맞추면 항공', '아이코닉은 대부분 해상, 해상은 가급적 20ft 단독', '따로 떨어진 소량 PL이 있으면 같은 품목 박스에 합칠지', 'FTA 적용 출발국(EU 외)이면 원산지증명서 발행도 같이 요청'],
    owner: '사업부(나)', target: '글로벌(호주) 출하 담당', mail: '본사 메일에 전체 답장 (기존 참조 그대로, 영어)',
    files: ['Packing list (PL)', '출하 요약표'], done: '승인 회신을 보냈고, 쉽먼트 트래커에 "선적 예정" 행을 만듦',
    issue: '승인이 늦으면 포워더 부킹도 같이 늦어짐. 소량 분리 요청은 현지 사정으로 안 될 수 있음(같은 짐에 넣고 스티커로 표시해 보내기도 함)',
    raci: { me: 'R', hq: 'C' } },
  { id: 'D1', title: '운송 방식 선택', phase: 2, lane: 'me',
    branches: [{ label: '해상·항공', to: ['T07'] }, { label: '특송(DHL·FedEx)', to: ['T08D'] }],
    steps: ['해상/항공 운송 선택 (엑셀: 해상·항공은 포워더 운송, 특송은 페덱스 및 특송 흐름)'], owner: '사업부(나)' },
  { id: 'T07', title: '출발지 → 일양 부킹 접수', phase: 2, lane: 'fwd', kind: 'ext', modes: FWD, next: ['T08'], prac: ['steps', 'issue'],
    steps: ['출발지(본사 출하 담당)가 일양에 부킹을 먼저 넣음', '일양 항공팀 또는 해상팀이 사업부(나)에게 진행 여부를 물음 (T08)'],
    issue: '출발지 부킹 없이 사업부(나)가 직접 요청해야 하는 건도 있음: 이때는 엑셀 원래 흐름대로 INV·PL·인코텀즈 조건을 담아 부킹 요청 (아래 "포워더 부킹 요청" 템플릿)',
    files: ['Packing list (PL)', 'Invoice (INV)'], owner: '글로벌(호주) 출하 담당 → 일양 익스프레스(포워더)', target: '사업부(나)', raci: { hq: 'R', fwd: 'R', me: 'I' } },
  { id: 'T08', quick: { when: '일양 [신규부킹] 메일이 오면, PL과 수량 대조 후', to: '일양 항공팀 또는 해상팀', what: '진행 회신 (수량이 다르면 먼저 본사에 확인)', how: '일양 메일에 전체 답장' }, title: '일양 [신규부킹] 진행 여부 회신', phase: 2, lane: 'me', kind: 'ext', modes: FWD, next: ['T09'], template: 'bookingReply', prac: true,
    mailIn: '일양 항공팀·해상팀 · 제목 "[신규부킹] 헬렌 수입 / … 진행 여부 확인 요청의 건 / N cartons - N pcs" (답이 없으면 "#회신요망"이 붙어 다시 옴)',
    purpose: '일양이 받은 부킹이 승인한 PL과 같은지 확인하고 진행을 회신',
    steps: ['부킹 메일의 카톤 수·수량을 본사 최신 PL과 대조', '운송 방식이 P01에서 정한 것과 같은지 확인', '같으면 일양에 전체 답장으로 진행 회신, 다르면 먼저 본사에 확인'],
    checks: ['카톤 수와 수량이 본사 최신 PL과 같은지', '운송 방식이 승인 때 정한 것과 같은지', '받는 사람이 다른 담당이고 나는 참조로만 들어와 있지 않은지 (놓치기 쉬움)'],
    owner: '사업부(나)', target: '일양 익스프레스 해상 또는 항공 담당', mail: '일양 부킹 메일에 전체 답장 (연락처 탭)',
    done: '일양에 진행 회신을 보냈고, 트래커 상태를 "부킹 완료"로 바꿈',
    issue: '수량이 다르면 진행 회신 전에 본사에 빠진 품목이 있는지 묻고 수정 요약표를 받음 (템플릿 "부킹 수량이 다를 때")',
    raci: { me: 'R', fwd: 'C', hq: 'C' } },
  { id: 'T09', title: '운송 부킹 · 적하보험 가입', phase: 2, lane: 'fwd', kind: 'ext', modes: FWD, next: ['T09I', 'T10'], prac: ['mailIn'],
    mailIn: '일양 · "보험가입을 원하시면 commercial invoice 전달 부탁" (보낼 시간도 같이 정해 옴)',
    steps: ['PL 파일로는 물량정보 확인 후 운송 부킹 진행', 'INV 파일로는 적하보험 가입 진행'], files: ['PL', 'INV'],
    owner: '일양 익스프레스(포워더)', raci: { fwd: 'R', me: 'I' }, est: ['owner'] },
  { id: 'T09I', quick: { when: '일양 보험 인보이스 요청 메일이 오면, 정한 시간 안에', to: '일양 담당', what: '커머셜 인보이스', how: '일양 메일에 전체 답장, 인보이스 첨부' }, title: '적하보험용 인보이스 전달', phase: 2, lane: 'me', kind: 'ext', modes: FWD, template: 'insurance', prac: true,
    mailIn: '일양 · "보험가입을 원하시면 commercial invoice 전달 부탁"',
    steps: ['일양이 정한 시간 안에 그 건의 커머셜 인보이스를 전체 답장으로 보냄'], files: ['INV'],
    owner: '사업부(나)', target: '일양 익스프레스(포워더)', done: '일양에 인보이스를 보냄', raci: { me: 'R', fwd: 'I' } },
  { id: 'T08D', title: '특송 운송 예약', phase: 2, lane: 'me', kind: 'ext', modes: DHL, next: ['D2'],
    star: ['수출자 또는 수입자가 인코텀즈 조건에 따라 예약 진행'],
    steps: ['인코텀즈 조건에 따라 예약 주체가 정해짐'], owner: '인코텀즈 조건에 따라 수출자(글로벌) 또는 수입자(사업부)', raci: { me: 'R', hq: 'R' } },

  // 4. 운송출발·FTA
  { id: 'T10', title: '최종 스케줄 · 선하증권(B/L) 수취', phase: 3, lane: 'fwd', kind: 'ext', modes: FWD, next: ['T11'],
    steps: ['일양(포워더)에서 최종 스케줄 및 선하증권 B/L 전달'], owner: '일양 익스프레스(포워더)', target: '사업부(나)',
    mailIn: '일양 · 최종 HAWB(또는 B/L)·도착 예정 안내 / "[SJ그룹/일양] 헬렌 / 선적 진행리스트 업데이트 안내"(출항일·도착일·물류 예상 입고일)',
    star: ['진행리스트 맨 앞 번호는 일양 쪽 번호라 트래커 차수와 다름. 차수는 늘 트래커 기준'],
    done: '트래커에 B/L·HAWB 번호, 출항일, 입항 예정일, 물류 입고일(협의)을 넣고 상태를 "운송 중"으로', prac: ['mailIn', 'star', 'done'],
    files: ['B/L'], raci: { fwd: 'R', me: 'I' } },
  { id: 'T11', quick: { when: '본사 인보이스·최종 PL·B/L이 오면', to: '다른 점이 있을 때만 본사 출하 담당 (영어)', what: '정정 요청 (품번·컬러·수량·단가 콕 집어)', how: '본사 메일에 전체 답장, 맞으면 회신 없이 마스터파일 입력' }, title: '서류대사 (인보이스·PL·B/L 대조)', phase: 3, lane: 'me', kind: 'ok', modes: FWD, next: ['D2'], owner: '사업부(나)', template: 'invfix',
    prac: ['mailIn', 'purpose', 'steps', 'checks', 'target', 'store', 'done', 'issue'],
    mailIn: '본사 출하 담당 · 인보이스 번호가 든 요약표와 인보이스(PDF, 스캔본 많음)·최종 PL(엑셀) / 해상은 B/L이 든 "final handover", 항공은 MAWB·항공편 안내',
    purpose: '본사 인보이스·PL·B/L(AWB)이 발주·시즌 단가와 맞는지 확인하고 입고 마스터파일에 입력',
    steps: ['인보이스·PL·B/L(또는 AWB)을 시즌 폴더 안 차수 폴더에 저장', 'PL과 인보이스 수량을 한 줄씩 대조하고 "입고 마스터파일" 탭에 입력', '발주 수량, 시즌 단가와 비교', '다른 점이 있으면 본사에 정정 요청'],
    checks: ['수량: PL·인보이스·발주 수량이 같은지', '단가: 시즌 단가와 같은지', 'HS(HTS) 코드가 빠진 품목이 없는지', 'B/L별 인보이스: 인보이스 한 장이 여러 B/L로 나뉘지 않았는지 (나뉘면 B/L별 재발행 요청)', '더스트백, GWP, 수선 부자재는 상품에서 빼고 보기'],
    target: '다른 점이 있을 때만 글로벌(호주) 출하 담당 (전체 답장, 품번·컬러·수량·단가를 콕 집어)', store: '시즌 폴더 안 차수 폴더',
    done: '차수 폴더에 세 서류가 있고, 마스터파일 입력이 끝났고, 다른 점이 없거나 정정본을 받음',
    issue: '스캔본 PDF는 숫자를 옮기다 틀리기 쉬워 수량·단가는 두 번 봄. 정정본이 오기 전엔 다음 단계로 넘어가지 않음. 회신 요청 후 영업일 2일이 지나면 리마인드, 출하 예정일이 영업일 2일 지났는데 서류가 없으면 선적됐는지 물음',
    raci: { me: 'R', hq: 'C' } },
  { id: 'D2', title: 'EU 출발 물품인가?', phase: 3, lane: 'me', par: 'FTA 서류는 운송과 동시에 진행',
    branches: [{ label: 'YES: 인보이스 내 수출자 문구로 FTA 적용', to: ['T15D', 'T15'] }, { label: 'NO: 별도 원산지증명서 필요', to: ['T12'] }],
    star: ['EU는 인보이스 내 수출자 문구로 FTA 적용 가능 / 그 외 국가는 별도 원산지증명서 서류 필요'], owner: '사업부(나)' },
  { id: 'T12', quick: { when: '본사 초안 COO 메일이 오면', to: 'SAMC 관세법인', what: '초안 CO + B/L(AWB)·INV·PL', how: '새 메일로 오류 확인 요청' }, title: 'DAFT CO 오류 확인 요청', phase: 3, lane: 'me', kind: 'ext', next: ['D3'], template: 'co', par: '운송과 병렬',
    trigger: '▣ FTA 서류 요청 → 글로벌이 DAFT CO 파일 전달',
    mailIn: '본사 출하 담당 · "Could you please review attached draft COO and confirm back?" + 초안 COO 첨부', prac: ['mailIn', 'checks', 'issue'],
    checks: ['품목, HS 코드, 수량이 인보이스와 같은지', '날짜와 서명란이 맞는지'],
    issue: '출하 승인(P01) 때 COO 발행 요청을 빠뜨리는 것, 관세법인 확인 없이 본사에 바로 OK를 주는 것',
    steps: ['글로벌에서 DAFT CO 파일 수취', 'SAMC 관세법인에 DAFT CO 파일과 선적서류 전달', '원산지증명서 서류의 오류내역이 있는지 메일로 확인 요청'],
    files: ['DAFT CO 파일', 'B/L 서류(포워더) 또는 AWB 운송장(특송)', 'INV', 'PL'],
    owner: '사업부(나)', target: 'SAMC 관세법인', mail: 'SAMC 관세법인 (연락처 탭)', raci: { me: 'R', hq: 'C', samc: 'C' } },
  { id: 'D3', title: 'CO 수정사항이 있는가?', phase: 3, lane: 'samc',
    branches: [{ label: 'YES: 수정사항 안내', to: ['T13'] }, { label: 'NO: 문제없음(FTA 활용 가능) 안내', to: ['T13'] }],
    steps: ['관세법인이 내용 확인 후 수정사항 안내 또는 문제없음(FTA 활용 가능) 안내'], owner: 'SAMC 관세법인' },
  { id: 'T13', quick: { when: 'SAMC가 초안 CO 확인 회신을 주면', to: '본사 출하 담당 (영어)', what: '수정 요청 또는 원본 발행 요청', how: '본사 초안 COO 메일에 전체 답장' }, title: '수정 및 원본 CO 발행 요청', phase: 3, lane: 'me', kind: 'hq', next: ['T14'],
    steps: ['글로벌에 수정 및 원본 CO 발행 요청'], owner: '사업부(나)', target: '글로벌(호주)', template: 'coReply',
    mailIn: 'SAMC 관세법인 · 초안 CO 확인 회신 (수정사항 또는 문제없음)', prac: ['mailIn'], raci: { me: 'R', hq: 'C' } },
  { id: 'T14', title: '원본 CO 발행', phase: 3, lane: 'hq', kind: 'hq', next: ['T14B'],
    steps: ['글로벌이 원본 CO 발행 후 전달'], owner: '글로벌(호주)', files: ['원본 CO'], raci: { hq: 'R', me: 'I' } },
  { id: 'T14B', template: 'coOrig', quick: { when: '본사 원본 CO가 오면', to: 'SAMC 관세법인', what: '원본 CO', how: '통관 요청 메일 스레드에 회신하거나 새 메일로 전달' }, title: '원본 C/O 수취 · 관세법인 전달', phase: 3, lane: 'me', kind: 'ext', next: ['T16'],
    steps: ['원본 C/O 수취', 'SAMC 관세법인에 원본 CO 파일 전달'], files: ['원본 CO 파일'],
    owner: '사업부(나)', target: 'SAMC 관세법인', output: '관세법인에 원본 CO 전달 완료', raci: { me: 'R', samc: 'I' } },

  // 5. 입항·통관
  { id: 'T15D', template: 'courierFwd', quick: { when: '특송사 통관정보 제출 메일이 오면', to: 'SAMC 관세법인', what: '특송사 메일 첨부 + 본사 INV·PL·CO', how: '특송사 메일을 전달, 같은 운송장 번호 서류인지 확인' }, title: '특송사 통관정보 제출 메일 → 관세법인 전달', phase: 4, lane: 'me', kind: 'ext', modes: DHL, next: ['T15'],
    trigger: 'DHL에서 "수입 화물 통관 정보 제출 요청" 메일 수취',
    mailIn: 'DHL·FedEx · "수입 (화물) 통관 정보 제출 요청/안내" (FedEx는 온라인 제출 창이 발송일부터 15일간 열림). 그 전에 본사가 "dispatched … invoice, packing list, AWB and COO" 메일로 운송장 번호를 보냄',
    checks: ['특송사 메일 첨부(운송장·인보이스)와 본사가 보낸 인보이스·PL·CO가 같은 운송장 번호의 서류인지', '특송사 메일이 다른 담당 앞으로 왔으면 전달받았는지'],
    issue: '비슷한 시기의 다른 특송 서류를 붙이면 관세법인이 "보낸 서류가 다른 건"이라며 다시 요청함 → 운송장 번호로 서류를 다시 맞춰 보냄',
    prac: ['mailIn', 'checks', 'issue'],
    star: ['메일로 수입화물에 대한 정보제출 메일 수취'],
    steps: ['DHL 메일(첨부: HWB·EWB 운송장, INV PDF) 확인', '첨부파일 포함 관세법인으로 메일 전달', '추가 전달파일: 글로벌 전달 INV, PL / 원산지증명서 CO (있는 경우)'],
    files: ['특송사(DHL·FedEx) 메일 첨부파일', '글로벌 전달 INV, PL', '원산지증명서 CO (있는 경우)'],
    owner: '사업부(나)', target: 'SAMC 관세법인', raci: { me: 'R', fwd: 'C', samc: 'I' } },
  { id: 'T15', title: 'UNI-PASS 화물 진행 조회', phase: 4, lane: 'me', kind: 'me', next: ['D4'],
    steps: ['국가관세종합정보시스템(UNI-PASS) 접속, 비로그인 조회 가능', '화물진행정보 → "M B/L - H B/L" 선택 → 운송장번호 입력 → 연도 선택 → 조회'],
    star: ['입항되면 정보 조회가 가능 (DHL 건도 동일하게 조회 가능)'],
    owner: '사업부(나)', collab: '선적 관리 앱의 관세청 자동 연동(입항일·통관 상태)과 같이 확인', raci: { me: 'R' }, est: ['collab'] },
  { id: 'D4', title: '통관 신고 시점', phase: 4, lane: 'me',
    branches: [{ label: '방법1: 도착스케줄 기준 사전 고지', to: ['T16'] }, { label: '방법2: 입항 후 진행', to: ['T16'] }],
    steps: ['방법1. 포워더에서 안내해준 도착스케줄 기준으로 관세법인 측에 통관신고 진행 예정일을 미리 고지', '방법2. 입항되면 관세법인 측에 통관신고 진행'],
    owner: '사업부(나)' },
  { id: 'T16', quick: { when: '일양 도착 예정 안내를 받았을 때 또는 입항 확인 후', to: 'SAMC 통관담당 + 통관팀 공용 주소, 참조 사업지원실', what: 'HAWB 또는 B/L, PL, INV, FTA 건이면 원본 CO', how: '새 메일, 제목 [SJ] 헬렌_출발국_CTNS_PCS_운송방식_BL_N일 통관예정' }, title: '관세법인 통관 진행 요청', phase: 4, lane: 'me', kind: 'ext', next: ['T17'], template: 'customs',
    steps: ['관세법인에 통관신고 진행 메일 발송 (방법1 또는 방법2)'],
    mailIn: '일양 · 도착 예정 안내(방법1), 또는 UNI-PASS·트래커에서 입항 확인(방법2)',
    checks: ['첨부가 이 건의 서류인지: HAWB나 B/L, PL, 인보이스, FTA 적용 건이면 원본 CO', '제목이 실제 형식인지: [SJ] 헬렌_출발국_카톤수CTNS_수량PCS_운송방식_B/L번호_N일 통관예정', '본문에 FTA 적용 여부와 인코텀즈 조건(지금 건들은 FOB)을 적었는지', '받는 사람: 관세법인 통관담당과 통관팀 공용 주소, 참조: 사업지원실'],
    done: '관세법인이 접수했다고 답함',
    issue: '통관 이슈는 T17 "예외 상황·대응" 참고. 다른 건의 서류를 붙이거나 FTA 여부를 빼먹으면 관세법인이 다시 물어 옴',
    prac: ['mailIn', 'checks', 'done', 'issue'],
    star: ['메일 전달 시 사업지원실 참조 요청: 최종 선적서류 취합을 위해 필요합니다. 다른 소통 시에는 별도로 전달하셔도 됩니다.'],
    owner: '사업부(나)', target: 'SAMC 관세법인 (통관담당)', collab: '사업지원실 (메일 참조)', mail: 'SAMC 관세법인 통관담당 (연락처 탭), 참조: 사업지원실',
    raci: { me: 'R', samc: 'C', acct: 'I' } },
  { id: 'T17', quick: { when: 'SAMC가 검사·검역 또는 서류 재확인을 안내하면', to: 'SAMC 관세법인 (서류가 없으면 본사)', what: '맞는 선적서류 다시 + 바뀐 일정 확인', how: 'SAMC 메일에 전체 답장' }, title: '수입통관신고 · 필증 발행', phase: 4, lane: 'samc', kind: 'ext', next: ['T18', 'G1', 'I1'],
    steps: ['관세법인이 수입통관신고', '전달파일: 관세법인 청구서, 수입신고필증, 납부영수증'],
    files: ['관세법인 청구서', '수입신고필증', '납부영수증'], owner: 'SAMC 관세법인', target: '사업부(나), 사업지원실',
    mailIn: 'SAMC 관세법인 · 청구서·수입신고필증·납부영수증 / 이슈 때 "관리대상화물 지정, 세관검사장 반입, 식물검역 예정" 또는 "선적서류 재확인 부탁"',
    issue: '통관 이슈 대응 (사업부(나) 할 일): ① 검사·검역 안내가 오면 통관이 며칠 늦어지는지, 물류 입고 예정일이 바뀌는지 확인 → 트래커 날짜 고치고 롯데·영업에 알릴지 판단 (식물 소재 제품은 식물검역으로 하루 이상 늦어질 수 있음) ② 서류 불일치·재확인 요청이 오면 관세법인 메일에 전체 답장으로 맞는 서류(AWB·B/L, INV, PL, CO) 다시 보내고, 없는 서류는 본사에 요청 ③ 끝 기준: 수입신고필증 발행',
    template: 'customsIssue', prac: ['mailIn', 'issue'],
    raci: { samc: 'R', me: 'I', acct: 'I' } },
  { id: 'T18', title: '관부가세 납부 · 지급전표 작성', phase: 4, lane: 'acct', kind: 'dept', par: '국내운송과 병렬',
    issue: '청구서·필증이 사업부(나)에게만 왔으면 사업지원실에 전달 (전표는 사업지원실이 작성)', prac: ['issue'],
    steps: ['관부가세 납부 및 업체 지급전표 작성', '관부가세 지급전표: 수입신고필증 및 납부영수증', '관세법인 지급전표: 관세법인 청구서'],
    files: ['관세법인 청구서', '수입신고필증', '납부영수증'], owner: '사업지원실', raci: { acct: 'R', me: 'I' } },

  // 6. 국내운송·입고
  { id: 'I1', title: '입고서류 엑셀 작성 (인보이스 등록·택파일·출고 스케쥴)', phase: 5, lane: 'me', kind: 'me', modes: FWD, next: ['I2', 'I3'], prac: true,
    trigger: '통관 진행 중이고 물류 입고일(협의)이 정해졌을 때', par: '통관과 병렬',
    steps: ['바잉 마스터파일 "입고서류" 탭 1) 인보이스 등록 엑셀을 인보이스마다 하나씩 저장 (ERP 등록용, 물류에는 보내지 않음)', '2) 택파일을 B/L 단위로 저장하고, 별도 시트에 입고 마스터파일의 해당 차수 내용 복사', '3) 출고 스케쥴 표 준비 (롯데 메일 본문용)'],
    checks: ['더스트백·GWP 등 상품이 아닌 것은 인보이스 엑셀에서 뺐는지', '인보이스 엑셀 금액 합계가 인보이스와 같은지'],
    owner: '사업부(나)', files: ['인보이스 등록 엑셀', '택발행파일', '출고 스케쥴'], store: '시즌 폴더 안 차수 폴더', raci: { me: 'R' } },
  { id: 'I2', quick: { when: '통관 진행 중, 물류 입고일(협의)이 정해지면', to: '롯데물류 (GWP·더스트백 있으면 담당 추가)', what: '인보이스, PL, B/L 원본, 택발행파일 + 출고 스케쥴 표·트래커 캡처', how: '새 메일, 제목 [시즌] [차수] 입고서류 (B/L) // …' }, title: '롯데물류 입고서류 공유 메일', phase: 5, lane: 'me', kind: 'ext', modes: FWD, next: ['T19'], template: 'lotte', prac: true,
    steps: ['롯데물류에 메일: 인보이스, PL, B/L 원본, 택발행파일 첨부', '본문에 출고 스케쥴 표와, 해당 차수에 빨간 네모를 친 트래커 캡처', 'GWP가 같이 오면 GWP 담당, 더스트백이 같이 오면 더스트백 담당을 받는 사람에 추가하고 더스트백 코드·수량은 별도 표로'],
    checks: ['제목 형식: [시즌] [차수] 입고서류 ([B/L 번호]) // [선적국] [운송방식] [카톤수]ctns, [수량]pcs // [비고]', '트래커 캡처에 빨간 네모를 쳤는지', 'GWP·더스트백 담당을 추가했는지 (연락처 탭)'],
    owner: '사업부(나)', target: '롯데글로벌로지스(물류)', files: ['INV', 'PL', 'B/L 원본', '택발행파일', '트래커 캡처'], done: '롯데에 입고서류 메일을 보냄', raci: { me: 'R', lotte: 'I' } },
  { id: 'I3', title: 'ERP 입고 예정 등록', phase: 5, lane: 'me', kind: 'me', modes: FWD, prac: true, par: '롯데 메일과 병렬',
    timing: '물류 입고일(협의) 1주일쯤 전',
    steps: ['ERP에 인보이스(입고 예정 상품) 등록', 'B/L 안에 인보이스가 여러 장이면 인보이스마다 따로 등록'], files: ['인보이스 등록 엑셀'],
    owner: '사업부(나)', done: 'ERP 등록 완료', raci: { me: 'R' } },
  { id: 'G1', title: '수입신고필증 발행 확인', phase: 5, lane: 'me', kind: 'ok', next: ['T19', 'T21D'],
    star: ['수입신고필증이 발행되면 운송 가능 상태'], steps: ['수입신고필증 발행 여부 확인'], owner: '사업부(나)', raci: { me: 'R' } },
  { id: 'T19', title: '창고입고일 조율', phase: 5, lane: 'lotte', kind: 'ext', modes: FWD, next: ['T20'],
    steps: ['롯데물류와 창고입고일 조율'], owner: '롯데물류', collab: '사업부(나)', raci: { lotte: 'R', me: 'C' }, est: ['collab'] },
  { id: 'T20', quick: { when: '롯데와 창고 입고일이 정해지면', to: '일양 담당', what: '창고 입고일 안내', how: '일양 메일 스레드에 회신' }, title: '조율된 창고입고일 안내 (이천(사무실) 입고일정)', phase: 5, lane: 'me', kind: 'ext', modes: FWD, next: ['T21'], template: 'inbound',
    steps: ['조율된 창고입고일을 일양 포워더에 안내'], owner: '사업부(나)', target: '일양 익스프레스(포워더)', raci: { me: 'R', fwd: 'I' },
    mailIn: '롯데물류 · 창고 입고일 조율 회신', prac: ['mailIn'] },
  { id: 'T21', title: '물류창고로 이송', phase: 5, lane: 'fwd', kind: 'ext', modes: FWD, next: ['T22'],
    steps: ['일양 포워더가 물류창고로 이송'], owner: '일양 익스프레스(포워더)', raci: { fwd: 'R' } },
  { id: 'T22', title: '입고 · 최종 배차 안내', phase: 5, lane: 'lotte', kind: 'ext', modes: FWD, next: ['T23'],
    steps: ['최종 배차시간 및 배차차량번호, 기사님 연락처 확인'], owner: '롯데물류', raci: { lotte: 'R', me: 'I' }, est: ['raci'],
    mailIn: '롯데물류 또는 일양 · 배차 메일(배차 시간, 차량 번호, 기사님 연락처)',
    checks: ['배차 메일이 없으면 예상 입고일이 지난 뒤 ERP에서 입고 처리 여부 확인 (배차 메일에 참조가 빠질 때가 있음)', '트래커 상태를 "입고 완료"로'],
    done: '실제 물류 입고가 끝났고, 차수 폴더에 인보이스·B/L·PL·인보이스 엑셀·택발행파일이 다 있음',
    issue: '배차 메일만 기다리다 입고 완료 표시를 늦게 하는 것', prac: ['mailIn', 'checks', 'done', 'issue'] },
  { id: 'T21D', quick: { when: '수입신고필증이 나오면', to: '특송사(DHL·FedEx), 참조 사업지원실', what: '수입신고필증 + 운송장 주소로 배송 요청', how: '특송사 통관정보 메일에 답장' }, title: '특송사 메일 답장 · 배송 요청', phase: 5, lane: 'me', kind: 'ext', modes: DHL, next: ['T24D'], template: 'dhl',
    steps: ['특송사(DHL·FedEx) 통관정보 메일에 답장: 수입신고필증을 전달하면서 운송장의 주소로 배송 요청'],
    done: '배송이 끝났고 사업지원실이 운송료를 확인할 수 있게 참조가 들어감', prac: ['done'],
    star: ['메일 전달 시 사업지원실 참조 요청: 별도의 운송청구서를 전달하지 않기 때문에 운송 후 운송료 조회 자료로 활용'],
    files: ['수입신고필증'], owner: '사업부(나)', target: '특송사(DHL·FedEx)', collab: '사업지원실 (메일 참조)', raci: { me: 'R', fwd: 'C', acct: 'I' } },

  // 7. 정산
  { id: 'T23', title: '포워더 청구서 수취 (운송완료)', phase: 6, lane: 'fwd', kind: 'ext', modes: FWD, next: ['T24'],
    steps: ['일양 포워더가 포워더 청구서 전달'], files: ['포워더 청구서'], mailIn: '일양 · 포워더 청구서', prac: ['mailIn'], owner: '일양 익스프레스(포워더)', raci: { fwd: 'R', acct: 'I' } },
  { id: 'T24', title: '포워더 지급전표 작성', phase: 6, lane: 'acct', kind: 'dept', modes: FWD,
    steps: ['업체 지급전표 작성', '포워더 지급전표: 포워더 청구서'], files: ['포워더 청구서'], owner: '사업지원실', raci: { acct: 'R' } },
  { id: 'T24D', title: '특송 운송료 지급전표 작성', phase: 6, lane: 'acct', kind: 'dept', modes: DHL,
    steps: ['특송 운송료 지급전표 작성: DHL·FedEx 사이트 조회'], owner: '사업지원실', raci: { acct: 'R' } },
];

// 진행 상태별 "지금 내 차례" 업무 (흐름 화면 상단 '내 차례인 건' 보기). 실무 메일 기준
export const MY_TURN: Record<string, { what: string; ids: string[] }> = {
  '선적 예정': { what: 'PL 승인·운송 방식 회신, 일양 부킹 접수 확인', ids: ['P01', 'T08'] },
  '부킹 대기': { what: '일양 [신규부킹] 수량 대조 후 진행 회신', ids: ['T08'] },
  '부킹 완료': { what: '인보이스·PL·B/L 대조, FTA 건은 초안 CO 확인', ids: ['T11', 'T12', 'T09I'] },
  '운송 중': { what: '트래커 날짜 갱신, 도착 예정이면 통관 요청', ids: ['T10', 'T16', 'T15D'] },
  '통관 중': { what: '통관 이슈 대응, 입고서류·롯데 메일·ERP 등록', ids: ['T17', 'I1', 'I2', 'I3', 'T21D'] },
};

// 차수 딱지 위치: 진행 상태 + 체크(선적·호주서류·부킹확인·통관요청·물류공유·전산등록) + 관세청 통관 상태로 지금 그 건이 있는 업무 카드를 고름
export interface ShipPos { status: string; ship_mode: string | null; chk_docs_au: boolean; chk_erp: boolean; chk_logistics_shared: boolean; chk_shipment?: boolean; chk_customs_req?: boolean; chk_booking?: boolean }
export function whereNow(s: ShipPos, cscl: string | null | undefined): string | null {
  const courier = s.ship_mode === 'DHL';
  const cleared = !!cscl && /수리|반출/.test(cscl);   // 수입신고수리·반출신고 = 통관 끝
  switch (s.status) {
    case '선적 예정': return !(s.chk_shipment && s.chk_docs_au) ? 'P01' : s.chk_booking ? (courier ? 'T15D' : 'T11') : (courier ? 'T08D' : 'T08');
    case '부킹 대기': return s.chk_booking ? (courier ? 'T15D' : 'T11') : (courier ? 'T08D' : 'T08');
    case '부킹 완료': return courier ? 'T15D' : 'T11';
    case '운송 중': return courier ? 'T15D' : s.chk_docs_au ? 'T10' : 'T11';
    case '통관 중':
      if (courier) return cleared ? 'T21D' : 'T17';
      if (!cleared) return s.chk_customs_req ? 'T17' : 'T16';
      return !s.chk_logistics_shared ? 'I2' : !s.chk_erp ? 'I3' : 'T22';
    default: return null;
  }
}

// 선적 관리 앱 진행 상태와 연결 (흐름 화면 상단 현황)
export const STATUS_PHASE: Record<string, number[]> = {
  '선적 예정': [0, 1, 2], '부킹 대기': [2], '부킹 완료': [2, 3], '운송 중': [3], '통관 중': [4, 5], '입고 완료': [5, 6],
};

// 메일 템플릿: 엑셀에 없음. 엑셀의 전달 파일·요청 내용을 바탕으로 만든 초안(추정)이며 실제 쓰던 문구로 바꿔야 함.
// prac: true 인 템플릿은 실제 주고받은 메일 형식을 따른 것('실무' 표시). 이름 자리는 (이름)으로 둔다.
// rcpt: 받는 사람을 DB 연락처(contacts)의 org·role로 찾음. 메일 주소는 공개 코드에 두지 않음. rcptEst: 엑셀에 담당 구분이 없어 추정한 연결
export interface Rcpt { org: string; role: string }
const SAMC = 'SAMC 관세법인', ILYANG = '일양 익스프레스(포워더)';
export const TEMPLATES: Record<string, { title: string; to: string; cc?: string; subject: string; body: string; rcpt?: Rcpt[]; rcptEst?: boolean; prac?: boolean }> = {
  approve: { prac: true, title: 'PL 승인·운송 방식 회신 (본사, 영어)', to: '본사 출하 메일에 전체 답장 (기존 참조 그대로)', subject: 'RE: (본사 메일 제목 그대로)',
    body: 'Hi (name),\n\nThanks for the update. Please go ahead with (AIR/SEA) and arrange the shipment with our nominated forwarder as usual.\n(FTA 적용 건이면) Also, please issue the FTA COO for this shipment.\n\nBest regards,\n(이름)' },
  bookingReply: { prac: true, rcpt: [{ org: ILYANG, role: '해상' }, { org: ILYANG, role: '항공' }], title: '일양 부킹 진행 회신', to: '일양 [신규부킹] 메일에 전체 답장', subject: 'RE: (일양 메일 제목 그대로)',
    body: '(직함)님 안녕하세요.\n헬렌카민스키 (이름)입니다.\n\n해당 건 (항공/해상) 운송으로 진행 부탁드립니다.\n\n감사합니다.' },
  bookingQty: { prac: true, title: '부킹 수량이 다를 때 (본사, 영어)', to: '본사 출하 메일에 전체 답장', subject: 'RE: (본사 메일 제목 그대로)',
    body: 'Hi (name),\n\nOur forwarder has shared a booking for (N cartons / N pcs). Could you please confirm if some items have been excluded from this shipment? If so, please share the invoice once it\'s ready.\n\nThank you!\n(이름)' },
  insurance: { prac: true, rcpt: [{ org: ILYANG, role: '해상' }, { org: ILYANG, role: '항공' }], title: '적하보험용 인보이스 전달', to: '일양 보험 요청 메일에 전체 답장', subject: 'RE: (일양 메일 제목 그대로)',
    body: '(직함)님 안녕하세요.\n헬렌카민스키 (이름)입니다.\n\n적하보험 가입을 위해 커머셜 인보이스 전달드립니다.\n\n첨부: 인보이스\n\n감사합니다.' },
  invfix: { prac: true, title: '인보이스 정정 요청 (본사, 영어)', to: '본사 인보이스 메일에 전체 답장', subject: 'RE: (본사 메일 제목 그대로)',
    body: 'Hi (name),\n\nThanks for sharing. I noticed that (some HTS codes are missing / the unit price of (style, colour) differs from our season price / the quantity of (style, colour) differs from the PL).\nCould you please review and send us a revised invoice?\n\nBest regards,\n(이름)' },
  coReply: { prac: true, title: '초안 CO 회신 (본사, 영어)', to: '본사 초안 COO 메일에 전체 답장', subject: 'RE: (본사 메일 제목 그대로)',
    body: 'Hi (name),\n\nThanks for the draft COO. Our customs broker has checked it, and (it looks good, so please go ahead and issue the original / please correct the following: …).\nPlease share the original once it\'s issued.\n\nBest regards,\n(이름)' },
  customsIssue: { prac: true, rcpt: [{ org: SAMC, role: '통관담당' }], title: '통관 서류 재전달 (이슈 대응)', to: '관세법인 안내 메일에 전체 답장', subject: 'RE: (관세법인 메일 제목 그대로)',
    body: '(직함)님 안녕하세요.\n확인 감사합니다.\n\n(AWB/B/L 번호) 건 선적서류 다시 전달드립니다.\n일정 업데이트되면 공유 부탁드립니다.\n\n첨부: (AWB 또는 B/L, INV, PL, CO)\n\n감사합니다.' },
  coOrig: { prac: true, rcpt: [{ org: SAMC, role: '통관담당' }], title: '원본 CO 전달 (관세법인)', to: 'SAMC 관세법인 통관담당', subject: '[SJ] 헬렌_(출발국)_(B/L 또는 AWB 번호)_원본 CO 전달',
    body: '안녕하세요 (직함)님.\n헬렌 브랜드 (출발국) 출발 (B/L 또는 AWB 번호) 건 원본 원산지증명서 전달드립니다.\nFTA 적용으로 통관 부탁드립니다.\n\n첨부: 원본 CO\n\n감사합니다.' },
  courierFwd: { prac: true, rcpt: [{ org: SAMC, role: '통관담당' }], title: '특송 통관정보 → 관세법인 전달', to: 'SAMC 관세법인 통관담당 (특송사 메일 전달)', cc: '사업지원실', subject: 'FW: (특송사 메일 제목 그대로)',
    body: '안녕하세요 (직함)님.\n헬렌 브랜드 (출발국) 출발 (DHL/FedEx) 특송 건 (운송장 번호) 통관 정보 제출 메일 전달드립니다.\nFTA (적용/미적용)이며 (FOB) 조건입니다.\n\n통관 후 수입신고필증 전달 부탁드립니다.\n\n첨부: 특송사 메일 첨부, INV, PL, (CO)\n\n감사합니다.' },
  lotte: { prac: true, title: '롯데물류 입고서류 공유', to: '롯데글로벌로지스 물류 담당 (+ GWP·더스트백 담당, 해당 시)', subject: '(시즌) (차수) 입고서류 ((B/L 번호)) // (선적국) (운송방식) (카톤수)ctns, (수량)pcs // (비고)',
    body: '안녕하세요.\n헬렌카민스키 (이름)입니다.\n\n아래 차수 입고서류 공유드립니다.\n\n(출고 스케쥴 표)\n(트래커 캡처: 해당 차수 빨간 네모)\n\n첨부: 인보이스, PL, B/L 원본, 택발행파일\n\n감사합니다.' },
  hs: { rcpt: [{ org: SAMC, role: 'HS 코드문의' }], title: 'HS CODE 확인 요청', to: 'SAMC 관세법인 HS 코드문의 담당', subject: '[헬렌] HS CODE 확인 요청 - (시즌/오더명)',
    body: '안녕하세요.\n헬렌 (이름)입니다.\n\n첨부한 엑셀파일의 품목 HS CODE 확인 부탁드립니다.\n엑셀파일에 HS CODE를 기재하여 회신 부탁드립니다.\n\n첨부: 물량정보 엑셀\n\n감사합니다.' },
  booking: { rcpt: [{ org: ILYANG, role: '해상' }, { org: ILYANG, role: '항공' }], title: '포워더 부킹 요청', to: '일양 익스프레스 해상 또는 항공 담당', subject: '[헬렌] 운송 부킹 요청 - (출발국/출하 가능일)',
    body: '안녕하세요.\n헬렌 (이름)입니다.\n\n아래 건 운송 부킹 요청드립니다.\n- 운송 방식: (해상/항공)\n- 출발지 주소 및 출하담당자: \n- 인코텀즈 조건: \n\n첨부: INV, PL\n\n감사합니다.' },
  co: { rcpt: [{ org: SAMC, role: '통관담당' }], rcptEst: true, title: '원산지증명서(DAFT CO) 확인 요청', to: 'SAMC 관세법인', subject: '[헬렌] 원산지증명서 확인 요청 - (B/L 또는 AWB 번호)',
    body: '안녕하세요.\n헬렌 (이름)입니다.\n\n첨부한 원산지증명서(DAFT CO)에 오류내역이 있는지 확인 부탁드립니다.\n\n첨부: DAFT CO, B/L(또는 AWB), INV, PL\n\n감사합니다.' },
  customs: { prac: true, rcpt: [{ org: SAMC, role: '통관담당' }], title: '통관 진행 요청', to: 'SAMC 관세법인 통관담당 + 통관팀 공용 주소', cc: '사업지원실', subject: '[SJ] 헬렌_(출발국)_(카톤수)CTNS_(수량)PCS_(운송방식)_(B/L 또는 AWB 번호)_(N)일 통관예정',
    body: '안녕하세요 (직함)님.\n헬렌 브랜드 (출발국)에서 출발한 (항공/해상)편 (N)일 통관 예정이라 서류 전달드립니다.\nFTA (적용/미적용)이며 (FOB) 조건입니다.\n\n통관 후 관세법인 청구서, 수입신고필증, 납부영수증 전달 부탁드립니다.\n\n첨부: (HAWB 또는 B/L), PL, INV, (FTA 적용 건이면 원본 CO)\n\n감사합니다.' },
  inbound: { rcpt: [{ org: ILYANG, role: '해상' }, { org: ILYANG, role: '항공' }], rcptEst: true, title: '창고입고일 안내', to: '일양 익스프레스(포워더)', subject: '[헬렌] 창고입고일 안내 - (B/L 번호)',
    body: '안녕하세요.\n헬렌 (이름)입니다.\n\n아래 건 롯데물류 창고입고일이 조율되어 안내드립니다.\n- B/L 번호: \n- 창고입고일: \n\n물류창고로 이송 부탁드립니다.\n\n감사합니다.' },
  dhl: { title: '특송 배송 요청 (메일 답장)', to: 'DHL·FedEx (통관 정보 제출 요청 메일에 답장)', cc: '사업지원실', subject: 'RE: (DHL 메일 제목 그대로)',
    body: '안녕하세요.\n헬렌 (이름)입니다.\n\n수입신고필증 전달드립니다.\n운송장의 주소로 배송 부탁드립니다.\n\n첨부: 수입신고필증\n\n감사합니다.' },
};
