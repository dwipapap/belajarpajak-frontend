import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import * as fc from 'fast-check'
import { monthLabels } from '~/utils/bupot'
import {
  DEPRECIATION_KELOMPOK_OPTIONS,
  KODE_PENYESUAIAN_FISKAL,
  LR_KATEGORI_OPTIONS,
  PTKP_OPTIONS,
  calcBadanLrRow,
  calcDepreciationFiscal,
  formatSptPeriod,
  isSptTahunan
} from '~/utils/sptTahunan'

const NUM_RUNS = 200

const KELOMPOK_VALUES = DEPRECIATION_KELOMPOK_OPTIONS.map(k => k.value)
const NON_BUILDING_KELOMPOK = ['kel_1', 'kel_2', 'kel_3', 'kel_4'] as const
const BUILDING_KELOMPOK = ['bangunan_permanen', 'bangunan_tidak_permanen'] as const
const REV_CATEGORIES = ['pendapatan', 'pendapatan_lain'] as const
const EXP_CATEGORIES = ['hpp', 'beban_usaha', 'beban_lain'] as const
const ALL_LR_CATEGORIES = LR_KATEGORI_OPTIONS.map(k => k.value)

beforeAll(() => {
  // formatSptPeriod relies on Nuxt auto-import of monthLabels from ~/utils/bupot.
  vi.stubGlobal('monthLabels', monthLabels)
})

afterAll(() => {
  vi.unstubAllGlobals()
})

describe('isSptTahunan & formatSptPeriod', () => {
  it('recognizes only pph_op_tahunan and pph_badan_tahunan as annual returns', async () => {
    expect(isSptTahunan('pph_op_tahunan')).toBe(true)
    expect(isSptTahunan('pph_badan_tahunan')).toBe(true)
    expect(isSptTahunan(null)).toBe(false)
    expect(isSptTahunan(undefined)).toBe(false)

    await fc.assert(
      fc.property(
        fc.string().filter(s => s !== 'pph_op_tahunan' && s !== 'pph_badan_tahunan'),
        (other) => {
          expect(isSptTahunan(other)).toBe(false)
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })

  it('formats annual returns as "Tahun YYYY" and monthly returns with month label', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom('pph_op_tahunan' as const, 'pph_badan_tahunan' as const),
        fc.integer({ min: 0, max: 13 }),
        fc.integer({ min: 2000, max: 2100 }),
        (returnType, month, year) => {
          expect(formatSptPeriod({ return_type: returnType, tax_month: month, tax_year: year })).toBe(
            `Tahun ${year}`
          )
        }
      ),
      { numRuns: NUM_RUNS }
    )

    await fc.assert(
      fc.property(
        fc.constantFrom('ppn' as const, 'pph_unifikasi' as const, 'pph_21_26' as const),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 2000, max: 2100 }),
        (returnType, month, year) => {
          expect(formatSptPeriod({ return_type: returnType, tax_month: month, tax_year: year })).toBe(
            `${monthLabels[month]} ${year}`
          )
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })
})

describe('calcDepreciationFiscal', () => {
  it('always returns a finite integer in [0, harga] for non-negative integer harga', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100_000_000_000 }),
        fc.constantFrom(...KELOMPOK_VALUES),
        fc.constantFrom('GL' as const, 'SM' as const),
        (harga, kelompok, metode) => {
          const dep = calcDepreciationFiscal(harga, kelompok, metode)
          expect(Number.isFinite(dep)).toBe(true)
          expect(Number.isInteger(dep)).toBe(true)
          expect(dep).toBeGreaterThanOrEqual(0)
          expect(dep).toBeLessThanOrEqual(harga)
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })

  it('clamps non-positive or NaN harga to 0', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: -1_000_000_000, max: 0 }),
        fc.constantFrom(...KELOMPOK_VALUES),
        fc.constantFrom('GL' as const, 'SM' as const),
        (harga, kelompok, metode) => {
          expect(calcDepreciationFiscal(harga, kelompok, metode)).toBe(0)
        }
      ),
      { numRuns: NUM_RUNS }
    )
    expect(calcDepreciationFiscal(Number.NaN, 'kel_1', 'GL')).toBe(0)
  })

  it('is monotone non-decreasing in harga', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 50_000_000_000 }),
        fc.integer({ min: 0, max: 50_000_000_000 }),
        fc.constantFrom(...KELOMPOK_VALUES),
        fc.constantFrom('GL' as const, 'SM' as const),
        (hargaA, delta, kelompok, metode) => {
          const low = calcDepreciationFiscal(hargaA, kelompok, metode)
          const high = calcDepreciationFiscal(hargaA + delta, kelompok, metode)
          expect(high).toBeGreaterThanOrEqual(low)
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })

  it('applies double-declining (2x GL) for non-buildings and equal GL/SM for buildings', async () => {
    // Use multiples of 80 (LCM of 16 and 20) so kel_1..kel_4 GL & SM are exact integers.
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100_000_000 }).map(n => n * 80),
        fc.constantFrom(...NON_BUILDING_KELOMPOK),
        (harga, kelompok) => {
          const gl = calcDepreciationFiscal(harga, kelompok, 'GL')
          const sm = calcDepreciationFiscal(harga, kelompok, 'SM')
          expect(sm).toBe(gl * 2)
        }
      ),
      { numRuns: NUM_RUNS }
    )

    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100_000_000_000 }),
        fc.constantFrom(...BUILDING_KELOMPOK),
        (harga, kelompok) => {
          const gl = calcDepreciationFiscal(harga, kelompok, 'GL')
          const sm = calcDepreciationFiscal(harga, kelompok, 'SM')
          expect(sm).toBe(gl)
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })

  it('falls back to 25% rate for unknown kelompok', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000_000 }),
        fc.string().filter(s => !KELOMPOK_VALUES.includes(s)),
        fc.constantFrom('GL' as const, 'SM' as const),
        (harga, unknownKelompok, metode) => {
          expect(calcDepreciationFiscal(harga, unknownKelompok, metode)).toBe(
            Math.round(harga * 0.25)
          )
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })
})

describe('calcBadanLrRow', () => {
  const arbAmount = fc.integer({ min: -10_000_000_000, max: 10_000_000_000 })

  it('computes objekTidakFinal and nilaiFiskal accurately for revenue and expense categories', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom(...ALL_LR_CATEGORIES),
        arbAmount,
        arbAmount,
        arbAmount,
        arbAmount,
        arbAmount,
        (kategori, kom, nonObj, fin, fpo, fne) => {
          const res = calcBadanLrRow({
            kategori,
            nilai_komersial: kom,
            tidak_objek: nonObj,
            pph_final: fin,
            penyesuaian_positif: fpo,
            penyesuaian_negatif: fne
          })

          const expectedObjek = kom - nonObj - fin
          expect(res.objekTidakFinal).toBe(expectedObjek)

          const isRev = (REV_CATEGORIES as readonly string[]).includes(kategori)
          const expectedFiskal = isRev
            ? expectedObjek + fpo - fne
            : expectedObjek - fpo + fne
          expect(res.nilaiFiskal).toBe(expectedFiskal)
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })

  it('exhibits opposite adjustment sign between revenue and expense rows', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom(...REV_CATEGORIES),
        fc.constantFrom(...EXP_CATEGORIES),
        arbAmount,
        arbAmount,
        arbAmount,
        arbAmount,
        arbAmount,
        (revCat, expCat, kom, nonObj, fin, fpo, fne) => {
          const rev = calcBadanLrRow({
            kategori: revCat,
            nilai_komersial: kom,
            tidak_objek: nonObj,
            pph_final: fin,
            penyesuaian_positif: fpo,
            penyesuaian_negatif: fne
          })
          const exp = calcBadanLrRow({
            kategori: expCat,
            nilai_komersial: kom,
            tidak_objek: nonObj,
            pph_final: fin,
            penyesuaian_positif: fpo,
            penyesuaian_negatif: fne
          })
          expect(rev.objekTidakFinal).toBe(exp.objekTidakFinal)
          expect(
            (rev.nilaiFiskal - rev.objekTidakFinal) + (exp.nilaiFiskal - exp.objekTidakFinal)
          ).toBe(0)
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })
})

describe('SPT Tahunan reference catalogs', () => {
  it('matches PMK 101/PMK.010/2016 PTKP ladder', () => {
    expect(PTKP_OPTIONS).toHaveLength(12)
    expect(new Set(PTKP_OPTIONS.map(o => o.value)).size).toBe(12)

    const byCode = new Map(PTKP_OPTIONS.map(o => [o.value, o.amount]))
    for (let t = 0; t <= 3; t++) {
      expect(byCode.get(`TK/${t}`)).toBe(54_000_000 + t * 4_500_000)
      expect(byCode.get(`K/${t}`)).toBe(58_500_000 + t * 4_500_000)
      expect(byCode.get(`K/I/${t}`)).toBe(112_500_000 + t * 4_500_000)
    }
  })

  it('has unique fiscal adjustment codes and omits FPO-03 per PER-11/PJ/2025', () => {
    const codes = KODE_PENYESUAIAN_FISKAL.map(k => k.value)
    expect(new Set(codes).size).toBe(codes.length)
    expect(codes).not.toContain('FPO-03')
  })

  it('has valid unique depreciation groups with 0 < gl <= sm <= 0.5', () => {
    expect(DEPRECIATION_KELOMPOK_OPTIONS).toHaveLength(6)
    expect(new Set(DEPRECIATION_KELOMPOK_OPTIONS.map(k => k.value)).size).toBe(6)
    for (const k of DEPRECIATION_KELOMPOK_OPTIONS) {
      expect(k.gl).toBeGreaterThan(0)
      expect(k.sm).toBeGreaterThanOrEqual(k.gl)
      expect(k.sm).toBeLessThanOrEqual(0.5)
    }
  })
})
