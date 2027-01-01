<script setup lang="ts">
import type { SchoolClass, TaxInputBroadcastCreate, TaxInputBroadcastResult, TaxInputLineCreate, TaxInputRead } from '~/types/api'

definePageMeta({ middleware: 'role', roles: ['guru', 'admin'] })

const { apiFetch } = useApi()
const toast = useToast()

const { data: classes } = useAsyncData(
  'guru-faktur-masukan-broadcast-classes',
  () => apiFetch<SchoolClass[]>('/api/v1/classes'),
  { default: () => [] as SchoolClass[] }
)

const classOptions = computed(() =>
  classes.value.map(item => ({
    label: `${item.name} (${item.academic_year})`,
    value: item.id
  }))
)

const today = new Date().toISOString().slice(0, 10)

const formState = reactive({
  class_id: undefined as number | undefined,
  is_advance_payment: false,
  is_settlement: false,
  transaction_code: '01',
  invoice_date: today,
  invoice_kind: 'normal' as TaxInputRead['invoice_kind'],
  tax_month: new Date().getMonth() + 1,
  tax_year: new Date().getFullYear(),
  reference: '',
  seller_npwp: '0123456789012345',
  seller_name: '',
  seller_address: '',
  seller_idtku: '000000'
})

watch(classes, (list) => {
  if (!formState.class_id && list.length === 1 && list[0]) {
    formState.class_id = list[0].id
  }
}, { immediate: true })

watch(() => formState.invoice_date, (value) => {
  if (!value) return
  const [year, month] = value.split('-')
  if (year) formState.tax_year = Number(year)
  if (month) formState.tax_month = Number(month)
})

const lines = ref<TaxInputLineCreate[]>([])
const selectedLines = ref(new Set<number>())
const modalOpen = ref(false)
const editingIndex = ref<number | null>(null)
const editingLine = computed(() => editingIndex.value === null ? null : lines.value[editingIndex.value] ?? null)

const dppOtherForced = computed(() => DPP_OTHER_CODES.includes(formState.transaction_code))
const calculatedLines = computed(() =>
  lines.value.map(line =>
    calculateLine({
      ...line,
      use_dpp_other: dppOtherForced.value ? true : line.use_dpp_other
    })
  )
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
const totalDiscount = computed(() => lines.value.reduce((sum, line) => sum + Number(line.discount || 0), 0))
const showPpnbm = computed(() => lines.value.some(line => Number(line.ppnbm_rate_percent) > 0 || Number(line.ppnbm || 0) > 0))
const tableColumnCount = computed(() => 14 + (showPpnbm.value ? 2 : 0))

function openAddLine() {
  editingIndex.value = null
  modalOpen.value = true
}
function openEditLine(index: number) {
  editingIndex.value = index
  modalOpen.value = true
}
function saveLine(line: TaxInputLineCreate) {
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

const saving = ref(false)
const submitError = ref<string | null>(null)

function validate() {
  const errors: { name: string, message: string }[] = []
  if (!formState.class_id) errors.push({ name: 'class_id', message: 'Pilih kelas tujuan' })
  if (!formState.seller_name.trim()) errors.push({ name: 'seller_name', message: 'Nama penjual wajib diisi' })
  if (!formState.invoice_date) errors.push({ name: 'invoice_date', message: 'Tanggal faktur wajib diisi' })
  if (!lines.value.length) errors.push({ name: 'lines', message: 'Tambahkan minimal satu barang/jasa' })
  return errors
}

async function onSubmit() {
  if (!formState.class_id) return
  if (!lines.value.length) {
    submitError.value = 'Tambahkan minimal 1 detail transaksi sebelum mengirim ke kelas.'
    return
  }
  saving.value = true
  submitError.value = null
  try {
    const body: TaxInputBroadcastCreate = {
      class_id: formState.class_id,
      is_advance_payment: formState.is_advance_payment,
      is_settlement: formState.is_settlement,
      transaction_code: formState.transaction_code,
      invoice_date: formState.invoice_date,
      invoice_kind: formState.invoice_kind,
      tax_month: Number(formState.tax_month),
      tax_year: Number(formState.tax_year),
      reference: formState.reference || null,
      seller_npwp: formState.seller_npwp || null,
      seller_name: formState.seller_name.trim(),
      seller_address: formState.seller_address || null,
      seller_idtku: formState.seller_idtku || '000000',
      lines: lines.value
    }
    const result = await apiFetch<TaxInputBroadcastResult>('/api/v1/faktur-masukan/broadcast', {
      method: 'POST',
      body
    })
    toast.add({
      title: `Pajak Masukan dikirim ke ${result.sent} siswa`,
      description: 'Seluruh siswa di kelas tersebut kini dapat mengkreditkan atau memproses faktur ini.',
      color: 'success',
      icon: 'i-lucide-send'
    })
    await navigateTo('/guru/e-faktur/masukan')
  } catch (error) {
    submitError.value = apiErrorMessage(error, 'Gagal mengirim Pajak Masukan ke kelas.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="bupot-create">
    <div class="bupot-breadcrumb">
      <NuxtLink to="/guru">Beranda</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <NuxtLink to="/guru/e-faktur">e-Faktur</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <NuxtLink to="/guru/e-faktur/masukan">Pajak Masukan</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <strong>Kirim Pajak Masukan ke Kelas</strong>
    </div>

    <UForm :state="formState" :validate="validate" class="bupot-form" @submit="onSubmit">
      <div class="bupot-form__header">
        <div>
          <p>Distribusi Faktur Masukan oleh Guru</p>
          <h1>Kirim Pajak Masukan ke Semua Siswa</h1>
        </div>
        <div class="bupot-form__actions">
          <UButton to="/guru/e-faktur/masukan" icon="i-lucide-arrow-left" color="neutral" variant="ghost">
            Kembali
          </UButton>
          <UButton
            type="submit"
            icon="i-lucide-send"
            label="Kirim ke Semua Siswa"
            class="bupot-primary-button"
            :loading="saving"
          />
        </div>
      </div>

      <UAlert
        v-if="submitError"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="submitError"
      />
      <UAlert
        color="info"
        variant="subtle"
        icon="i-lucide-info"
        title="Satu faktur yang Anda buat di sini akan otomatis didistribusikan ke seluruh siswa aktif pada kelas tujuan sebagai Pajak Masukan berstatus APPROVED (Belum Dikreditkan)."
      />

      <section class="faktur-section">
        <div class="faktur-section__trigger">Kelas Tujuan &amp; Dokumen Transaksi</div>
        <div class="bupot-grid">
          <UFormField name="class_id" label="Kelas Tujuan" description="Faktur dikirim ke semua siswa di kelas ini" required>
            <USelect
              v-model="formState.class_id"
              :items="classOptions"
              placeholder="Pilih kelas..."
              class="w-full"
            />
          </UFormField>

          <UFormField name="transaction_code" label="Kode Transaksi" required>
            <USelect v-model="formState.transaction_code" :items="transactionCodeOptions" class="w-full" />
          </UFormField>

          <UFormField name="invoice_date" label="Tanggal Faktur" required>
            <UInput v-model="formState.invoice_date" type="date" class="w-full" />
          </UFormField>

          <UFormField name="tax_month" label="Masa Pajak" required>
            <USelect v-model="formState.tax_month" :items="monthOptions" disabled class="w-full" />
          </UFormField>

          <UFormField name="tax_year" label="Tahun" required>
            <UInput v-model.number="formState.tax_year" type="number" disabled class="w-full" />
          </UFormField>

          <UFormField name="reference" label="Referensi">
            <UInput v-model="formState.reference" placeholder="Contoh: Soal Latihan PPN Pertemuan 3" class="w-full" />
          </UFormField>

          <UFormField name="is_advance_payment" label="Uang Muka">
            <UCheckbox v-model="formState.is_advance_payment" label="Faktur Uang Muka" />
          </UFormField>

          <UFormField name="is_settlement" label="Pelunasan">
            <UCheckbox v-model="formState.is_settlement" label="Faktur Pelunasan" />
          </UFormField>
        </div>
      </section>

      <section class="faktur-section">
        <div class="faktur-section__trigger">Informasi Penjual (Lawan Transaksi)</div>
        <div class="bupot-grid">
          <UFormField name="seller_npwp" label="NPWP Penjual">
            <UInput v-model="formState.seller_npwp" placeholder="16 digit NPWP Penjual" class="w-full" />
          </UFormField>

          <UFormField name="seller_name" label="Nama Penjual" required>
            <UInput v-model="formState.seller_name" placeholder="Contoh: PT Pemasok Nusantara" class="w-full" />
          </UFormField>

          <UFormField name="seller_address" label="Alamat Penjual">
            <UInput v-model="formState.seller_address" placeholder="Alamat lengkap penjual" class="w-full" />
          </UFormField>

          <UFormField name="seller_idtku" label="NITKU Penjual">
            <UInput v-model="formState.seller_idtku" class="w-full" />
          </UFormField>
        </div>
      </section>

      <section class="faktur-section">
        <div class="faktur-section__trigger">Detail Transaksi Barang / Jasa</div>
        <div>
          <div class="faktur-toolbar">
            <UButton icon="i-lucide-plus" label="Tambah Transaksi" class="bupot-primary-button" @click="openAddLine" />
            <UButton
              icon="i-lucide-trash-2"
              label="Hapus Transaksi"
              color="error"
              :disabled="selectedLines.size === 0"
              @click="removeSelectedLines"
            />
          </div>

          <div class="faktur-table">
            <table class="w-full">
              <thead>
                <tr>
                  <th class="p-2" />
                  <th class="p-2 text-left">Tipe</th>
                  <th class="p-2 text-left">Nama</th>
                  <th class="p-2 text-left">Kode</th>
                  <th class="p-2 text-right">Kuantitas</th>
                  <th class="p-2 text-left">Satuan</th>
                  <th class="p-2 text-right">Harga Satuan</th>
                  <th class="p-2 text-right">Total Harga</th>
                  <th class="p-2 text-right">Diskon</th>
                  <th class="p-2 text-right">DPP</th>
                  <th class="p-2 text-right">DPP Nilai Lain</th>
                  <th class="p-2 text-right">Tarif PPN</th>
                  <th class="p-2 text-right">PPN</th>
                  <th v-if="showPpnbm" class="p-2 text-right">Tarif PPnBM (%)</th>
                  <th v-if="showPpnbm" class="p-2 text-right">PPnBM</th>
                  <th class="p-2" />
                </tr>
              </thead>
              <tbody>
                <tr v-if="!lines.length">
                  <td :colspan="tableColumnCount" class="py-8 text-center text-sm text-muted">
                    Belum ada detail transaksi. Klik "Tambah Transaksi" untuk menambahkan barang atau jasa.
                  </td>
                </tr>
                <tr v-for="(line, index) in lines" :key="index" class="border-t border-default">
                  <td class="p-2">
                    <UCheckbox
                      :model-value="selectedLines.has(index)"
                      @update:model-value="toggleLine(index)"
                    />
                  </td>
                  <td class="p-2">{{ lineTypeLabel[line.line_type] }}</td>
                  <td class="p-2">{{ line.item_name }}</td>
                  <td class="p-2">{{ line.item_code }}</td>
                  <td class="p-2 text-right">{{ formatQuantity(line.quantity) }}</td>
                  <td class="p-2">{{ line.unit }}</td>
                  <td class="p-2 text-right">{{ formatCurrency(line.unit_price) }}</td>
                  <td class="p-2 text-right">{{ formatCurrency(calculatedLines[index]?.total_price ?? 0) }}</td>
                  <td class="p-2 text-right">{{ formatCurrency(line.discount) }}</td>
                  <td class="p-2 text-right">{{ formatCurrency(calculatedLines[index]?.dpp ?? 0) }}</td>
                  <td class="p-2 text-right">{{ formatCurrency(calculatedLines[index]?.dpp_other ?? 0) }}</td>
                  <td class="p-2 text-right">{{ line.ppn_rate_percent }}%</td>
                  <td class="p-2 text-right">{{ formatCurrency(calculatedLines[index]?.ppn ?? 0) }}</td>
                  <td v-if="showPpnbm" class="p-2 text-right">{{ line.ppnbm_rate_percent }}%</td>
                  <td v-if="showPpnbm" class="p-2 text-right">{{ formatCurrency(calculatedLines[index]?.ppnbm ?? 0) }}</td>
                  <td class="p-2 text-right">
                    <UButton icon="i-lucide-pencil" size="xs" color="neutral" variant="ghost" @click="openEditLine(index)" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="faktur-total-row">
            <span>JUMLAH</span>
            <div><span>Total Harga</span> <strong>{{ formatCurrency(totals.total_price) }}</strong></div>
            <div><span>Potongan</span> <strong>{{ formatCurrency(totalDiscount) }}</strong></div>
            <div><span>DPP</span> <strong>{{ formatCurrency(totals.dpp) }}</strong></div>
            <div><span>DPP Nilai Lain</span> <strong>{{ formatCurrency(totals.dpp_other) }}</strong></div>
            <div><span>PPN</span> <strong>{{ formatCurrency(totals.ppn) }}</strong></div>
            <div v-if="showPpnbm"><span>PPnBM</span> <strong>{{ formatCurrency(totals.ppnbm) }}</strong></div>
          </div>
        </div>
      </section>
    </UForm>

    <FakturTransactionModal
      v-model:open="modalOpen"
      :line="editingLine"
      :transaction-code="formState.transaction_code"
      @save="saveLine"
    />
  </div>
</template>
