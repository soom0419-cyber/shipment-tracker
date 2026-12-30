// 운임 비교 계산 (항공 vs 해상). 운임만 계산한다: 건당 고정비·보험료·통관비·내륙 운송비는 넣지 않음.
// 항공: 청구중량 = max(실중량 합, 부피중량 합), 0.5kg 단위 올림 → 청구중량 × USD/kg × 환율
// 해상: CBM 합(최소 CBM 적용) → CBM × USD/CBM × 환율

export interface BoxLine { cartons: number; l: number; w: number; h: number; kg: number }  // cm, 카톤당 kg
export interface FreightOpts { divisor: number; minCbm: number; fx: number }              // 부피중량 계수(cm³/kg), 해상 최소 CBM, 원/USD
export interface Rate { origin: string; air_usd_per_kg: number | null; sea_usd_per_cbm: number | null; sort: number; updated_by: string; updated_at: string }

export const DEFAULTS: FreightOpts = { divisor: 6000, minCbm: 1, fx: 0 };

const ok = (n: number) => Number.isFinite(n) && n > 0;
const lineOk = (b: BoxLine) => ok(b.cartons) && ok(b.l) && ok(b.w) && ok(b.h) && ok(b.kg);
export const ceilHalf = (kg: number) => Math.ceil(kg * 2 - 1e-9) / 2;

export interface Cargo { cartons: number; grossKg: number; volKg: number; cbm: number }
export function cargoOf(lines: BoxLine[], divisor: number): Cargo {
  const c: Cargo = { cartons: 0, grossKg: 0, volKg: 0, cbm: 0 };
  for (const b of lines.filter(lineOk)) {
    const cm3 = b.l * b.w * b.h * b.cartons;
    c.cartons += b.cartons;
    c.grossKg += b.kg * b.cartons;
    c.volKg += cm3 / divisor;
    c.cbm += cm3 / 1e6;
  }
  return c;
}

export interface Result {
  cargo: Cargo;
  air: { chargeKg: number; byVolume: boolean; usd: number | null; krw: number | null };
  sea: { chargeCbm: number; byMin: boolean; usd: number | null; krw: number | null };
}

export function compare(lines: BoxLine[], rate: Pick<Rate, 'air_usd_per_kg' | 'sea_usd_per_cbm'> | null, o: FreightOpts): Result | null {
  const cargo = cargoOf(lines, ok(o.divisor) ? o.divisor : DEFAULTS.divisor);
  if (cargo.cartons === 0) return null;
  const chargeKg = ceilHalf(Math.max(cargo.grossKg, cargo.volKg));
  const chargeCbm = Math.max(cargo.cbm, o.minCbm > 0 ? o.minCbm : 0);
  const ar = rate?.air_usd_per_kg, sr = rate?.sea_usd_per_cbm;
  const airUsd = ar != null && ar > 0 ? chargeKg * ar : null;
  const seaUsd = sr != null && sr > 0 ? chargeCbm * sr : null;
  const krw = (usd: number | null) => (usd != null && ok(o.fx) ? Math.round(usd * o.fx) : null);
  return {
    cargo,
    air: { chargeKg, byVolume: cargo.volKg > cargo.grossKg, usd: airUsd, krw: krw(airUsd) },
    sea: { chargeCbm, byMin: chargeCbm > cargo.cbm, usd: seaUsd, krw: krw(seaUsd) },
  };
}

// 셀프 체크: node --experimental-strip-types src/freight.ts
declare const process: { argv?: string[] } | undefined;
if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('freight.ts')) {
  const eq = (a: number | null | undefined, b: number, m: string) => console.assert(a != null && Math.abs(a - b) < 1e-6, m, a, b);
  // 60×40×40cm, 10kg, 44카톤: 실중량 440kg, 부피중량 96000/6000=16kg ×44 = 704kg, CBM 0.096×44 = 4.224
  const r = compare([{ cartons: 44, l: 60, w: 40, h: 40, kg: 10 }], { air_usd_per_kg: 3, sea_usd_per_cbm: 50 }, { divisor: 6000, minCbm: 1, fx: 1400 })!;
  eq(r.cargo.grossKg, 440, 'gross'); eq(r.cargo.volKg, 704, 'vol'); eq(r.cargo.cbm, 4.224, 'cbm');
  eq(r.air.chargeKg, 704, 'air charge'); console.assert(r.air.byVolume, 'by volume');
  eq(r.air.krw, 704 * 3 * 1400, 'air krw'); eq(r.sea.krw, Math.round(4.224 * 50 * 1400), 'sea krw');
  // 최소 CBM, 0.5kg 올림, 실중량 기준
  const s = compare([{ cartons: 1, l: 50, w: 40, h: 30, kg: 20.2 }], { air_usd_per_kg: 2, sea_usd_per_cbm: null }, { divisor: 6000, minCbm: 1, fx: 1000 })!;
  eq(s.air.chargeKg, 20.5, 'ceil half'); console.assert(!s.air.byVolume, 'by gross');
  eq(s.sea.chargeCbm, 1, 'min cbm'); console.assert(s.sea.byMin && s.sea.krw === null, 'no sea rate');
  // 여러 박스 종류, 잘못된 줄은 빼고 계산
  const m = cargoOf([{ cartons: 2, l: 10, w: 10, h: 10, kg: 1 }, { cartons: 3, l: 20, w: 10, h: 10, kg: 2 }, { cartons: 0, l: 1, w: 1, h: 1, kg: 1 }], 5000);
  eq(m.cartons, 5, 'cartons'); eq(m.grossKg, 8, 'gross sum'); eq(m.cbm, 0.008, 'cbm sum'); eq(m.volKg, 8000 / 5000, 'vol sum');
  console.assert(compare([], null, DEFAULTS) === null, 'empty');
  console.log('freight self-check done');
}
