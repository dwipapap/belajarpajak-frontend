import type { SptPrepopulateResult, TaxReturnRead } from '~/types/api'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPayload = Record<string, any>

export interface SptTahunanWorkspaceOptions<T extends AnyPayload> {
  spt: () => TaxReturnRead
  readonly: () => boolean
  label: string
  clonePayload: (raw: AnyPayload | null | undefined) => T
  onUpdated: () => void
  saveToastTitle: string
  prepopToastTitle: string
}

/**
 * Shared state, dirty tracking, save/recalculate, prepopulate, and row helpers
 * for both SPT Tahunan OP and Badan workspaces.
 */
export function useSptTahunanWorkspace<T extends AnyPayload>(opts: SptTahunanWorkspaceOptions<T>) {
  const { apiFetch } = useApi()
  const toast = useToast()

  const activeTab = ref<string>('induk')
  const saving = ref(false)
  const prepopBusy = ref(false)
  const dirty = ref(false)

  const form = ref(opts.clonePayload(opts.spt().payload)) as Ref<T>

  watch(
    () => opts.spt().payload,
    (val) => {
      form.value = opts.clonePayload(val)
      dirty.value = false
    }
  )

  watch(form, () => {
    dirty.value = true
  }, { deep: true })

  const calc = computed<AnyPayload>(() => form.value.calculated || {})
  const isReadonly = computed(() => opts.readonly() || opts.spt().status !== 'draft')

  function bindVisibleTabs(visibleTabs: ComputedRef<{ value: string }[]>) {
    watch(visibleTabs, (tabs) => {
      if (!tabs.some(t => t.value === activeTab.value)) {
        activeTab.value = 'induk'
      }
    })
  }

  async function savePayload(silent = false): Promise<boolean> {
    if (isReadonly.value) return true
    saving.value = true
    try {
      const updated = await apiFetch<TaxReturnRead>(`/api/v1/spt/${opts.spt().id}/payload`, {
        method: 'PATCH',
        body: { payload: form.value }
      })
      form.value = opts.clonePayload(updated.payload)
      dirty.value = false
      if (!silent) {
        toast.add({
          title: opts.saveToastTitle,
          color: 'success',
          icon: 'i-lucide-check-circle'
        })
      }
      opts.onUpdated()
      return true
    } catch (error) {
      toast.add({
        title: `Gagal menyimpan ${opts.label}`,
        description: apiErrorMessage(error),
        color: 'error',
        icon: 'i-lucide-circle-alert'
      })
      return false
    } finally {
      saving.value = false
    }
  }

  async function prepopulate(): Promise<void> {
    if (isReadonly.value) return
    prepopBusy.value = true
    try {
      // Save current edits first so prepopulate merges cleanly.
      await apiFetch(`/api/v1/spt/${opts.spt().id}/payload`, {
        method: 'PATCH',
        body: { payload: form.value }
      })
      const res = await apiFetch<SptPrepopulateResult>(`/api/v1/spt/${opts.spt().id}/prepopulate`, {
        method: 'POST'
      })
      form.value = opts.clonePayload(res.tax_return.payload)
      dirty.value = false
      toast.add({
        title: opts.prepopToastTitle,
        description: res.notes.join(' '),
        color: 'info',
        icon: 'i-lucide-download-cloud'
      })
      opts.onUpdated()
    } catch (error) {
      toast.add({
        title: 'Gagal menarik data prepopulate',
        description: apiErrorMessage(error),
        color: 'error'
      })
    } finally {
      prepopBusy.value = false
    }
  }

  function addRow<R>(list: R[], row: R): void {
    list.push(row)
  }

  function removeRow<R>(list: R[], index: number): void {
    list.splice(index, 1)
  }

  function money(val: number | undefined | null): string {
    return formatCurrency(Number(val) || 0)
  }

  return {
    activeTab,
    saving,
    prepopBusy,
    dirty,
    form,
    calc,
    isReadonly,
    bindVisibleTabs,
    savePayload,
    prepopulate,
    addRow,
    removeRow,
    money
  }
}

export function cloneSptBase(raw: AnyPayload | null | undefined): AnyPayload {
  return raw ? JSON.parse(JSON.stringify(raw)) : {}
}

export function defaultUmkmRows() {
  return Array.from({ length: 12 }, (_, i) => ({
    bulan: i + 1,
    peredaran_bruto: 0,
    pph_final_dibayar: 0
  }))
}
