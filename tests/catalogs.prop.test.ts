import { describe, expect, it } from 'vitest'
import * as fc from 'fast-check'
import kodeBarangJasa from '~/utils/kodeBarangJasa.json'
import kodeFasilitasFaktur from '~/utils/kodeFasilitasFaktur.json'

const NUM_RUNS = 200

const MOJIBAKE_MARKERS = ['Ã', 'Â', 'â€', '...', '…', '\ufffd']

function hasInvalidTextArtifacts(text: string): boolean {
  for (const marker of MOJIBAKE_MARKERS) {
    if (text.includes(marker)) return true
  }
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) < 32) return true
  }
  return false
}

describe('kodeBarangJasa.json integrity (775b1d8)', () => {
  const rows = kodeBarangJasa as [string, string, string][]

  it('has exact counts: 1967 total (1348 barang, 619 jasa)', () => {
    expect(rows).toHaveLength(1967)
    expect(rows.filter(r => r[0] === 'b')).toHaveLength(1348)
    expect(rows.filter(r => r[0] === 'j')).toHaveLength(619)
  })

  it('validates every entry shape, 6-digit code, uniqueness, and clean UTF-8 text', () => {
    const seen = new Set<string>()
    const badEntries: string[] = []

    for (const entry of rows) {
      expect(Array.isArray(entry)).toBe(true)
      expect(entry).toHaveLength(3)
      const [kind, code, name] = entry
      expect(kind === 'b' || kind === 'j').toBe(true)
      expect(code).toMatch(/^\d{6}$/)
      expect(typeof name).toBe('string')
      expect(name.trim().length).toBeGreaterThan(0)

      const key = `${kind}:${code}`
      expect(seen.has(key)).toBe(false)
      seen.add(key)

      if (hasInvalidTextArtifacts(name) || hasInvalidTextArtifacts(code)) {
        badEntries.push(`${key} => ${name}`)
      }
    }

    expect(badEntries).toEqual([])
    expect(seen.has('b:000000')).toBe(true)
    expect(seen.has('j:000000')).toBe(true)
  })

  it('maintains invariants across random sampled indices', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: rows.length - 1 }), (idx) => {
        const entry = rows[idx]!
        expect(entry).toHaveLength(3)
        expect(['b', 'j']).toContain(entry[0])
        expect(entry[1]).toMatch(/^\d{6}$/)
        expect(entry[2].trim().length).toBeGreaterThan(0)
        expect(hasInvalidTextArtifacts(entry[2])).toBe(false)
      }),
      { numRuns: NUM_RUNS }
    )
  })
})

describe('kodeFasilitasFaktur.json integrity (d1ff0a6 / 775b1d8)', () => {
  it('contains exactly 07 (27/27) and 08 (10/10) with unique clean value/label pairs', () => {
    expect(Object.keys(kodeFasilitasFaktur).sort()).toEqual(['07', '08'])

    const expectations: Record<'07' | '08', number> = {
      '07': 27,
      '08': 10
    }

    for (const code of ['07', '08'] as const) {
      const expectedLen = expectations[code]
      const bucket = kodeFasilitasFaktur[code]

      for (const field of ['additional_info', 'facility_stamp'] as const) {
        const items = bucket[field]
        expect(items).toHaveLength(expectedLen)

        const seenValues = new Set<string>()
        const seenLabels = new Set<string>()
        for (const item of items) {
          expect(item.value).toMatch(/^TD\.\d{5}$/)
          expect(item.label.trim().length).toBeGreaterThan(0)
          expect(item.label.startsWith(`${item.value} - `)).toBe(true)
          expect(hasInvalidTextArtifacts(item.value)).toBe(false)
          expect(hasInvalidTextArtifacts(item.label)).toBe(false)
          expect(seenValues.has(item.value)).toBe(false)
          expect(seenLabels.has(item.label)).toBe(false)
          seenValues.add(item.value)
          seenLabels.add(item.label)
        }
      }
    }
  })
})
