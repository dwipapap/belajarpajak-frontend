<script setup lang="ts">
import type { TaxReturnKind, TaxReturnType } from '~/types/api'
import { isModuleEnabled, sptReturnTypeToModuleKey } from '~/utils/modules'
import { sptWizardSteps } from '~/utils/spt'
import { BADAN_SEKTOR_OPTIONS, isSptTahunan } from '~/utils/sptTahunan'

definePageMeta({ middleware: 'role', roles: ['siswa'] })

const auth = useAuth()
const { apiFetch } = useApi()
const toast = useToast()
const router = useRouter()
const route = useRoute()

const fromTugasId = computed(() => {
  const q = route.query.from_tugas
  const val = Array.isArray(q) ? q[0] : q
  return val ? String(val) : null
})

const preselectedType = computed(() => {
  const q = route.query.type
  const val = Array.isArray(q) ? q[0] : q
  return val ? (String(val) as TaxReturnType) : undefined
})

const step = ref(0)
const busy = ref(false)

const returnType = ref<TaxReturnType | undefined>(preselectedType.value)
const taxMonth = ref<number | undefined>(undefined)
const currentYear = new Date().getFullYear()
const taxYear = ref<number>(currentYear)
const kind = ref<TaxReturnKind>('normal')
const sektorUsaha = ref<string>('L-1C')

const isAnnual = computed(() => isSptTahunan(returnType.value))

watch(returnType, (val) => {
  if (isSptTahunan(val)) {
    // Annual SPT typically reports prior year, or current year for simulation
    taxMonth.value = 12
  }
})

interface TypeCard {
  label: string
  value: TaxReturnType
  group: 'masa' | 'tahunan'
  description: string
  icon: string
}

const allTypeOptions: TypeCard[] = [
  {
    label: 'PPh Orang Pribadi (SPT Tahunan)',
    value: 'pph_op_tahunan',
    group: 'tahunan',
    description: 'SPT Tahunan PPh OP terpadu (PER-11/PJ/2025) — Induk dinamis + Lampiran L-1 s.d. L-5 (Karyawan, UMKM 0,5%, NPPN, Pembukuan).',
    icon: 'i-lucide-user-check'
  },
  {
    label: 'PPh Badan (SPT Tahunan)',
    value: 'pph_badan_tahunan',
    group: 'tahunan',
    description: 'SPT Tahunan PPh Badan (PER-11/PJ/2025) — Induk 10 Bagian + L-1 Rekonsiliasi Fiskal & Neraca, L-2 s.d. L-14, Tarif 22% / Pasal 31E / UMKM.',
    icon: 'i-lucide-building-2'
  },
  {
    label: 'PPN (SPT Masa)',
    value: 'ppn',
    group: 'masa',
    description: 'SPT Masa PPN — penyerahan barang/jasa dan pajak masukan yang dikreditkan.',
    icon: 'i-lucide-receipt-text'
  },
  {
    label: 'PPh Unifikasi (SPT Masa)',
    value: 'pph_unifikasi',
    group: 'masa',
    description: 'SPT Masa PPh Unifikasi — agregasi bukti potong Pasal 22, 23, 4(2), 15, dan 26.',
    icon: 'i-lucide-scroll-text'
  },
  {
    label: 'PPh 21/26 Bulanan — Agregasi BPMP (SPT Masa)',
    value: 'pph_21_26',
    group: 'masa',
    description: 'SPT Masa PPh 21/26 dari bukti potong bulanan pegawai tetap (BPMP), BP21, dan BP26.',
    icon: 'i-lucide-file-stack'
  }
]

const enabledTypeOptions = computed(() =>
  allTypeOptions.filter(opt => isModuleEnabled(auth.user.value, sptReturnTypeToModuleKey(opt.value)))
)
const tahunanOptions = computed(() => enabledTypeOptions.value.filter(o => o.group === 'tahunan'))
const masaOptions = computed(() => enabledTypeOptions.value.filter(o => o.group === 'masa'))

const yearOptions = Array.from({ length: 6 }, (_, index) => currentYear - index)
const monthSelectOptions = monthOptions as { label: string, value: number }[]

function isFuturePeriod(month: number, year: number) {
  const now = new Date()
  if (isAnnual.value) return year > now.getFullYear()
  return year > now.getFullYear()
    || (year === now.getFullYear() && month > now.getMonth() + 1)
}

const canContinue = computed(() => {
  if (step.value === 0) return returnType.value !== undefined
  if (step.value === 1) {
    if (isAnnual.value) return taxYear.value <= currentYear
    return taxMonth.value !== undefined && !isFuturePeriod(taxMonth.value, taxYear.value)
  }
  return kind.value !== undefined
})

function pickType(value: TaxReturnType) {
  returnType.value = value
}

function goNext() {
  step.value = Math.min(step.value + 1, 2)
}

function goBack() {
  step.value = Math.max(step.value - 1, 0)
}

async function submit() {
  if (returnType.value === undefined) return
  if (!isAnnual.value && taxMonth.value === undefined) return
  busy.value = true
  try {
    const created = await apiFetch<{ id: number }>('/api/v1/spt', {
      method: 'POST',
      body: {
        return_type: returnType.value,
        tax_month: isAnnual.value ? 12 : taxMonth.value,
        tax_year: taxYear.value,
        period_type: isAnnual.value ? 'tahunan' : 'masa',
        kind: kind.value,
        ...(returnType.value === 'pph_badan_tahunan' ? { sektor_usaha: sektorUsaha.value } : {})
      }
    })
    toast.add({
      title: 'Konsep SPT dibuat',
      description: isAnnual.value
        ? 'Lengkapi Formulir Induk dari atas ke bawah; tab Lampiran akan muncul otomatis.'
        : 'Lanjutkan dengan Posting SPT.',
      color: 'success',
      icon: 'i-lucide-check-circle'
    })
    const suffix = fromTugasId.value ? `?from_tugas=${fromTugasId.value}` : ''
    await router.push(`/siswa/spt/${created.id}${suffix}`)
  } catch (error) {
    toast.add({ title: 'Gagal membuat konsep SPT', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="bupot-page">
    <div class="bupot-breadcrumb">
      <NuxtLink to="/siswa">Beranda</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <NuxtLink to="/siswa/spt">SPT</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <strong>Buat Konsep SPT</strong>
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

    <div class="spt-wizard">
      <UStepper v-model="step" :items="sptWizardSteps" />

      <!-- Step 1: jenis pajak -->
      <div v-if="step === 0" class="spt-wizard__body">
        <h2>Pilih Jenis Pajak</h2>

        <div v-if="tahunanOptions.length" class="mb-5">
          <p class="mb-2 text-xs font-bold uppercase tracking-wider text-primary">SPT Tahunan (Coretax PER-11/PJ/2025)</p>
          <div class="spt-wizard__cards">
            <button
              v-for="option in tahunanOptions"
              :key="option.value"
              type="button"
              class="faktur-card spt-wizard__card"
              :class="{ 'faktur-card--active': returnType === option.value }"
              @click="pickType(option.value)"
            >
              <UIcon :name="option.icon" class="size-6 text-primary" />
              <strong>{{ option.label }}</strong>
              <span>{{ option.description }}</span>
            </button>
          </div>
        </div>

        <div v-if="masaOptions.length">
          <p class="mb-2 text-xs font-bold uppercase tracking-wider text-muted">SPT Masa (Bulanan)</p>
          <div class="spt-wizard__cards">
            <button
              v-for="option in masaOptions"
              :key="option.value"
              type="button"
              class="faktur-card spt-wizard__card"
              :class="{ 'faktur-card--active': returnType === option.value }"
              @click="pickType(option.value)"
            >
              <UIcon :name="option.icon" class="size-6" />
              <strong>{{ option.label }}</strong>
              <span>{{ option.description }}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Step 2: periode -->
      <div v-else-if="step === 1" class="spt-wizard__body">
        <h2>{{ isAnnual ? 'Pilih Tahun Pajak (SPT Tahunan)' : 'Pilih Periode Pelaporan SPT Masa' }}</h2>
        <div class="flex flex-wrap items-end gap-4">
          <UFormField v-if="!isAnnual" label="Masa Pajak" required>
            <USelect v-model="taxMonth" :items="monthSelectOptions" placeholder="Pilih Masa Pajak" class="min-w-52" />
          </UFormField>
          <UFormField label="Tahun Pajak" required>
            <USelect v-model="taxYear" :items="yearOptions" placeholder="Tahun" class="min-w-36" />
          </UFormField>
          <UFormField v-if="returnType === 'pph_badan_tahunan'" label="Sektor Usaha Laporan Keuangan (L-1)" required>
            <USelect v-model="sektorUsaha" :items="BADAN_SEKTOR_OPTIONS" class="min-w-72" />
          </UFormField>
        </div>
        <p v-if="isAnnual" class="mt-3 text-xs text-muted">
          Jenis Periode: <strong>SPT Tahunan (Januari – Desember {{ taxYear }})</strong>.
          Batas pelaporan resmi: {{ returnType === 'pph_op_tahunan' ? `31 Maret ${taxYear + 1}` : `30 April ${taxYear + 1}` }}.
        </p>
        <p v-if="!isAnnual && taxMonth !== undefined && isFuturePeriod(taxMonth, taxYear)" class="mt-2 text-sm text-error">
          Periode tidak boleh masa depan.
        </p>
      </div>

      <!-- Step 3: jenis SPT -->
      <div v-else class="spt-wizard__body">
        <h2>Pilih Model SPT — Normal atau Pembetulan</h2>
        <p class="mb-3 text-sm text-muted">Normal untuk pelaporan pertama periode ini; Pembetulan hanya untuk SPT yang sudah dilaporkan.</p>
        <div class="flex flex-wrap gap-4">
          <button
            type="button"
            class="faktur-card spt-wizard__card"
            :class="{ 'faktur-card--active': kind === 'normal' }"
            @click="kind = 'normal'"
          >
            <strong>Normal</strong>
            <span>Pelaporan pertama untuk periode ini.</span>
          </button>
          <button
            type="button"
            class="faktur-card spt-wizard__card"
            :class="{ 'faktur-card--active': kind === 'pembetulan' }"
            @click="kind = 'pembetulan'"
          >
            <strong>Pembetulan</strong>
            <span>Hanya untuk SPT yang sudah dilaporkan.</span>
          </button>
        </div>
      </div>

      <div class="spt-wizard__footer">
        <UButton
          label="Kembali"
          color="neutral"
          variant="soft"
          :disabled="step === 0"
          @click="goBack"
        />
        <UButton
          v-if="step < 2"
          label="Lanjut"
          trailing-icon="i-lucide-chevron-right"
          :disabled="!canContinue"
          @click="goNext"
        />
        <UButton v-else label="Buat Konsep SPT" icon="i-lucide-check" :loading="busy" :disabled="!canContinue" @click="submit" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.spt-wizard {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  border: 1px solid oklch(0.9 0.013 255);
  border-radius: 0.55rem;
  background: oklch(0.99 0.004 250);
  padding: 1.75rem;
}

.spt-wizard__body h2 {
  margin-bottom: 1rem;
  font-size: 1.05rem;
  font-weight: 800;
}

.spt-wizard__cards {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
}

.spt-wizard__card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.4rem;
  width: min(23rem, 100%);
  padding: 1.1rem;
  text-align: left;
}

.spt-wizard__card span {
  color: oklch(0.45 0.045 260);
  font-size: 0.85rem;
}

.spt-wizard__footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
  border-top: 1px solid oklch(0.9 0.013 255);
  padding-top: 1.1rem;
}
</style>
