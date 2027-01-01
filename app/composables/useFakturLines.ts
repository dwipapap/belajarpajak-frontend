import type { TaxInputLineCreate, TaxInvoiceLineCreate } from '~/types/api'

type AnyFakturLine = TaxInvoiceLineCreate | TaxInputLineCreate

export interface UseFakturLinesOptions {
  /** When true, respects manual DPP / DPP Nilai Lain / PPN / PPnBM values on each line. */
  manualTax?: boolean
}

/**
 * Shared line-item CRUD, selection, modal state, and live tax totals for
 * Faktur Keluaran, Faktur Masukan, and Guru broadcast forms.
 */
export function useFakturLines<T extends AnyFakturLine>(
  transactionCode: () => string,
  options: UseFakturLinesOptions = {}
) {
  const lines = ref<T[]>([]) as Ref<T[]>
  const selectedLines = ref(new Set<number>())
  const modalOpen = ref(false)
  const editingIndex = ref<number | null>(null)

  const editingLine = computed(() =>
    editingIndex.value === null ? null : lines.value[editingIndex.value] ?? null
  )

  const dppOtherForced = computed(() => DPP_OTHER_CODES.includes(transactionCode()))

  const calculatedLines = computed(() =>
    lines.value.map((line) => {
      const useDppOther = dppOtherForced.value ? true : line.use_dpp_other
      const auto = calculateLine({ ...line, use_dpp_other: useDppOther })
      if (!options.manualTax) return auto
      return {
        total_price: auto.total_price,
        dpp: line.dpp !== undefined && line.dpp !== null ? Number(line.dpp) : auto.dpp,
        dpp_other: useDppOther
          ? (line.dpp_other !== undefined && line.dpp_other !== null ? Number(line.dpp_other) : auto.dpp_other)
          : 0,
        ppn: line.ppn !== undefined && line.ppn !== null ? Number(line.ppn) : auto.ppn,
        ppnbm: line.ppnbm !== undefined && line.ppnbm !== null ? Number(line.ppnbm) : auto.ppnbm
      }
    })
  )

  const totals = computed(() =>
    calculatedLines.value.reduce(
      (acc, item) => ({
        total_price: acc.total_price + item.total_price,
        dpp: acc.dpp + item.dpp,
        dpp_other: acc.dpp_other + item.dpp_other,
        ppn: acc.ppn + item.ppn,
        ppnbm: acc.ppnbm + item.ppnbm
      }),
      { total_price: 0, dpp: 0, dpp_other: 0, ppn: 0, ppnbm: 0 }
    )
  )

  const totalDiscount = computed(() =>
    lines.value.reduce((sum, line) => sum + Number(line.discount || 0), 0)
  )

  const showDppOther = computed(() => calculatedLines.value.some(item => item.dpp_other > 0))
  const showPpnbm = computed(() =>
    lines.value.some(line => Number(line.ppnbm_rate_percent) > 0 || Number(line.ppnbm || 0) > 0)
  )

  function openAddLine() {
    editingIndex.value = null
    modalOpen.value = true
  }

  function openEditLine(index: number) {
    editingIndex.value = index
    modalOpen.value = true
  }

  function saveLine(line: T) {
    if (editingIndex.value === null) lines.value = [...lines.value, line]
    else lines.value = lines.value.map((item, i) => (i === editingIndex.value ? line : item))
    editingIndex.value = null
    selectedLines.value = new Set()
  }

  function toggleLine(index: number) {
    const next = new Set(selectedLines.value)
    if (next.has(index)) next.delete(index)
    else next.add(index)
    selectedLines.value = next
  }

  function removeSelectedLines() {
    lines.value = lines.value.filter((_, index) => !selectedLines.value.has(index))
    selectedLines.value = new Set()
  }

  return {
    lines,
    selectedLines,
    modalOpen,
    editingIndex,
    editingLine,
    dppOtherForced,
    calculatedLines,
    totals,
    totalDiscount,
    showDppOther,
    showPpnbm,
    openAddLine,
    openEditLine,
    saveLine,
    toggleLine,
    removeSelectedLines
  }
}

/** Sync tax_year and tax_month whenever invoice_date changes. */
export function useInvoiceDatePeriod(state: { invoice_date: string, tax_year: number, tax_month: number }) {
  watch(
    () => state.invoice_date,
    (value) => {
      if (!value) return
      const [year, month] = value.split('-')
      if (year) state.tax_year = Number(year)
      if (month) state.tax_month = Number(month)
    }
  )
}
