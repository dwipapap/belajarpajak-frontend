<script setup lang="ts">
import type {
  Bp21Create,
  Bp21Read,
  Bp21TaxFacility,
  Bp21TaxNature,
  SchoolClass,
  TarifProgresifPasal17,
  TierPtkp
} from '~/types/api'

definePageMeta({ middleware: 'role', roles: ['siswa'] })

const auth = useAuth()
const route = useRoute()
const { apiFetch } = useApi()
const toast = useToast()
const { signOpen, signing, openSign, confirmSign } = useBupotSubmitSign('bp21', 'BP21')

const fromTugasId = computed(() => {
  const q = route.query.from_tugas
  const val = Array.isArray(q) ? q[0] : q
  return val ? String(val) : null
})

const editId = computed(() => {
  const q = route.query.edit
  const raw = Array.isArray(q) ? q[0] : q
  const n = Number(raw)
  return raw && Number.isFinite(n) && n > 0 ? n : undefined
})
const isEdit = computed(() => editId.value !== undefined)
const loadError = ref<string | null>(null)

const facilityOptions = bupotFacilityChoices

const documentTypeOptions = bupotDocumentTypes

const terCategoryOptions: { label: string, value: string | undefined }[] = [
  { label: 'Tanpa TER (progresif / Desember)', value: undefined },
  { label: 'TER A — TK/0, TK/1, K/0 (SIM-TER)', value: 'A' },
  { label: 'TER B — TK/2, TK/3, K/1, K/2 (SIM-TER)', value: 'B' },
  { label: 'TER C — K/3 (SIM-TER)', value: 'C' }
]

const { data: classes } = useAsyncData(
  'siswa-bp21-create-classes',
  () => apiFetch<SchoolClass[]>('/api/v1/classes'),
  { default: () => [] as SchoolClass[] }
)

const classOptions = computed(() =>
  classes.value.map(item => ({
    label: `${item.name} (${item.academic_year})`,
    value: item.id
  }))
)

const formState = reactive({
  class_id: undefined as number | undefined,
  tax_month: new Date().getMonth() + 1,
  tax_year: new Date().getFullYear(),
  status: 'NORMAL',
  withholder_npwp: '1471110802000001',
  withholder_name: auth.user.value?.tenant_name || 'Institusi Simulasi',
  withholder_nitku: '1471110802000001000001',
  recipient_identity_number: '',
  recipient_name: '',
  recipient_address: '',
  recipient_nitku: '',
  ptkp_status: 'TK/0',
  ter_category: undefined as string | undefined,
  tax_facility: 'none' as Bp21TaxFacility,
  tax_object_code: '',
  income_type: '',
  tax_nature: 'non_final' as Bp21TaxNature,
  previous_gross_income: 0,
  gross_income: 0,
  dpp_percent: 100,
  rate_percent: 5,
  kap_kjs: '',
  document_type: 'Bukti Pembayaran',
  document_number: '',
  document_date: new Date().toISOString().slice(0, 10),
  document_nitku: ''
})

if (editId.value !== undefined) {
  const { data: existing, error: existingError } = await useAsyncData(
    `siswa-bp21-edit-${editId.value}`,
    () => apiFetch<Bp21Read>(`/api/v1/bp21/${editId.value}`)
  )
  if (existingError.value) {
    loadError.value = apiErrorMessage(existingError.value, 'Gagal memuat konsep BP21.')
  } else if (existing.value) {
    if (existing.value.status !== 'draft') {
      loadError.value = 'Hanya konsep BP21 (Belum Terbit) yang dapat diubah.'
    } else {
      Object.assign(formState, {
        class_id: existing.value.class_id ?? undefined,
        tax_month: existing.value.tax_month,
        tax_year: existing.value.tax_year,
        withholder_npwp: existing.value.withholder_npwp ?? formState.withholder_npwp,
        withholder_name: existing.value.withholder_name ?? formState.withholder_name,
        withholder_nitku: existing.value.withholder_nitku ?? formState.withholder_nitku,
        recipient_identity_number: existing.value.recipient_identity_number ?? '',
        recipient_name: existing.value.recipient_name ?? '',
        recipient_address: existing.value.recipient_address ?? '',
        recipient_nitku: existing.value.recipient_nitku ?? '',
        ptkp_status: existing.value.ptkp_status ?? 'TK/0',
        ter_category: existing.value.ter_category ?? undefined,
        tax_facility: existing.value.tax_facility,
        tax_object_code: existing.value.tax_object_code,
        income_type: existing.value.income_type ?? '',
        tax_nature: existing.value.tax_nature,
        previous_gross_income: existing.value.previous_gross_income ?? 0,
        gross_income: existing.value.gross_income,
        dpp_percent: existing.value.dpp_percent,
        rate_percent: existing.value.rate_percent,
        kap_kjs: existing.value.kap_kjs ?? '',
        document_type: existing.value.document_type ?? 'Bukti Pembayaran',
        document_number: existing.value.document_number ?? '',
        document_date: existing.value.document_date ?? new Date().toISOString().slice(0, 10),
        document_nitku: existing.value.document_nitku ?? ''
      })
    }
  }
}

const { showClassField } = useAutoClass(formState, classOptions)
const { masaPajak, masaPajakItems } = useMasaPajak(formState)

const tariffYear = computed(() => Number(formState.tax_year || new Date().getFullYear()))

const { data: tariffData } = useAsyncData(
  'siswa-bp21-create-tarif',
  async () => {
    const query = `tahun_pajak=${tariffYear.value}&is_active=true&size=100`
    const [ptkp, brackets] = await Promise.all([
      apiFetch<TierPtkp[]>(`/api/v1/tarif-pajak/ptkp?${query}`),
      apiFetch<TarifProgresifPasal17[]>(`/api/v1/tarif-pajak/progresif?${query}`)
    ])
    return { ptkp, brackets }
  },
  {
    watch: [tariffYear],
    default: () => ({ ptkp: [] as TierPtkp[], brackets: [] as TarifProgresifPasal17[] })
  }
)

const ptkpOptions = computed(() => {
  const items = tariffData.value.ptkp.map(item => item.status_kode)
  return items.length ? items : ['TK/0', 'TK/1', 'K/0', 'K/1', 'K/2', 'K/3']
})

const saving = ref(false)
const submitIntent = ref<'draft' | 'issue'>('draft')
const rincianPPh = computed(() => {
  const bruto = Number(formState.gross_income || 0)
  if (!bruto) return 'Isi penghasilan bruto untuk melihat rincian hitung.'
  if (formState.tax_facility === 'skb' || formState.tax_facility === 'rate_0') return `Bruto Rp ${formatCurrency(bruto)} × fasilitas SKB/Tarif 0% = Rp 0`
  const ter = terPreview()
  if (ter !== null) return `Bruto Rp ${formatCurrency(bruto)} × TER ${formState.ter_category} = Rp ${formatCurrency(ter)}`
  return `Bruto Rp ${formatCurrency(bruto)} → PPh Rp ${formatCurrency(calculatedIncomeTax.value)} (${calculationMethodLabel.value})`
})

const submitError = ref<string | null>(null)

const { items: taxObjectItems, loading: taxObjectLoading, taxTypeLabel } = useObjekPajak(
  'bp21',
  formState,
  () => facilityCodeByChoice[formState.tax_facility]
)

const dppAmount = computed(() =>
  Math.round(Number(formState.gross_income || 0) * Number(formState.dpp_percent || 0) / 100)
)

function taxByBasisPoints(amount: number, basisPoints: number) {
  return Math.round(amount * basisPoints / 10000)
}

function progressiveBp21Preview() {
  if (formState.tax_nature !== 'non_final' || !formState.ptkp_status) return null
  const ptkp = tariffData.value.ptkp.find(item => item.status_kode === formState.ptkp_status)
  const brackets = tariffData.value.brackets
  if (!ptkp || !brackets.length) return null

  const pkp = Math.max(0, Number(formState.gross_income || 0) * 12 - ptkp.jumlah_ptkp)
  let annualTax = 0
  for (const bracket of brackets) {
    if (pkp <= bracket.batas_bawah) continue
    const upper = bracket.batas_atas ?? pkp
    const chunk = Math.min(pkp, upper) - bracket.batas_bawah
    if (chunk > 0) annualTax += taxByBasisPoints(chunk, bracket.persentase_basis_points)
  }
  return Math.floor(annualTax / 12)
}

function terPreview(): number | null {
  if (!formState.ter_category || formState.tax_nature !== 'non_final') return null
  if (Number(formState.tax_month) === 12) return null
  const gross = Number(formState.gross_income || 0)
  const table: Record<string, [number | null, number][]> = {
    A: [[5000000, 0], [10000000, 100], [20000000, 200], [null, 300]],
    B: [[5000000, 0], [10000000, 50], [20000000, 150], [null, 250]],
    C: [[5000000, 0], [10000000, 0], [20000000, 100], [null, 200]]
  }
  const rows = table[formState.ter_category]
  if (!rows) return null
  for (const [upper, bp] of rows) {
    if (upper === null || gross <= upper) return Math.round(gross * bp / 10000)
  }
  return null
}

const calculationMethodLabel = computed(() => {
  if (formState.tax_facility === 'skb' || formState.tax_facility === 'rate_0') return 'Nol (SKB / Tarif 0%)'
  if (terPreview() !== null) return 'SIM-TER Jan–Nov (disederhanakan)'
  if (progressiveBp21Preview() !== null) return Number(formState.tax_month) === 12 ? 'Progresif Desember' : 'Progresif'
  return 'Tarif flat objek'
})

const calculatedIncomeTax = computed(() => {
  if (formState.tax_facility === 'skb' || formState.tax_facility === 'rate_0') return 0
  const ter = terPreview()
  if (ter !== null) return ter
  const progressiveTax = progressiveBp21Preview()
  if (progressiveTax !== null) return progressiveTax
  return Math.round(dppAmount.value * Number(formState.rate_percent || 0) / 100)
})

function buildPayload(): Bp21Create {
  return {
    class_id: formState.class_id,
    tax_month: Number(formState.tax_month),
    tax_year: Number(formState.tax_year),
    withholder_npwp: formState.withholder_npwp || null,
    withholder_name: formState.withholder_name || null,
    withholder_nitku: formState.withholder_nitku || null,
    recipient_identity_number: formState.recipient_identity_number,
    recipient_name: formState.recipient_name,
    recipient_address: formState.recipient_address || null,
    recipient_nitku: formState.recipient_nitku || null,
    ptkp_status: formState.ptkp_status || null,
    ter_category: formState.ter_category || null,
    tax_object_code: formState.tax_object_code,
    income_type: formState.income_type,
    tax_nature: formState.tax_nature,
    tax_facility: formState.tax_facility,
    previous_gross_income: Number(formState.previous_gross_income || 0),
    gross_income: Number(formState.gross_income),
    dpp_percent: Number(formState.dpp_percent),
    rate_percent: Number(formState.rate_percent),
    kap_kjs: formState.kap_kjs || null,
    document_type: formState.document_type || null,
    document_number: formState.document_number || null,
    document_date: formState.document_date || null,
    document_nitku: formState.document_nitku || null
  }
}

async function onSubmit() {
  if (loadError.value) return
  saving.value = true
  submitError.value = null
  try {
    const saved = isEdit.value
      ? await apiFetch<Bp21Read>(`/api/v1/bp21/${editId.value}`, {
          method: 'PATCH',
          body: buildPayload()
        })
      : await apiFetch<Bp21Read>('/api/v1/bp21', {
          method: 'POST',
          body: buildPayload()
        })

    if (submitIntent.value === 'issue') {
      openSign(saved.id)
      return
    }
    toast.add({
      title: isEdit.value ? 'Perubahan konsep BP21 disimpan' : 'Konsep BP21 disimpan',
      description: 'Dokumen masuk ke tab Belum Terbit.',
      color: 'success',
      icon: 'i-lucide-save'
    })

    await navigateTo('/siswa/bp21')
  } catch (error) {
    submitError.value = apiErrorMessage(error, 'Gagal menyimpan BP21.')
  } finally {
    saving.value = false
  }
}

</script>

<template>
  <div class="bupot-create">
    <DocumentSignModal v-model:open="signOpen" :loading="signing" @confirm="confirmSign" />
    <div class="bupot-breadcrumb">
      <NuxtLink to="/siswa">Beranda</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <NuxtLink to="/siswa/bp21">eBupot</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <strong>{{ isEdit ? 'Edit Konsep BP 21 - Bukti Pemotongan Selain Pegawai Tetap' : 'BP 21 - Bukti Pemotongan Selain Pegawai Tetap' }}</strong>
    </div>

    <UAlert
      v-if="fromTugasId"
      color="primary"
      variant="subtle"
      icon="i-lucide-clipboard-check"
      title="Anda sedang mengerjakan tugas kelas."
      :actions="[{ label: 'Kembali ke Tugas untuk Mengumpulkan', to: `/siswa/tugas/${fromTugasId}`, icon: 'i-lucide-arrow-left', color: 'primary', variant: 'soft' }]"
      class="mb-3"
    />

    <UForm :state="formState" :validate="validateBupotCreate" class="bupot-form" @submit="onSubmit">
      <div class="bupot-form__header">
        <div>
          <p>{{ auth.user.value?.username || auth.user.value?.tenant_name || '0000000000000000' }}</p>
          <h1>{{ isEdit ? 'Edit Konsep EBUPOT BP21' : 'EBUPOT BP21' }}</h1>
        </div>
        <div class="bupot-form__actions">
          <UButton
            type="submit"
            icon="i-lucide-send"
            label="Submit"
            class="bupot-primary-button"
            :disabled="Boolean(loadError)"
            :loading="saving && submitIntent === 'issue'"
            @click="submitIntent = 'issue';"
          />
          <UButton
            type="submit"
            icon="i-lucide-save"
            label="Simpan Konsep"
            color="neutral"
            :disabled="Boolean(loadError)"
            :loading="saving && submitIntent === 'draft'"
            @click="submitIntent = 'draft';"
          />
          <UButton to="/siswa/bp21" icon="i-lucide-search" label="Go to search" color="neutral" variant="ghost" />
        </div>
      </div>

      <UAlert
        v-if="loadError"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="loadError"
      />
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
        title="Simpan Konsep menyimpan draf yang masih bisa diubah di tab Belum Terbit; Submit menyimpan lalu meminta tanda tangan elektronik sebelum dokumen terbit ke tab Telah Terbit."
        class="mb-1"
      />

      <section class="bupot-section">
        <header>
          <h2>Informasi Umum</h2>
          <UButton icon="i-lucide-chevron-down" color="neutral" variant="ghost" size="xs" />
        </header>
        <div class="bupot-grid">
          <UFormField v-if="showClassField" name="class_id" label="Kelas" required>
            <USelect
              v-model="formState.class_id"
              :items="classOptions"
              placeholder="Pilih..."
              class="w-full"
            />
          </UFormField>

          <UFormField name="tax_month" label="Masa Pajak" required>
            <USelect v-model="masaPajak" :items="masaPajakItems" class="w-full" />
          </UFormField>

          <UFormField name="status" label="Status" required>
            <UInput v-model="formState.status" disabled class="w-full" />
          </UFormField>

          <UFormField name="recipient_identity_number" label="Nomor Identitas WP" required>
            <UInput v-model="formState.recipient_identity_number" class="w-full" />
          </UFormField>

          <UFormField name="recipient_name" label="Nama" required>
            <UInput v-model="formState.recipient_name" class="w-full" />
          </UFormField>

          <UFormField name="recipient_nitku" label="NITKU / Nomor Identitas Subunit Organisasi">
            <UInput v-model="formState.recipient_nitku" class="w-full" />
          </UFormField>
        </div>
      </section>

      <section class="bupot-section">
        <header>
          <h2>Pajak Penghasilan (Rp)</h2>
          <UButton icon="i-lucide-chevron-down" color="neutral" variant="ghost" size="xs" />
        </header>
        <div class="bupot-grid">
          <UFormField name="ptkp_status" label="Status PTKP" required>
            <USelect v-model="formState.ptkp_status" :items="ptkpOptions" class="w-full" />
          </UFormField>

          <UFormField name="ter_category" label="Kategori SIM-TER (Jan–Nov)" description="Wajib untuk Masa Jan–Nov; kosongkan hanya untuk Desember (progresif)">
            <USelect v-model="formState.ter_category" :items="terCategoryOptions" placeholder="Tanpa TER" class="w-full" />
          </UFormField>

          <UFormField name="tax_facility" label="Fasilitas Pajak yang Dimiliki oleh Penerima Penghasilan" required>
            <USelect v-model="formState.tax_facility" :items="facilityOptions" class="w-full" />
          </UFormField>

          <UFormField name="tax_object_code" label="Nama Objek Pajak" required>
            <USelectMenu
              v-model="formState.tax_object_code"
              :items="taxObjectItems"
              value-key="value"
              :loading="taxObjectLoading"
              placeholder="Cari nama objek pajak..."
              class="w-full"
            />
          </UFormField>

          <UFormField name="income_type" label="Jenis Pajak" required>
            <UInput :model-value="taxTypeLabel" disabled class="w-full" />
          </UFormField>

          <UFormField name="tax_object_code_readonly" label="Kode Objek Pajak" required>
            <UInput v-model="formState.tax_object_code" disabled class="w-full" />
          </UFormField>

          <UFormField name="tax_nature" label="Sifat Pajak Penghasilan" required>
            <UInput
              :model-value="formState.tax_nature === 'final' ? 'Final' : 'Tidak Final'"
              disabled
              class="w-full"
            />
          </UFormField>
        </div>

        <div class="bupot-note">
          Pendapatan Bruto yang Telah Dibayar Sebelumnya, khusus untuk kode objek tertentu jika
          terdapat pembayaran lebih dari sekali dalam periode dua tahun.
        </div>

        <div class="bupot-grid">
          <UFormField name="previous_gross_income" label="Jumlah">
            <UInput v-model="formState.previous_gross_income" type="number" disabled class="w-full" />
          </UFormField>

          <UFormField name="gross_income" label="Penghasilan Bruto (Rp)" required>
            <UInput v-model="formState.gross_income" type="number" class="w-full" />
          </UFormField>

          <UFormField name="dpp_percent" label="DPP (%)" required>
            <UInput v-model="formState.dpp_percent" type="number" class="w-full" />
          </UFormField>

          <UFormField name="rate_percent" label="Tarif (%)" required>
            <UInput v-model="formState.rate_percent" type="number" disabled class="w-full" />
          </UFormField>

          <UFormField name="income_tax" label="Pajak Penghasilan (Rp)" :description="rincianPPh" required>
            <UInput :model-value="formatCurrency(calculatedIncomeTax)" disabled class="w-full" />
          </UFormField>

          <UFormField name="calculation_method" label="Metode Hitung">
            <UInput :model-value="calculationMethodLabel" disabled class="w-full" />
          </UFormField>

          <UFormField name="kap_kjs" label="KAP-KJS" required>
            <UInput v-model="formState.kap_kjs" disabled class="w-full" />
          </UFormField>
        </div>
      </section>

      <section class="bupot-section">
        <header>
          <h2>Dokumen Referensi</h2>
          <UButton icon="i-lucide-chevron-down" color="neutral" variant="ghost" size="xs" />
        </header>
        <div class="bupot-grid">
          <UFormField name="document_type" label="Jenis Dokumen" required>
            <USelect v-model="formState.document_type" :items="documentTypeOptions" class="w-full" />
          </UFormField>

          <UFormField name="document_number" label="Nomor Dokumen" required>
            <UInput v-model="formState.document_number" class="w-full" />
          </UFormField>

          <UFormField name="document_date" label="Tanggal Dokumen" required>
            <UInput v-model="formState.document_date" type="date" class="w-full" />
          </UFormField>

          <UFormField name="document_nitku" label="NITKU / Nomor Identitas Sub Unit Organisasi">
            <UInput v-model="formState.document_nitku" class="w-full" />
          </UFormField>
        </div>
      </section>
    </UForm>
  </div>
</template>
