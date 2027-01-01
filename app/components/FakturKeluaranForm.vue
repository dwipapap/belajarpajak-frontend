<script setup lang="ts">
import type { SchoolClass, TaxInvoiceLineCreate, TaxInvoiceRead } from '~/types/api'
import type { FacilityCodeCatalog, ItemCodeOption } from '~/utils/faktur'

const props = defineProps<{
  /** Present when editing an existing draft; absent when creating. */
  invoiceId?: number
}>()

const auth = useAuth()
const { apiFetch } = useApi()
const toast = useToast()

const isEdit = computed(() => props.invoiceId !== undefined)

const { data: classes } = useAsyncData(
  'siswa-faktur-keluaran-form-classes',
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
  invoice_number: '' as string,
  transaction_code: '01',
  additional_info_code: '',
  facility_stamp_code: '',
  invoice_date: today,
  invoice_kind: 'normal' as TaxInvoiceRead['invoice_kind'],
  tax_month: new Date().getMonth() + 1,
  tax_year: new Date().getFullYear(),
  reference: '',
  seller_npwp: '1471110802000001',
  seller_name: auth.user.value?.tenant_name || 'Institusi Simulasi',
  seller_address: 'JALAN ARIFIN AHMAD NO.102, PEKANBARU',
  seller_idtku: '000000',
  buyer_identity_type: 'npwp' as TaxInvoiceRead['buyer_identity_type'],
  buyer_identity_number: '',
  buyer_country: 'ID',
  buyer_document_number: '',
  buyer_name: '',
  buyer_address: '',
  buyer_idtku: '000000',
  buyer_email: ''
})

const lines = ref<TaxInvoiceLineCreate[]>([])
const selectedLines = ref(new Set<number>())

const saving = ref(false)
const submitIntent = ref<'draft' | 'issue'>('draft')
const submitError = ref<string | null>(null)
const signOpen = ref(false)
const signing = ref(false)
const pendingIssueId = ref<number | null>(null)

const openSections = reactive({ document: true, buyer: true, detail: true })

const modalOpen = ref(false)
const editingIndex = ref<number | null>(null)
const editingLine = computed(() =>
  editingIndex.value === null ? null : lines.value[editingIndex.value] ?? null
)

/** Masa Pajak and Tahun follow Tanggal Faktur, as they do in the reference portal. */
watch(
  () => formState.invoice_date,
  (value) => {
    if (!value) return
    const [year, month] = value.split('-')
    if (year) formState.tax_year = Number(year)
    if (month) formState.tax_month = Number(month)
  }
)

const sellerAddressOptions = computed(() =>
  [...new Set([formState.seller_address, 'JALAN ARIFIN AHMAD NO.102, PEKANBARU'].filter(Boolean))]
)
const idtkuOptions = (npwp: string) =>
  [...new Set(['000000', npwp.replace(/\D/g, '') ? `${npwp.replace(/\D/g, '')}000000` : ''].filter(Boolean))]
const sellerIdtkuOptions = computed(() =>
  [...new Set([formState.seller_idtku, ...idtkuOptions(formState.seller_npwp)].filter(Boolean))]
)
const buyerIdtkuOptions = computed(() =>
  [...new Set([formState.buyer_idtku, ...idtkuOptions(formState.buyer_identity_number)].filter(Boolean))]
)

const buyerIdentityLabel = computed(() => ({
  npwp: 'NPWP/TIN',
  paspor: 'Nomor Paspor',
  nik: 'NIK',
  identitas_lain: 'Nomor Identitas Lain'
}[formState.buyer_identity_type]))

const needsDocumentNumber = computed(() =>
  DOCUMENT_NUMBER_IDENTITIES.includes(formState.buyer_identity_type)
)

const dppOtherForced = computed(() => DPP_OTHER_CODES.includes(formState.transaction_code))

const facilityCodes = ref<FacilityCodeCatalog | null>(null)
const loadingFacilityCodes = ref(false)
const activeFacilityKey = computed<'07' | '08' | null>(() =>
  formState.transaction_code === '07' || formState.transaction_code === '08'
    ? formState.transaction_code
    : null
)
const isFacilityCode = computed(() => activeFacilityKey.value !== null)
const additionalInfoOptions = computed<ItemCodeOption[]>(() =>
  activeFacilityKey.value && facilityCodes.value
    ? facilityCodes.value[activeFacilityKey.value].additional_info
    : []
)
const facilityStampOptions = computed<ItemCodeOption[]>(() =>
  activeFacilityKey.value && facilityCodes.value
    ? facilityCodes.value[activeFacilityKey.value].facility_stamp
    : []
)

async function ensureFacilityOptions() {
  if (facilityCodes.value || loadingFacilityCodes.value) return
  loadingFacilityCodes.value = true
  try {
    facilityCodes.value = await loadFacilityOptions()
  } finally {
    loadingFacilityCodes.value = false
  }
}

onMounted(() => {
  if (isFacilityCode.value) void ensureFacilityOptions()
})

/** Line figures shown in the table — respect manual DPP/PPN/PPnBM values entered by the student. */
const calculatedLines = computed(() =>
  lines.value.map((line) => {
    const useDppOther = dppOtherForced.value ? true : line.use_dpp_other
    const auto = calculateLine({
      ...line,
      use_dpp_other: useDppOther
    })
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

const showDppOther = computed(() => calculatedLines.value.some(item => item.dpp_other > 0))
const showPpnbm = computed(() => lines.value.some(line => Number(line.ppnbm_rate_percent) > 0 || Number(line.ppnbm || 0) > 0))
const tableColumnCount = computed(() => 13 + Number(showDppOther.value) + Number(showPpnbm.value))

const totalDiscount = computed(() =>
  lines.value.reduce((sum, line) => sum + Number(line.discount || 0), 0)
)

if (isEdit.value) {
  const { data: invoice } = await useAsyncData(
    `siswa-faktur-keluaran-${props.invoiceId}`,
    () => apiFetch<TaxInvoiceRead>(`/api/v1/faktur-keluaran/${props.invoiceId}`)
  )
  if (invoice.value) {
    Object.assign(formState, {
      class_id: invoice.value.class_id ?? undefined,
      is_advance_payment: invoice.value.is_advance_payment,
      is_settlement: invoice.value.is_settlement,
      invoice_number: invoice.value.invoice_number ?? '',
      transaction_code: invoice.value.transaction_code,
      additional_info_code: invoice.value.additional_info_code ?? '',
      facility_stamp_code: invoice.value.facility_stamp_code ?? '',
      invoice_date: invoice.value.invoice_date,
      invoice_kind: invoice.value.invoice_kind,
      tax_month: invoice.value.tax_month,
      tax_year: invoice.value.tax_year,
      reference: invoice.value.reference ?? '',
      seller_npwp: invoice.value.seller_npwp ?? '',
      seller_name: invoice.value.seller_name ?? '',
      seller_address: invoice.value.seller_address ?? '',
      seller_idtku: invoice.value.seller_idtku ?? '',
      buyer_identity_type: invoice.value.buyer_identity_type,
      buyer_identity_number: invoice.value.buyer_identity_number,
      buyer_country: invoice.value.buyer_country,
      buyer_document_number: invoice.value.buyer_document_number ?? '',
      buyer_name: invoice.value.buyer_name,
      buyer_address: invoice.value.buyer_address ?? '',
      buyer_idtku: invoice.value.buyer_idtku ?? '',
      buyer_email: invoice.value.buyer_email ?? ''
    })
    lines.value = invoice.value.lines.map(line => ({
      line_type: line.line_type,
      item_code: line.item_code,
      item_name: line.item_name,
      unit: line.unit,
      unit_price: line.unit_price,
      quantity: line.quantity,
      discount: line.discount,
      dpp: line.dpp,
      use_dpp_other: line.use_dpp_other,
      dpp_other: line.dpp_other,
      ppn_rate_percent: line.ppn_rate_percent,
      ppn: line.ppn,
      ppnbm_rate_percent: line.ppnbm_rate_percent,
      ppnbm: line.ppnbm
    }))
  }
}

watch(
  () => formState.transaction_code,
  (next, prev) => {
    if (next !== prev) {
      formState.additional_info_code = ''
      formState.facility_stamp_code = ''
    }
    if (next === '07' || next === '08') {
      void ensureFacilityOptions()
    }
  }
)

function openAddLine() {
  editingIndex.value = null
  modalOpen.value = true
}

function openEditLine(index: number) {
  editingIndex.value = index
  modalOpen.value = true
}

function saveLine(line: TaxInvoiceLineCreate) {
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

function validate() {
  return validateFakturCreate({ ...formState, lines: lines.value })
}

function buildPayload() {
  return {
    class_id: formState.class_id ?? null,
    is_advance_payment: formState.is_advance_payment,
    is_settlement: formState.is_settlement,
    transaction_code: formState.transaction_code,
    additional_info_code: isFacilityCode.value ? (formState.additional_info_code || null) : null,
    facility_stamp_code: isFacilityCode.value ? (formState.facility_stamp_code || null) : null,
    invoice_date: formState.invoice_date,
    invoice_kind: formState.invoice_kind,
    tax_month: Number(formState.tax_month),
    tax_year: Number(formState.tax_year),
    reference: formState.reference || null,
    seller_npwp: formState.seller_npwp || null,
    seller_name: formState.seller_name || null,
    seller_address: formState.seller_address || null,
    seller_idtku: formState.seller_idtku || null,
    buyer_identity_type: formState.buyer_identity_type,
    buyer_identity_number: formState.buyer_identity_number,
    buyer_country: formState.buyer_country,
    buyer_document_number: formState.buyer_document_number || null,
    buyer_name: formState.buyer_name,
    buyer_address: formState.buyer_address || null,
    buyer_idtku: formState.buyer_idtku || null,
    buyer_email: formState.buyer_email || null,
    lines: lines.value
  }
}

async function onSubmit() {
  saving.value = true
  submitError.value = null
  try {
    const saved = isEdit.value
      ? await apiFetch<TaxInvoiceRead>(`/api/v1/faktur-keluaran/${props.invoiceId}`, {
          method: 'PATCH',
          body: buildPayload()
        })
      : await apiFetch<TaxInvoiceRead>('/api/v1/faktur-keluaran', {
          method: 'POST',
          body: buildPayload()
        })

    if (submitIntent.value === 'issue') {
      pendingIssueId.value = saved.id
      signOpen.value = true
      saving.value = false
      return
    }
    toast.add({
      title: isEdit.value
        ? 'Perubahan Faktur Pajak Keluaran tersimpan'
        : 'Berhasil membuat Faktur Pajak Keluaran baru',
      description: 'Dokumen masuk ke tab Belum Terbit.',
      color: 'success',
      icon: 'i-lucide-check-circle'
    })

    await navigateTo('/siswa/e-faktur/keluaran')
  } catch (error) {
    submitError.value = apiErrorMessage(error, 'Gagal menyimpan Faktur Pajak Keluaran.')
  } finally {
    saving.value = false
  }
}

async function confirmSign(payload: { signer_name?: string; kode_otorisasi: string }) {
  if (pendingIssueId.value === null) return
  signing.value = true
  submitError.value = null
  try {
    await apiFetch<TaxInvoiceRead>(`/api/v1/faktur-keluaran/${pendingIssueId.value}/issue`, {
      method: 'POST',
      body: { signer_name: payload.signer_name, kode_otorisasi: payload.kode_otorisasi }
    })
    toast.add({
      title: 'Faktur Pajak Keluaran diterbitkan',
      description: 'Dokumen masuk ke tab Telah Terbit.',
      color: 'success',
      icon: 'i-lucide-send'
    })
    signOpen.value = false
    pendingIssueId.value = null
    await navigateTo('/siswa/e-faktur/keluaran')
  } catch (error) {
    submitError.value = apiErrorMessage(error, 'Gagal menerbitkan Faktur Pajak Keluaran.')
  } finally {
    signing.value = false
  }
}
</script>

<template>
  <div class="bupot-create">
    <div class="bupot-breadcrumb">
      <NuxtLink to="/siswa">Beranda</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <NuxtLink to="/siswa/e-faktur">e-Faktur</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <NuxtLink to="/siswa/e-faktur/keluaran">Pajak Keluaran</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <strong>Buat / Ubah Faktur Keluaran</strong>
    </div>

    <UForm :state="formState" :validate="validate" class="bupot-form" @submit="onSubmit">
      <div class="bupot-form__header">
        <div>
          <p>{{ formState.seller_npwp }}</p>
          <h1>{{ isEdit ? 'Ubah Faktur Keluaran' : 'Buat Faktur Keluaran' }}</h1>
        </div>
        <div class="bupot-form__actions">
          <UButton
            to="/siswa/e-faktur/keluaran"
            icon="i-lucide-arrow-left"
            color="neutral"
            variant="ghost"
          >
            Kembali
          </UButton>
          <UButton
            type="submit"
            icon="i-lucide-save"
            label="Simpan Konsep"
            color="neutral"
            :loading="saving && submitIntent === 'draft'"
            @click="submitIntent = 'draft';"
          />
          <UButton
            type="submit"
            icon="i-lucide-send"
            label="Submit"
            class="bupot-primary-button"
            :loading="saving && submitIntent === 'issue'"
            @click="submitIntent = 'issue';"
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
        title="Simpan Konsep menyimpan faktur berstatus CREATED yang masih bisa diubah; Submit menandatangani dan menerbitkan faktur menjadi APPROVED."
        class="mb-1"
      />

      <!-- Dokumen Transaksi -->
      <section class="faktur-section">
        <button
          type="button"
          class="faktur-section__trigger"
          @click="openSections.document = !openSections.document"
        >
          <UIcon
            :name="openSections.document ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
            class="size-4"
          />
          Dokumen Transaksi
        </button>
        <div v-if="openSections.document" class="bupot-grid">
          <UFormField name="is_advance_payment" label="Uang Muka" description="Centang bila faktur ini untuk pembayaran uang muka">
            <UCheckbox v-model="formState.is_advance_payment" />
          </UFormField>

          <UFormField name="is_settlement" label="Pelunasan" description="Centang bila faktur ini untuk pelunasan">
            <UCheckbox v-model="formState.is_settlement" />
          </UFormField>

          <UFormField name="invoice_number" label="Nomor Faktur Pajak">
            <UInput
              :model-value="formatInvoiceNumber(formState.invoice_number) === '-'
                ? ''
                : formatInvoiceNumber(formState.invoice_number)"
              placeholder="Terisi otomatis setelah faktur diterbitkan"
              readonly
              disabled
              class="w-full"
            />
          </UFormField>

          <UFormField name="transaction_code" label="Kode Transaksi" required>
            <USelect
              v-model="formState.transaction_code"
              :items="transactionCodeOptions"
              class="w-full"
            />
          </UFormField>

          <UFormField
            v-if="isFacilityCode"
            name="additional_info_code"
            label="Informasi Tambahan (Kode 07/08)"
            class="col-span-full"
          >
            <USelectMenu
              v-model="formState.additional_info_code"
              :items="additionalInfoOptions"
              value-key="value"
              :loading="loadingFacilityCodes"
              placeholder="Pilih informasi tambahan"
              search-input-placeholder="Cari kode atau keterangan..."
              class="w-full"
            />
          </UFormField>

          <UFormField
            v-if="isFacilityCode"
            name="facility_stamp_code"
            label="Cap Fasilitas (Kode 07/08)"
            class="col-span-full"
          >
            <USelectMenu
              v-model="formState.facility_stamp_code"
              :items="facilityStampOptions"
              value-key="value"
              :loading="loadingFacilityCodes"
              placeholder="Pilih cap fasilitas"
              search-input-placeholder="Cari kode atau keterangan..."
              class="w-full"
            />
          </UFormField>

          <UFormField name="invoice_date" label="Tanggal Faktur Pajak" required>
            <UInput v-model="formState.invoice_date" type="date" class="w-full" />
          </UFormField>

          <UFormField name="invoice_kind" label="Jenis Faktur" required>
            <USelect v-model="formState.invoice_kind" :items="invoiceKindOptions" disabled class="w-full" />
          </UFormField>

          <UFormField name="tax_month" label="Masa Pajak" required>
            <USelect v-model="formState.tax_month" :items="monthOptions" disabled class="w-full" />
          </UFormField>

          <UFormField name="tax_year" label="Tahun" required>
            <UInput v-model.number="formState.tax_year" type="number" disabled class="w-full" />
          </UFormField>

          <UFormField name="reference" label="Referensi">
            <UInput v-model="formState.reference" placeholder="Keterangan" class="w-full" />
          </UFormField>

          <UFormField name="seller_address" label="Alamat" required>
            <USelect v-model="formState.seller_address" :items="sellerAddressOptions" class="w-full" />
          </UFormField>

          <UFormField name="seller_idtku" label="Kode NITKU/IDTKU" required>
            <USelect v-model="formState.seller_idtku" :items="sellerIdtkuOptions" class="w-full" />
          </UFormField>

          <UFormField name="class_id" label="Kelas">
            <USelect
              v-model="formState.class_id"
              :items="classOptions"
              placeholder="Pilih..."
              class="w-full"
            />
          </UFormField>
        </div>
      </section>

      <!-- Informasi Pembeli -->
      <section class="faktur-section">
        <button
          type="button"
          class="faktur-section__trigger"
          @click="openSections.buyer = !openSections.buyer"
        >
          <UIcon
            :name="openSections.buyer ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
            class="size-4"
          />
          Informasi Pembeli
        </button>
        <div v-if="openSections.buyer" class="bupot-grid">
          <UFormField name="buyer_identity_number" :label="buyerIdentityLabel" required>
            <UInput v-model="formState.buyer_identity_number" class="w-full" />
          </UFormField>

          <UFormField name="buyer_identity_type" label="Identitas">
            <URadioGroup
              v-model="formState.buyer_identity_type"
              :items="buyerIdentityOptions"
              orientation="horizontal"
            />
          </UFormField>

          <UFormField name="buyer_country" label="Negara">
            <USelect v-model="formState.buyer_country" :items="countryOptions" class="w-full" />
          </UFormField>

          <UFormField
            name="buyer_document_number"
            label="Nomor Dokumen"
            :description="needsDocumentNumber ? undefined : 'Untuk Paspor / Identitas Lain'"
          >
            <UInput
              v-model="formState.buyer_document_number"
              :disabled="!needsDocumentNumber"
              class="w-full"
            />
          </UFormField>

          <UFormField name="buyer_name" label="Nama" required>
            <UInput v-model="formState.buyer_name" class="w-full" />
          </UFormField>

          <UFormField name="buyer_address" label="Alamat" required>
            <UInput v-model="formState.buyer_address" class="w-full" />
          </UFormField>

          <UFormField name="buyer_idtku" label="Kode NITKU/IDTKU" required>
            <USelect v-model="formState.buyer_idtku" :items="buyerIdtkuOptions" class="w-full" />
          </UFormField>

          <UFormField name="buyer_email" label="Email">
            <UInput v-model="formState.buyer_email" type="email" class="w-full" />
          </UFormField>
        </div>
      </section>

      <!-- Detail Transaksi -->
      <section class="faktur-section">
        <button
          type="button"
          class="faktur-section__trigger"
          @click="openSections.detail = !openSections.detail"
        >
          <UIcon
            :name="openSections.detail ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
            class="size-4"
          />
          Detail Transaksi
        </button>

        <div v-if="openSections.detail">
          <div class="faktur-toolbar">
            <UButton
              icon="i-lucide-plus"
              label="Tambah Transaksi"
              class="bupot-primary-button"
              @click="openAddLine"
            />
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
                  <th class="p-2 text-right">Tarif PPN</th>
                  <th class="p-2 text-right">DPP</th>
                  <th v-if="showDppOther" class="p-2 text-right">DPP Nilai Lain</th>
                  <th class="p-2 text-right">PPN</th>
                  <th v-if="showPpnbm" class="p-2 text-right">PPnBM</th>
                  <th class="p-2" />
                </tr>
              </thead>
              <tbody>
                <tr v-if="!lines.length">
                  <td :colspan="tableColumnCount" class="py-8 text-center text-sm text-muted">
                    Tidak ada data yang ditemukan.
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
                  <td class="p-2 text-right">
                    {{ formatCurrency(calculatedLines[index]?.total_price ?? 0) }}
                  </td>
                  <td class="p-2 text-right">{{ formatCurrency(line.discount) }}</td>
                  <td class="p-2 text-right">{{ line.ppn_rate_percent }}%</td>
                  <td class="p-2 text-right">
                    {{ formatCurrency(calculatedLines[index]?.dpp ?? 0) }}
                  </td>
                  <td v-if="showDppOther" class="p-2 text-right">
                    {{ formatCurrency(calculatedLines[index]?.dpp_other ?? 0) }}
                  </td>
                  <td class="p-2 text-right">
                    {{ formatCurrency(calculatedLines[index]?.ppn ?? 0) }}
                  </td>
                  <td v-if="showPpnbm" class="p-2 text-right">
                    {{ formatCurrency(calculatedLines[index]?.ppnbm ?? 0) }}
                  </td>
                  <td class="p-2 text-right">
                    <UButton
                      icon="i-lucide-pencil"
                      size="xs"
                      color="neutral"
                      variant="ghost"
                      @click="openEditLine(index)"
                    />
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr class="border-t-2 border-default font-semibold">
                  <td class="p-2 text-right" colspan="7">Total</td>
                  <td class="p-2 text-right">{{ formatCurrency(totals.total_price) }}</td>
                  <td class="p-2 text-right">{{ formatCurrency(totalDiscount) }}</td>
                  <td class="p-2" />
                  <td class="p-2 text-right">{{ formatCurrency(totals.dpp) }}</td>
                  <td v-if="showDppOther" class="p-2 text-right">
                    {{ formatCurrency(totals.dpp_other) }}
                  </td>
                  <td class="p-2 text-right">{{ formatCurrency(totals.ppn) }}</td>
                  <td v-if="showPpnbm" class="p-2 text-right">{{ formatCurrency(totals.ppnbm) }}</td>
                  <td class="p-2" />
                </tr>
              </tfoot>
            </table>
          </div>

          <div class="bupot-footer">
            <p>
              Menampilkan {{ lines.length ? 1 : 0 }} sampai {{ lines.length }} dari
              {{ lines.length }} entri
            </p>
          </div>
        </div>
      </section>
    </UForm>

    <FakturTransactionModal
      v-model:open="modalOpen"
      :line="editingLine"
      :transaction-code="formState.transaction_code"
      :manual-tax="true"
      @save="saveLine"
    />

    <DocumentSignModal v-model:open="signOpen" :loading="signing" @confirm="confirmSign" />
  </div>
</template>
