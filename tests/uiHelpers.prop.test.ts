import { describe, expect, it } from 'vitest'
import * as fc from 'fast-check'
import type { Bp21Status } from '~/types/api'
import {
  FOREIGN_TIN_PATTERN,
  bupotCode,
  bupotTitle,
  bupotToolbarVisible,
  calculationMethodLabel,
  electronicSignatureLabel,
  facilityLabel,
  sptFlagLabel,
  statusLabel,
  terCategoryLabel,
  validateBpnrCreate,
  validateBupotCreate,
  validateSetorCreate,
  type BupotModule,
  type BupotToolbarAction
} from '~/utils/bupot'
import { bupotConfigs } from '~/utils/bupotConfigs'
import { quotaFillClass, quotaPercent } from '~/utils/dashboard'

const NUM_RUNS = 200

const ALL_BUPOT_MODULES: BupotModule[] = ['bppu', 'bp21', 'bp26', 'bpnr', 'sp', 'cy', 'bpmp']
const ALL_STATUSES: Bp21Status[] = ['draft', 'issued', 'invalid']
const ALL_ACTIONS: BupotToolbarAction[] = [
  'create', 'delete', 'issue', 'monitoring', 'import', 'bulk', 'cancel', 'refresh'
]

describe('bupotToolbarVisible & bupotTitle', () => {
  it('never throws and satisfies exact status visibility matrix', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom(...ALL_ACTIONS),
        fc.constantFrom(...ALL_STATUSES),
        (action, status) => {
          const visible = bupotToolbarVisible(action, status)
          expect(typeof visible).toBe('boolean')

          if (action === 'refresh' || action === 'monitoring' || action === 'bulk') {
            expect(visible).toBe(true)
          } else if (status === 'draft') {
            expect(visible).toBe(['create', 'delete', 'issue', 'import'].includes(action))
          } else if (status === 'issued') {
            expect(visible).toBe(action === 'cancel')
          } else {
            // invalid
            expect(visible).toBe(false)
          }
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })

  it('builds non-empty titles containing module code for every module/status', () => {
    for (const mod of ALL_BUPOT_MODULES) {
      for (const status of ALL_STATUSES) {
        const title = bupotTitle(mod, status)
        expect(title).toContain(bupotCode[mod])
        expect(title.trim().length).toBeGreaterThan(0)
      }
    }
  })
})

describe('bupot validation helpers', () => {
  const arbMaybeStr = fc.option(fc.string(), { nil: undefined })
  const arbMaybeNum = fc.option(
    fc.oneof(fc.integer({ min: -1_000_000, max: 1_000_000_000 }), fc.constant(Number.NaN)),
    { nil: undefined }
  )

  it('validateBupotCreate never throws on arbitrary inputs and returns clean error items', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          class_id: arbMaybeNum,
          tax_month: arbMaybeNum,
          tax_year: arbMaybeNum,
          recipient_identity_number: arbMaybeStr,
          recipient_name: arbMaybeStr,
          gross_income: arbMaybeNum,
          document_number: arbMaybeStr,
          withholder_npwp: arbMaybeStr,
          withholder_nitku: arbMaybeStr,
          recipient_nitku: arbMaybeStr,
          document_nitku: arbMaybeStr,
          tax_facility: arbMaybeStr,
          tax_object_code: arbMaybeStr,
          ter_category: fc.option(fc.string(), { nil: null })
        }),
        (state) => {
          const errors = validateBupotCreate(state)
          expect(Array.isArray(errors)).toBe(true)
          for (const err of errors) {
            expect(err.name.length).toBeGreaterThan(0)
            expect(err.message.length).toBeGreaterThan(0)
          }
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })

  it('validateBpnrCreate never throws and validates foreign TIN pattern', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          class_id: arbMaybeNum,
          tax_month: arbMaybeNum,
          tax_year: arbMaybeNum,
          recipient_identity_number: arbMaybeStr,
          recipient_name: arbMaybeStr,
          gross_income: arbMaybeNum,
          document_number: arbMaybeStr,
          withholder_npwp: arbMaybeStr,
          withholder_nitku: arbMaybeStr,
          recipient_nitku: arbMaybeStr,
          document_nitku: arbMaybeStr,
          tax_facility: arbMaybeStr
        }),
        (state) => {
          const errors = validateBpnrCreate(state)
          expect(Array.isArray(errors)).toBe(true)
          for (const err of errors) {
            expect(err.name.length).toBeGreaterThan(0)
            expect(err.message.length).toBeGreaterThan(0)
          }
        }
      ),
      { numRuns: NUM_RUNS }
    )

    await fc.assert(
      fc.property(fc.stringMatching(FOREIGN_TIN_PATTERN), (tin) => {
        const errors = validateBpnrCreate({
          class_id: 1,
          tax_month: 1,
          tax_year: 2026,
          recipient_identity_number: tin,
          recipient_name: 'Foreign Corp',
          gross_income: 1_000_000,
          document_number: 'DOC-1'
        })
        expect(errors).toEqual([])
      }),
      { numRuns: NUM_RUNS }
    )
  })

  it('validateSetorCreate never throws and requires positive dpp + optional 22-digit NITKU', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          class_id: arbMaybeNum,
          tax_month: arbMaybeNum,
          tax_year: arbMaybeNum,
          dpp: arbMaybeNum,
          document_number: arbMaybeStr,
          document_nitku: arbMaybeStr
        }),
        (state) => {
          const errors = validateSetorCreate(state)
          expect(Array.isArray(errors)).toBe(true)
          for (const err of errors) {
            expect(err.name.length).toBeGreaterThan(0)
            expect(err.message.length).toBeGreaterThan(0)
          }
        }
      ),
      { numRuns: NUM_RUNS }
    )

    const valid = validateSetorCreate({
      class_id: 1,
      tax_month: 5,
      tax_year: 2026,
      dpp: 500_000,
      document_number: 'REF-01',
      document_nitku: '1234567890123456789012'
    })
    expect(valid).toEqual([])
  })
})

describe('quotaPercent & quotaFillClass', () => {
  it('always returns a finite number in [0, 100] for used >= 0 and limit >= 0 or null', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.option(fc.integer({ min: 0, max: 1_000_000 }), { nil: null }),
        (used, limit) => {
          const pct = quotaPercent(used, limit)
          expect(Number.isFinite(pct)).toBe(true)
          expect(pct).toBeGreaterThanOrEqual(0)
          expect(pct).toBeLessThanOrEqual(100)

          if (limit === null || limit === 0) {
            expect(pct).toBe(0)
            expect(quotaFillClass(used, limit)).toBe('')
          } else if (used >= limit) {
            expect(pct).toBe(100)
            expect(quotaFillClass(used, limit)).toBe('is-full')
          } else if (used / limit >= 0.85) {
            expect(quotaFillClass(used, limit)).toBe('is-warn')
          } else {
            expect(quotaFillClass(used, limit)).toBe('')
          }
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })

  it('is monotone non-decreasing in used for fixed positive limit', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100_000 }),
        fc.integer({ min: 0, max: 100_000 }),
        fc.integer({ min: 1, max: 100_000 }),
        (usedA, delta, limit) => {
          expect(quotaPercent(usedA + delta, limit)).toBeGreaterThanOrEqual(
            quotaPercent(usedA, limit)
          )
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })
})

describe('status/type labels', () => {
  it('provides non-empty labels across all dictionaries', () => {
    for (const dict of [
      statusLabel,
      facilityLabel,
      sptFlagLabel,
      terCategoryLabel,
      calculationMethodLabel
    ]) {
      for (const [k, v] of Object.entries(dict)) {
        expect(k.length).toBeGreaterThan(0)
        expect(v.trim().length).toBeGreaterThan(0)
      }
    }
    expect(electronicSignatureLabel('signed')).toBe('Sudah Ditandatangani')
    expect(electronicSignatureLabel('unsigned')).toBe('Belum Ditandatangani')
  })
})

describe('bupotConfigs', () => {
  it('contains all 7 slip types with valid non-empty labels and preserved quirks', () => {
    expect(Object.keys(bupotConfigs).sort()).toEqual([...ALL_BUPOT_MODULES].sort())

    for (const mod of ALL_BUPOT_MODULES) {
      const cfg = bupotConfigs[mod]
      expect(cfg.module).toBe(mod)
      for (const field of [
        cfg.shortLabel,
        cfg.breadcrumbLabel,
        cfg.sideTitle,
        cfg.createButtonLabel,
        cfg.formTitle,
        cfg.recipientNameLabel,
        cfg.facilityFieldLabel,
        cfg.taxSectionTitle,
        cfg.dppPercentLabel,
        cfg.rateLabel,
        cfg.kapLabel
      ]) {
        expect(typeof field).toBe('string')
        expect(field.trim().length).toBeGreaterThan(0)
      }
    }

    // bp21: manual rate, no manual tax, guru examples, XML import
    expect(bupotConfigs.bp21.manualRate).toBe(true)
    expect(bupotConfigs.bp21.manualIncomeTax).toBe(false)
    expect(bupotConfigs.bp21.hasBp21Extras).toBe(true)
    expect(bupotConfigs.bp21.guruExamples?.module).toBe('bp21')
    expect(bupotConfigs.bp21.guru).toBeDefined()

    // bpmp: manual rate & manual tax, guru examples, no facility picker, dedicated PTKP section
    expect(bupotConfigs.bpmp.manualRate).toBe(true)
    expect(bupotConfigs.bpmp.manualIncomeTax).toBe(true)
    expect(bupotConfigs.bpmp.guruExamples?.module).toBe('bpmp')
    expect(bupotConfigs.bpmp.guru).toBeDefined()
    expect(bupotConfigs.bpmp.facilityMode).toBe('none')
    expect(bupotConfigs.bpmp.showStaticNoFacilityLabel).toBe(true)
    expect(bupotConfigs.bpmp.ptkpMode).toBe('dedicated_section')

    // sp & cy: omit counterparty, setor variant
    for (const mod of ['sp', 'cy'] as const) {
      expect(bupotConfigs[mod].hasCounterparty).toBe(false)
      expect(bupotConfigs[mod].counterpartyPlacement).toBe('none')
      expect(bupotConfigs[mod].validationMode).toBe('setor')
      expect(bupotConfigs[mod].tableVariant).toBe('setor')
    }

    // XML import flags
    for (const mod of ['bppu', 'bp21', 'bp26', 'bpmp'] as const) {
      expect(bupotConfigs[mod].hasImport).toBe(true)
    }
    for (const mod of ['bpnr', 'sp', 'cy'] as const) {
      expect(bupotConfigs[mod].hasImport).toBe(false)
    }

    // Only bp21 and bpmp expose guru examples
    for (const mod of ['bppu', 'bp26', 'bpnr', 'sp', 'cy'] as const) {
      expect(bupotConfigs[mod].guruExamples).toBeUndefined()
      expect(bupotConfigs[mod].guru).toBeUndefined()
    }
  })
})
