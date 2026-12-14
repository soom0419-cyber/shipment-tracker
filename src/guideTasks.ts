// 업무 가이드 데이터: 수입 인계서 엑셀('수입업무흐름(포워더운송)'·'수입업무흐름(페덱스 및 특송)' 시트)을 업무 단위로 나눈 것.
// 원칙: 엑셀에 있는 내용만 그대로 적는다. 엑셀에 없는 칸은 비워 두면 화면에 '확인 필요'로 나온다.
// 엑셀에서 바로 읽히지 않고 흐름상 추론한 칸은 est 에 이름을 넣어 '추정' 표시를 붙인다.
// 공개 저장소이므로 사람 이름·연락처는 넣지 않는다(연락처는 DB). 담당은 역할로만 적는다.

export type Mode = 'fwd' | 'dhl';
export type LaneId = 'hq' | 'me' | 'samc' | 'fwd' | 'lotte' | 'acct';
export type Kind = 'me' | 'hq' | 'dept' | 'ext' | 'ok';

export const MODE_LABEL: Record<Mode, string> = { fwd: '포워더 운송 (해상·항공)', dhl: 'DHL·특송' };
export const LANES: { id: LaneId; label: (m: Mode) => string }[] = [
  { id: 'hq', label: () => '글로벌(호주 본사)' },
  { id: 'me', label: () => '사업부(나)' },
  { id: 'samc', label: () => 'SAMC 관세법인' },
  { id: 'fwd', label: (m) => (m === 'dhl' ? 'DHL' : '일양 익스프레스(포워더)') },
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
  { id: 'T04', title: 'HS CODE 확인 요청', phase: 1, lane: 'me', kind: 'ext', next: ['T05'], template: 'hs',
    purpose: '수입 물품의 HS CODE(관세율·통관요건 결정 번호) 확인',
    steps: ['HS CODE를 확인할 수 있는 기재사항들이 적힌 엑셀파일 작성', 'SAMC 관세법인에 물량정보 전달'],
    checks: ['◈ 물품의 정보가 들어갔는지', '의류: 편물 + 비편물 구분', '의류(일부): 여성 + 남성 구분', '동식물로 생산된 물품인지 확인 (종)'],
    owner: '사업부(나)', target: 'SAMC 관세법인 (HS 코드문의 담당)', files: ['물량정보 엑셀(HS CODE 확인용)'],
    mail: 'SAMC 관세법인 HS 코드문의 담당 (연락처 탭)', raci: { me: 'R', samc: 'C' } },
  { id: 'T05', title: 'HS CODE 회신', phase: 1, lane: 'samc', kind: 'ext', next: ['T06'],
    steps: ['관세법인이 엑셀파일상 HS-CODE를 기재하여 회신'], owner: 'SAMC 관세법인', target: '사업부(나)',
    output: 'HS CODE가 기재된 엑셀파일', done: 'HS CODE 기재 엑셀 회신 수취', raci: { samc: 'R', me: 'I' }, est: ['done'] },

  // 3. 생산·운송예약
  { id: 'T06', title: '생산스케줄 소통 · 출하 가능일 안내', phase: 2, lane: 'hq', kind: 'hq', next: ['D1'],
    steps: ['글로벌이 생산스케줄 소통 및 출하 가능일 안내', '사업부(나)는 생산스케줄 소통'],
    owner: '글로벌(호주)', target: '사업부(나)', raci: { hq: 'R', me: 'C' } },
  { id: 'D1', title: '운송 방식 선택', phase: 2, lane: 'me',
    branches: [{ label: '해상·항공', to: ['T07'] }, { label: '특송(DHL)', to: ['T08D'] }],
    steps: ['해상/항공 운송 선택 (엑셀: 해상·항공은 포워더 운송, 특송은 페덱스 및 특송 흐름)'], owner: '사업부(나)' },
  { id: 'T07', title: '출발지 정보·선적서류 입수', phase: 2, lane: 'hq', kind: 'hq', modes: FWD, next: ['T08'],
    steps: ['글로벌이 출발지 정보 전달: 주소 및 출하담당자', '글로벌이 출하 물품 정보 전달: Packing list, Invoice', '사업부(나)는 선적서류 및 출발지 정보 입수'],
    files: ['Packing list (PL)', 'Invoice (INV)'], owner: '글로벌(호주)', target: '사업부(나)', raci: { hq: 'R', me: 'I' } },
  { id: 'T08', title: '포워더 부킹 요청 메일', phase: 2, lane: 'me', kind: 'ext', modes: FWD, next: ['T09'], template: 'booking',
    steps: ['운송타입별 포워더 담당자에게 이메일 연락 (일양익스프레스 항공 담당자 / 해상 담당자)', '전달파일: INV 및 PL', '전달정보: 인코텀즈 조건'],
    owner: '사업부(나)', target: '일양 익스프레스 해상 또는 항공 담당', files: ['INV', 'PL'],
    mail: '일양 익스프레스 해상 담당 / 항공 담당 (연락처 탭)', raci: { me: 'R', fwd: 'C' } },
  { id: 'T09', title: '운송 부킹 · 적하보험 가입', phase: 2, lane: 'fwd', kind: 'ext', modes: FWD, next: ['T10'],
    steps: ['PL 파일로는 물량정보 확인 후 운송 부킹 진행', 'INV 파일로는 적하보험 가입 진행'], files: ['PL', 'INV'],
    owner: '일양 익스프레스(포워더)', raci: { fwd: 'R', me: 'I' }, est: ['owner'] },
  { id: 'T08D', title: '특송 운송 예약', phase: 2, lane: 'me', kind: 'ext', modes: DHL, next: ['D2'],
    star: ['수출자 또는 수입자가 인코텀즈 조건에 따라 예약 진행'],
    steps: ['인코텀즈 조건에 따라 예약 주체가 정해짐'], owner: '인코텀즈 조건에 따라 수출자(글로벌) 또는 수입자(사업부)', raci: { me: 'R', hq: 'R' } },

  // 4. 운송출발·FTA
  { id: 'T10', title: '최종 스케줄 · 선하증권(B/L) 수취', phase: 3, lane: 'fwd', kind: 'ext', modes: FWD, next: ['T11'],
    steps: ['일양(포워더)에서 최종 스케줄 및 선하증권 B/L 전달'], owner: '일양 익스프레스(포워더)', target: '사업부(나)',
    files: ['B/L'], raci: { fwd: 'R', me: 'I' } },
  { id: 'T11', title: '서류대사', phase: 3, lane: 'me', kind: 'ok', modes: FWD, next: ['D2'], owner: '사업부(나)',
    steps: ['선적서류 대사'], raci: { me: 'R' } },
  { id: 'D2', title: 'EU 출발 물품인가?', phase: 3, lane: 'me', par: 'FTA 서류는 운송과 동시에 진행',
    branches: [{ label: 'YES: 인보이스 내 수출자 문구로 FTA 적용', to: ['T15D', 'T15'] }, { label: 'NO: 별도 원산지증명서 필요', to: ['T12'] }],
    star: ['EU는 인보이스 내 수출자 문구로 FTA 적용 가능 / 그 외 국가는 별도 원산지증명서 서류 필요'], owner: '사업부(나)' },
  { id: 'T12', title: 'DAFT CO 오류 확인 요청', phase: 3, lane: 'me', kind: 'ext', next: ['D3'], template: 'co', par: '운송과 병렬',
    trigger: '▣ FTA 서류 요청 → 글로벌이 DAFT CO 파일 전달',
    steps: ['글로벌에서 DAFT CO 파일 수취', 'SAMC 관세법인에 DAFT CO 파일과 선적서류 전달', '원산지증명서 서류의 오류내역이 있는지 메일로 확인 요청'],
    files: ['DAFT CO 파일', 'B/L 서류(포워더) 또는 AWB 운송장(특송)', 'INV', 'PL'],
    owner: '사업부(나)', target: 'SAMC 관세법인', mail: 'SAMC 관세법인 (연락처 탭)', raci: { me: 'R', hq: 'C', samc: 'C' } },
  { id: 'D3', title: 'CO 수정사항이 있는가?', phase: 3, lane: 'samc',
    branches: [{ label: 'YES: 수정사항 안내', to: ['T13'] }, { label: 'NO: 문제없음(FTA 활용 가능) 안내', to: ['T13'] }],
    steps: ['관세법인이 내용 확인 후 수정사항 안내 또는 문제없음(FTA 활용 가능) 안내'], owner: 'SAMC 관세법인' },
  { id: 'T13', title: '수정 및 원본 CO 발행 요청', phase: 3, lane: 'me', kind: 'hq', next: ['T14'],
    steps: ['글로벌에 수정 및 원본 CO 발행 요청'], owner: '사업부(나)', target: '글로벌(호주)', raci: { me: 'R', hq: 'C' } },
  { id: 'T14', title: '원본 CO 발행', phase: 3, lane: 'hq', kind: 'hq', next: ['T14B'],
    steps: ['글로벌이 원본 CO 발행 후 전달'], owner: '글로벌(호주)', files: ['원본 CO'], raci: { hq: 'R', me: 'I' } },
  { id: 'T14B', title: '원본 C/O 수취 · 관세법인 전달', phase: 3, lane: 'me', kind: 'ext', next: ['T16'],
    steps: ['원본 C/O 수취', 'SAMC 관세법인에 원본 CO 파일 전달'], files: ['원본 CO 파일'],
    owner: '사업부(나)', target: 'SAMC 관세법인', output: '관세법인에 원본 CO 전달 완료', raci: { me: 'R', samc: 'I' } },

  // 5. 입항·통관
  { id: 'T15D', title: 'DHL 통관정보 제출 메일 → 관세법인 전달', phase: 4, lane: 'me', kind: 'ext', modes: DHL, next: ['T15'],
    trigger: 'DHL에서 "수입 화물 통관 정보 제출 요청" 메일 수취',
    star: ['메일로 수입화물에 대한 정보제출 메일 수취'],
    steps: ['DHL 메일(첨부: HWB·EWB 운송장, INV PDF) 확인', '첨부파일 포함 관세법인으로 메일 전달', '추가 전달파일: 글로벌 전달 INV, PL / 원산지증명서 CO (있는 경우)'],
    files: ['DHL 메일 첨부파일', '글로벌 전달 INV, PL', '원산지증명서 CO (있는 경우)'],
    owner: '사업부(나)', target: 'SAMC 관세법인', raci: { me: 'R', fwd: 'C', samc: 'I' } },
  { id: 'T15', title: 'UNI-PASS 화물 진행 조회', phase: 4, lane: 'me', kind: 'me', next: ['D4'],
    steps: ['국가관세종합정보시스템(UNI-PASS) 접속, 비로그인 조회 가능', '화물진행정보 → "M B/L - H B/L" 선택 → 운송장번호 입력 → 연도 선택 → 조회'],
    star: ['입항되면 정보 조회가 가능 (DHL 건도 동일하게 조회 가능)'],
    owner: '사업부(나)', collab: '선적 관리 앱의 관세청 자동 연동(입항일·통관 상태)과 같이 확인', raci: { me: 'R' }, est: ['collab'] },
  { id: 'D4', title: '통관 신고 시점', phase: 4, lane: 'me',
    branches: [{ label: '방법1: 도착스케줄 기준 사전 고지', to: ['T16'] }, { label: '방법2: 입항 후 진행', to: ['T16'] }],
    steps: ['방법1. 포워더에서 안내해준 도착스케줄 기준으로 관세법인 측에 통관신고 진행 예정일을 미리 고지', '방법2. 입항되면 관세법인 측에 통관신고 진행'],
    owner: '사업부(나)' },
  { id: 'T16', title: '관세법인 통관 진행 요청', phase: 4, lane: 'me', kind: 'ext', next: ['T17'], template: 'customs',
    steps: ['관세법인에 통관신고 진행 메일 발송 (방법1 또는 방법2)'],
    star: ['메일 전달 시 사업지원실 참조 요청: 최종 선적서류 취합을 위해 필요합니다. 다른 소통 시에는 별도로 전달하셔도 됩니다.'],
    owner: '사업부(나)', target: 'SAMC 관세법인 (통관담당)', collab: '사업지원실 (메일 참조)', mail: 'SAMC 관세법인 통관담당 (연락처 탭), 참조: 사업지원실',
    raci: { me: 'R', samc: 'C', acct: 'I' } },
  { id: 'T17', title: '수입통관신고 · 필증 발행', phase: 4, lane: 'samc', kind: 'ext', next: ['T18', 'G1'],
    steps: ['관세법인이 수입통관신고', '전달파일: 관세법인 청구서, 수입신고필증, 납부영수증'],
    files: ['관세법인 청구서', '수입신고필증', '납부영수증'], owner: 'SAMC 관세법인', target: '사업부(나), 사업지원실',
    raci: { samc: 'R', me: 'I', acct: 'I' } },
  { id: 'T18', title: '관부가세 납부 · 지급전표 작성', phase: 4, lane: 'acct', kind: 'dept', par: '국내운송과 병렬',
    steps: ['관부가세 납부 및 업체 지급전표 작성', '관부가세 지급전표: 수입신고필증 및 납부영수증', '관세법인 지급전표: 관세법인 청구서'],
    files: ['관세법인 청구서', '수입신고필증', '납부영수증'], owner: '사업지원실', raci: { acct: 'R', me: 'I' } },

  // 6. 국내운송·입고
  { id: 'G1', title: '수입신고필증 발행 확인', phase: 5, lane: 'me', kind: 'ok', next: ['T19', 'T21D'],
    star: ['수입신고필증이 발행되면 운송 가능 상태'], steps: ['수입신고필증 발행 여부 확인'], owner: '사업부(나)', raci: { me: 'R' } },
  { id: 'T19', title: '창고입고일 조율', phase: 5, lane: 'lotte', kind: 'ext', modes: FWD, next: ['T20'],
    steps: ['롯데물류와 창고입고일 조율'], owner: '롯데물류', collab: '사업부(나)', raci: { lotte: 'R', me: 'C' }, est: ['collab'] },
  { id: 'T20', title: '조율된 창고입고일 안내 (이천(사무실) 입고일정)', phase: 5, lane: 'me', kind: 'ext', modes: FWD, next: ['T21'], template: 'inbound',
    steps: ['조율된 창고입고일을 일양 포워더에 안내'], owner: '사업부(나)', target: '일양 익스프레스(포워더)', raci: { me: 'R', fwd: 'I' } },
  { id: 'T21', title: '물류창고로 이송', phase: 5, lane: 'fwd', kind: 'ext', modes: FWD, next: ['T22'],
    steps: ['일양 포워더가 물류창고로 이송'], owner: '일양 익스프레스(포워더)', raci: { fwd: 'R' } },
  { id: 'T22', title: '입고 · 최종 배차 안내', phase: 5, lane: 'lotte', kind: 'ext', modes: FWD, next: ['T23'],
    steps: ['최종 배차시간 및 배차차량번호, 기사님 연락처 확인'], owner: '롯데물류', raci: { lotte: 'R', me: 'I' }, est: ['raci'] },
  { id: 'T21D', title: 'DHL 메일 답장 · 배송 요청', phase: 5, lane: 'me', kind: 'ext', modes: DHL, next: ['T24D'], template: 'dhl',
    steps: ['DHL 메일에 답장: 수입신고필증을 전달하면서 운송장의 주소로 배송 요청'],
    star: ['메일 전달 시 사업지원실 참조 요청: 별도의 운송청구서를 전달하지 않기 때문에 운송 후 운송료 조회 자료로 활용'],
    files: ['수입신고필증'], owner: '사업부(나)', target: 'DHL', collab: '사업지원실 (메일 참조)', raci: { me: 'R', fwd: 'C', acct: 'I' } },

  // 7. 정산
  { id: 'T23', title: '포워더 청구서 수취 (운송완료)', phase: 6, lane: 'fwd', kind: 'ext', modes: FWD, next: ['T24'],
    steps: ['일양 포워더가 포워더 청구서 전달'], files: ['포워더 청구서'], owner: '일양 익스프레스(포워더)', raci: { fwd: 'R', acct: 'I' } },
  { id: 'T24', title: '포워더 지급전표 작성', phase: 6, lane: 'acct', kind: 'dept', modes: FWD,
    steps: ['업체 지급전표 작성', '포워더 지급전표: 포워더 청구서'], files: ['포워더 청구서'], owner: '사업지원실', raci: { acct: 'R' } },
  { id: 'T24D', title: 'DHL 운송료 지급전표 작성', phase: 6, lane: 'acct', kind: 'dept', modes: DHL,
    steps: ['DHL 운송료 지급전표 작성: DHL 사이트 조회'], owner: '사업지원실', raci: { acct: 'R' } },
];

// 선적 관리 앱 진행 상태와 연결 (흐름 화면 상단 현황)
export const STATUS_PHASE: Record<string, number[]> = {
  '선적 예정': [0, 1, 2], '부킹 대기': [2], '부킹 완료': [2, 3], '운송 중': [3], '통관 중': [4, 5], '입고 완료': [5, 6],
};

// 메일 템플릿: 엑셀에 없음. 엑셀의 전달 파일·요청 내용을 바탕으로 만든 초안(추정)이며 실제 쓰던 문구로 바꿔야 함.
// rcpt: 받는 사람을 DB 연락처(contacts)의 org·role로 찾음. 메일 주소는 공개 코드에 두지 않음. rcptEst: 엑셀에 담당 구분이 없어 추정한 연결
export interface Rcpt { org: string; role: string }
const SAMC = 'SAMC 관세법인', ILYANG = '일양 익스프레스(포워더)';
export const TEMPLATES: Record<string, { title: string; to: string; cc?: string; subject: string; body: string; rcpt?: Rcpt[]; rcptEst?: boolean }> = {
  hs: { rcpt: [{ org: SAMC, role: 'HS 코드문의' }], title: 'HS CODE 확인 요청', to: 'SAMC 관세법인 HS 코드문의 담당', subject: '[헬렌] HS CODE 확인 요청 - (시즌/오더명)',
    body: '안녕하세요.\n헬렌 (이름)입니다.\n\n첨부한 엑셀파일의 품목 HS CODE 확인 부탁드립니다.\n엑셀파일에 HS CODE를 기재하여 회신 부탁드립니다.\n\n첨부: 물량정보 엑셀\n\n감사합니다.' },
  booking: { rcpt: [{ org: ILYANG, role: '해상' }, { org: ILYANG, role: '항공' }], title: '포워더 부킹 요청', to: '일양 익스프레스 해상 또는 항공 담당', subject: '[헬렌] 운송 부킹 요청 - (출발국/출하 가능일)',
    body: '안녕하세요.\n헬렌 (이름)입니다.\n\n아래 건 운송 부킹 요청드립니다.\n- 운송 방식: (해상/항공)\n- 출발지 주소 및 출하담당자: \n- 인코텀즈 조건: \n\n첨부: INV, PL\n\n감사합니다.' },
  co: { rcpt: [{ org: SAMC, role: '통관담당' }], rcptEst: true, title: '원산지증명서(DAFT CO) 확인 요청', to: 'SAMC 관세법인', subject: '[헬렌] 원산지증명서 확인 요청 - (B/L 또는 AWB 번호)',
    body: '안녕하세요.\n헬렌 (이름)입니다.\n\n첨부한 원산지증명서(DAFT CO)에 오류내역이 있는지 확인 부탁드립니다.\n\n첨부: DAFT CO, B/L(또는 AWB), INV, PL\n\n감사합니다.' },
  customs: { rcpt: [{ org: SAMC, role: '통관담당' }], title: '통관 진행 요청', to: 'SAMC 관세법인 통관담당', cc: '사업지원실', subject: '[헬렌] 수입통관 진행 요청 - (B/L 또는 AWB 번호)',
    body: '안녕하세요.\n헬렌 (이름)입니다.\n\n아래 건 수입통관 진행 부탁드립니다.\n- B/L(AWB) 번호: \n- 도착 예정일(또는 입항일): \n\n통관 후 관세법인 청구서, 수입신고필증, 납부영수증 전달 부탁드립니다.\n\n감사합니다.' },
  inbound: { rcpt: [{ org: ILYANG, role: '해상' }, { org: ILYANG, role: '항공' }], rcptEst: true, title: '창고입고일 안내', to: '일양 익스프레스(포워더)', subject: '[헬렌] 창고입고일 안내 - (B/L 번호)',
    body: '안녕하세요.\n헬렌 (이름)입니다.\n\n아래 건 롯데물류 창고입고일이 조율되어 안내드립니다.\n- B/L 번호: \n- 창고입고일: \n\n물류창고로 이송 부탁드립니다.\n\n감사합니다.' },
  dhl: { title: 'DHL 배송 요청 (메일 답장)', to: 'DHL (통관 정보 제출 요청 메일에 답장)', cc: '사업지원실', subject: 'RE: (DHL 메일 제목 그대로)',
    body: '안녕하세요.\n헬렌 (이름)입니다.\n\n수입신고필증 전달드립니다.\n운송장의 주소로 배송 부탁드립니다.\n\n첨부: 수입신고필증\n\n감사합니다.' },
};
