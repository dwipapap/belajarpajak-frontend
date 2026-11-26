<script setup lang="ts">
import type { Role, SchoolClass, UserBulkCreate, UserBulkResult } from '~/types/api'

/** Bulk provisioning of guru/siswa accounts with optional class enrollment & custom password. */
const props = defineProps<{
  /** Superadmin picks the target institution; admin is pinned to its own. */
  tenants?: { id: number, name: string }[]
  defaultTenantId?: number
}>()

const emit = defineEmits<{ created: [] }>()

const { apiFetch } = useApi()
const toast = useToast()

const open = ref(false)
const busy = ref(false)
const role = ref<Role>('siswa')
const tenantId = ref<number | undefined>(undefined)
const selectedClassId = ref<number | undefined>(undefined)
const defaultPassword = ref('')
const mustChangePassword = ref(true)

const pasteOpen = ref(false)
const pasteText = ref('')

const classes = ref<SchoolClass[]>([])
const loadingClasses = ref(false)

interface Row {
  full_name: string
  email: string
  username: string
}

function emptyRows(count = 3): Row[] {
  return Array.from({ length: count }, () => ({ full_name: '', email: '', username: '' }))
}

const rows = ref<Row[]>(emptyRows(3))

interface BulkSummaryState {
  result: UserBulkResult
  passwordUsed: string
  role: Role
  submittedRows: { full_name: string, identifier: string }[]
}
const bulkResult = ref<BulkSummaryState | null>(null)

const roleOptions = [
  { label: 'Siswa', value: 'siswa' as Role },
  { label: 'Guru', value: 'guru' as Role }
]

const tenantOptions = computed(() => [
  { label: 'Pilih Instansi', value: undefined as number | undefined },
  ...(props.tenants ?? []).map(t => ({ label: t.name, value: t.id as number | undefined }))
])

const classOptions = computed(() => [
  { label: 'Tidak langsung dimasukkan', value: undefined as number | undefined },
  ...classes.value
    .filter(c => !c.archived)
    .map(c => ({ label: `${c.name} (${c.academic_year})`, value: c.id as number | undefined }))
])

const effectivePasswordDisplay = computed(() => defaultPassword.value.trim() || 'Password123!')

async function fetchClassesForTenant() {
  if (role.value !== 'siswa') return
  if (props.tenants && tenantId.value === undefined) {
    classes.value = []
    return
  }
  loadingClasses.value = true
  try {
    const query = props.tenants && tenantId.value !== undefined ? `?tenant_id=${tenantId.value}` : ''
    classes.value = await apiFetch<SchoolClass[]>(`/api/v1/classes${query}`)
  } catch {
    classes.value = []
  } finally {
    loadingClasses.value = false
  }
}

watch(tenantId, () => {
  selectedClassId.value = undefined
  if (open.value) void fetchClassesForTenant()
})

watch(role, () => {
  selectedClassId.value = undefined
  if (open.value && role.value === 'siswa') void fetchClassesForTenant()
})

function resetState() {
  rows.value = emptyRows(3)
  defaultPassword.value = ''
  mustChangePassword.value = true
  selectedClassId.value = undefined
  pasteOpen.value = false
  pasteText.value = ''
  bulkResult.value = null
}

function openModal() {
  resetState()
  if (props.defaultTenantId !== undefined) {
    tenantId.value = props.defaultTenantId
  }
  open.value = true
  void fetchClassesForTenant()
}

function closeModal() {
  open.value = false
  resetState()
}

function togglePastePanel() {
  pasteOpen.value = !pasteOpen.value
}

function closePastePanel() {
  pasteOpen.value = false
}

function addRows(count: number) {
  rows.value.push(...emptyRows(count))
}

function removeRow(index: number) {
  rows.value.splice(index, 1)
}

function filledRows() {
  return rows.value.filter(r => r.full_name.trim() || r.email.trim() || r.username.trim())
}

function parsePastedLines() {
  const lines = pasteText.value.split(/\r?\n/)
  const parsed: Row[] = []
  const headerFirstCells = new Set(['nama', 'nama lengkap', 'full_name', 'fullname', 'name'])

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]?.trim()
    if (!raw) continue

    const delimiter = raw.includes('\t') ? '\t' : (raw.includes(';') ? ';' : ',')
    const parts = raw.split(delimiter).map(cell => cell.trim().replace(/^["']|["']$/g, ''))
    const name = parts[0] ?? ''
    const ident = parts[1] ?? ''

    if (!name && !ident) continue
    if (parsed.length === 0 && headerFirstCells.has(name.toLowerCase())) {
      continue
    }

    parsed.push({
      full_name: name,
      email: role.value === 'guru' ? ident : '',
      username: role.value === 'siswa' ? ident : ''
    })
  }

  if (parsed.length === 0) {
    toast.add({
      title: 'Tidak ada baris valid',
      description: 'Pastikan format tiap baris: Nama[TAB/koma/titik koma]NISN atau Email.',
      color: 'warning',
      icon: 'i-lucide-circle-alert'
    })
    return
  }

  const hasExisting = filledRows().length > 0
  rows.value = hasExisting ? [...filledRows(), ...parsed] : parsed
  pasteText.value = ''
  pasteOpen.value = false
  toast.add({
    title: `${parsed.length} baris dimuat ke tabel`,
    color: 'success',
    icon: 'i-lucide-list-plus'
  })
}

function validate() {
  const errors: { name: string, message: string }[] = []
  const activeRows = filledRows()
  if (!activeRows.length) {
    errors.push({ name: 'rows', message: 'Isi minimal satu baris akun' })
  }
  const pw = defaultPassword.value.trim()
  if (pw && pw.length < 8) {
    errors.push({ name: 'default_password', message: 'Kata sandi awal minimal 8 karakter' })
  }
  for (const row of activeRows) {
    if (!row.full_name.trim()) {
      errors.push({ name: 'rows', message: 'Setiap baris wajib memiliki nama lengkap' })
      break
    }
    if (role.value === 'siswa') {
      const uname = row.username.trim()
      if (!uname) {
        errors.push({ name: 'rows', message: 'Setiap siswa wajib punya NISN/NIK (username)' })
        break
      }
      if (!/^[a-zA-Z0-9]+$/.test(uname)) {
        errors.push({ name: 'rows', message: `NISN/NIK "${uname}" hanya boleh huruf dan angka` })
        break
      }
    } else if (!row.email.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(row.email.trim())) {
      errors.push({ name: 'rows', message: 'Setiap guru wajib punya email yang valid' })
      break
    }
  }
  if (props.tenants && tenantId.value === undefined) {
    errors.push({ name: 'tenant_id', message: 'Pilih instansi tujuan' })
  }
  return errors
}

async function onSubmit() {
  const errors = validate()
  const first = errors.at(0)
  if (first) {
    toast.add({ title: 'Periksa isian', description: first.message, color: 'error', icon: 'i-lucide-circle-alert' })
    return
  }
  busy.value = true
  try {
    const activeRows = filledRows()
    const pw = defaultPassword.value.trim()
    const payload: UserBulkCreate = {
      role: role.value,
      accounts: activeRows.map(row => ({
        full_name: row.full_name.trim(),
        ...(role.value === 'guru' ? { email: row.email.trim() } : { username: row.username.trim() })
      })),
      ...(tenantId.value !== undefined ? { tenant_id: tenantId.value } : {}),
      ...(role.value === 'siswa' && selectedClassId.value !== undefined ? { class_id: selectedClassId.value } : {}),
      ...(pw ? { default_password: pw } : {}),
      must_change_password: mustChangePassword.value
    }
    const result = await apiFetch<UserBulkResult>('/api/v1/users/bulk', {
      method: 'POST',
      body: payload
    })

    bulkResult.value = {
      result,
      passwordUsed: pw || 'Password123!',
      role: role.value,
      submittedRows: activeRows.map(r => ({
        full_name: r.full_name.trim(),
        identifier: role.value === 'guru' ? r.email.trim() : r.username.trim()
      }))
    }
    emit('created')
  } catch (error) {
    toast.add({ title: 'Gagal membuat akun massal', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    busy.value = false
  }
}

const createdEntries = computed(() => {
  const state = bulkResult.value
  if (!state) return []
  return state.result.results
    .filter(r => r.ok)
    .map((r) => {
      const submitted = state.submittedRows[r.index]
      return {
        index: r.index,
        full_name: submitted?.full_name ?? `Baris ${r.index + 1}`,
        identifier: state.role === 'siswa' ? (r.username ?? submitted?.identifier ?? '') : (r.email ?? submitted?.identifier ?? ''),
        password: state.passwordUsed
      }
    })
})

const failedEntries = computed(() => {
  const state = bulkResult.value
  if (!state) return []
  return state.result.results
    .filter(r => !r.ok)
    .map((r) => {
      const submitted = state.submittedRows[r.index]
      return {
        index: r.index,
        full_name: submitted?.full_name ?? `Baris ${r.index + 1}`,
        identifier: submitted?.identifier ?? r.username ?? r.email ?? '',
        detail: r.detail
      }
    })
})

async function copyForWhatsApp() {
  if (!createdEntries.value.length || !bulkResult.value) return
  const labelId = bulkResult.value.role === 'siswa' ? 'NISN/Username' : 'Email'
  const lines = [
    `Daftar Akun ${bulkResult.value.role === 'siswa' ? 'Siswa' : 'Guru'}:`,
    ...createdEntries.value.map(
      (entry, i) => `${i + 1}. ${entry.full_name} — ${labelId}: ${entry.identifier} — Sandi awal: ${entry.password}`
    )
  ]
  try {
    await navigator.clipboard.writeText(lines.join('\n'))
    toast.add({
      title: 'Daftar akun disalin ke clipboard',
      description: 'Siap ditempel ke WhatsApp.',
      color: 'success',
      icon: 'i-lucide-copy-check'
    })
  } catch {
    toast.add({ title: 'Gagal menyalin ke clipboard', color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

function csvEscape(val: string): string {
  if (/[",\n\r]/.test(val)) return `"${val.replace(/"/g, '""')}"`
  return val
}

function downloadCredentialsCsv() {
  if (!createdEntries.value.length || !bulkResult.value) return
  const idCol = bulkResult.value.role === 'siswa' ? 'Username (NISN/NIK)' : 'Email'
  const header = ['Nama Lengkap', idCol, 'Kata Sandi Awal'].map(csvEscape).join(',')
  const body = createdEntries.value
    .map(e => [e.full_name, e.identifier, e.password].map(csvEscape).join(','))
    .join('\n')
  const blob = new Blob([`\uFEFF${header}\n${body}\n`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `kredensial-${bulkResult.value.role}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <span>
    <UButton icon="i-lucide-users" label="Tambah Akun Massal" color="neutral" variant="soft" @click="openModal" />

    <UModal v-model:open="open" title="Tambah Akun Massal" :ui="{ content: 'sm:max-w-2xl' }">
      <template #body>
        <!-- Result summary view -->
        <div v-if="bulkResult" class="space-y-4">
          <UAlert
            :color="bulkResult.result.failed ? 'warning' : 'success'"
            variant="subtle"
            :icon="bulkResult.result.failed ? 'i-lucide-triangle-alert' : 'i-lucide-check-circle'"
            :title="`${bulkResult.result.created} akun berhasil dibuat, ${bulkResult.result.failed} gagal`"
            :description="`Kata sandi awal: ${bulkResult.passwordUsed}${mustChangePassword ? ' (wajib diganti saat login pertama)' : ''}.`"
          />

          <div v-if="failedEntries.length" class="space-y-2">
            <p class="text-sm font-semibold text-error">Baris gagal ({{ failedEntries.length }})</p>
            <ul class="max-h-40 space-y-1 overflow-y-auto rounded-md border border-error/30 bg-error/5 p-2.5 text-xs">
              <li v-for="item in failedEntries" :key="item.index" class="flex flex-wrap items-baseline justify-between gap-2">
                <span class="font-medium text-default">{{ item.full_name }} <span v-if="item.identifier" class="font-mono text-muted">({{ item.identifier }})</span></span>
                <span class="text-error">{{ item.detail }}</span>
              </li>
            </ul>
          </div>

          <div v-if="createdEntries.length" class="space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-sm font-semibold text-default">Akun berhasil dibuat ({{ createdEntries.length }})</p>
              <div class="flex flex-wrap gap-2">
                <UButton
                  icon="i-lucide-copy"
                  size="xs"
                  color="neutral"
                  variant="soft"
                  label="Salin Daftar untuk WA"
                  @click="copyForWhatsApp"
                />
                <UButton
                  icon="i-lucide-download"
                  size="xs"
                  color="neutral"
                  variant="outline"
                  label="Unduh CSV Kredensial"
                  @click="downloadCredentialsCsv"
                />
              </div>
            </div>
            <ul class="max-h-56 divide-y divide-default overflow-y-auto rounded-md border border-default text-xs">
              <li v-for="item in createdEntries" :key="item.index" class="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <div class="min-w-0">
                  <span class="font-medium text-default">{{ item.full_name }}</span>
                  <span class="ml-2 font-mono text-muted">{{ item.identifier }}</span>
                </div>
                <span class="font-mono text-muted">{{ item.password }}</span>
              </li>
            </ul>
          </div>
        </div>

        <!-- Input form view -->
        <div v-else class="space-y-4">
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="Peran" required>
              <USelect v-model="role" :items="roleOptions" class="w-full" />
            </UFormField>
            <UFormField v-if="tenants" label="Instansi" required>
              <USelect v-model="tenantId" :items="tenantOptions" class="w-full" />
            </UFormField>
            <UFormField v-if="role === 'siswa'" label="Masukkan langsung ke Kelas" :class="tenants ? 'sm:col-span-2' : ''">
              <USelect
                v-model="selectedClassId"
                :items="classOptions"
                :loading="loadingClasses"
                :disabled="Boolean(tenants && tenantId === undefined)"
                placeholder="Tidak langsung dimasukkan"
                class="w-full"
              />
            </UFormField>
          </div>

          <div class="grid gap-3 sm:grid-cols-2 sm:items-end">
            <UFormField label="Kata Sandi Awal" help="Kosongkan untuk memakai bawaan Password123! (min. 8 karakter).">
              <UInput v-model="defaultPassword" type="text" placeholder="Password123! (bawaan)" class="w-full" />
            </UFormField>
            <div class="pb-1">
              <UCheckbox v-model="mustChangePassword" label="Wajib ganti sandi saat login pertama" />
            </div>
          </div>

          <p class="text-xs text-muted">
            {{ role === 'siswa'
              ? `Siswa login dengan NIK/NISN (username). Semua akun baru memakai kata sandi awal ${effectivePasswordDisplay}${mustChangePassword ? ' dan wajib menggantinya saat login pertama.' : '.'}`
              : `Guru login dengan email. Semua akun baru memakai kata sandi awal ${effectivePasswordDisplay}${mustChangePassword ? ' dan wajib menggantinya saat login pertama.' : '.'}` }}
          </p>

          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-medium text-muted">Daftar akun ({{ rows.length }} baris)</span>
            <UButton
              icon="i-lucide-clipboard-paste"
              size="xs"
              color="neutral"
              variant="soft"
              :label="pasteOpen ? 'Tutup Panel Tempel' : 'Tempel dari Excel / CSV'"
              @click="togglePastePanel"
            />
          </div>

          <div v-if="pasteOpen" class="space-y-2 rounded-md border border-default bg-elevated/40 p-3">
            <p class="text-xs text-muted">
              Tempel baris dari Excel atau CSV dengan format
              <code>{{ role === 'siswa' ? 'Nama[TAB atau , atau ;]NISN/NIK' : 'Nama[TAB atau , atau ;]Email' }}</code>
              (baris header seperti <code>nama,nisn</code> dilewati otomatis).
            </p>
            <UTextarea
              v-model="pasteText"
              :rows="4"
              :placeholder="role === 'siswa' ? 'Budi Santoso\t0012345678\nSiti Aminah\t0012345679' : 'Ani Wijaya\tani@sekolah.sch.id'"
              class="w-full font-mono text-xs"
            />
            <div class="flex justify-end gap-2">
              <UButton size="xs" color="neutral" variant="ghost" label="Batal" @click="closePastePanel" />
              <UButton size="xs" icon="i-lucide-list-plus" label="Muat ke Tabel" @click="parsePastedLines" />
            </div>
          </div>

          <div class="max-h-72 space-y-2 overflow-y-auto pr-1">
            <div v-for="(row, index) in rows" :key="index" class="flex items-center gap-2">
              <span class="w-5 text-xs text-muted">{{ index + 1 }}</span>
              <UInput v-model="row.full_name" placeholder="Nama lengkap" class="flex-1" size="sm" />
              <UInput
                v-if="role === 'guru'"
                v-model="row.email"
                placeholder="Email"
                class="flex-1"
                size="sm"
              />
              <UInput
                v-else
                v-model="row.username"
                placeholder="NISN/NIK"
                class="flex-1"
                size="sm"
              />
              <UButton
                icon="i-lucide-x"
                size="xs"
                color="neutral"
                variant="soft"
                :disabled="rows.length <= 1"
                @click="removeRow(index)"
              />
            </div>
          </div>

          <div class="flex flex-wrap gap-1.5">
            <UButton icon="i-lucide-plus" size="xs" variant="soft" label="+1 Baris" @click="addRows(1)" />
            <UButton icon="i-lucide-plus" size="xs" variant="soft" label="+5 Baris" @click="addRows(5)" />
            <UButton icon="i-lucide-plus" size="xs" variant="soft" label="+10 Baris" @click="addRows(10)" />
          </div>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton v-if="bulkResult" label="Selesai / Tutup" @click="closeModal" />
          <template v-else>
            <UButton label="Batal" color="neutral" variant="ghost" @click="closeModal" />
            <UButton label="Buat Akun" :loading="busy" @click="onSubmit" />
          </template>
        </div>
      </template>
    </UModal>
  </span>
</template>
