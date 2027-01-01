<script setup lang="ts">
import type { DocumentSignConfirm } from '~/components/DocumentSignModal.vue'
import type { Bp21TaxFacility, Bp21TaxNature, SchoolClass, TierPtkp } from '~/types/api'
import type { BupotModule } from '~/utils/bupot'
import type { BupotFacilityChoice } from '~/utils/bupotForm'
import { foreignCountryOptions } from '~/utils/countries'
import {
  bupotConfigs,
  bupotPaymentMethodOptions,
  bupotPtkpFallbackOptions,
  bupotTerCategoryByPtkp,
  type BupotRole,
  type BupotRow
} from '~/utils/bupotConfigs'

const props = withDefaults(defineProps<{
  module: BupotModule
  role?: BupotRole
}>(), {
  role: 'siswa'
})

const config = computed(() => bupotConfigs[props.module])
const isGuru = computed(() => props.role === 'guru')
const apiBase = computed(() => `/api/v1/${props.module}`)
const listPath = computed(() => `/${props.role}/${props.module}`)
const homePath = computed(() => `/${props.role}`)

const auth = useAuth()
const route = useRoute()
const { apiFetch } = useApi()
const toast = useToast()

// Siswa signing uses useBupotSubmitSign (redirects to /siswa/<module> on close).
// Guru signing redirects to /guru/<module> with guru-specific toast copy.
const siswaSign = useBupotSubmitSign(props.module, config.value.shortLabel)
const guruSignOpen = ref(false)
const guruSigning = ref(false)
const guruPendingSlipId = ref<number | null>(null)

const signOpen = computed({
  get: () => isGuru.value ? guruSignOpen.value : siswaSign.signOpen.value,
  set: (value: boolean) => {
    if (isGuru.value) guruSignOpen.value = value
    else siswaSign.signOpen.value = value
  }
})
const signing = computed(() => isGuru.value ? guruSigning.value : siswaSign.signing.value)

async function confirmSign(payload: DocumentSignConfirm) {
  if (!isGuru.value) {
    await siswaSign.confirmSign(payload)
    return
  }
  if (guruPendingSlipId.value === null) return
  guruSigning.value = true
  try {
    await apiFetch(`${apiBase.value}/${guruPendingSlipId.value}/issue`, {
      method: 'POST',
      body: { signer_name: payload.signer_name, kode_otorisasi: payload.kode_otorisasi }
    })
    toast.add({
      title: `Simulasi ${config.value.shortLabel} diterbitkan`,
      description: formState.class_id
        ? 'Siswa di kelas terpilih kini dapat melihat dokumen ini sebagai Contoh dari Guru.'
        : 'Dokumen tersimpan di daftar Simulasi Guru dan siap dicetak PDF.',
      color: 'success',
      icon: 'i-lucide-send'
    })
    guruSignOpen.value = false
    guruPendingSlipId.value = null
    await navigateTo(listPath.value)
  } catch (error) {
    submitError.value = apiErrorMessage(error, `Gagal menerbitkan simulasi ${config.value.shortLabel}.`)
  } finally {
    guruSigning.value = false
  }
}

const fromTugasId = computed(() => {
  if (isGuru.value) return null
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

const facilityOptions = computed(() =>
  config.value.facilityMode === 'non_resident'
    ? bupotFacilityChoicesNonResident
    : bupotFacilityChoices
)
const documentTypeOptions = bupotDocumentTypes
const countryItems = computed(() => config.value.hasBpnrExtras ? foreignCountryOptions() : [])

const { data: classes } = useAsyncData(
  () => `${props.role}-${props.module}-create-classes`,
  () => apiFetch<SchoolClass[]>('/api/v1/classes'),
  { default: () => [] as SchoolClass[] }
)

const classOptions = computed(() => {
  if (isGuru.value) {
    return [
      { label: 'Simulasi Pribadi Guru (tidak dibagikan ke kelas)', value: undefined as number | undefined },
      ...classes.value.map(item => ({
        label: `Bagikan ke Kelas ${item.name} (${item.academic_year})`,
        value: item.id as number | undefined
      }))
    ]
  }
  return classes.value.map(item => ({
    label: `${item.name} (${item.academic_year})`,
    value: item.id
  }))
})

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
  recipient_country: '',
  recipient_birth_date: '',
  recipient_birth_place: '',
  recipient_passport_number: '',
  recipient_kitas_number: '',
  ptkp_status: 'TK/0',
  ter_category: undefined as string | undefined,
  tax_facility: 'none' as Bp21TaxFacility,
  facility_choice: 'none' as BupotFacilityChoice,
  tax_facility_label: 'Tanpa Fasilitas',
  tax_type: config.value.defaultTaxType,
  tax_object_code: '',
  tax_object_name: '',
  income_type: '',
  tax_nature: config.value.defaultTaxNature as Bp21TaxNature,
  previous_gross_income: 0,
  gross_income: 0,
  dpp: 0,
  dpp_percent: 100,
  rate_percent: config.value.defaultRatePercent,
  income_tax: 0,
  kap_kjs: '',
  nomor_skd: '',
  document_type: 'Bukti Pembayaran',
  document_number: '',
  document_date: new Date().toISOString().slice(0, 10),
  payment_method: '',
  sp2d_number: '',
  document_nitku: ''
})

if (editId.value !== undefined) {
  const { data: existing, error: existingError } = await useAsyncData(
    `${props.role}-${props.module}-edit-${editId.value}`,
    () => apiFetch<BupotRow>(`${apiBase.value}/${editId.value}`)
  )
  if (existingError.value) {
    loadError.value = apiErrorMessage(existingError.value, `Gagal memuat konsep ${config.value.shortLabel}.`)
  } else if (existing.value) {
    if (existing.value.status !== 'draft') {
      loadError.value = `Hanya konsep ${config.value.shortLabel} (Belum Terbit) yang dapat diubah.`
    } else {
      const e = existing.value
      Object.assign(formState, {
        class_id: e.class_id ?? undefined,
        tax_month: e.tax_month,
        tax_year: e.tax_year,
        withholder_npwp: e.withholder_npwp ?? formState.withholder_npwp,
        withholder_name: e.withholder_name ?? formState.withholder_name,
        withholder_nitku: e.withholder_nitku ?? formState.withholder_nitku,
        recipient_identity_number: e.recipient_identity_number ?? '',
        recipient_name: e.recipient_name ?? '',
        recipient_address: e.recipient_address ?? '',
        recipient_nitku: e.recipient_nitku ?? '',
        recipient_country: e.recipient_country ?? '',
        recipient_birth_date: e.recipient_birth_date ?? '',
        recipient_birth_place: e.recipient_birth_place ?? '',
        recipient_passport_number: e.recipient_passport_number ?? '',
        recipient_kitas_number: e.recipient_kitas_number ?? '',
        ptkp_status: e.ptkp_status ?? 'TK/0',
        ter_category: e.ter_category ?? undefined,
        tax_facility: e.tax_facility,
        facility_choice: e.tax_facility,
        tax_type: e.tax_type ?? config.value.defaultTaxType,
        tax_object_code: e.tax_object_code,
        tax_object_name: e.tax_object_name ?? '',
        income_type: e.income_type ?? '',
        tax_nature: e.tax_nature,
        previous_gross_income: e.previous_gross_income ?? 0,
        gross_income: e.gross_income ?? 0,
        dpp: e.dpp ?? 0,
        dpp_percent: e.dpp_percent ?? 100,
        rate_percent: e.rate_percent,
        income_tax: e.income_tax ?? 0,
        kap_kjs: e.kap_kjs ?? '',
        nomor_skd: e.nomor_skd ?? '',
        document_type: e.document_type ?? 'Bukti Pembayaran',
        document_number: e.document_number ?? '',
        document_date: e.document_date ?? new Date().toISOString().slice(0, 10),
        payment_method: e.payment_method ?? '',
        sp2d_number: e.sp2d_number ?? '',
        document_nitku: e.document_nitku ?? ''
      })
    }
  }
}

const { showClassField: autoShowClassField } = useAutoClass(
  formState,
  computed(() => isGuru.value ? [] : classes.value.map(item => ({ value: item.id })))
)
const showClassField = computed(() => isGuru.value ? true : autoShowClassField.value)
const { masaPajak, masaPajakItems } = useMasaPajak(formState)

// Dynamic PTKP options for bp21 (fetched by tax_year); static PMK list for bpmp.
const tariffYear = computed(() => Number(formState.tax_year || new Date().getFullYear()))
const { data: ptkpList } = useAsyncData(
  () => `${props.role}-${props.module}-create-ptkp`,
  () => config.value.ptkpMode === 'tax_section'
    ? apiFetch<TierPtkp[]>(`/api/v1/tarif-pajak/ptkp?tahun_pajak=${tariffYear.value}&is_active=true&size=100`)
    : Promise.resolve([] as TierPtkp[]),
  { watch: [tariffYear], default: () => [] as TierPtkp[] }
)
const ptkpOptions = computed(() => {
  if (config.value.ptkpMode === 'dedicated_section') return bupotPtkpFallbackOptions
  const items = ptkpList.value.map(item => item.status_kode)
  return items.length ? items : bupotPtkpFallbackOptions
})
const terCategory = computed(() => bupotTerCategoryByPtkp[formState.ptkp_status] ?? '-')

const activeFacilityChoice = computed<BupotFacilityChoice>(() => {
  if (config.value.facilityMode === 'none') return 'none'
  if (config.value.facilityMode === 'non_resident') return formState.facility_choice
  return formState.tax_facility
})

const { items: taxObjectItems, loading: taxObjectLoading, taxTypeLabel, natureLabel, rateEditable, selected: selectedObject } = useObjekPajak(
  props.module,
  formState,
  () => facilityCodeByChoice[activeFacilityChoice.value]
)

const isRateDisabled = computed(() => !config.value.manualRate && !rateEditable.value)

const dppAmount = computed(() => {
  if (config.value.taxAmountMode === 'dpp') return Number(formState.dpp || 0)
  return Math.round(Number(formState.gross_income || 0) * Number(formState.dpp_percent || 0) / 100)
})

const isZeroTaxFacility = computed(() => {
  if (config.value.zeroOnSkbOrRate0) {
    return activeFacilityChoice.value === 'skb' || activeFacilityChoice.value === 'rate_0'
  }
  if (config.value.zeroOnSkbOnly) {
    return activeFacilityChoice.value === 'skb'
  }
  return false
})

const calculatedIncomeTax = computed(() => {
  if (isZeroTaxFacility.value) return 0
  let finalRate = Number(formState.rate_percent || 0)
  if (config.value.pasal23NoNpwpDouble) {
    const noNpwp = !formState.recipient_identity_number || formState.recipient_identity_number.startsWith('0000000000000000')
    if (noNpwp && selectedObject.value?.pasal === 'Pasal 23') {
      finalRate *= 2
    }
  }
  return Math.round(dppAmount.value * finalRate / 100)
})

const bp21CalculationMethodLabel = computed(() => {
  if (isZeroTaxFacility.value) return 'Nol (SKB / Tarif 0%)'
  return 'Tarif manual objek pajak'
})

const bp21RincianPPh = computed(() => {
  const bruto = Number(formState.gross_income || 0)
  if (!bruto) return 'Isi penghasilan bruto & tarif manual untuk melihat rincian hitung.'
  if (isZeroTaxFacility.value) return `Bruto Rp ${formatCurrency(bruto)} × fasilitas SKB/Tarif 0% = Rp 0`
  return `DPP Rp ${formatCurrency(dppAmount.value)} × ${Number(formState.rate_percent || 0)}% = Rp ${formatCurrency(calculatedIncomeTax.value)}`
})

const recipientNameFieldLabel = computed(() => {
  if (isGuru.value && config.value.guru) return config.value.guru.recipientLabel
  return config.value.recipientNameLabel
})

const breadcrumbCurrent = computed(() => {
  if (isGuru.value && config.value.guru) {
    return isEdit.value ? config.value.guru.editBreadcrumb : config.value.guru.createBreadcrumb
  }
  return isEdit.value
    ? `Edit Konsep ${config.value.breadcrumbLabel}`
    : config.value.breadcrumbLabel
})

const headerHeading = computed(() => {
  if (isGuru.value && config.value.guru) {
    return isEdit.value ? config.value.guru.editTitle : config.value.guru.createTitle
  }
  return isEdit.value ? `Edit Konsep ${config.value.formTitle}` : config.value.formTitle
})

const headerSubtitle = computed(() => {
  if (isGuru.value) return `${auth.user.value?.full_name || 'Guru'} · Mode Pembelajaran Guru`
  return auth.user.value?.username || auth.user.value?.tenant_name || '0000000000000000'
})

function validateForm(state: typeof formState) {
  let errors: { name: string, message: string }[]
  if (config.value.validationMode === 'setor') {
    errors = validateSetorCreate(state)
  } else if (config.value.validationMode === 'bpnr') {
    errors = validateBpnrCreate(state)
  } else if (config.value.validationMode === 'bppu_dpp') {
    errors = validateBupotCreate({ ...state, gross_income: state.dpp }).map(error =>
      error.name === 'gross_income'
        ? { name: 'dpp', message: 'Dasar Pengenaan Pajak harus lebih dari 0' }
        : error
    )
  } else {
    // Strip ter_category because none of the current e-Bupot forms render a TER selector.
    const { ter_category: _ter, ...rest } = state
    errors = validateBupotCreate(rest)
  }
  if (isGuru.value) {
    errors = errors.filter(error => error.name !== 'class_id')
  }
  return errors
}

function buildPayload(): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    class_id: formState.class_id,
    tax_month: Number(formState.tax_month),
    tax_year: Number(formState.tax_year),
    tax_object_code: formState.tax_object_code,
    tax_nature: formState.tax_nature,
    tax_facility: activeFacilityChoice.value,
    rate_percent: Number(formState.rate_percent),
    kap_kjs: formState.kap_kjs || null,
    document_type: formState.document_type || null,
    document_number: formState.document_number || null,
    document_date: formState.document_date || null,
    document_nitku: formState.document_nitku || null
  }

  if (config.value.includeWithholderFields) {
    payload.withholder_npwp = formState.withholder_npwp || null
    payload.withholder_name = formState.withholder_name || null
    payload.withholder_nitku = formState.withholder_nitku || null
  }

  if (config.value.hasCounterparty) {
    payload.recipient_identity_number = formState.recipient_identity_number
    payload.recipient_name = formState.recipient_name
    if (config.value.hasRecipientNitku) {
      payload.recipient_address = formState.recipient_address || null
      payload.recipient_nitku = formState.recipient_nitku || null
    }
  }

  if (config.value.hasBpnrExtras) {
    payload.recipient_address = formState.recipient_address || null
    payload.recipient_country = formState.recipient_country || null
    payload.recipient_birth_date = formState.recipient_birth_date || null
    payload.recipient_birth_place = formState.recipient_birth_place || null
    payload.recipient_passport_number = formState.recipient_passport_number || null
    payload.recipient_kitas_number = formState.recipient_kitas_number || null
    payload.payment_method = formState.payment_method || null
    payload.sp2d_number = formState.sp2d_number || null
  }

  if (config.value.ptkpMode !== 'none') {
    payload.ptkp_status = formState.ptkp_status || null
  }
  if (config.value.hasBp21Extras && !isGuru.value) {
    payload.ter_category = formState.ter_category || null
  }
  if (config.value.hasBp21Extras) {
    payload.previous_gross_income = Number(formState.previous_gross_income || 0)
  }

  if (config.value.includeTaxTypeInPayload) payload.tax_type = formState.tax_type
  if (config.value.includeTaxObjectNameInPayload) payload.tax_object_name = formState.tax_object_name
  if (config.value.includeIncomeTypeInPayload) payload.income_type = formState.income_type

  if (config.value.taxAmountMode === 'dpp') {
    payload.dpp = Number(formState.dpp)
  } else {
    payload.gross_income = Number(formState.gross_income)
    payload.dpp_percent = Number(formState.dpp_percent)
  }

  if (config.value.manualIncomeTax) {
    payload.income_tax = Math.max(0, Math.round(Number(formState.income_tax || 0)))
  }

  if (config.value.includeTreatyNullFields) {
    const treaty = formState.facility_choice === 'treaty'
    payload.negara_treaty = null
    payload.pasal_treaty = null
    payload.nomor_skd = treaty ? formState.nomor_skd || null : null
    payload.tarif_treaty_basis_points = null
  }

  return payload
}

const saving = ref(false)
const submitIntent = ref<'draft' | 'issue'>('draft')
const submitError = ref<string | null>(null)

async function onSubmit() {
  if (loadError.value) return
  saving.value = true
  submitError.value = null
  try {
    const saved = isEdit.value
      ? await apiFetch<BupotRow>(`${apiBase.value}/${editId.value}`, {
          method: 'PATCH',
          body: buildPayload()
        })
      : await apiFetch<BupotRow>(apiBase.value, {
          method: 'POST',
          body: buildPayload()
        })

    if (submitIntent.value === 'issue') {
      if (isGuru.value) {
        guruPendingSlipId.value = saved.id
        guruSignOpen.value = true
      } else {
        siswaSign.openSign(saved.id)
      }
      return
    }

    toast.add({
      title: isGuru.value
        ? (isEdit.value
            ? `Perubahan simulasi ${config.value.shortLabel} disimpan`
            : `Simulasi ${config.value.shortLabel} disimpan sebagai konsep`)
        : (isEdit.value
            ? `Perubahan konsep ${config.value.shortLabel} disimpan`
            : `Konsep ${config.value.shortLabel} disimpan`),
      description: isGuru.value ? undefined : 'Dokumen masuk ke tab Belum Terbit.',
      color: 'success',
      icon: 'i-lucide-save'
    })

    await navigateTo(listPath.value)
  } catch (error) {
    submitError.value = apiErrorMessage(
      error,
      isGuru.value
        ? `Gagal menyimpan simulasi ${config.value.shortLabel}.`
        : `Gagal menyimpan ${config.value.shortLabel}.`
    )
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="bupot-create">
    <DocumentSignModal v-model:open="signOpen" :loading="signing" @confirm="confirmSign" />

    <div class="bupot-breadcrumb">
      <NuxtLink :to="homePath">Beranda</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <NuxtLink :to="listPath">{{ isGuru && config.guru ? config.guru.breadcrumbName : 'eBupot' }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <strong>{{ breadcrumbCurrent }}</strong>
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

    <UForm :state="formState" :validate="validateForm" class="bupot-form" @submit="onSubmit">
      <div class="bupot-form__header">
        <div>
          <p>{{ headerSubtitle }}</p>
          <h1>{{ headerHeading }}</h1>
        </div>
        <div class="bupot-form__actions">
          <UButton
            type="submit"
            icon="i-lucide-send"
            :label="isGuru ? 'Submit & Terbitkan' : 'Submit'"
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
          <UButton
            :to="listPath"
            :icon="isGuru ? 'i-lucide-arrow-left' : 'i-lucide-search'"
            :label="isGuru ? 'Kembali' : 'Go to search'"
            color="neutral"
            variant="ghost"
          />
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
        v-if="isGuru"
        color="info"
        variant="subtle"
        icon="i-lucide-graduation-cap"
        title="Pilih kelas jika ingin membagikan bukti potong terbit ini sebagai contoh belajar bagi siswa, atau pilih Simulasi Pribadi Guru untuk latihan mandiri."
      />
      <UAlert
        v-else-if="config.showInfoNoteOnForm"
        color="info"
        variant="subtle"
        icon="i-lucide-info"
        title="Simpan Konsep menyimpan draf yang masih bisa diubah di tab Belum Terbit; Submit menyimpan lalu meminta tanda tangan elektronik sebelum dokumen terbit ke tab Telah Terbit."
        class="mb-1"
      />

      <!-- Section 1: Informasi Umum -->
      <section class="bupot-section">
        <header>
          <h2>Informasi Umum</h2>
          <UButton v-if="!isGuru" icon="i-lucide-chevron-down" color="neutral" variant="ghost" size="xs" />
        </header>
        <div class="bupot-grid">
          <UFormField
            v-if="showClassField"
            name="class_id"
            :label="isGuru ? 'Visibilitas / Bagikan ke Kelas' : 'Kelas'"
            :required="!isGuru"
          >
            <USelect
              v-model="formState.class_id"
              :items="classOptions"
              :placeholder="isGuru ? undefined : 'Pilih...'"
              class="w-full"
            />
          </UFormField>

          <UFormField name="tax_month" label="Masa Pajak" required>
            <USelect v-model="masaPajak" :items="masaPajakItems" class="w-full" />
          </UFormField>

          <UFormField v-if="!isGuru" name="status" label="Status" required>
            <UInput v-model="formState.status" disabled class="w-full" />
          </UFormField>

          <UFormField v-if="!isGuru && config.showStaticNoFacilityLabel" name="tax_facility_label" label="Nama Fasilitas">
            <UInput v-model="formState.tax_facility_label" disabled class="w-full" />
          </UFormField>

          <template v-if="config.counterpartyPlacement === 'info'">
            <UFormField
              name="recipient_identity_number"
              :label="isGuru ? 'Nomor Identitas WP (16 digit)' : 'Nomor Identitas WP'"
              required
            >
              <UInput v-model="formState.recipient_identity_number" class="w-full" />
            </UFormField>

            <UFormField name="recipient_name" :label="recipientNameFieldLabel" required>
              <UInput v-model="formState.recipient_name" class="w-full" />
            </UFormField>

            <UFormField
              v-if="config.hasRecipientNitku"
              name="recipient_nitku"
              :label="isGuru ? 'NITKU' : 'NITKU / Nomor Identitas Subunit Organisasi'"
            >
              <UInput v-model="formState.recipient_nitku" class="w-full" />
            </UFormField>
          </template>
        </div>
      </section>

      <!-- Section 2: Pajak Penghasilan / Penghitungan Pajak Penghasilan -->
      <section class="bupot-section">
        <header>
          <h2>{{ config.taxSectionTitle }}</h2>
          <UButton v-if="!isGuru" icon="i-lucide-chevron-down" color="neutral" variant="ghost" size="xs" />
        </header>
        <div class="bupot-grid">
          <UFormField v-if="config.ptkpMode === 'tax_section'" name="ptkp_status" label="Status PTKP" required>
            <USelect v-model="formState.ptkp_status" :items="ptkpOptions" class="w-full" />
          </UFormField>

          <template v-if="config.facilityMode === 'non_resident'">
            <UFormField name="facility_choice" :label="config.facilityFieldLabel" required>
              <USelect v-model="formState.facility_choice" :items="facilityOptions" class="w-full" />
            </UFormField>
            <UFormField v-if="formState.facility_choice === 'treaty'" name="nomor_skd" label="Receipt Number" required>
              <UInput v-model="formState.nomor_skd" class="w-full" />
            </UFormField>
          </template>
          <UFormField v-else-if="config.facilityMode === 'standard'" name="tax_facility" :label="isGuru ? 'Fasilitas Pajak' : config.facilityFieldLabel" required>
            <USelect v-model="formState.tax_facility" :items="facilityOptions" class="w-full" />
          </UFormField>

          <template v-if="config.counterpartyPlacement === 'tax'">
            <UFormField
              name="recipient_identity_number"
              label="Nomor Identitas WP"
              :help="config.hasRecipientIdentityHelp"
              required
            >
              <UInput
                v-model="formState.recipient_identity_number"
                :maxlength="config.hasBpnrExtras ? 30 : undefined"
                class="w-full"
              />
            </UFormField>

            <UFormField name="recipient_name" :label="recipientNameFieldLabel" required>
              <UInput v-model="formState.recipient_name" class="w-full" />
            </UFormField>

            <template v-if="config.hasBpnrExtras">
              <UFormField name="recipient_address" label="Address">
                <UInput v-model="formState.recipient_address" class="w-full" />
              </UFormField>

              <UFormField name="recipient_country" label="Negara">
                <USelectMenu
                  v-model="formState.recipient_country"
                  :items="countryItems"
                  value-key="value"
                  placeholder="Pilih negara..."
                  class="w-full"
                />
              </UFormField>

              <UFormField name="recipient_birth_date" label="Tanggal Lahir">
                <UInput v-model="formState.recipient_birth_date" type="date" class="w-full" />
              </UFormField>

              <UFormField name="recipient_birth_place" label="Tempat Lahir">
                <UInput v-model="formState.recipient_birth_place" class="w-full" />
              </UFormField>

              <UFormField name="recipient_passport_number" label="Nomor Paspor">
                <UInput v-model="formState.recipient_passport_number" class="w-full" />
              </UFormField>

              <UFormField name="recipient_kitas_number" label="Nomor KITAS/KITAP">
                <UInput v-model="formState.recipient_kitas_number" class="w-full" />
              </UFormField>
            </template>
          </template>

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

          <UFormField v-if="config.taxObjectUsesTaxTypeField" name="tax_type" label="Jenis Pajak" required>
            <UInput v-model="formState.tax_type" disabled class="w-full" />
          </UFormField>
          <UFormField v-else name="income_type" label="Jenis Pajak" required>
            <UInput :model-value="taxTypeLabel" disabled class="w-full" />
          </UFormField>

          <UFormField name="tax_object_code_readonly" label="Kode Objek Pajak" required>
            <UInput v-model="formState.tax_object_code" disabled class="w-full" />
          </UFormField>

          <UFormField v-if="!isGuru || props.module === 'bpmp'" name="tax_nature" label="Sifat Pajak Penghasilan" required>
            <UInput
              :model-value="config.taxObjectUsesTaxTypeField ? natureLabel : (formState.tax_nature === 'final' ? 'Final' : 'Tidak Final')"
              disabled
              class="w-full"
            />
          </UFormField>

          <!-- Single grid layout for bp26 / bpnr / bpmp / guru forms -->
          <template v-if="config.counterpartyPlacement === 'tax' || props.module === 'bpmp' || isGuru">
            <UFormField name="gross_income" label="Penghasilan Bruto (Rp)" required>
              <UInput v-model.number="formState.gross_income" type="number" class="w-full" />
            </UFormField>

            <UFormField name="dpp_percent" :label="config.dppPercentLabel" required>
              <UInput v-model.number="formState.dpp_percent" type="number" class="w-full" />
            </UFormField>

            <UFormField
              name="rate_percent"
              :label="config.rateLabel"
              :description="isGuru && props.module === 'bp21' ? 'Isi tarif manual sesuai Nama Objek Pajak' : config.rateDescription"
              required
            >
              <UInput
                v-model.number="formState.rate_percent"
                type="number"
                :min="config.manualRate ? 0 : undefined"
                :max="config.manualRate ? 100 : undefined"
                :step="config.rateStep"
                :disabled="isRateDisabled"
                class="w-full"
              />
            </UFormField>

            <UFormField
              name="income_tax"
              label="Pajak Penghasilan (Rp)"
              :description="config.incomeTaxDescription"
              required
            >
              <UInput
                v-if="config.manualIncomeTax"
                v-model.number="formState.income_tax"
                type="number"
                min="0"
                class="w-full"
              />
              <UInput
                v-else
                :model-value="formatCurrency(calculatedIncomeTax)"
                disabled
                class="w-full"
              />
            </UFormField>

            <UFormField name="kap_kjs" :label="config.kapLabel" required>
              <UInput v-model="formState.kap_kjs" disabled class="w-full" />
            </UFormField>
          </template>
        </div>

        <!-- Two-row layout for bppu / sp / cy / siswa bp21 -->
        <template v-if="config.counterpartyPlacement !== 'tax' && props.module !== 'bpmp' && !isGuru">
          <div v-if="config.hasBp21Extras" class="bupot-note">
            Pendapatan Bruto yang Telah Dibayar Sebelumnya, khusus untuk kode objek tertentu jika
            terdapat pembayaran lebih dari sekali dalam periode dua tahun.
          </div>

          <div class="bupot-grid">
            <template v-if="config.hasBp21Extras">
              <UFormField name="previous_gross_income" label="Jumlah">
                <UInput v-model="formState.previous_gross_income" type="number" disabled class="w-full" />
              </UFormField>

              <UFormField name="gross_income" label="Penghasilan Bruto (Rp)" required>
                <UInput v-model="formState.gross_income" type="number" class="w-full" />
              </UFormField>

              <UFormField name="dpp_percent" :label="config.dppPercentLabel" required>
                <UInput v-model="formState.dpp_percent" type="number" class="w-full" />
              </UFormField>
            </template>

            <UFormField v-else name="dpp" label="Dasar Pengenaan Pajak (Rp)" required>
              <UInput v-model="formState.dpp" type="number" class="w-full" />
            </UFormField>

            <UFormField
              name="rate_percent"
              :label="config.rateLabel"
              :description="config.rateDescription"
              required
            >
              <UInput
                v-model.number="formState.rate_percent"
                type="number"
                :min="config.manualRate ? 0 : undefined"
                :max="config.manualRate ? 100 : undefined"
                :step="config.rateStep"
                :disabled="isRateDisabled"
                class="w-full"
              />
            </UFormField>

            <UFormField
              name="income_tax"
              label="Pajak Penghasilan (Rp)"
              :description="config.hasBp21Extras ? bp21RincianPPh : undefined"
              required
            >
              <UInput :model-value="formatCurrency(calculatedIncomeTax)" disabled class="w-full" />
            </UFormField>

            <UFormField v-if="config.hasBp21Extras" name="calculation_method" label="Metode Hitung">
              <UInput :model-value="bp21CalculationMethodLabel" disabled class="w-full" />
            </UFormField>

            <UFormField name="kap_kjs" :label="config.kapLabel" required>
              <UInput v-model="formState.kap_kjs" disabled class="w-full" />
            </UFormField>
          </div>
        </template>
      </section>

      <!-- Section 3 (BPMP only): Status PTKP / Kategori TER -->
      <section v-if="config.ptkpMode === 'dedicated_section'" class="bupot-section">
        <header>
          <h2>Status PTKP / Kategori TER</h2>
          <UButton v-if="!isGuru" icon="i-lucide-chevron-down" color="neutral" variant="ghost" size="xs" />
        </header>
        <div class="bupot-grid">
          <UFormField name="ptkp_status" label="Status PTKP" required>
            <USelect v-model="formState.ptkp_status" :items="ptkpOptions" class="w-full" />
          </UFormField>

          <UFormField name="ter_category" label="Kategori TER (PMK 168/2023)">
            <UInput :model-value="terCategory" disabled class="w-full" />
          </UFormField>
        </div>
      </section>

      <!-- Section 4: Dokumen Referensi -->
      <section class="bupot-section">
        <header>
          <h2>Dokumen Referensi</h2>
          <UButton v-if="!isGuru" icon="i-lucide-chevron-down" color="neutral" variant="ghost" size="xs" />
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

          <template v-if="config.hasBpnrExtras">
            <UFormField name="payment_method" label="Metode Pembayaran (BPNR)">
              <USelect
                v-model="formState.payment_method"
                :items="bupotPaymentMethodOptions"
                placeholder="Pilih..."
                class="w-full"
              />
            </UFormField>

            <UFormField
              name="sp2d_number"
              label="Nomor SP2D (BPNR)"
              help="Hanya untuk pemotong instansi pemerintah."
            >
              <UInput v-model="formState.sp2d_number" class="w-full" />
            </UFormField>
          </template>

          <UFormField
            name="document_nitku"
            :label="isGuru ? 'NITKU Dokumen' : 'NITKU / Nomor Identitas Sub Unit Organisasi'"
          >
            <UInput v-model="formState.document_nitku" class="w-full" />
          </UFormField>
        </div>
      </section>
    </UForm>
  </div>
</template>
