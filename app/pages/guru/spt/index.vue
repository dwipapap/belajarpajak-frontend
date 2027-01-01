<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type {
  SchoolClass,
  TaxReturnType,
  TaxReturnListResponse,
  TaxReturnRead,
  TaxReturnStatus,
  TaxReturnSummary
} from '~/types/api'
import { sptKindLabel, sptStatusLabel, sptTypeLabel } from '~/utils/spt'
import { BADAN_SEKTOR_OPTIONS, formatSptPeriod, isSptTahunan } from '~/utils/sptTahunan'

definePageMeta({ middleware: 'role', roles: ['guru'] })

const auth = useAuth()
const route = useRoute()
const router = useRouter()
const { apiFetch } = useApi()
const toast = useToast()

const activeSection = ref<'monitoring' | 'practice'>('monitoring')

function setSection(val: 'monitoring' | 'practice') {
  activeSection.value = val
}

function setCreatePracticeOpen(val: boolean) {
  createPracticeOpen.value = val
}
const page = ref(1)
const pageSize = ref(25)
const filterStatus = ref<TaxReturnStatus | undefined>(undefined)
const filterClassId = ref<number | undefined>(undefined)
const filterType = ref<TaxReturnType | undefined>(
  typeof route.query.type === 'string' ? (route.query.type as TaxReturnType) : undefined
)

watch(
  () => route.query.type,
  (val) => {
    filterType.value = typeof val === 'string' ? (val as TaxReturnType) : undefined
  }
)

const statusOptions = [
  { label: 'Semua Status', value: undefined as TaxReturnStatus | undefined },
  ...Object.entries(sptStatusLabel).map(([value, label]) => ({
    label,
    value: value as TaxReturnStatus | undefined
  }))
]

const typeOptions = [
  { label: 'Semua Jenis SPT', value: undefined as TaxReturnType | undefined },
  { label: 'SPT Tahunan PPh Orang Pribadi', value: 'pph_op_tahunan' as TaxReturnType | undefined },
  { label: 'SPT Tahunan PPh Badan', value: 'pph_badan_tahunan' as TaxReturnType | undefined },
  { label: 'SPT Masa PPN', value: 'ppn' as TaxReturnType | undefined },
  { label: 'SPT Masa PPh Unifikasi', value: 'pph_unifikasi' as TaxReturnType | undefined },
  { label: 'SPT Masa PPh 21/26', value: 'pph_21_26' as TaxReturnType | undefined }
]

const { data: classes } = useAsyncData(
  'guru-spt-classes',
  () => apiFetch<SchoolClass[]>('/api/v1/classes'),
  { default: () => [] as SchoolClass[] }
)

const classOptions = computed(() => [
  { label: 'Semua Kelas', value: undefined as number | undefined },
  ...classes.value.map(item => ({
    label: `${item.name} (${item.academic_year})`,
    value: item.id as number | undefined
  }))
])

const shareClassOptions = computed(() => [
  { label: 'Simulasi Pribadi Guru (Hanya Saya)', value: undefined as number | undefined },
  ...classes.value.map(item => ({
    label: `Bagikan ke Kelas: ${item.name} (${item.academic_year})`,
    value: item.id as number | undefined
  }))
])

const classNameById = computed(() =>
  Object.fromEntries(classes.value.map(c => [c.id, c.name]))
)

const { data: summary, refresh: refreshSummary } = useAsyncData(
  'guru-spt-summary',
  () => apiFetch<TaxReturnSummary>('/api/v1/spt/summary?exclude_guru=true'),
  { default: () => ({ draft: 0, awaiting_payment: 0, reported: 0, total: 0 }) }
)

const { data: sptList, status: listStatus, refresh: refreshList } = useAsyncData(
  'guru-spt-list',
  () => {
    const query = new URLSearchParams({
      page: String(page.value),
      size: String(pageSize.value),
      exclude_guru: 'true'
    })
    if (filterStatus.value) query.set('status', filterStatus.value)
    if (filterClassId.value) query.set('class_id', String(filterClassId.value))
    if (filterType.value) query.set('return_type', filterType.value)
    return apiFetch<TaxReturnListResponse>(`/api/v1/spt?${query.toString()}`)
  },
  { watch: [page, pageSize, filterStatus, filterClassId, filterType] }
)

const { data: practiceList, status: practiceStatus, refresh: refreshPractice } = useAsyncData(
  'guru-spt-practice-list',
  () => apiFetch<TaxReturnListResponse>('/api/v1/spt?mine_only=true&page=1&size=50'),
  { default: () => ({ items: [], total: 0 }) }
)

watch([filterStatus, filterClassId, filterType, pageSize], () => {
  page.value = 1
})

async function refreshAll() {
  await Promise.all([refreshList(), refreshSummary(), refreshPractice()])
}

// Create Guru Practice SPT modal
const createPracticeOpen = ref(false)
const practiceType = ref<TaxReturnType>('pph_op_tahunan')
const practiceYear = ref<number>(new Date().getFullYear())
const practiceClassId = ref<number | undefined>(undefined)
const practiceSektor = ref<string>('L-1C')
const practiceBusy = ref(false)

async function createPracticeSpt() {
  practiceBusy.value = true
  try {
    const created = await apiFetch<TaxReturnRead>('/api/v1/spt', {
      method: 'POST',
      body: {
        return_type: practiceType.value,
        tax_month: 12,
        tax_year: practiceYear.value,
        period_type: isSptTahunan(practiceType.value) ? 'tahunan' : 'masa',
        class_id: practiceClassId.value ?? null,
        ...(practiceType.value === 'pph_badan_tahunan' ? { sektor_usaha: practiceSektor.value } : {})
      }
    })
    createPracticeOpen.value = false
    toast.add({ title: 'Konsep simulasi Guru dibuat', color: 'success', icon: 'i-lucide-check-circle' })
    await router.push(`/guru/spt/${created.id}`)
  } catch (error) {
    toast.add({ title: 'Gagal membuat simulasi', description: apiErrorMessage(error), color: 'error' })
  } finally {
    practiceBusy.value = false
  }
}

async function deletePracticeDraft(row: TaxReturnRead) {
  if (!window.confirm('Hapus konsep simulasi SPT ini?')) return
  try {
    await apiFetch(`/api/v1/spt/${row.id}`, { method: 'DELETE' })
    toast.add({ title: 'Konsep dihapus', color: 'success' })
    await refreshPractice()
  } catch (error) {
    toast.add({ title: 'Gagal menghapus', description: apiErrorMessage(error), color: 'error' })
  }
}

async function openPdf(row: TaxReturnRead) {
  try {
    const blob = await apiFetch<Blob>(`/api/v1/spt/${row.id}/pdf`, { responseType: 'blob' })
    window.open(URL.createObjectURL(blob), '_blank')
  } catch (error) {
    toast.add({ title: 'Gagal membuka PDF', description: apiErrorMessage(error), color: 'error' })
  }
}

const reviewTarget = ref<TaxReturnRead | null>(null)
const reviewOpen = ref(false)
const reviewScore = ref<number | undefined>(undefined)
const reviewFeedback = ref('')
const busy = ref(false)

function openReview(row: TaxReturnRead) {
  reviewTarget.value = row
  reviewScore.value = row.score ?? undefined
  reviewFeedback.value = row.teacher_feedback ?? ''
  reviewOpen.value = true
}

function closeReview() {
  reviewTarget.value = null
  reviewOpen.value = false
}

async function saveReview() {
  const target = reviewTarget.value
  if (!target || reviewScore.value === undefined) {
    toast.add({ title: 'Isi skor terlebih dahulu', color: 'error', icon: 'i-lucide-circle-alert' })
    return
  }
  busy.value = true
  try {
    await apiFetch(`/api/v1/spt/${target.id}/review`, {
      method: 'PATCH',
      body: { score: reviewScore.value, teacher_feedback: reviewFeedback.value || null }
    })
    toast.add({ title: 'Penilaian tersimpan', color: 'success', icon: 'i-lucide-check-circle' })
    closeReview()
    await refreshAll()
  } catch (error) {
    toast.add({ title: 'Gagal menyimpan penilaian', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    busy.value = false
  }
}

const columns: TableColumn<TaxReturnRead>[] = [
  { accessorKey: 'return_type', header: 'Jenis Pajak' },
  { id: 'siswa', header: 'Siswa' },
  { id: 'periode', header: 'Periode' },
  { accessorKey: 'kind', header: 'Model' },
  { accessorKey: 'status', header: 'Status' },
  { id: 'amount', header: 'Jumlah (Rp)' },
  { accessorKey: 'bpe_number', header: 'Nomor BPE' },
  { accessorKey: 'score', header: 'Nilai' },
  { id: 'actions' }
]

const practiceColumns: TableColumn<TaxReturnRead>[] = [
  { accessorKey: 'return_type', header: 'Jenis Pajak' },
  { id: 'periode', header: 'Periode' },
  { id: 'visibilitas', header: 'Visibilitas' },
  { accessorKey: 'status', header: 'Status' },
  { id: 'amount', header: 'PPh 29 / Tagihan' },
  { accessorKey: 'bpe_number', header: 'Nomor BPE' },
  { id: 'actions' }
]

const yearOptions = Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - i)
</script>

<template>
  <div class="bupot-page">
    <div class="bupot-breadcrumb">
      <NuxtLink to="/guru">Beranda</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <strong>Surat Pemberitahuan (SPT)</strong>
    </div>

    <div class="bupot-shell">
      <aside class="bupot-side">
        <div class="bupot-side__identity">
          <strong>{{ auth.user.value?.username || auth.user.value?.tenant_name || 'Guru' }}</strong>
          <span>{{ auth.user.value?.full_name }}</span>
        </div>
        <div class="bupot-side__title">Monitor SPT Siswa</div>
        <div class="bupot-side__stats flex flex-col gap-1.5 px-3 py-2 text-xs">
          <div class="flex items-center justify-between"><span>Konsep</span><UBadge color="warning" variant="subtle">{{ summary.draft }}</UBadge></div>
          <div class="flex items-center justify-between"><span>Menunggu Pembayaran</span><UBadge color="info" variant="subtle">{{ summary.awaiting_payment }}</UBadge></div>
          <div class="flex items-center justify-between"><span>Dilaporkan</span><UBadge color="success" variant="subtle">{{ summary.reported }}</UBadge></div>
        </div>
      </aside>

      <section class="bupot-main">
        <div class="bupot-main__header flex flex-wrap items-center justify-between gap-2">
          <h1>Surat Pemberitahuan (SPT) — Masa &amp; Tahunan</h1>
          <div class="flex gap-2">
            <UButton
              :variant="activeSection === 'monitoring' ? 'solid' : 'soft'"
              :color="activeSection === 'monitoring' ? 'primary' : 'neutral'"
              size="sm"
              icon="i-lucide-users"
              label="Monitoring Siswa"
              @click="setSection('monitoring')"
            />
            <UButton
              :variant="activeSection === 'practice' ? 'solid' : 'soft'"
              :color="activeSection === 'practice' ? 'primary' : 'neutral'"
              size="sm"
              icon="i-lucide-presentation"
              label="Simulasi / Contoh Guru"
              @click="setSection('practice')"
            />
          </div>
        </div>

        <template v-if="activeSection === 'monitoring'">
          <p class="mb-2 text-xs text-muted">Klik <strong>Lihat</strong> untuk memeriksa seluruh Induk &amp; Lampiran SPT siswa secara lengkap, atau <strong>Nilai</strong> untuk memberi skor langsung.</p>

          <div class="bupot-toolbar">
            <UButton icon="i-lucide-refresh-cw" color="info" variant="soft" :loading="listStatus === 'pending'" @click="refreshAll" />
            <UButton icon="i-lucide-filter-x" color="neutral" variant="soft" @click="filterStatus = undefined; filterClassId = undefined; filterType = undefined" />
          </div>

          <div class="faktur-table__filters">
            <USelect v-model="filterType" :items="typeOptions" placeholder="Semua Jenis SPT" size="xs" class="min-w-60" />
            <USelect v-model="filterStatus" :items="statusOptions" placeholder="Semua Status" size="xs" class="min-w-48" />
            <USelect v-model="filterClassId" :items="classOptions" placeholder="Semua Kelas" size="xs" class="min-w-52" />
          </div>

          <div class="faktur-table table-sticky-actions">
            <UTable :data="sptList?.items ?? []" :columns="columns" :loading="listStatus === 'pending'">
              <template #return_type-cell="{ row }">
                <div class="flex items-center gap-1.5">
                  <UBadge :color="isSptTahunan(row.original.return_type) ? 'primary' : 'neutral'" variant="subtle" size="xs">
                    {{ isSptTahunan(row.original.return_type) ? 'Tahunan' : 'Masa' }}
                  </UBadge>
                  <span>{{ sptTypeLabel[row.original.return_type] }}</span>
                </div>
              </template>
              <template #siswa-cell="{ row }">{{ row.original.siswa_name || `Siswa #${row.original.siswa_id}` }}</template>
              <template #periode-cell="{ row }">{{ formatSptPeriod(row.original) }}</template>
              <template #kind-cell="{ row }">
                <UBadge color="neutral" variant="subtle">{{ sptKindLabel[row.original.kind] }}{{ row.original.correction_no > 0 ? ` ${row.original.correction_no}` : '' }}</UBadge>
              </template>
              <template #status-cell="{ row }">
                <UBadge variant="subtle" :color="row.original.status === 'reported' ? 'success' : row.original.status === 'awaiting_payment' ? 'info' : 'warning'">
                  {{ sptStatusLabel[row.original.status] }}
                </UBadge>
              </template>
              <template #amount-cell="{ row }">Rp {{ formatCurrency(row.original.amount_due) }}</template>
              <template #bpe_number-cell="{ row }">
                <span v-if="row.original.bpe_number" class="font-mono text-xs">{{ row.original.bpe_number }}</span>
                <span v-else>—</span>
              </template>
              <template #score-cell="{ row }">{{ row.original.score ?? '—' }}</template>
              <template #actions-cell="{ row }">
                <div class="flex justify-end gap-1">
                  <UButton :to="`/guru/spt/${row.original.id}`" icon="i-lucide-eye" size="xs" variant="soft" label="Lihat" />
                  <UButton
                    v-if="row.original.status !== 'draft' || isSptTahunan(row.original.return_type)"
                    icon="i-lucide-file-text"
                    size="xs"
                    color="neutral"
                    variant="soft"
                    label="PDF"
                    @click="openPdf(row.original)"
                  />
                  <UButton icon="i-lucide-clipboard-check" size="xs" label="Nilai" @click="openReview(row.original)" />
                </div>
              </template>
              <template #empty><p class="py-8 text-center text-sm text-muted">Tidak ada data SPT siswa yang ditemukan.</p></template>
            </UTable>
          </div>

          <div class="bupot-footer">
            <p>Total: {{ sptList?.total ?? 0 }} data</p>
            <div class="flex items-center gap-3">
              <UPagination v-model:page="page" :total="sptList?.total ?? 0" :items-per-page="pageSize" />
              <USelect v-model="pageSize" :items="pageSizeOptions" size="xs" class="w-20" />
            </div>
          </div>
        </template>

        <template v-else>
          <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p class="text-xs text-muted">Buat simulasi SPT Tahunan OP atau Badan untuk demo mengajar di kelas. Jika ditautkan ke kelas &amp; dilaporkan, siswa dapat melihatnya sebagai contoh referensi.</p>
            <UButton icon="i-lucide-plus" label="Buat Simulasi SPT" class="bupot-primary-button" @click="setCreatePracticeOpen(true)" />
          </div>

          <div class="faktur-table">
            <UTable :data="practiceList?.items ?? []" :columns="practiceColumns" :loading="practiceStatus === 'pending'">
              <template #return_type-cell="{ row }">{{ sptTypeLabel[row.original.return_type] }}</template>
              <template #periode-cell="{ row }">{{ formatSptPeriod(row.original) }}</template>
              <template #visibilitas-cell="{ row }">
                <UBadge :color="row.original.class_id ? 'primary' : 'neutral'" variant="subtle">
                  {{ row.original.class_id ? `Kelas: ${classNameById[row.original.class_id] ?? row.original.class_id}` : 'Pribadi Guru' }}
                </UBadge>
              </template>
              <template #status-cell="{ row }">
                <UBadge variant="subtle" :color="row.original.status === 'reported' ? 'success' : row.original.status === 'awaiting_payment' ? 'info' : 'warning'">
                  {{ sptStatusLabel[row.original.status] }}
                </UBadge>
              </template>
              <template #amount-cell="{ row }">Rp {{ formatCurrency(row.original.amount_due) }}</template>
              <template #bpe_number-cell="{ row }">
                <span v-if="row.original.bpe_number" class="font-mono text-xs">{{ row.original.bpe_number }}</span>
                <span v-else>—</span>
              </template>
              <template #actions-cell="{ row }">
                <div class="flex justify-end gap-1">
                  <UButton :to="`/guru/spt/${row.original.id}`" icon="i-lucide-pencil" size="xs" :label="row.original.status === 'draft' ? 'Buka' : 'Lihat'" />
                  <UButton icon="i-lucide-file-text" size="xs" color="neutral" variant="soft" label="PDF" @click="openPdf(row.original)" />
                  <UButton v-if="row.original.status === 'draft'" icon="i-lucide-trash-2" size="xs" color="error" variant="soft" @click="deletePracticeDraft(row.original)" />
                </div>
              </template>
              <template #empty><p class="py-8 text-center text-sm text-muted">Belum ada simulasi SPT milik Guru. Klik "Buat Simulasi SPT" untuk memulai.</p></template>
            </UTable>
          </div>
        </template>
      </section>
    </div>

    <!-- Modal Penilaian -->
    <UModal v-model:open="reviewOpen" title="Nilai SPT Siswa">
      <template #body>
        <div class="flex flex-col gap-3">
          <p v-if="reviewTarget" class="text-sm">
            <strong>{{ reviewTarget.siswa_name || `Siswa #${reviewTarget.siswa_id}` }}</strong> —
            {{ sptTypeLabel[reviewTarget.return_type] }} ({{ formatSptPeriod(reviewTarget) }})
          </p>
          <UFormField label="Skor (0-100)" required>
            <UInputNumber v-model="reviewScore" :min="0" :max="100" class="w-full" />
          </UFormField>
          <UFormField label="Umpan Balik">
            <UTextarea v-model="reviewFeedback" :rows="3" class="w-full" placeholder="Catatan untuk siswa" />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton label="Batal" color="neutral" variant="ghost" @click="closeReview" />
          <UButton label="Simpan" :loading="busy" @click="saveReview" />
        </div>
      </template>
    </UModal>

    <!-- Modal Buat Simulasi Guru -->
    <UModal v-model:open="createPracticeOpen" title="Buat Simulasi / Contoh SPT Guru">
      <template #body>
        <div class="flex flex-col gap-3">
          <UFormField label="Jenis SPT" required>
            <USelect
              v-model="practiceType"
              :items="[
                { label: 'SPT Tahunan PPh Orang Pribadi (PER-11/PJ/2025)', value: 'pph_op_tahunan' },
                { label: 'SPT Tahunan PPh Badan (PER-11/PJ/2025)', value: 'pph_badan_tahunan' }
              ]"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Tahun Pajak" required>
            <USelect v-model="practiceYear" :items="yearOptions" class="w-full" />
          </UFormField>
          <UFormField v-if="practiceType === 'pph_badan_tahunan'" label="Sektor Usaha (L-1)">
            <USelect v-model="practiceSektor" :items="BADAN_SEKTOR_OPTIONS" class="w-full" />
          </UFormField>
          <UFormField label="Visibilitas">
            <USelect v-model="practiceClassId" :items="shareClassOptions" class="w-full" />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton label="Batal" color="neutral" variant="ghost" @click="setCreatePracticeOpen(false)" />
          <UButton label="Buat & Buka Form" icon="i-lucide-arrow-right" :loading="practiceBusy" @click="createPracticeSpt" />
        </div>
      </template>
    </UModal>
  </div>
</template>
