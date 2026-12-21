export const STATUSES = [
  '선적 예정', '부킹 대기', '부킹 완료', '운송 중', '통관 중', '입고 완료',
] as const;
export type Status = (typeof STATUSES)[number];
export const SHIP_MODES = ['SEA', 'AIR', 'DHL'] as const;
export type ShipMode = (typeof SHIP_MODES)[number];
export type ShipmentType = 'Product' | 'Sample';
export type Location = 'active' | 'archived' | 'trashed';

// DB shipments 행 그대로 (날짜는 'YYYY-MM-DD' 문자열)
export interface Shipment {
  id: string;
  shipment_no: string;
  origin_country: string | null;
  ship_mode: ShipMode | null;
  shipment_type: ShipmentType | null;
  seasons: string[];
  cartons: number | null;
  pcs: number | null;
  content: string | null;
  etd: string | null;
  eta: string | null;
  status: Status;
  exception_id: number | null;
  bl_awb_no: string | null;
  remark: string | null;
  mail_links: string[];
  delay_confirmed: boolean;
  delay_reason: string | null;
  delay_confirmed_at: string | null;
  delay_stage: 'ETD' | 'ETA' | null;
  priority?: number;   // 0 없음, 1 중요, 2 긴급
  inbound_date: string | null;
  logistics_eta: string | null;   // 물류 예상 입고일
  location: Location;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
  container: '20FT' | '40FT' | 'LCL' | 'DHL' | 'FEDEX' | null;   // SEA 규격 또는 특송 업체
  logistics_links: string[];            // 메일 체인(물류)
  chk_shipment: boolean;                // 선적
  chk_docs_au: boolean;                 // 호주서류
  chk_docs_match: boolean;              // 서류대사
  chk_co: boolean;                      // CO (FTA 건)
  chk_customs_req: boolean;             // 통관요청
  chk_inbound_confirm: boolean;         // 입고일 컨펌 (화면에서 뺌)
  chk_booking: boolean;                 // 부킹확인
  chk_erp: boolean;                     // 전산등록
  chk_logistics_shared: boolean;        // 물류공유
  check_links: Record<string, string[]>; // 체크칸별 메일 링크 (선적·물류공유는 mail_links·logistics_links)
}

// 화면에서 수정 가능한 필드
export type EditableField = Exclude<keyof Shipment,
  'id' | 'created_by' | 'created_at' | 'updated_by' | 'updated_at' | 'delay_confirmed_at'>;
export type ShipmentInput = Partial<Pick<Shipment, EditableField>> & { shipment_no: string };

export interface ExceptionType { id: number; name: string; is_default: boolean }

// 관세청(UNI-PASS) 최근 조회 결과
export interface Customs { shipment_id: string; cscl_status: string | null; arrival: string | null; error: string | null; checked_at: string }

export interface Activity {
  id: number;
  shipment_id: string | null;
  shipment_no: string | null;
  action: string;
  field: string | null;
  old_value: string | null;
  new_value: string | null;
  actor: string | null;
  created_at: string;
}

export type UpdateResult =
  | { status: 'ok'; row: Shipment }
  | { status: 'conflict'; field: EditableField; current: unknown; by: string; at: string }
  | { status: 'not_found' };
