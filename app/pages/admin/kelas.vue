<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type {
  ClassDetail,
  Role,
  SchoolClass,
  Tenant,
  User,
  UserListResponse
} from '~/types/api'
import { downloadBlob } from '~/utils/tugas'

definePageMeta({ middleware: 'role', roles: ['admin', 'superadmin'] })

const auth = useAuth()
const { apiFetch } = useApi()
const toast = useToast()
const route = useRoute()
const router = useRouter()

const isSuperadmin = computed(() => auth.user.value?.role === 'superadmin')

// ---- Tenant switcher (superadmin) -------------------------------------------
const selectedTenantId = ref<number | undefined>(
  route.query.tenant_id ? Number(route.query.tenant_id) : undefined
)

const { data: tenants } = useAsyncData(
  'admin-kelas-tenants',
  async () => {
    if (!isSuperadmin.value) return [] as Tenant[]
    const list = await apiFetch<Tenant[]>('/api/v1/tenants')
    if (selectedTenantId.value === undefined && list.length > 0) {
      selectedTenantId.value = list[0]!.id
    }
    return list
  },
  { default: () => [] as Tenant[] }
)

const tenantOptions = computed(() =>
  tenants.value.map(t => ({ label: `${t.name} (${t.slug})`, value: t.id }))
)

function tenantQueryString(): string {
  return isSuperadmin.value && selectedTenantId.value !== undefined
    ? `?tenant_id=${selectedTenantId.value}`
    : ''
}

// ---- Daftar kelas -----------------------------------------------------------
const showArchived = ref(false)

const { data: classes, status: classesStatus, refresh: refreshClasses } = useAsyncData(
  'admin-classes',
  async () => {
    if (isSuperadmin.value && selectedTenantId.value === undefined) return [] as SchoolClass[]
    return await apiFetch<SchoolClass[]>(`/api/v1/classes${tenantQueryString()}`)
  },
  { default: () => [] as SchoolClass[], watch: [selectedTenantId] }
)

const visibleClasses = computed(() =>
  showArchived.value ? classes.value : classes.value.filter(c => !c.archived)
)

const totalSiswa = computed(() =>
  classes.value.reduce((sum, c) => sum + (c.student_count ?? 0), 0)
)

const statCards = computed(() => [
  { label: 'Total Kelas', value: classes.value.length, icon: 'i-lucide-book-open' },
  { label: 'Kelas Aktif', value: classes.value.filter(c => !c.archived).length, icon: 'i-lucide-book-open-check' },
  { label: 'Siswa Terdaftar', value: totalSiswa.value, icon: 'i-lucide-graduation-cap' }
])

const columns: TableColumn<SchoolClass>[] = [
  { accessorKey: 'name', header: 'Nama Kelas' },
  { accessorKey: 'academic_year', header: 'Tahun Ajaran' },
  { accessorKey: 'guru', header: 'Wali Kelas' },
  { id: 'students', header: 'Jumlah Siswa' },
  { accessorKey: 'archived', header: 'Status' },
  { id: 'actions' }
]

// ---- Guru & siswa tenant (untuk pilihan wali kelas & bulk enroll) ------------
async function fetchAllUsersByRole(role: Role): Promise<User[]> {
  if (isSuperadmin.value && selectedTenantId.value === undefined) return []
  const all: User[] = []
  let currentPage = 1
  while (true) {
    const query = new URLSearchParams({
      role,
      page: String(currentPage),
      size: '100'
    })
    if (isSuperadmin.value && selectedTenantId.value !== undefined) {
      query.set('tenant_id', String(selectedTenantId.value))
    }
    const res = await apiFetch<UserListResponse>(`/api/v1/users?${query.toString()}`)
    all.push(...res.items)
    if (all.length >= res.total || res.items.length === 0) break
    currentPage += 1
  }
  return all
}

const { data: allGuru, refresh: refreshGuru } = useAsyncData(
  'admin-kelas-guru',
  () => fetchAllUsersByRole('guru'),
  { default: () => [] as User[], watch: [selectedTenantId] }
)

const { data: allSiswa, refresh: refreshSiswa } = useAsyncData(
  'admin-kelas-siswa',
  () => fetchAllUsersByRole('siswa'),
  { default: () => [] as User[], watch: [selectedTenantId] }
)

watch(selectedTenantId, (newId) => {
  if (!isSuperadmin.value) return
  void router.replace({
    query: {
      ...route.query,
      tenant_id: newId !== undefined ? String(newId) : undefined
    }
  })
  detailOpen.value = false
  editOpen.value = false
  createOpen.value = false
})

const guruOptions = computed(() =>
  allGuru.value.map(g => ({ label: g.full_name, value: g.id }))
)

// ---- Shared validation for create / edit class -----------------------------
function validateClassForm(state: { name: string, academic_year: string, guru_id: number | undefined }) {
  const errors: { name: string, message: string }[] = []
  if (!state.name?.trim()) errors.push({ name: 'name', message: 'Nama kelas wajib diisi' })
  if (!state.academic_year?.trim()) {
    errors.push({ name: 'academic_year', message: 'Tahun ajaran wajib diisi' })
  } else if (!/^\d{4}\/\d{4}$/.test(state.academic_year.trim())) {
    errors.push({ name: 'academic_year', message: 'Format tahun ajaran: 2024/2025' })
  }
  if (!state.guru_id) errors.push({ name: 'guru_id', message: 'Pilih wali kelas (guru)' })
  return errors
}

function defaultAcademicYear(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth() + 1
  return m >= 7 ? `${y}/${y + 1}` : `${y - 1}/${y}`
}

// ---- "Buat Kelas" ------------------------------------------------------------
const createOpen = ref(false)
const creating = ref(false)
const createError = ref<string | null>(null)

const newClass = reactive({
  name: '',
  academic_year: '',
  guru_id: undefined as number | undefined
})

function openCreate() {
  createError.value = null
  if (!newClass.academic_year) {
    newClass.academic_year = defaultAcademicYear()
  }
  createOpen.value = true
}

function closeCreate() {
  createOpen.value = false
}

async function onCreateClass() {
  creating.value = true
  createError.value = null
  try {
    await apiFetch<SchoolClass>('/api/v1/classes', {
      method: 'POST',
      body: {
        name: newClass.name.trim(),
        academic_year: newClass.academic_year.trim(),
        guru_id: newClass.guru_id,
        ...(isSuperadmin.value && selectedTenantId.value !== undefined ? { tenant_id: selectedTenantId.value } : {})
      }
    })
    toast.add({
      title: 'Kelas berhasil dibuat',
      description: `${newClass.name.trim()} (${newClass.academic_year.trim()})`,
      color: 'success',
      icon: 'i-lucide-check-circle'
    })
    createOpen.value = false
    Object.assign(newClass, { name: '', academic_year: '', guru_id: undefined })
    await refreshClasses()
  } catch (error) {
    createError.value = apiErrorMessage(error, 'Gagal membuat kelas.')
  } finally {
    creating.value = false
  }
}

// ---- "Edit Kelas" ------------------------------------------------------------
const editOpen = ref(false)
const editing = ref(false)
const editError = ref<string | null>(null)
const editTarget = ref<SchoolClass | null>(null)

const editForm = reactive({
  name: '',
  academic_year: '',
  guru_id: undefined as number | undefined
})

function openEdit(row: SchoolClass) {
  editTarget.value = row
  editForm.name = row.name
  editForm.academic_year = row.academic_year
  editForm.guru_id = row.guru_id
  editError.value = null
  editOpen.value = true
}

function closeEdit() {
  editOpen.value = false
}

async function onUpdateClass() {
  if (!editTarget.value) return
  editing.value = true
  editError.value = null
  try {
    const updated = await apiFetch<SchoolClass>(`/api/v1/classes/${editTarget.value.id}`, {
      method: 'PATCH',
      body: {
        name: editForm.name.trim(),
        academic_year: editForm.academic_year.trim(),
        guru_id: editForm.guru_id
      }
    })
    toast.add({
      title: 'Kelas diperbarui',
      description: `${updated.name} (${updated.academic_year})`,
      color: 'success',
      icon: 'i-lucide-check-circle'
    })
    editOpen.value = false
    await refreshClasses()
  } catch (error) {
    editError.value = apiErrorMessage(error, 'Gagal memperbarui kelas.')
  } finally {
    editing.value = false
  }
}

// ---- Detail + bulk enroll ----------------------------------------------------
const detailOpen = ref(false)
const detailClass = ref<SchoolClass | null>(null)
const { data: classDetail, status: detailStatus, refresh: refreshDetail } = useAsyncData(
  'admin-kelas-detail',
  async () =>
    detailClass.value === null
      ? null
      : await apiFetch<ClassDetail>(`/api/v1/classes/${detailClass.value.id}`)
)

const enrollSearch = ref('')
const selectedSiswaIds = ref<number[]>([])
const enrollBusy = ref(false)
const unenrollBusyId = ref<number | null>(null)
const archiveBusy = ref(false)

function openDetail(row: SchoolClass) {
  detailClass.value = row
  enrollSearch.value = ''
  selectedSiswaIds.value = []
  detailOpen.value = true
  void Promise.all([refreshDetail(), refreshSiswa()])
}

function closeDetail() {
  detailOpen.value = false
}

function archiveFromDetail() {
  if (detailClass.value) void onToggleArchive(detailClass.value)
}

function enrolledIds(detail: ClassDetail | null): Set<number> {
  return new Set((detail?.students ?? []).map(s => s.id))
}

const unenrolledCandidates = computed(() => {
  const taken = enrolledIds(classDetail.value ?? null)
  return allSiswa.value.filter(s => !taken.has(s.id))
})

const filteredCandidates = computed(() => {
  const q = enrollSearch.value.trim().toLowerCase()
  if (!q) return unenrolledCandidates.value
  return unenrolledCandidates.value.filter(s =>
    s.full_name.toLowerCase().includes(q)
    || (s.username ?? '').toLowerCase().includes(q)
    || s.email.toLowerCase().includes(q)
  )
})

function toggleSiswaSelection(id: number, checked: boolean) {
  if (checked) {
    if (!selectedSiswaIds.value.includes(id)) {
      selectedSiswaIds.value = [...selectedSiswaIds.value, id]
    }
  } else {
    selectedSiswaIds.value = selectedSiswaIds.value.filter(x => x !== id)
  }
}

function selectAllWithoutClass() {
  const ids = filteredCandidates.value
    .filter(s => (s.class_names ?? []).length === 0)
    .map(s => s.id)
  selectedSiswaIds.value = Array.from(new Set([...selectedSiswaIds.value, ...ids]))
}

function selectAllVisible() {
  const ids = filteredCandidates.value.map(s => s.id)
  selectedSiswaIds.value = Array.from(new Set([...selectedSiswaIds.value, ...ids]))
}

function clearSelection() {
  selectedSiswaIds.value = []
}

async function onBulkEnroll() {
  if (!detailClass.value || !selectedSiswaIds.value.length) return
  enrollBusy.value = true
  try {
    const ids = [...selectedSiswaIds.value]
    for (let i = 0; i < ids.length; i += 200) {
      await apiFetch<ClassDetail>(`/api/v1/classes/${detailClass.value.id}/enrollments/bulk`, {
        method: 'POST',
        body: { siswa_ids: ids.slice(i, i + 200) }
      })
    }
    toast.add({
      title: `${ids.length} siswa ditambahkan ke kelas`,
      color: 'success',
      icon: 'i-lucide-user-plus'
    })
    selectedSiswaIds.value = []
    await Promise.all([refreshDetail(), refreshClasses(), refreshSiswa()])
  } catch (error) {
    toast.add({ title: 'Gagal menambahkan siswa', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    enrollBusy.value = false
  }
}

async function onUnenroll(siswa: User) {
  if (!detailClass.value) return
  unenrollBusyId.value = siswa.id
  try {
    await apiFetch<ClassDetail>(`/api/v1/classes/${detailClass.value.id}/enrollments/${siswa.id}`, {
      method: 'DELETE'
    })
    toast.add({
      title: 'Siswa dikeluarkan dari kelas',
      description: siswa.full_name,
      color: 'success',
      icon: 'i-lucide-user-minus'
    })
    await Promise.all([refreshDetail(), refreshClasses(), refreshSiswa()])
  } catch (error) {
    toast.add({ title: 'Gagal mengeluarkan siswa', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    unenrollBusyId.value = null
  }
}

async function onToggleArchive(row: SchoolClass) {
  archiveBusy.value = true
  try {
    await apiFetch<SchoolClass>(`/api/v1/classes/${row.id}/archive`, {
      method: 'PATCH',
      body: { archived: !row.archived }
    })
    toast.add({
      title: row.archived ? 'Arsip kelas dibuka' : 'Kelas diarsipkan',
      description: row.name,
      color: 'success',
      icon: 'i-lucide-archive'
    })
    if (detailClass.value?.id === row.id) await refreshDetail()
    await refreshClasses()
  } catch (error) {
    toast.add({ title: 'Gagal mengubah arsip kelas', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    archiveBusy.value = false
  }
}

const exportBusyKey = ref<string | null>(null)

async function exportClassRekap(row: SchoolClass, format: 'xlsx' | 'csv') {
  const key = `${row.id}-${format}`
  exportBusyKey.value = key
  try {
    const blob = await apiFetch<Blob>(
      `/api/v1/tugas/rekap-kelas/${row.id}/export?format=${format}`,
      { responseType: 'blob' }
    )
    const safeName = row.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    downloadBlob(blob, `rekap-nilai-${safeName}.${format}`)
    toast.add({
      title: `Rekap nilai ${row.name} (${format.toUpperCase()}) diunduh`,
      color: 'success',
      icon: 'i-lucide-download'
    })
  } catch (error) {
    toast.add({
      title: 'Gagal mengunduh rekap nilai kelas',
      description: apiErrorMessage(error),
      color: 'error',
      icon: 'i-lucide-circle-alert'
    })
  } finally {
    exportBusyKey.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold text-default">Kelola Kelas</h1>
        <p class="mt-1 text-sm text-muted">
          Buat kelas, daftarkan siswa ke kelas, dan arsipkan kelas yang sudah tidak aktif.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <USelect
          v-if="isSuperadmin"
          v-model="selectedTenantId"
          :items="tenantOptions"
          placeholder="Pilih Instansi"
          class="w-60"
        />
        <UButton
          to="/admin"
          icon="i-lucide-arrow-left"
          label="Dasbor Admin"
          color="neutral"
          variant="soft"
        />
        <UButton
          icon="i-lucide-plus"
          label="Buat Kelas"
          :disabled="isSuperadmin && selectedTenantId === undefined"
          @click="openCreate"
        />
      </div>
    </div>

    <!-- Stat cards -->
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <UCard v-for="card in statCards" :key="card.label">
        <div class="flex items-center gap-4">
          <div class="rounded-lg bg-primary/10 p-3">
            <UIcon :name="card.icon" class="size-6 text-primary" />
          </div>
          <div>
            <p class="text-sm text-muted">{{ card.label }}</p>
            <p class="text-2xl font-semibold text-default">{{ card.value }}</p>
          </div>
        </div>
      </UCard>
    </div>

    <!-- Tabel kelas -->
    <UCard>
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="font-semibold text-default">Daftar Kelas</h2>
          <div class="flex items-center gap-3">
            <UCheckbox v-model="showArchived" label="Tampilkan arsip" />
            <UButton icon="i-lucide-refresh-cw" color="neutral" variant="soft" label="Muat Ulang" @click="() => { refreshClasses(); refreshGuru(); refreshSiswa() }" />
          </div>
        </div>
      </template>

      <div class="overflow-x-auto">
        <UTable
          :data="visibleClasses"
          :columns="columns"
          :loading="classesStatus === 'pending'"
        >
          <template #guru-cell="{ row }">
            <span class="text-sm text-default">{{ row.original.guru?.full_name ?? '—' }}</span>
          </template>
          <template #students-cell="{ row }">
            <UBadge color="neutral" variant="subtle">
              {{ row.original.student_count ?? 0 }} siswa
            </UBadge>
          </template>
          <template #archived-cell="{ row }">
            <UBadge :color="row.original.archived ? 'neutral' : 'success'" variant="subtle">
              {{ row.original.archived ? 'Diarsipkan' : 'Aktif' }}
            </UBadge>
          </template>
          <template #actions-cell="{ row }">
            <div class="flex flex-wrap justify-end gap-1">
              <UButton
                icon="i-lucide-file-spreadsheet"
                size="xs"
                color="neutral"
                variant="soft"
                label="Rekap (.xlsx)"
                :loading="exportBusyKey === `${row.original.id}-xlsx`"
                @click="exportClassRekap(row.original, 'xlsx')"
              />
              <UButton
                icon="i-lucide-file-down"
                size="xs"
                color="neutral"
                variant="ghost"
                label="CSV"
                :loading="exportBusyKey === `${row.original.id}-csv`"
                @click="exportClassRekap(row.original, 'csv')"
              />
              <UButton
                icon="i-lucide-pencil"
                size="xs"
                color="neutral"
                variant="soft"
                label="Edit"
                @click="openEdit(row.original)"
              />
              <UButton
                icon="i-lucide-users"
                size="xs"
                color="neutral"
                variant="soft"
                label="Kelola Siswa"
                @click="openDetail(row.original)"
              />
              <UButton
                :icon="row.original.archived ? 'i-lucide-archive-restore' : 'i-lucide-archive'"
                size="xs"
                :color="row.original.archived ? 'success' : 'warning'"
                variant="soft"
                :label="row.original.archived ? 'Buka Arsip' : 'Arsipkan'"
                :loading="archiveBusy"
                @click="onToggleArchive(row.original)"
              />
            </div>
          </template>
          <template #empty>
            <p class="py-6 text-center text-sm text-muted">Belum ada kelas. Klik “Buat Kelas” untuk menambah kelas baru.</p>
          </template>
        </UTable>
      </div>

      <template #footer>
        <p class="text-sm text-muted">Total: {{ visibleClasses.length }} dari {{ classes.length }} kelas</p>
      </template>
    </UCard>

    <!-- Modal buat kelas -->
    <UModal v-model:open="createOpen" title="Buat Kelas" description="Buat kelas baru untuk institusi Anda, lalu daftarkan siswanya.">
      <template #body>
        <UForm :state="newClass" :validate="validateClassForm" class="space-y-4" @submit="onCreateClass">
          <UAlert
            v-if="createError"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="createError"
          />

          <UFormField name="name" label="Nama Kelas" required help="Contoh: XII AKL 1.">
            <UInput v-model="newClass.name" class="w-full" placeholder="XII AKL 1" />
          </UFormField>

          <UFormField name="academic_year" label="Tahun Ajaran" required help="Format: 2024/2025.">
            <UInput v-model="newClass.academic_year" class="w-full" placeholder="2024/2025" />
          </UFormField>

          <UFormField name="guru_id" label="Wali Kelas" required help="Hanya guru dari institusi terpilih yang bisa dipilih.">
            <USelect
              v-model="newClass.guru_id"
              :items="guruOptions"
              placeholder="Pilih guru"
              class="w-full"
            />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton label="Batal" color="neutral" variant="ghost" @click="closeCreate" />
            <UButton type="submit" label="Simpan" :loading="creating" />
          </div>
        </UForm>
      </template>
    </UModal>

    <!-- Modal edit kelas -->
    <UModal v-model:open="editOpen" title="Edit Kelas" :description="editTarget ? `Ubah nama, tahun ajaran, atau wali kelas ${editTarget.name}.` : undefined">
      <template #body>
        <UForm :state="editForm" :validate="validateClassForm" class="space-y-4" @submit="onUpdateClass">
          <UAlert
            v-if="editError"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="editError"
          />

          <UFormField name="name" label="Nama Kelas" required>
            <UInput v-model="editForm.name" class="w-full" />
          </UFormField>

          <UFormField name="academic_year" label="Tahun Ajaran" required help="Format: 2024/2025.">
            <UInput v-model="editForm.academic_year" class="w-full" />
          </UFormField>

          <UFormField name="guru_id" label="Wali Kelas" required>
            <USelect
              v-model="editForm.guru_id"
              :items="guruOptions"
              placeholder="Pilih guru"
              class="w-full"
            />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton label="Batal" color="neutral" variant="ghost" @click="closeEdit" />
            <UButton type="submit" label="Simpan Perubahan" :loading="editing" />
          </div>
        </UForm>
      </template>
    </UModal>

    <!-- Modal kelola siswa (bulk enroll) -->
    <UModal
      v-model:open="detailOpen"
      :title="detailClass ? `Kelas ${detailClass.name}` : 'Kelas'"
      :description="detailClass ? `Tahun ajaran ${detailClass.academic_year} — Wali: ${detailClass.guru?.full_name ?? '—'}` : undefined"
      :ui="{ content: 'sm:max-w-2xl' }"
    >
      <template #body>
        <div v-if="detailStatus === 'pending'" class="py-6 text-center text-sm text-muted">
          Memuat…
        </div>
        <template v-else-if="classDetail">
          <!-- Tambah siswa massal -->
          <div class="space-y-3 rounded-md border border-default p-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-sm font-semibold text-default">Tambah Siswa ke Kelas</p>
              <span class="text-xs text-muted">{{ selectedSiswaIds.length }} dipilih</span>
            </div>

            <UInput
              v-model="enrollSearch"
              icon="i-lucide-search"
              placeholder="Cari nama, NISN, atau email siswa..."
              size="sm"
              class="w-full"
            />

            <div class="flex flex-wrap gap-1.5">
              <UButton
                size="xs"
                color="neutral"
                variant="soft"
                label="Pilih semua belum punya kelas"
                :disabled="!filteredCandidates.some(s => (s.class_names ?? []).length === 0)"
                @click="selectAllWithoutClass"
              />
              <UButton
                size="xs"
                color="neutral"
                variant="soft"
                label="Pilih semua tampil"
                :disabled="!filteredCandidates.length"
                @click="selectAllVisible"
              />
              <UButton
                size="xs"
                color="neutral"
                variant="ghost"
                label="Bersihkan pilihan"
                :disabled="!selectedSiswaIds.length"
                @click="clearSelection"
              />
            </div>

            <div v-if="filteredCandidates.length" class="max-h-52 divide-y divide-default overflow-y-auto rounded-md border border-default">
              <label
                v-for="s in filteredCandidates"
                :key="s.id"
                class="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 hover:bg-elevated/50"
              >
                <div class="flex min-w-0 items-center gap-2.5">
                  <UCheckbox
                    :model-value="selectedSiswaIds.includes(s.id)"
                    @update:model-value="toggleSiswaSelection(s.id, Boolean($event))"
                  />
                  <div class="min-w-0">
                    <p class="truncate text-sm font-medium text-default">{{ s.full_name }}</p>
                    <p class="truncate font-mono text-xs text-muted">{{ s.username ?? s.email }}</p>
                  </div>
                </div>
                <UBadge
                  v-if="(s.class_names ?? []).length === 0"
                  color="warning"
                  variant="subtle"
                  size="xs"
                >
                  Belum punya kelas
                </UBadge>
                <span v-else class="truncate text-xs text-muted">
                  {{ (s.class_names ?? []).join(', ') }}
                </span>
              </label>
            </div>
            <p v-else class="py-3 text-center text-xs text-muted">
              {{ unenrolledCandidates.length === 0 ? 'Semua siswa institusi sudah terdaftar di kelas ini.' : 'Tidak ada siswa yang cocok dengan pencarian.' }}
            </p>

            <div class="flex justify-end">
              <UButton
                icon="i-lucide-user-plus"
                :label="`Tambahkan (${selectedSiswaIds.length} siswa)`"
                :disabled="!selectedSiswaIds.length"
                :loading="enrollBusy"
                @click="onBulkEnroll"
              />
            </div>
          </div>

          <p class="mt-5 mb-2 text-sm font-medium text-muted">
            Siswa terdaftar ({{ classDetail.students.length }})
          </p>
          <ul v-if="classDetail.students.length > 0" class="max-h-56 space-y-1 overflow-y-auto">
            <li
              v-for="s in classDetail.students"
              :key="s.id"
              class="flex items-center justify-between gap-2 rounded-md bg-elevated/50 px-3 py-2"
            >
              <div class="flex min-w-0 items-center gap-2">
                <UIcon name="i-lucide-user" class="size-4 shrink-0 text-muted" />
                <span class="truncate text-sm text-default">{{ s.full_name }}</span>
                <span class="truncate font-mono text-xs text-muted">{{ s.username ?? s.email }}</span>
              </div>
              <UButton
                icon="i-lucide-user-minus"
                size="xs"
                color="error"
                variant="soft"
                label="Keluarkan"
                :loading="unenrollBusyId === s.id"
                @click="onUnenroll(s)"
              />
            </li>
          </ul>
          <p v-else class="text-sm text-muted">Belum ada siswa terdaftar di kelas ini.</p>
        </template>
      </template>
      <template #footer>
        <div class="flex items-center justify-between gap-2">
          <UButton
            v-if="detailClass"
            :icon="detailClass.archived ? 'i-lucide-archive-restore' : 'i-lucide-archive'"
            :label="detailClass.archived ? 'Buka Arsip Kelas Ini' : 'Arsipkan Kelas Ini'"
            :color="detailClass.archived ? 'success' : 'warning'"
            variant="soft"
            :loading="archiveBusy"
            @click="archiveFromDetail"
          />
          <UButton label="Tutup" color="neutral" variant="ghost" @click="closeDetail" />
        </div>
      </template>
    </UModal>
  </div>
</template>
