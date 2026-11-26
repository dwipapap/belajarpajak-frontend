<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { AuditLog, AuditLogListResponse, Tenant } from '~/types/api'

definePageMeta({ middleware: 'role', roles: ['admin', 'superadmin'] })

const auth = useAuth()
const { apiFetch } = useApi()

const isSuperadmin = computed(() => auth.user.value?.role === 'superadmin')
const page = ref(1)
const pageSize = ref(25)
const actionFilter = ref<string | undefined>(undefined)
const tenantFilter = ref<number | undefined>(undefined)
const searchQuery = ref('')
const debouncedSearch = ref('')
let searchTimer: ReturnType<typeof setTimeout> | null = null

watch(searchQuery, (val) => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    debouncedSearch.value = val.trim()
    page.value = 1
  }, 300)
})

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer)
})

const ACTION_LABELS: Record<string, string> = {
  'user.create': 'Buat pengguna',
  'user.bulk_create': 'Buat pengguna massal',
  'user.update': 'Ubah pengguna',
  'user.deactivate': 'Nonaktifkan pengguna',
  'user.password_reset': 'Reset kata sandi',
  'class.create': 'Buat kelas',
  'class.update': 'Ubah kelas',
  'class.archive': 'Arsipkan kelas',
  'class.unarchive': 'Buka arsip kelas',
  'enrollment.add': 'Tambah siswa ke kelas',
  'enrollment.bulk_add': 'Tambah siswa massal ke kelas',
  'enrollment.remove': 'Keluarkan siswa dari kelas',
  'pengaturan.modul': 'Ubah modul aktif',
  'pengaturan.paket': 'Ubah paket modul',
  'pengaturan.pembelajaran': 'Ubah aturan pembelajaran',
  'document.create': 'Buat dokumen',
  'document.issue': 'Terbitkan dokumen',
  'document.cancel': 'Batalkan dokumen',
  'document.invalidate': 'Tandai tidak valid',
  'document.credit': 'Kreditkan masukan',
  'document.uncredit': 'Batal kredit masukan',
  'document.review': 'Nilai dokumen',
  'spt.submit': 'Lapor SPT',
  'spt.pembetulan': 'Pembetulan SPT',
  'spt.review': 'Nilai SPT',
  'billing.pay': 'Bayar billing',
  'tenant.create': 'Buat instansi',
  'tenant.activate': 'Aktifkan instansi',
  'tenant.deactivate': 'Nonaktifkan instansi',
  'tenant.delete': 'Hapus instansi'
}

function actionLabel(code: string): string {
  return ACTION_LABELS[code] ?? code
}

const actionOptions = [
  { label: 'Semua Aksi', value: undefined as string | undefined },
  ...Object.entries(ACTION_LABELS).map(([value, label]) => ({
    label: `${label} (${value})`,
    value: value as string | undefined
  }))
]

const { data: tenants } = useAsyncData(
  'audit-tenants',
  async () => (isSuperadmin.value ? await apiFetch<Tenant[]>('/api/v1/tenants') : []),
  { default: () => [] as Tenant[] }
)

const tenantOptions = computed(() => [
  { label: 'Semua Instansi', value: undefined as number | undefined },
  ...tenants.value.map(t => ({ label: t.name, value: t.id as number | undefined }))
])

const { data: logs, status: logsStatus, refresh: refreshLogs } = useAsyncData(
  'audit-logs-list',
  () => {
    const query = new URLSearchParams({
      page: String(page.value),
      size: String(pageSize.value)
    })
    if (actionFilter.value) query.set('action', actionFilter.value)
    if (debouncedSearch.value) query.set('q', debouncedSearch.value)
    if (isSuperadmin.value && tenantFilter.value !== undefined) {
      query.set('tenant_id', String(tenantFilter.value))
    }
    return apiFetch<AuditLogListResponse>(`/api/v1/audit-logs?${query.toString()}`)
  },
  { watch: [page, pageSize, actionFilter, tenantFilter, debouncedSearch] }
)

watch([actionFilter, tenantFilter, pageSize], () => {
  page.value = 1
})

const columns: TableColumn<AuditLog>[] = [
  { accessorKey: 'created_at', header: 'Waktu' },
  { accessorKey: 'actor_email', header: 'Pelaku' },
  { accessorKey: 'actor_role', header: 'Peran' },
  { accessorKey: 'action', header: 'Aksi' },
  { accessorKey: 'summary', header: 'Ringkasan' }
]

function formatTime(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold text-default">Log Audit</h1>
      <div class="flex flex-wrap items-center gap-2">
        <UInput
          v-model="searchQuery"
          icon="i-lucide-search"
          placeholder="Cari pelaku atau ringkasan..."
          class="w-60"
        />
        <USelect v-model="actionFilter" :items="actionOptions" class="w-52" />
        <USelect
          v-if="isSuperadmin"
          v-model="tenantFilter"
          :items="tenantOptions"
          class="w-52"
        />
        <UButton icon="i-lucide-refresh-cw" color="neutral" variant="soft" :loading="logsStatus === 'pending'" @click="() => refreshLogs()" />
      </div>
    </div>

    <UCard>
      <div class="overflow-x-auto">
        <UTable :data="logs?.items ?? []" :columns="columns" :loading="logsStatus === 'pending'">
          <template #created_at-cell="{ row }">{{ formatTime(row.original.created_at) }}</template>
          <template #actor_role-cell="{ row }">
            <UBadge color="neutral" variant="subtle">{{ row.original.actor_role }}</UBadge>
          </template>
          <template #action-cell="{ row }">
            <UBadge color="neutral" variant="subtle" :title="row.original.action">
              {{ actionLabel(row.original.action) }}
            </UBadge>
          </template>
          <template #empty>
            <p class="py-8 text-center text-sm text-muted">Belum ada aktivitas tercatat.</p>
          </template>
        </UTable>
      </div>
      <template #footer>
        <div class="flex items-center justify-between">
          <p class="text-sm text-muted">Total: {{ logs?.total ?? 0 }} catatan</p>
          <div class="flex items-center gap-3">
            <UPagination v-model:page="page" :total="logs?.total ?? 0" :items-per-page="pageSize" />
            <USelect v-model="pageSize" :items="[10, 25, 50, 100]" size="xs" class="w-20" />
          </div>
        </div>
      </template>
    </UCard>
  </div>
</template>
