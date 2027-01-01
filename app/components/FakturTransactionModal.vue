<script setup lang="ts">
import type { TaxInvoiceLineCreate, TaxInvoiceLineType } from '~/types/api'
import type { ItemCodeOption } from '~/utils/faktur'

const props = defineProps<{
  /** Existing row when editing; null adds a new one. */
  line?: TaxInvoiceLineCreate | null
  /** Faktur-level kode transaksi — 04/05 force DPP Nilai Lain on every line. */
  transactionCode?: string
  /** When true (e.g. Siswa Faktur Keluaran), DPP, DPP Nilai Lain, PPN, and PPnBM are typed manually. */
  manualTax?: boolean
}>()

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ save: [TaxInvoiceLineCreate] }>()

/** The form always picks a kode from the list, so it is never null in here. */
type LineFormState = Omit<TaxInvoiceLineCreate, 'item_code' | 'dpp' | 'dpp_other' | 'ppn' | 'ppnbm'> & {
  item_code: string
  dpp: number
  dpp_other: number
  ppn: number
  ppnbm: number
}

function emptyLine(): LineFormState {
  return {
    line_type: 'barang',
    item_code: GENERAL_ITEM_CODE,
    item_name: '',
    unit: 'Unit',
    unit_price: 0,
    quantity: 1,
    discount: 0,
    dpp: 0,
    use_dpp_other: false,
    dpp_other: 0,
    ppn_rate_percent: 12,
    ppn: 0,
    ppnbm_rate_percent: 0,
    ppnbm: 0
  }
}

const formState = reactive<LineFormState>(emptyLine())
const hydrating = ref(false)

/** DPP Nilai Lain is not a choice for kode transaksi 04/05 — the backend forces it. */
const dppOtherLocked = computed(() => DPP_OTHER_CODES.includes(props.transactionCode ?? ''))

watch(open, async (isOpen) => {
  if (!isOpen) return
  hydrating.value = true
  if (props.line) {
    const calc = calculateLine(props.line)
    Object.assign(formState, {
      ...props.line,
      item_code: props.line.item_code ?? GENERAL_ITEM_CODE,
      dpp: props.line.dpp ?? calc.dpp,
      dpp_other: props.line.dpp_other ?? calc.dpp_other,
      ppn: props.line.ppn ?? calc.ppn,
      ppnbm: props.line.ppnbm ?? calc.ppnbm
    })
  } else {
    Object.assign(formState, emptyLine())
  }
  if (dppOtherLocked.value) formState.use_dpp_other = true
  await nextTick()
  hydrating.value = false
})

watch(dppOtherLocked, (locked) => {
  if (locked) formState.use_dpp_other = true
})

watch(() => formState.use_dpp_other, (checked) => {
  if (!checked && props.manualTax) {
    formState.dpp_other = 0
  }
})

const calculated = computed(() => calculateLine(formState))

/** Searchable Kode Barang/Jasa, filtered by the chosen Tipe. */
const itemCodes = ref<Record<TaxInvoiceLineType, ItemCodeOption[]>>({ barang: [], jasa: [] })
const loadingCodes = ref(true)
const isCodesEmpty = computed(() =>
  itemCodes.value.barang.length === 0 && itemCodes.value.jasa.length === 0
)
onMounted(async () => {
  try {
    itemCodes.value = await loadItemCodeOptions()
  } finally {
    loadingCodes.value = false
  }
})
const codeItems = computed(() => itemCodes.value[formState.line_type])

/** Official Satuan list for the active line type, keeping a legacy saved unit visible while editing. */
const availableUnitOptions = computed(() => {
  const base = unitOptionsByType[formState.line_type]
  if (formState.unit && !base.includes(formState.unit)) {
    return [formState.unit, ...base]
  }
  return base
})

// Switching Tipe invalidates a code or unit picked from the other list.
watch(() => formState.line_type, (newType) => {
  if (hydrating.value) return
  if (!isCodesEmpty.value && !codeItems.value.some(item => item.value === formState.item_code)) {
    formState.item_code = GENERAL_ITEM_CODE
  }
  if (!unitOptionsByType[newType].includes(formState.unit)) {
    formState.unit = newType === 'barang' ? 'Unit' : 'Bulan'
  }
})

function downloadCodes() {
  const rows = [['Tipe', 'Kode', 'Nama']]
  for (const type of ['barang', 'jasa'] as const) {
    for (const item of itemCodes.value[type]) {
      rows.push([lineTypeLabel[type], item.value, item.label.slice(item.value.length + 3)])
    }
  }
  const csv = rows.map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'kode_barang_jasa.csv'
  link.click()
  URL.revokeObjectURL(url)
}

function onSubmit() {
  if (props.manualTax) {
    emit('save', {
      ...formState,
      dpp: Math.max(0, Math.round(Number(formState.dpp || 0))),
      dpp_other: formState.use_dpp_other ? Math.max(0, Math.round(Number(formState.dpp_other || 0))) : 0,
      ppn: Math.max(0, Math.round(Number(formState.ppn || 0))),
      ppnbm: Math.max(0, Math.round(Number(formState.ppnbm || 0)))
    })
  } else {
    const { dpp: _d, dpp_other: _do, ppn: _p, ppnbm: _pb, ...autoPayload } = formState
    emit('save', autoPayload)
  }
  open.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="props.line ? 'Ubah Transaksi' : 'Tambah Transaksi'"
    :ui="{ content: 'max-w-3xl' }"
  >
    <template #body>
      <UForm
        id="faktur-line-form"
        :state="formState"
        :validate="validateFakturLine"
        class="grid gap-4"
        @submit="onSubmit"
      >
        <section class="grid gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <UFormField name="line_type" label="Tipe Transaksi">
              <URadioGroup
                v-model="formState.line_type"
                :items="lineTypeOptions"
                orientation="horizontal"
              />
            </UFormField>
            <UButton
              icon="i-lucide-download"
              label="Unduh Kode"
              color="neutral"
              variant="soft"
              size="xs"
              :disabled="isCodesEmpty"
              @click="downloadCodes"
            />
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField name="item_code" label="Kode" class="sm:col-span-2">
              <USelectMenu
                v-model="formState.item_code"
                :items="codeItems"
                value-key="value"
                :virtualize="{ estimateSize: 40 }"
                :loading="loadingCodes"
                placeholder="Pilih kode"
                search-input-placeholder="Cari kode atau nama..."
                class="w-full"
              />
            </UFormField>

            <UFormField name="item_name" label="Nama" required>
              <UInput v-model="formState.item_name" class="w-full" />
            </UFormField>

            <UFormField name="unit" label="Satuan" required>
              <USelectMenu
                v-model="formState.unit"
                :items="availableUnitOptions"
                placeholder="Pilih satuan"
                class="w-full"
              />
            </UFormField>
          </div>
        </section>

        <USeparator />

        <section class="grid gap-3 sm:grid-cols-4">
          <UFormField name="unit_price" label="Harga Satuan" required>
            <UInput v-model.number="formState.unit_price" type="number" min="0" class="w-full" />
          </UFormField>

          <UFormField name="quantity" label="Kuantitas" required>
            <UInput
              v-model.number="formState.quantity"
              type="number"
              min="0"
              step="0.001"
              class="w-full"
            />
          </UFormField>

          <UFormField name="total_price" label="Total Harga">
            <UInput :model-value="formatCurrency(calculated.total_price)" disabled class="w-full" />
          </UFormField>

          <UFormField name="discount" label="Diskon">
            <UInput v-model.number="formState.discount" type="number" min="0" class="w-full" />
          </UFormField>
        </section>

        <USeparator />

        <section class="grid gap-3 sm:grid-cols-3">
          <UFormField name="dpp" label="DPP">
            <UInput
              v-if="props.manualTax"
              v-model.number="formState.dpp"
              type="number"
              min="0"
              class="w-full"
            />
            <UInput v-else :model-value="formatCurrency(calculated.dpp)" disabled class="w-full" />
          </UFormField>

          <UFormField
            name="dpp_other"
            label="DPP Nilai Lain"
            :description="dppOtherLocked ? 'Wajib untuk kode transaksi 04 dan 05' : 'Centang untuk memakai dasar 11/12 dari DPP'"
          >
            <div class="flex items-center gap-2">
              <UCheckbox v-model="formState.use_dpp_other" :disabled="dppOtherLocked" />
              <UInput
                v-if="props.manualTax"
                v-model.number="formState.dpp_other"
                type="number"
                min="0"
                :disabled="!formState.use_dpp_other"
                class="w-full"
              />
              <UInput
                v-else
                :model-value="formatCurrency(calculated.dpp_other)"
                disabled
                class="w-full"
              />
            </div>
          </UFormField>

          <UFormField name="ppn_rate_percent" label="Tarif PPN">
            <USelect
              v-model="formState.ppn_rate_percent"
              :items="ppnRateOptions"
              class="w-full"
            />
          </UFormField>

          <UFormField name="ppn" label="PPN">
            <UInput
              v-if="props.manualTax"
              v-model.number="formState.ppn"
              type="number"
              min="0"
              class="w-full"
            />
            <UInput v-else :model-value="formatCurrency(calculated.ppn)" disabled class="w-full" />
          </UFormField>

          <UFormField name="ppnbm_rate_percent" label="Tarif PPnBM (%)">
            <UInput
              v-model.number="formState.ppnbm_rate_percent"
              type="number"
              min="0"
              max="100"
              class="w-full"
            />
          </UFormField>

          <UFormField name="ppnbm" label="PPnBM">
            <UInput
              v-if="props.manualTax"
              v-model.number="formState.ppnbm"
              type="number"
              min="0"
              class="w-full"
            />
            <UInput v-else :model-value="formatCurrency(calculated.ppnbm)" disabled class="w-full" />
          </UFormField>
        </section>
      </UForm>
    </template>

    <template #footer>
      <div class="flex justify-end gap-2">
        <UButton label="Batal" color="neutral" variant="ghost" @click="open = false;" />
        <UButton type="submit" form="faktur-line-form" label="Simpan" class="bupot-primary-button" />
      </div>
    </template>
  </UModal>
</template>
