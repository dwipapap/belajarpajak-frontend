<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type {
  PlatformDashboard,
  Role,
  Tenant,
  User,
  UserListResponse
} from '~/types/api'

definePageMeta({ middleware: 'role', roles: ['admin', 'superadmin'] })

const auth = useAuth()
const { apiFetch } = useApi()
const toast = useToast()

const isSuperadmin = computed(() => auth.user.value?.role === 'superadmin')
// ---- Top-of-page summaries (admin overview / superadmin platform) ---------
const { data: platform, status: platformStatus, error: platformError, refresh: refreshPlatform } = useAsyncData(
  'superadmin-platform',
  async () => (isSuperadmin.value ? await apiFetch<PlatformDashboard>('/api/v1/dashboard/platform') : null)
)

const platformStats = computed(() => {
  const p = platform.value
  if (!p) return []
  return [
    { label: 'Institusi aktif', value: p.tenants_active, hint: `dari ${p.tenants_total} institusi` },
    { label: 'Segera berakhir', value: p.tenants_expiring, hint: 'Masa berlaku 30 hari atau kurang' },
    { label: 'Pengguna', value: p.users, hint: 'Semua institusi' },
    { label: 'Kelas', value: p.classes, hint: 'Semua institusi' }
  ]
})

function refreshSummary() {
  return Promise.all([
    refreshNuxtData('admin-tenant-overview'),
    isSuperadmin.value ? refreshPlatform() : Promise.resolve()
  ])
}

// Superadmin: the cross-tenant user table is secondary (collapsed by default).
const usersOpen = ref(!isSuperadmin.value)
function toggleUsers() {
  usersOpen.value = !usersOpen.value
}

// ---- Tenant switcher (superadmin only) ------------------------------------
const selectedTenantId = ref<number | undefined>(undefined)

const { data: tenants } = useAsyncData(
  'admin-tenants',
  async () => (isSuperadmin.value ? await apiFetch<Tenant[]>('/api/v1/tenants') : []),
  { default: () => [] as Tenant[] }
)

const tenantOptions = computed(() => [
  { label: 'Semua Institusi', value: undefined as number | undefined },
  ...tenants.value.map(t => ({ label: t.name, value: t.id as number | undefined }))
])

async function onViewTenantUsers(tenantId: number) {
  usersOpen.value = true
  selectedTenantId.value = tenantId
  page.value = 1
  await nextTick()
  document.getElementById('admin-users-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// ---- Users table (server-side pagination + search) -------------------------
const page = ref(1)
const pageSize = 10
const roleFilter = ref<Role | 'semua'>('semua')
const searchInput = ref('')
const searchQuery = ref('')

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(searchInput, (val) => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    searchQuery.value = val.trim()
  }, 300)
})
onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer)
})

const roleFilterOptions = [
  { label: 'Semua Peran', value: 'semua' },
  { label: 'Admin', value: 'admin' },
  { label: 'Guru', value: 'guru' },
  { label: 'Siswa', value: 'siswa' }
]

const { data: userList, status: usersStatus, refresh: refreshUsers } = useAsyncData(
  'admin-users',
  () => {
    const query = new URLSearchParams({ page: String(page.value), size: String(pageSize) })
    if (roleFilter.value !== 'semua') query.set('role', roleFilter.value)
    if (isSuperadmin.value && selectedTenantId.value !== undefined) {
      query.set('tenant_id', String(selectedTenantId.value))
    }
    if (searchQuery.value) query.set('q', searchQuery.value)
    return apiFetch<UserListResponse>(`/api/v1/users?${query.toString()}`)
  },
  { watch: [page, roleFilter, selectedTenantId, searchQuery] }
)

watch([roleFilter, selectedTenantId, searchQuery], () => {
  page.value = 1
})

const columns: TableColumn<User>[] = [
  { accessorKey: 'full_name', header: 'Nama' },
  { accessorKey: 'email', header: 'Email' },
  { accessorKey: 'username', header: 'Username' },
  { accessorKey: 'role', header: 'Peran' },
  { id: 'classes', header: 'Kelas' },
  { accessorKey: 'is_active', header: 'Status' },
  { id: 'actions' }
]

function canManageUser(user: User): boolean {
  return isSuperadmin.value || user.role === 'guru' || user.role === 'siswa'
}

// ---- "Tambah User" modal ---------------------------------------------------
const modalOpen = ref(false)
const creating = ref(false)
const createError = ref<string | null>(null)

const newUser = reactive({
  full_name: '',
  email: '',
  username: '',
  password: '',
  role: 'siswa' as Role,
  tenant_id: undefined as number | undefined
})

function openModal() {
  createError.value = null
  if (isSuperadmin.value && selectedTenantId.value !== undefined) {
    newUser.tenant_id = selectedTenantId.value
  }
  modalOpen.value = true
}

function closeModal() {
  modalOpen.value = false
}

const creatableRoles = computed(() =>
  isSuperadmin.value
    ? [
        { label: 'Admin', value: 'admin' },
        { label: 'Guru', value: 'guru' },
        { label: 'Siswa', value: 'siswa' }
      ]
    : [
        { label: 'Guru', value: 'guru' },
        { label: 'Siswa', value: 'siswa' }
      ]
)

function validateNewUser(state: Partial<typeof newUser>) {
  const errors: { name: string, message: string }[] = []
  if (!state.full_name?.trim()) errors.push({ name: 'full_name', message: 'Nama wajib diisi' })
  if (state.role === 'siswa') {
    const uname = state.username?.trim() ?? ''
    if (!uname) {
      errors.push({ name: 'username', message: 'Username (NISN/NIK) wajib diisi untuk siswa' })
    } else if (!/^[a-zA-Z0-9]+$/.test(uname)) {
      errors.push({ name: 'username', message: 'Username hanya boleh huruf dan angka' })
    }
    const mail = state.email?.trim() ?? ''
    if (mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) {
      errors.push({ name: 'email', message: 'Email tidak valid' })
    }
  } else {
    const mail = state.email?.trim() ?? ''
    if (!mail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) {
      errors.push({ name: 'email', message: 'Email tidak valid' })
    }
  }
  if (!state.password || state.password.length < 8) {
    errors.push({ name: 'password', message: 'Kata sandi minimal 8 karakter' })
  }
  if (isSuperadmin.value && !state.tenant_id) {
    errors.push({ name: 'tenant_id', message: 'Pilih institusi tujuan' })
  }
  return errors
}

async function onCreateUser() {
  creating.value = true
  createError.value = null
  try {
    const trimmedEmail = newUser.email.trim()
    const trimmedUsername = newUser.username.trim()
    await apiFetch<User>('/api/v1/users', {
      method: 'POST',
      body: {
        full_name: newUser.full_name.trim(),
        password: newUser.password,
        role: newUser.role,
        ...(newUser.role === 'siswa' ? { username: trimmedUsername } : {}),
        ...(trimmedEmail ? { email: trimmedEmail } : {}),
        ...(isSuperadmin.value ? { tenant_id: newUser.tenant_id } : {})
      }
    })
    toast.add({
      title: 'Pengguna berhasil dibuat',
      description: trimmedEmail || trimmedUsername,
      color: 'success',
      icon: 'i-lucide-check-circle'
    })
    modalOpen.value = false
    Object.assign(newUser, { full_name: '', email: '', username: '', password: '', role: 'siswa', tenant_id: undefined })
    await Promise.all([refreshUsers(), refreshSummary()])
  } catch (error) {
    createError.value = apiErrorMessage(error, 'Gagal membuat pengguna.')
  } finally {
    creating.value = false
  }
}

// ---- "Edit Profil Pengguna" modal -----------------------------------------
const editModalOpen = ref(false)
const editTarget = ref<User | null>(null)
const editingUser = ref(false)
const editUserError = ref<string | null>(null)
const editForm = reactive({
  full_name: '',
  email: '',
  username: ''
})

function openEditUser(user: User) {
  editTarget.value = user
  editForm.full_name = user.full_name
  editForm.email = user.email
  editForm.username = user.username ?? ''
  editUserError.value = null
  editModalOpen.value = true
}

function closeEditUser() {
  editModalOpen.value = false
}

function validateEditUser(state: typeof editForm) {
  const errors: { name: string, message: string }[] = []
  if (!state.full_name?.trim()) {
    errors.push({ name: 'full_name', message: 'Nama lengkap wajib diisi' })
  }
  if (editTarget.value?.role === 'siswa') {
    const uname = state.username?.trim() ?? ''
    if (!uname) {
      errors.push({ name: 'username', message: 'Username (NISN/NIK) wajib diisi' })
    } else if (!/^[a-zA-Z0-9]+$/.test(uname)) {
      errors.push({ name: 'username', message: 'Username hanya boleh huruf dan angka' })
    }
  } else {
    const mail = state.email?.trim() ?? ''
    if (!mail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) {
      errors.push({ name: 'email', message: 'Email tidak valid' })
    }
  }
  return errors
}

async function onUpdateUser() {
  const target = editTarget.value
  if (!target) return
  editingUser.value = true
  editUserError.value = null
  try {
    await apiFetch<User>(`/api/v1/users/${target.id}`, {
      method: 'PATCH',
      body: {
        full_name: editForm.full_name.trim(),
        ...(target.role === 'siswa'
          ? { username: editForm.username.trim() }
          : { email: editForm.email.trim() })
      }
    })
    toast.add({
      title: 'Profil pengguna diperbarui',
      description: editForm.full_name.trim(),
      color: 'success',
      icon: 'i-lucide-check-circle'
    })
    editModalOpen.value = false
    await refreshUsers()
  } catch (error) {
    editUserError.value = apiErrorMessage(error, 'Gagal memperbarui profil pengguna.')
  } finally {
    editingUser.value = false
  }
}

// ---- Account actions: reset password / deactivate --------------------------
const actionTarget = ref<User | null>(null)
const actionOpen = ref(false)
const actionMode = ref<'reset' | 'toggle'>('reset')
const actionNewPassword = ref('')
const actionBusy = ref(false)

function closeAction() {
  actionOpen.value = false
}

function onBulkCreated() {
  void Promise.all([refreshUsers(), refreshSummary()])
}

function openResetPassword(user: User) {
  actionTarget.value = user
  actionMode.value = 'reset'
  actionNewPassword.value = ''
  actionOpen.value = true
}

function openToggleActive(user: User) {
  actionTarget.value = user
  actionMode.value = 'toggle'
  actionOpen.value = true
}

async function onRunAction() {
  const target = actionTarget.value
  if (!target) return
  actionBusy.value = true
  try {
    if (actionMode.value === 'reset') {
      if (actionNewPassword.value.length < 8) {
        toast.add({ title: 'Kata sandi minimal 8 karakter', color: 'error', icon: 'i-lucide-circle-alert' })
        actionBusy.value = false
        return
      }
      await apiFetch(`/api/v1/users/${target.id}`, {
        method: 'PATCH',
        body: { password: actionNewPassword.value }
      })
      toast.add({
        title: 'Kata sandi direset',
        description: `Bagikan kata sandi baru kepada ${target.full_name}.`,
        color: 'success',
        icon: 'i-lucide-key-round'
      })
    } else {
      await apiFetch(`/api/v1/users/${target.id}`, {
        method: 'PATCH',
        body: { is_active: !target.is_active }
      })
      toast.add({
        title: target.is_active ? 'Akun dinonaktifkan' : 'Akun diaktifkan',
        color: 'success',
        icon: 'i-lucide-user-check'
      })
    }
    actionOpen.value = false
    await Promise.all([refreshUsers(), refreshSummary()])
  } catch (error) {
    toast.add({ title: 'Aksi gagal', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    actionBusy.value = false
  }
}
</script>

<template>
  <div class="dash-page">
    <div class="dash-head">
      <div>
        <h1>{{ isSuperadmin ? 'Dasbor Superadmin' : 'Dasbor Admin' }}</h1>
        <p>{{ isSuperadmin ? 'Kelola institusi, masa berlaku, dan kuota di seluruh platform.' : 'Pantau kuota dan masa berlaku institusi, lalu kelola akun pengguna.' }}</p>
      </div>
      <div class="dash-head__actions">
        <UButton to="/admin/audit" icon="i-lucide-scroll-text" label="Log Audit" color="neutral" variant="outline" />
        <UButton
          v-if="isSuperadmin"
          to="/admin/tarif-pajak"
          icon="i-lucide-percent"
          label="Kelola Tarif Pajak"
          color="neutral"
          variant="outline"
        />
      </div>
    </div>

    <!-- Admin: institution overview -->
    <AdminTenantOverview v-if="!isSuperadmin" />

    <!-- Superadmin: platform stats, then institution cards -->
    <template v-else>
      <UAlert
        v-if="platformError"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Statistik platform gagal dimuat."
        :description="apiErrorMessage(platformError, 'Coba lagi beberapa saat.')"
        :actions="[{ label: 'Coba lagi', color: 'neutral', variant: 'outline', onClick: () => refreshPlatform() }]"
      />
      <div v-else class="dash-stats" aria-label="Statistik platform">
        <template v-if="platformStatus === 'pending' && !platform">
          <div v-for="n in 4" :key="n" class="dash-stat">
            <USkeleton class="h-3 w-24" />
            <USkeleton class="mt-1 h-7 w-12" />
          </div>
        </template>
        <div v-for="st in platformStats" :key="st.label" class="dash-stat">
          <span class="dash-stat__label">{{ st.label }}</span>
          <span class="dash-stat__value">{{ st.value }}</span>
          <span class="dash-stat__hint">{{ st.hint }}</span>
        </div>
      </div>

      <AdminInstanceManager :overview="platform?.tenants" @changed="refreshSummary" @view-users="onViewTenantUsers" />
    </template>

    <!-- Users: below the overview for admin; collapsible and secondary for superadmin -->
    <div v-if="isSuperadmin" class="flex items-center justify-between gap-3">
      <div>
        <h2 class="text-base font-extrabold text-highlighted">Pengguna lintas institusi</h2>
        <p class="text-xs dash-muted">Tabel akun seluruh institusi. Gunakan filter institusi untuk mempersempit.</p>
      </div>
      <UButton
        color="neutral"
        variant="outline"
        :icon="usersOpen ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        :label="usersOpen ? 'Sembunyikan' : 'Tampilkan'"
        :aria-expanded="usersOpen"
        aria-controls="admin-users-panel"
        @click="toggleUsers"
      />
    </div>
    <UCard v-if="usersOpen" id="admin-users-panel">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="font-semibold text-default">{{ isSuperadmin ? 'Pengguna' : 'Manajemen Pengguna' }}</h2>
          <div class="flex flex-wrap items-center gap-2">
            <UInput
              v-model="searchInput"
              icon="i-lucide-search"
              placeholder="Cari nama, email, atau NISN..."
              class="w-56"
            />
            <USelect
              v-if="isSuperadmin"
              v-model="selectedTenantId"
              :items="tenantOptions"
              placeholder="Semua Institusi"
              class="w-52"
            />
            <USelect v-model="roleFilter" :items="roleFilterOptions" class="w-40" />
            <AdminBulkCreateUsers
              :tenants="isSuperadmin ? tenants.map(t => ({ id: t.id, name: t.name })) : undefined"
              :default-tenant-id="selectedTenantId"
              @created="onBulkCreated"
            />
            <UButton icon="i-lucide-plus" label="Tambah User" @click="openModal" />
          </div>
        </div>
      </template>

      <div class="overflow-x-auto">
        <UTable
          :data="userList?.items ?? []"
          :columns="columns"
          :loading="usersStatus === 'pending'"
        >
          <template #role-cell="{ row }">
            <UBadge color="neutral" variant="subtle">{{ row.original.role }}</UBadge>
          </template>
          <template #classes-cell="{ row }">
            <template v-if="row.original.role === 'siswa'">
              <div v-if="(row.original.class_names ?? []).length > 0" class="flex flex-wrap gap-1">
                <UBadge
                  v-for="cls in row.original.class_names"
                  :key="cls"
                  color="primary"
                  variant="subtle"
                >
                  {{ cls }}
                </UBadge>
              </div>
              <UBadge v-else color="warning" variant="subtle">Belum ada kelas</UBadge>
            </template>
            <span v-else class="text-muted">—</span>
          </template>
          <template #is_active-cell="{ row }">
            <UBadge :color="row.original.is_active ? 'success' : 'neutral'" variant="subtle">
              {{ row.original.is_active ? 'Aktif' : 'Nonaktif' }}
            </UBadge>
          </template>
          <template #username-cell="{ row }">
            <span class="font-mono text-xs">{{ row.original.username ?? '—' }}</span>
          </template>
          <template #actions-cell="{ row }">
            <div class="flex justify-end gap-1">
              <UButton
                v-if="canManageUser(row.original)"
                icon="i-lucide-pencil"
                size="xs"
                color="neutral"
                variant="soft"
                label="Edit"
                @click="openEditUser(row.original)"
              />
              <UButton
                v-if="canManageUser(row.original)"
                icon="i-lucide-key-round"
                size="xs"
                color="neutral"
                variant="soft"
                label="Reset Sandi"
                @click="openResetPassword(row.original)"
              />
              <UButton
                v-if="row.original.role === 'guru' || row.original.role === 'siswa'"
                icon="i-lucide-user-x"
                size="xs"
                :color="row.original.is_active ? 'error' : 'success'"
                variant="soft"
                :label="row.original.is_active ? 'Nonaktifkan' : 'Aktifkan'"
                @click="openToggleActive(row.original)"
              />
            </div>
          </template>
          <template #empty>
            <p class="py-6 text-center text-sm text-muted">Belum ada pengguna.</p>
          </template>
        </UTable>
      </div>

      <template #footer>
        <div class="flex items-center justify-between">
          <p class="text-sm text-muted">Total: {{ userList?.total ?? 0 }} pengguna</p>
          <UPagination
            v-model:page="page"
            :total="userList?.total ?? 0"
            :items-per-page="pageSize"
          />
        </div>
      </template>
    </UCard>

    <!-- Tambah User modal -->
    <UModal v-model:open="modalOpen" title="Tambah User" description="Buat satu akun baru untuk institusi Anda. Untuk banyak akun sekaligus, gunakan Tambah Akun Massal. Akun siswa tanpa email memakai NIK/NISN sebagai username.">
      <template #body>
        <UForm :state="newUser" :validate="validateNewUser" class="space-y-4" @submit="onCreateUser">
          <UAlert
            v-if="createError"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="createError"
          />

          <UFormField name="role" label="Peran" required>
            <USelect v-model="newUser.role" :items="creatableRoles" class="w-full" />
          </UFormField>

          <UFormField name="full_name" label="Nama Lengkap" required>
            <UInput v-model="newUser.full_name" class="w-full" />
          </UFormField>

          <UFormField
            v-if="newUser.role === 'siswa'"
            name="username"
            label="Username (NISN/NIK)"
            required
            help="Hanya huruf dan angka, digunakan siswa untuk masuk."
          >
            <UInput v-model="newUser.username" placeholder="Contoh: 0012345678" class="w-full" />
          </UFormField>

          <UFormField
            name="email"
            label="Email"
            :required="newUser.role !== 'siswa'"
            :help="newUser.role === 'siswa' ? 'Opsional untuk siswa — otomatis dibuat jika dikosongkan.' : undefined"
          >
            <UInput v-model="newUser.email" type="text" class="w-full" />
          </UFormField>

          <UFormField name="password" label="Kata Sandi" required help="Minimal 8 karakter.">
            <UInput v-model="newUser.password" type="password" class="w-full" />
          </UFormField>

          <UFormField v-if="isSuperadmin" name="tenant_id" label="Institusi" required>
            <USelect
              v-model="newUser.tenant_id"
              :items="tenants.map(t => ({ label: t.name, value: t.id }))"
              placeholder="Pilih institusi"
              class="w-full"
            />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton label="Batal" color="neutral" variant="ghost" @click="closeModal" />
            <UButton type="submit" label="Simpan" :loading="creating" />
          </div>
        </UForm>
      </template>
    </UModal>

    <!-- Edit Profil Pengguna modal -->
    <UModal v-model:open="editModalOpen" title="Edit Profil Pengguna" :description="editTarget ? `Ubah data akun ${editTarget.role} (${editTarget.full_name}).` : undefined">
      <template #body>
        <UForm :state="editForm" :validate="validateEditUser" class="space-y-4" @submit="onUpdateUser">
          <UAlert
            v-if="editUserError"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="editUserError"
          />

          <UFormField name="full_name" label="Nama Lengkap" required>
            <UInput v-model="editForm.full_name" class="w-full" />
          </UFormField>

          <UFormField
            v-if="editTarget?.role === 'siswa'"
            name="username"
            label="Username (NISN/NIK)"
            required
            help="Hanya huruf dan angka."
          >
            <UInput v-model="editForm.username" class="w-full" />
          </UFormField>

          <UFormField v-else name="email" label="Email" required>
            <UInput v-model="editForm.email" type="text" class="w-full" />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton label="Batal" color="neutral" variant="ghost" @click="closeEditUser" />
            <UButton type="submit" label="Simpan Perubahan" :loading="editingUser" />
          </div>
        </UForm>
      </template>
    </UModal>

    <!-- Reset password / toggle active modal -->
    <UModal v-model:open="actionOpen" :title="actionMode === 'reset' ? 'Reset Kata Sandi' : 'Ubah Status Akun'">
      <template #body>
        <div class="space-y-3 text-sm">
          <p v-if="actionMode === 'reset'">
            Reset kata sandi <strong>{{ actionTarget?.full_name }}</strong>. Bagikan kata sandi baru ke yang bersangkutan. Penguncian login (15 menit) juga akan dibuka otomatis.
          </p>
          <p v-else>
            {{ actionTarget?.is_active ? 'Nonaktifkan akun' : 'Aktifkan kembali akun' }}
            <strong>{{ actionTarget?.full_name }}</strong>?
          </p>
          <UFormField v-if="actionMode === 'reset'" label="Kata Sandi Baru" required help="Minimal 8 karakter.">
            <UInput v-model="actionNewPassword" type="password" class="w-full" />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton label="Batal" color="neutral" variant="ghost" @click="closeAction" />
          <UButton
            :label="actionMode === 'reset' ? 'Reset' : (actionTarget?.is_active ? 'Nonaktifkan' : 'Aktifkan')"
            :color="actionMode === 'reset' ? 'primary' : (actionTarget?.is_active ? 'error' : 'success')"
            :loading="actionBusy"
            @click="onRunAction"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
