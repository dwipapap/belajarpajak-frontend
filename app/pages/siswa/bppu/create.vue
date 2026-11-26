<script setup lang="ts">
import type {
  BppuCreate,
  BppuRead,
  BppuTaxFacility,
  BppuTaxNature,
  SchoolClass
} from '~/types/api'

definePageMeta({ middleware: 'role', roles: ['siswa'] })

const auth = useAuth()
const route = useRoute()
const { apiFetch } = useApi()
const toast = useToast()
const { signOpen, signing, openSign, confirmSign } = useBupotSubmitSign('bppu', 'BPPU')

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

const { data: classes } = useAsyncData(
  'siswa-bppu-create-classes',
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
  tax_facility: 'none' as BppuTaxFacility,
  tax_type: '',
  tax_object_code: '',
  tax_object_name: '',
  income_type: '',
  tax_nature: 'final' as BppuTaxNature,
  dpp: 0,
  rate_percent: 0,
  kap_kjs: '',
  document_type: 'Bukti Pembayaran',
  document_number: '',
  document_date: new Date().toISOString().slice(0, 10),
  document_nitku: ''
})

if (editId.value !== undefined) {
  const { data: existing, error: existingError } = await useAsyncData(
    `siswa-bppu-edit-${editId.value}`,
    () => apiFetch<BppuRead>(`/api/v1/bppu/${editId.value}`)
  )
  if (existingError.value) {
    loadError.value = apiErrorMessage(existingError.value, 'Gagal memuat konsep BPPU.')
  } else if (existing.value) {
    if (existing.value.status !== 'draft') {
      loadError.value = 'Hanya konsep BPPU (Belum Terbit) yang dapat diubah.'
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
        tax_facility: existing.value.tax_facility,
        tax_type: existing.value.tax_type ?? '',
        tax_object_code: existing.value.tax_object_code,
        tax_object_name: existing.value.tax_object_name ?? '',
        income_type: existing.value.income_type ?? '',
        tax_nature: existing.value.tax_nature,
        dpp: existing.value.dpp,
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

const saving = ref(false)
const submitIntent = ref<'draft' | 'issue'>('draft')
const submitError = ref<string | null>(null)

const { items: taxObjectItems, loading: taxObjectLoading, natureLabel, rateEditable, selected: selectedObject } = useObjekPajak(
  'bppu',
  formState,
  () => facilityCodeByChoice[formState.tax_facility]
)

const calculatedIncomeTax = computed(() => {
  if (formState.tax_facility === 'skb' || formState.tax_facility === 'rate_0') return 0
  const dpp = Number(formState.dpp || 0)
  const rate = Number(formState.rate_percent || 0)
  let finalRate = rate
  // Tarif x2 tanpa NPWP berlaku hanya untuk objek PPh Pasal 23.
  const noNpwp = !formState.recipient_identity_number || formState.recipient_identity_number.startsWith('0000000000000000')
  if (noNpwp && selectedObject.value?.pasal === 'Pasal 23') {
    finalRate *= 2
  }
  return Math.round(dpp * finalRate / 100)
})

function buildPayload(): BppuCreate {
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
    tax_type: formState.tax_type,
    tax_object_code: formState.tax_object_code,
    tax_object_name: formState.tax_object_name,
    income_type: formState.income_type,
    tax_nature: formState.tax_nature,
    tax_facility: formState.tax_facility,
    dpp: Number(formState.dpp),
    rate_percent: Number(formState.rate_percent),
    kap_kjs: formState.kap_kjs || null,
    document_type: formState.document_type || null,
    document_number: formState.document_number || null,
    document_date: formState.document_date || null,
    document_nitku: formState.document_nitku || null
  }
}

// Shared rules, with DPP entered directly instead of Penghasilan Bruto.
function validateBppu(state: typeof formState) {
  return validateBupotCreate({ ...state, gross_income: state.dpp }).map(error =>
    error.name === 'gross_income'
      ? { name: 'dpp', message: 'Dasar Pengenaan Pajak harus lebih dari 0' }
      : error
  )
}

async function onSubmit() {
  if (loadError.value) return
  saving.value = true
  submitError.value = null
  try {
    const saved = isEdit.value
      ? await apiFetch<BppuRead>(`/api/v1/bppu/${editId.value}`, {
          method: 'PATCH',
          body: buildPayload()
        })
      : await apiFetch<BppuRead>('/api/v1/bppu', {
          method: 'POST',
          body: buildPayload()
        })

    if (submitIntent.value === 'issue') {
      openSign(saved.id)
      return
    }
    toast.add({
      title: isEdit.value ? 'Perubahan konsep BPPU disimpan' : 'Konsep BPPU disimpan',
      description: 'Dokumen masuk ke tab Belum Terbit.',
      color: 'success',
      icon: 'i-lucide-save'
    })

    await navigateTo('/siswa/bppu')
  } catch (error) {
    submitError.value = apiErrorMessage(error, 'Gagal menyimpan BPPU.')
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
      <NuxtLink to="/siswa/bppu">eBupot</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <strong>{{ isEdit ? 'Edit Konsep BPPU - Bukti Pemotongan PPh Unifikasi' : 'BPPU - Bukti Pemotongan PPh Unifikasi' }}</strong>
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

    <UForm :state="formState" :validate="validateBppu" class="bupot-form" @submit="onSubmit">
      <div class="bupot-form__header">
        <div>
          <p>{{ auth.user.value?.username || auth.user.value?.tenant_name || '0000000000000000' }}</p>
          <h1>{{ isEdit ? 'Edit Konsep EBUPOT BPU' : 'EBUPOT BPU' }}</h1>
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
          <UButton to="/siswa/bppu" icon="i-lucide-search" label="Go to search" color="neutral" variant="ghost" />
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

          <UFormField name="tax_type" label="Jenis Pajak" required>
            <UInput v-model="formState.tax_type" disabled class="w-full" />
          </UFormField>

          <UFormField name="tax_object_code_readonly" label="Kode Objek Pajak" required>
            <UInput v-model="formState.tax_object_code" disabled class="w-full" />
          </UFormField>

          <UFormField name="tax_nature" label="Sifat Pajak Penghasilan" required>
            <UInput :model-value="natureLabel" disabled class="w-full" />
          </UFormField>
        </div>

        <div class="bupot-grid">
          <UFormField name="dpp" label="Dasar Pengenaan Pajak (Rp)" required>
            <UInput v-model="formState.dpp" type="number" class="w-full" />
          </UFormField>


          <UFormField name="rate_percent" label="Tarif (%)" description="Terisi otomatis sesuai Nama Objek Pajak yang dipilih" required>
            <UInput v-model="formState.rate_percent" type="number" step="0.01" :disabled="!rateEditable" class="w-full" />
          </UFormField>

          <UFormField name="income_tax" label="Pajak Penghasilan (Rp)" required>
            <UInput :model-value="formatCurrency(calculatedIncomeTax)" disabled class="w-full" />
          </UFormField>

          <UFormField name="kap_kjs" label="KAP" required>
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
