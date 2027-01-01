import { describe, expect, it } from 'vitest'
import * as fc from 'fast-check'
import {
  calculateLine,
  formatInvoiceNumber,
  loadFacilityOptions,
  selfCheckFakturPreview,
  unitOptionsByType,
  validateFakturCreate,
  validateFakturLine,
  validateFakturMasukanCreate
} from '~/utils/faktur'

const NUM_RUNS = 200

function roundHalfUpBigInt(num: bigint, den: bigint): bigint {
  if (num < 0n) return 0n
  const q = num / den
  const rem = num % den
  return rem * 2n >= den ? q + 1n : q
}

const arbPrice = fc.integer({ min: 0, max: 10_000_000_000 })
const arbQtyMilli = fc.integer({ min: 0, max: 100_000 })
const arbDiscount = fc.integer({ min: 0, max: 10_000_000_000 })
const arbRateBasis = fc.integer({ min: 0, max: 10_000 }) // 0.00% .. 100.00%
const arbDigits = (len: number) =>
  fc.stringMatching(new RegExp(`^\\d{${len}}$`))

describe('calculateLine', () => {
  it('passes exact baseline fixture self-check', () => {
    expect(() => selfCheckFakturPreview()).not.toThrow()
  })

  it('always returns integer rupiah amounts matching exact BigInt ROUND_HALF_UP arithmetic', async () => {
    await fc.assert(
      fc.property(
        arbPrice,
        arbQtyMilli,
        arbDiscount,
        arbRateBasis,
        arbRateBasis,
        fc.boolean(),
        (unitPrice, qtyMilli, discount, ppnBasis, ppnbmBasis, useDppOther) => {
          const quantity = qtyMilli / 1000
          const ppnRate = ppnBasis / 100
          const ppnbmRate = ppnbmBasis / 100

          const actual = calculateLine({
            unit_price: unitPrice,
            quantity,
            discount,
            use_dpp_other: useDppOther,
            ppn_rate_percent: ppnRate,
            ppnbm_rate_percent: ppnbmRate
          })

          for (const v of [
            actual.total_price,
            actual.dpp,
            actual.dpp_other,
            actual.ppn,
            actual.ppnbm
          ]) {
            expect(Number.isInteger(v)).toBe(true)
            expect(Number.isFinite(v)).toBe(true)
            expect(v).toBeGreaterThanOrEqual(0)
          }

          const expectedTotal = roundHalfUpBigInt(BigInt(unitPrice) * BigInt(qtyMilli), 1000n)
          const rawDpp = expectedTotal - BigInt(discount)
          const expectedDpp = rawDpp < 0n ? 0n : rawDpp
          const expectedDppOther = useDppOther ? roundHalfUpBigInt(expectedDpp * 11n, 12n) : 0n
          const expectedPpnBase = useDppOther ? expectedDppOther : expectedDpp
          const expectedPpn = roundHalfUpBigInt(expectedPpnBase * BigInt(ppnBasis), 10_000n)
          // PPnBM is ALWAYS computed on dpp, never dpp_other
          const expectedPpnbm = roundHalfUpBigInt(expectedDpp * BigInt(ppnbmBasis), 10_000n)

          expect(actual.total_price).toBe(Number(expectedTotal))
          expect(actual.dpp).toBe(Number(expectedDpp))
          expect(actual.dpp_other).toBe(Number(expectedDppOther))
          expect(actual.ppn).toBe(Number(expectedPpn))
          expect(actual.ppnbm).toBe(Number(expectedPpnbm))

          if (!useDppOther) {
            expect(actual.dpp_other).toBe(0)
          } else {
            const diff = 12n * BigInt(actual.dpp_other) - 11n * BigInt(actual.dpp)
            const absDiff = diff < 0n ? -diff : diff
            expect(absDiff <= 6n).toBe(true)
          }
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })

  it('never produces negative dpp even when discount exceeds total_price', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.integer({ min: 0, max: 10_000 }),
        fc.integer({ min: 1, max: 1_000_000 }),
        fc.boolean(),
        (unitPrice, qtyMilli, extraDiscount, useDppOther) => {
          const quantity = qtyMilli / 1000
          const totalApprox = Math.ceil(unitPrice * quantity)
          const res = calculateLine({
            unit_price: unitPrice,
            quantity,
            discount: totalApprox + extraDiscount,
            use_dpp_other: useDppOther,
            ppn_rate_percent: 12,
            ppnbm_rate_percent: 20
          })
          expect(res.dpp).toBe(0)
          expect(res.dpp_other).toBe(0)
          expect(res.ppn).toBe(0)
          expect(res.ppnbm).toBe(0)
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })

  it('returns zero totals when quantity is zero', async () => {
    await fc.assert(
      fc.property(arbPrice, arbDiscount, arbRateBasis, arbRateBasis, fc.boolean(), (unitPrice, discount, ppnB, ppnbmB, useDppOther) => {
        const res = calculateLine({
          unit_price: unitPrice,
          quantity: 0,
          discount,
          use_dpp_other: useDppOther,
          ppn_rate_percent: ppnB / 100,
          ppnbm_rate_percent: ppnbmB / 100
        })
        expect(res).toEqual({
          total_price: 0,
          dpp: 0,
          dpp_other: 0,
          ppn: 0,
          ppnbm: 0
        })
      }),
      { numRuns: NUM_RUNS }
    )
  })

  it('keeps ppn monotone in price & rate, and ppnbm invariant to use_dpp_other', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000_000 }),
        fc.integer({ min: 0, max: 1_000_000_000 }),
        arbQtyMilli,
        arbRateBasis,
        arbRateBasis,
        arbRateBasis,
        fc.boolean(),
        (priceA, deltaPrice, qtyMilli, rateA, deltaRate, ppnbmBasis, useDppOther) => {
          const quantity = qtyMilli / 1000
          const priceLow = priceA
          const priceHigh = priceA + deltaPrice
          const rateLow = rateA / 100
          const rateHigh = Math.min(10000, rateA + deltaRate) / 100
          const ppnbmRate = ppnbmBasis / 100

          const rBase = calculateLine({
            unit_price: priceLow,
            quantity,
            discount: 0,
            use_dpp_other: useDppOther,
            ppn_rate_percent: rateLow,
            ppnbm_rate_percent: ppnbmRate
          })
          const rHigherPrice = calculateLine({
            unit_price: priceHigh,
            quantity,
            discount: 0,
            use_dpp_other: useDppOther,
            ppn_rate_percent: rateLow,
            ppnbm_rate_percent: ppnbmRate
          })
          const rHigherRate = calculateLine({
            unit_price: priceLow,
            quantity,
            discount: 0,
            use_dpp_other: useDppOther,
            ppn_rate_percent: rateHigh,
            ppnbm_rate_percent: ppnbmRate
          })
          const rFlippedDppOther = calculateLine({
            unit_price: priceLow,
            quantity,
            discount: 0,
            use_dpp_other: !useDppOther,
            ppn_rate_percent: rateLow,
            ppnbm_rate_percent: ppnbmRate
          })

          expect(rHigherPrice.ppn).toBeGreaterThanOrEqual(rBase.ppn)
          expect(rHigherPrice.ppnbm).toBeGreaterThanOrEqual(rBase.ppnbm)
          expect(rHigherRate.ppn).toBeGreaterThanOrEqual(rBase.ppn)
          expect(rFlippedDppOther.ppnbm).toBe(rBase.ppnbm)
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })
})

describe('formatInvoiceNumber', () => {
  it('formats any 17-digit string as XX.XX-XX.XXXXXXXXXXX', async () => {
    await fc.assert(
      fc.property(arbDigits(17), (digits) => {
        const formatted = formatInvoiceNumber(digits)
        expect(formatted).toMatch(/^\d{2}\.\d{2}-\d{2}\.\d{11}$/)
        expect(formatted.replace(/[.-]/g, '')).toBe(digits)
      }),
      { numRuns: NUM_RUNS }
    )
  })

  it('formats any 16-digit legacy string as XXX.XXX-XX.XXXXXXXX', async () => {
    await fc.assert(
      fc.property(arbDigits(16), (digits) => {
        const formatted = formatInvoiceNumber(digits)
        expect(formatted).toMatch(/^\d{3}\.\d{3}-\d{2}\.\d{8}$/)
        expect(formatted.replace(/[.-]/g, '')).toBe(digits)
      }),
      { numRuns: NUM_RUNS }
    )
  })

  it('returns "-" for null, undefined, or empty string', () => {
    expect(formatInvoiceNumber(null)).toBe('-')
    expect(formatInvoiceNumber(undefined)).toBe('-')
    expect(formatInvoiceNumber('')).toBe('-')
  })
})

describe('validateFakturCreate identity parity', () => {
  const baseValid = {
    transaction_code: '01',
    invoice_date: '2026-01-15',
    invoice_kind: 'normal' as const,
    tax_month: 1,
    tax_year: 2026,
    buyer_name: 'PT Contoh',
    lines: [{}]
  }

  it('aliases validateFakturMasukanCreate to validateFakturCreate', () => {
    expect(validateFakturMasukanCreate).toBe(validateFakturCreate)
  })

  it('accepts valid 16-digit NIK and rejects invalid NIKs', async () => {
    await fc.assert(
      fc.property(arbDigits(16), (nik) => {
        const errors = validateFakturCreate({
          ...baseValid,
          buyer_identity_type: 'nik',
          buyer_identity_number: nik
        })
        expect(errors).toEqual([])
      }),
      { numRuns: NUM_RUNS }
    )

    await fc.assert(
      fc.property(
        fc.string().filter(s => !/^\d{16}$/.test(s)),
        (badNik) => {
          const errors = validateFakturCreate({
            ...baseValid,
            buyer_identity_type: 'nik',
            buyer_identity_number: badNik
          })
          expect(errors.some(e => e.name === 'buyer_identity_number')).toBe(true)
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })

  it('accepts 15 or 16 digit NPWP with optional dots/hyphens and rejects invalid NPWPs', async () => {
    await fc.assert(
      fc.property(fc.oneof(arbDigits(15), arbDigits(16)), (npwp) => {
        const errors = validateFakturCreate({
          ...baseValid,
          buyer_identity_type: 'npwp',
          buyer_identity_number: npwp
        })
        expect(errors).toEqual([])
      }),
      { numRuns: NUM_RUNS }
    )

    await fc.assert(
      fc.property(
        fc.string().filter(s => !/^\d{15,16}$/.test(s.replace(/[.-]/g, ''))),
        (badNpwp) => {
          const errors = validateFakturCreate({
            ...baseValid,
            buyer_identity_type: 'npwp',
            buyer_identity_number: badNpwp
          })
          expect(errors.some(e => e.name === 'buyer_identity_number')).toBe(true)
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })

  it('requires document number for paspor and identitas_lain', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom('paspor' as const, 'identitas_lain' as const),
        fc.string({ minLength: 1 }),
        (idType, idNum) => {
          const missingDoc = validateFakturCreate({
            ...baseValid,
            buyer_identity_type: idType,
            buyer_identity_number: idNum,
            buyer_document_number: ''
          })
          expect(missingDoc.some(e => e.name === 'buyer_document_number')).toBe(true)

          const withDoc = validateFakturCreate({
            ...baseValid,
            buyer_identity_type: idType,
            buyer_identity_number: idNum,
            buyer_document_number: 'DOC-123'
          })
          expect(withDoc).toEqual([])
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })

  it('validates quantity precision (max 3 decimals) in validateFakturLine', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 100_000 }), (milli) => {
        const errors = validateFakturLine({
          item_name: 'Barang',
          unit: 'Unit',
          unit_price: 10_000,
          quantity: milli / 1000
        })
        expect(errors).toEqual([])
      }),
      { numRuns: NUM_RUNS }
    )

    const tooManyDecimals = validateFakturLine({
      item_name: 'Barang',
      unit: 'Unit',
      unit_price: 10_000,
      quantity: 1.2345
    })
    expect(tooManyDecimals.some(e => e.name === 'quantity')).toBe(true)
  })
})

describe('unitOptionsByType', () => {
  it('returns 25 unique non-empty barang units and 11 unique non-empty jasa units', () => {
    expect(unitOptionsByType.barang).toHaveLength(25)
    expect(unitOptionsByType.jasa).toHaveLength(11)

    for (const kind of ['barang', 'jasa'] as const) {
      const units = unitOptionsByType[kind]
      expect(new Set(units).size).toBe(units.length)
      for (const u of units) {
        expect(typeof u).toBe('string')
        expect(u.trim().length).toBeGreaterThan(0)
        expect(u.trim()).toBe(u)
      }
    }
  })
})

describe('loadFacilityOptions', () => {
  it('returns 27/27 for 07, 10/10 for 08, and empty fallback for any other code', async () => {
    const catalog = await loadFacilityOptions()
    const cached = await loadFacilityOptions()
    expect(cached).toBe(catalog)

    expect(catalog['07'].additional_info).toHaveLength(27)
    expect(catalog['07'].facility_stamp).toHaveLength(27)
    expect(catalog['08'].additional_info).toHaveLength(10)
    expect(catalog['08'].facility_stamp).toHaveLength(10)

    const record = catalog as unknown as Record<
      string,
      { additional_info: unknown[]; facility_stamp: unknown[] } | undefined
    >

    for (const code of ['01', '02', '03', '04', '05', '06', '09', '10']) {
      expect(record[code]?.additional_info ?? []).toEqual([])
      expect(record[code]?.facility_stamp ?? []).toEqual([])
    }

    await fc.assert(
      fc.property(
        fc.string().filter(s => s !== '07' && s !== '08'),
        (otherCode) => {
          expect(record[otherCode]?.additional_info ?? []).toEqual([])
          expect(record[otherCode]?.facility_stamp ?? []).toEqual([])
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })
})
