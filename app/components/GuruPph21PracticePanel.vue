<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { Bp21ListResponse, Bp21Read, Bp21Status, SchoolClass } from '~/types/api'

const props = defineProps<{
  module: 'bp21' | 'bpmp'
  label: string
}>()

const { apiFetch } = useApi()
const toast = useToast()

const activeTab = ref<'monitoring' | 'practice'>('monitoring')
const statusFilter = ref<Bp21Status | 'all'>('all')

const { data: classes } = useAsyncData(
  `guru-practice-${props.module}-classes`,
  () => apiFetch<SchoolClass[]>('/api/v1/classes'),
  { default: () => [] as SchoolClass[] }
)

const classNameById = computed(() =>
  Object.fromEntries(classes.value.map(c => [c.id, c.name]))
)

const { data: mySlips, status: myStatus, refresh: refreshMine } = useAsyncData(
  `guru-practice-${props.module}-list`,
  () => {
    const query = new URLSearchParams({ mine_only: 'true', page: '1', size: '50' })
    if (statusFilter.value !== 'all') query.set('status', statusFilter.value)
    return apiFetch<Bp21ListResponse>(`/api/v1/${props.module}?${query.toString()}`)
  },
  { watch: [statusFilter] }
)

const signOpen = ref(false)
const signing = ref(false)
const pendingSlipId = ref<number | null>(null)

function openIssue(slip: Bp21Read) {
  pendingSlipId.value = slip.id
  signOpen.value = true
}

async function confirmSign(payload: { signer_name?: string; kode_otorisasi: string }) {
  if (pendingSlipId.value === null) return
  signing.value = true
  try {
    await apiFetch(`/api/v1/${props.module}/${pendingSlipId.value}/issue`, {
      method: 'POST',
      body: { signer_name: payload.signer_name, kode_otorisasi: payload.kode_otorisasi }
    })
    toast.add({
      title: `${props.label} simulasi diterbitkan`,
      description: 'Dokumen siap dicetak PDF dan (jika ditautkan ke kelas) dapat dilihat siswa sebagai contoh.',
      color: 'success',
      icon: 'i-lucide-send'
    })
    signOpen.value = false
    pendingSlipId.value = null
    await refreshMine()
  } catch (error) {
    toast.add({
      title: `Gagal menerbitkan ${props.label}`,
      description: apiErrorMessage(error),
      color: 'error',
      icon: 'i-lucide-circle-alert'
    })
  } finally {
    signing.value = false
  }
}

async function deleteDraft(slip: Bp21Read) {
  if (!window.confirm(`Hapus konsep simulasi ${props.label} untuk "${slip.recipient_name || '-'}"?`)) return
  try {
    await apiFetch(`/api/v1/${props.module}/${slip.id}`, { method: 'DELETE' })
    toast.add({ title: 'Konsep simulasi dihapus', color: 'success', icon: 'i-lucide-trash-2' })
    await refreshMine()
  } catch (error) {
    toast.add({ title: 'Gagal menghapus', description: apiErrorMessage(error), color: 'error' })
  }
}

async function openPdf(slip: Bp21Read) {
  try {
    const blob = await apiFetch<Blob>(`/api/v1/${props.module}/${slip.id}/pdf`, { responseType: 'blob' } as never)
    window.open(URL.createObjectURL(blob), '_blank')
  } catch (error) {
    toast.add({ title: 'Gagal membuka PDF', description: apiErrorMessage(error), color: 'error' })
  }
}

const columns: TableColumn<Bp21Read>[] = [
  { accessorKey: 'tax_month', header: 'Masa Pajak' },
  { accessorKey: 'withholding_number', header: 'Nomor Bukti Potong' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'class_id', header: 'Visibilitas' },
  { accessorKey: 'recipient_name', header: 'Penerima' },
  { accessorKey: 'tax_object_code', header: 'Kode Objek' },
  { accessorKey: 'dpp', header: 'DPP (Rp)' },
  { accessorKey: 'income_tax', header: 'PPh (Rp)' },
  { id: 'actions' }
]
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-default bg-default/90 px-4 py-3">
      <div class="flex flex-wrap items-center gap-2">
        <UButton
          icon="i-lucide-users"
          label="Monitoring Siswa"
          :color="activeTab === 'monitoring' ? 'primary' : 'neutral'"
          :variant="activeTab === 'monitoring' ? 'solid' : 'soft'"
          size="sm"
          @click="activeTab = 'monitoring';"
        />
        <UButton
          icon="i-lucide-graduation-cap"
          :label="`Simulasi / Latihan Guru (${mySlips?.total ?? 0})`"
          :color="activeTab === 'practice' ? 'primary' : 'neutral'"
          :variant="activeTab === 'practice' ? 'solid' : 'soft'"
          size="sm"
          @click="activeTab = 'practice';"
        />
      </div>

      <UButton
        :to="`/guru/${props.module}/create`"
        icon="i-lucide-plus"
        :label="`Buat Simulasi ${props.label}`"
        class="bupot-primary-button"
        size="sm"
      />
    </div>

    <DocumentGuruMonitor v-if="activeTab === 'monitoring'" :module="props.module" :exclude-guru="true" />

    <section v-else class="bupot-main">
      <div class="bupot-main__header">
        <div>
          <h1>Simulasi &amp; Contoh {{ props.label }} — Guru</h1>
          <p class="mt-0.5 text-sm text-muted">
            Isi sendiri bukti potong PPh 21 untuk latihan guru, demo di depan kelas, atau bagikan ke kelas sebagai contoh untuk siswa.
          </p>
        </div>
        <div class="flex items-center gap-2">
          <USelect
            v-model="statusFilter"
            :items="[{ label: 'Semua Status', value: 'all' }, ...statusTabs]"
            size="sm"
            class="w-44"
          />
          <UButton icon="i-lucide-refresh-cw" color="neutral" variant="soft" size="sm" @click="refreshMine()" />
        </div>
      </div>

      <div class="bupot-table">
        <UTable :data="mySlips?.items ?? []" :columns="columns" :loading="myStatus === 'pending'">
          <template #tax_month-cell="{ row }">
            {{ formatPeriod(row.original) }}
          </template>
          <template #withholding_number-cell="{ row }">
            {{ row.original.withholding_number || '-' }}
          </template>
          <template #status-cell="{ row }">
            <UBadge :color="statusColor[row.original.status]" variant="subtle">
              {{ statusLabel[row.original.status] }}
            </UBadge>
          </template>
          <template #class_id-cell="{ row }">
            <UBadge v-if="row.original.class_id" color="primary" variant="soft" size="xs">
              Kelas {{ classNameById[row.original.class_id] || `#${row.original.class_id}` }}
            </UBadge>
            <UBadge v-else color="neutral" variant="subtle" size="xs">
              Pribadi Guru
            </UBadge>
          </template>
          <template #dpp-cell="{ row }">{{ formatCurrency(row.original.dpp) }}</template>
          <template #income_tax-cell="{ row }">{{ formatCurrency(row.original.income_tax) }}</template>
          <template #actions-cell="{ row }">
            <div class="flex justify-end gap-1">
              <UButton
                v-if="row.original.status === 'draft'"
                :to="`/guru/${props.module}/create?edit=${row.original.id}`"
                icon="i-lucide-pencil"
                label="Ubah"
                size="xs"
                color="neutral"
                variant="soft"
              />
              <UButton
                v-if="row.original.status === 'draft'"
                icon="i-lucide-send"
                label="Terbitkan"
                size="xs"
                class="bupot-primary-button"
                @click="openIssue(row.original)"
              />
              <UButton
                v-if="row.original.status === 'draft'"
                icon="i-lucide-trash-2"
                size="xs"
                color="error"
                variant="soft"
                @click="deleteDraft(row.original)"
              />
              <UButton
                v-if="row.original.status === 'issued'"
                icon="i-lucide-file-down"
                label="PDF"
                size="xs"
                color="neutral"
                variant="soft"
                @click="openPdf(row.original)"
              />
            </div>
          </template>
          <template #empty>
            <p class="py-8 text-center text-sm text-muted">
              Belum ada simulasi {{ props.label }} dari akun Anda. Klik "Buat Simulasi {{ props.label }}" untuk memulai.
            </p>
          </template>
        </UTable>
      </div>
    </section>

    <DocumentSignModal v-model:open="signOpen" :loading="signing" @confirm="confirmSign" />
  </div>
</template>
