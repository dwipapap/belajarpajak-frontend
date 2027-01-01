import { describe, expect, it } from 'vitest'
import * as fc from 'fast-check'
import type { AssignmentDocType, Me, TaxReturnType } from '~/types/api'
import {
  ALL_MODULE_KEYS,
  EBUPOT_KEYS,
  EFAKTUR_KEYS,
  FALLBACK_MODULE_CATALOG,
  MODULE_GROUPS,
  SPT_KEYS,
  docTypeToModuleKey,
  isAnyModuleEnabled,
  isModuleEnabled,
  isRouteAllowedForUser,
  sptReturnTypeToModuleKey
} from '~/utils/modules'

const NUM_RUNS = 200

function makeUser(role: Me['role'], enabledModules?: string[]): Me {
  return {
    id: 1,
    email: 'user@example.com',
    username: 'user',
    full_name: 'Test User',
    role,
    tenant_id: role === 'superadmin' ? null : 1,
    tenant_name: role === 'superadmin' ? null : 'SMK Contoh',
    is_active: true,
    must_change_password: false,
    enabled_modules: enabledModules
  }
}

const ALL_DOC_TYPES: AssignmentDocType[] = [
  'bp21', 'bp26', 'bppu', 'bpmp', 'bpnr', 'sp', 'cy',
  'faktur_keluaran', 'faktur_masukan',
  'spt_ppn', 'spt_pph_unifikasi', 'spt_pph_21_26', 'spt_pph21_26',
  'spt_tahunan_op', 'spt_tahunan_badan'
]

const ALL_RETURN_TYPES: TaxReturnType[] = [
  'ppn', 'pph_unifikasi', 'pph_21_26', 'pph21_26',
  'pph_op_tahunan', 'pph_badan_tahunan'
]

describe('retur route guard regression (34b7f7a)', () => {
  const arbSuffix = fc.oneof(
    fc.constantFrom('', '/', '/create', '/123', '/999'),
    fc.integer({ min: 1, max: 999_999 }).map(id => `/${id}`),
    fc.integer({ min: 1, max: 999_999 }).map(id => `/${id}/edit`)
  )

  it('blocks /e-faktur/retur-masukan and /e-faktur/retur-keluaran whenever retur is disabled', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom('siswa' as const, 'guru' as const),
        arbSuffix,
        fc.subarray(ALL_MODULE_KEYS.filter(k => k !== 'retur')),
        (role, suffix, enabledWithoutRetur) => {
          const user = makeUser(role, enabledWithoutRetur)
          expect(isRouteAllowedForUser(`/${role}/e-faktur/retur-masukan${suffix}`, user)).toBe(false)
          expect(isRouteAllowedForUser(`/${role}/e-faktur/retur-keluaran${suffix}`, user)).toBe(false)
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })

  it('allows /e-faktur/retur-masukan and /e-faktur/retur-keluaran when retur is enabled', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom('siswa' as const, 'guru' as const),
        arbSuffix,
        fc.subarray(ALL_MODULE_KEYS.filter(k => k !== 'retur')),
        (role, suffix, otherModules) => {
          const user = makeUser(role, ['retur', ...otherModules])
          expect(isRouteAllowedForUser(`/${role}/e-faktur/retur-masukan${suffix}`, user)).toBe(true)
          expect(isRouteAllowedForUser(`/${role}/e-faktur/retur-keluaran${suffix}`, user)).toBe(true)
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })

  it('allows superadmin even with empty enabled_modules', async () => {
    const admin = makeUser('superadmin', [])
    await fc.assert(
      fc.property(
        fc.constantFrom('siswa', 'guru'),
        fc.constantFrom('retur-masukan', 'retur-keluaran'),
        arbSuffix,
        (role, kind, suffix) => {
          expect(isRouteAllowedForUser(`/${role}/e-faktur/${kind}${suffix}`, admin)).toBe(true)
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })
})

describe('isRouteAllowedForUser general gating', () => {
  it('gates each eBupot slip module independently and gates a1/a2 by bpmp', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom('siswa' as const, 'guru' as const),
        fc.constantFrom(...EBUPOT_KEYS),
        fc.constantFrom('', '/', '/create', '/42'),
        fc.boolean(),
        (role, mod, suffix, enabled) => {
          const user = makeUser(role, enabled ? [mod] : [])
          expect(isRouteAllowedForUser(`/${role}/${mod}${suffix}`, user)).toBe(enabled)
        }
      ),
      { numRuns: NUM_RUNS }
    )

    for (const role of ['siswa', 'guru'] as const) {
      const noBpmp = makeUser(role, ALL_MODULE_KEYS.filter(k => k !== 'bpmp'))
      const withBpmp = makeUser(role, ['bpmp'])
      for (const form of ['a1', 'a2']) {
        expect(isRouteAllowedForUser(`/${role}/${form}`, noBpmp)).toBe(false)
        expect(isRouteAllowedForUser(`/${role}/${form}/123`, noBpmp)).toBe(false)
        expect(isRouteAllowedForUser(`/${role}/${form}`, withBpmp)).toBe(true)
        expect(isRouteAllowedForUser(`/${role}/${form}/123`, withBpmp)).toBe(true)
      }
    }
  })

  it('gates SPT routes iff any spt_* module is enabled, and keeps pembayaran base/mandiri open', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom('siswa' as const, 'guru' as const),
        fc.subarray([...ALL_MODULE_KEYS]),
        (role, enabled) => {
          const user = makeUser(role, enabled)
          const hasAnySpt = SPT_KEYS.some(k => enabled.includes(k))
          expect(isRouteAllowedForUser(`/${role}/spt`, user)).toBe(hasAnySpt)
          expect(isRouteAllowedForUser(`/${role}/spt/create`, user)).toBe(hasAnySpt)
          expect(isRouteAllowedForUser(`/${role}/spt/123`, user)).toBe(hasAnySpt)

          const hasAnyFaktur = EFAKTUR_KEYS.some(k => enabled.includes(k))
          expect(isRouteAllowedForUser(`/${role}/e-faktur`, user)).toBe(hasAnyFaktur)
        }
      ),
      { numRuns: NUM_RUNS }
    )

    const emptySiswa = makeUser('siswa', [])
    expect(isRouteAllowedForUser('/siswa/pembayaran', emptySiswa)).toBe(true)
    expect(isRouteAllowedForUser('/siswa/pembayaran/mandiri', emptySiswa)).toBe(true)
    expect(isRouteAllowedForUser('/siswa/pembayaran/deposit', emptySiswa)).toBe(false)
    expect(isRouteAllowedForUser('/siswa/pembayaran/pbk', emptySiswa)).toBe(false)
    expect(isRouteAllowedForUser('/siswa/pembayaran/tagihan', emptySiswa)).toBe(false)
    expect(isRouteAllowedForUser('/siswa/pembayaran/angsuran', emptySiswa)).toBe(false)
  })
})

describe('module catalog and total mappings', () => {
  it('keeps ALL_MODULE_KEYS and FALLBACK_MODULE_CATALOG in exact unique sync', () => {
    const allSet = new Set<string>(ALL_MODULE_KEYS)
    expect(allSet.size).toBe(ALL_MODULE_KEYS.length)

    const catalogKeys = FALLBACK_MODULE_CATALOG.map(c => c.key)
    expect(new Set(catalogKeys).size).toBe(catalogKeys.length)
    expect(new Set(catalogKeys)).toEqual(allSet)

    const groupSet = new Set<string>(MODULE_GROUPS)
    for (const item of FALLBACK_MODULE_CATALOG) {
      expect(item.label.trim().length).toBeGreaterThan(0)
      expect(groupSet.has(item.group)).toBe(true)
      for (const dep of item.depends_on) {
        expect(allSet.has(dep)).toBe(true)
      }
    }
  })

  it('includes and maps spt_tahunan_op and spt_tahunan_badan properly', () => {
    expect(ALL_MODULE_KEYS).toContain('spt_tahunan_op')
    expect(ALL_MODULE_KEYS).toContain('spt_tahunan_badan')
    expect(SPT_KEYS).toContain('spt_tahunan_op')
    expect(SPT_KEYS).toContain('spt_tahunan_badan')

    expect(docTypeToModuleKey('spt_tahunan_op')).toBe('spt_tahunan_op')
    expect(docTypeToModuleKey('spt_tahunan_badan')).toBe('spt_tahunan_badan')
    expect(sptReturnTypeToModuleKey('pph_op_tahunan')).toBe('spt_tahunan_op')
    expect(sptReturnTypeToModuleKey('pph_badan_tahunan')).toBe('spt_tahunan_badan')
  })

  it('maps every AssignmentDocType and TaxReturnType to a valid module key', () => {
    const allSet = new Set<string>(ALL_MODULE_KEYS)

    for (const dt of ALL_DOC_TYPES) {
      const key = docTypeToModuleKey(dt)
      expect(key).toBeTruthy()
      expect(allSet.has(key)).toBe(true)
    }

    for (const rt of ALL_RETURN_TYPES) {
      const key = sptReturnTypeToModuleKey(rt)
      expect(key).toBeTruthy()
      expect(SPT_KEYS).toContain(key)
      expect(allSet.has(key)).toBe(true)
    }
  })

  it('respects enabled_modules vs superadmin/null defaults in isModuleEnabled and isAnyModuleEnabled', async () => {
    expect(isModuleEnabled(null, 'retur')).toBe(true)
    expect(isModuleEnabled(undefined, 'retur')).toBe(true)
    expect(isModuleEnabled(makeUser('siswa', undefined), 'retur')).toBe(true)
    expect(isModuleEnabled(makeUser('superadmin', []), 'retur')).toBe(true)
    expect(isAnyModuleEnabled(makeUser('superadmin', []), SPT_KEYS)).toBe(true)

    await fc.assert(
      fc.property(
        fc.constantFrom('siswa' as const, 'guru' as const),
        fc.subarray([...ALL_MODULE_KEYS]),
        fc.constantFrom(...ALL_MODULE_KEYS),
        (role, enabled, target) => {
          const user = makeUser(role, enabled)
          expect(isModuleEnabled(user, target)).toBe(enabled.includes(target))
        }
      ),
      { numRuns: NUM_RUNS }
    )
  })
})
