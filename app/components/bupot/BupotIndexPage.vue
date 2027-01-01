<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import type { Bp21SptFlag, Bp21Status, Bp21Summary, Bp21TaxFacility } from '~/types/api'
import type { BupotModule } from '~/utils/bupot'
import { bupotConfigs, type BupotImportData, type BupotListData, type BupotRow } from '~/utils/bupotConfigs'

const props = defineProps<{
  module: BupotModule
}>()

const config = computed(() => bupotConfigs[props.module])
const apiBase = computed(() => `/api/v1/${props.module}`)
const createPath = computed(() => `/siswa/${props.module}/create`)

const auth = useAuth()
const { apiFetch } = useApi()
const toast = useToast()

const activeStatus = ref<Bp21Status>('draft')
const page = ref(1)
const pageSize = 10

const filterMonth = ref<number | undefined>(undefined)
const filterYear = ref<number | undefined>(undefined)
const filterFacility = ref<Bp21TaxFacility | undefined>(undefined)
const filterSptFlag = ref<Bp21SptFlag | undefined>(undefined)

const { data: summary, refresh: refreshSummary } = useAsyncData(
  () => `siswa-${props.module}-summary`,
  () => apiFetch<Bp21Summary>(`${apiBase.value}/summary`),
  { default: () => ({ draft: 0, issued: 0, invalid: 0, total: 0 }) }
)

const { data: listData, status: listStatus, refresh: refreshList } = useAsyncData(
  () => `siswa-${props.module}-list`,
  () => {
    const query = new URLSearchParams({
      status: activeStatus.value,
      page: String(page.value),
      size: String(pageSize)
    })
    if (filterMonth.value !== undefined) query.set('tax_month', String(filterMonth.value))
    if (filterYear.value) query.set('tax_year', String(filterYear.value))
    if (config.value.hasExtraFilters && filterFacility.value !== undefined) {
      query.set('tax_facility', filterFacility.value)
    }
    if (config.value.hasExtraFilters && filterSptFlag.value !== undefined) {
      query.set('spt_flag', filterSptFlag.value)
    }
    return apiFetch<BupotListData>(`${apiBase.value}?${query.toString()}`)
  },
  { watch: [activeStatus, page, filterMonth, filterYear, filterFacility, filterSptFlag, () => props.module] }
)

const selectedIds = ref(new Set<number>())
const { cancelling, cancelSelected } = useBupotBulkCancel(props.module, selectedIds, () => refreshAll())
const { signOpen, issuing, issueSlip, issueSelected, confirmSign } = useBupotIssue(
  props.module,
  config.value.shortLabel,
  selectedIds,
  activeStatus,
  () => refreshAll()
)

watch([activeStatus, filterMonth, filterYear, filterFacility, filterSptFlag], () => {
  page.value = 1
  selectedIds.value = new Set()
})

watch(listData, () => {
  selectedIds.value = new Set()
})

function toggleSelected(id: number) {
  const next = new Set(selectedIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedIds.value = next
}

const baseColumns = computed<TableColumn<BupotRow>[]>(() => {
  const commonStart: TableColumn<BupotRow>[] = [
    { id: 'select' },
    { accessorKey: 'tax_month', header: 'Masa Pajak' },
    { accessorKey: 'withholding_number', header: 'Nomor Pemotongan' },
    { accessorKey: 'status', header: 'Status' }
  ]

  if (config.value.tableVariant === 'setor') {
    return [
      ...commonStart,
      { accessorKey: 'document_nitku', header: 'NITKU/Nomor Identitas Sub Unit Organisasi' },
      { accessorKey: 'tax_type', header: 'Jenis Pajak' },
      { accessorKey: 'tax_object_code', header: 'Kode Objek Pajak' },
      { accessorKey: 'dpp', header: 'Dasar Pengenaan Pajak (Rp)' },
      { accessorKey: 'income_tax', header: 'Pajak Penghasilan (Rp)' },
      { accessorKey: 'tax_facility', header: 'Fasilitas Pajak' }
    ]
  }

  if (config.value.tableVariant === 'bpmp') {
    return [
      ...commonStart,
      { accessorKey: 'electronic_signature_status', header: 'Status Tanda Tangan Elektronik' },
      { accessorKey: 'recipient_identity_number', header: 'Nomor Identitas WP' },
      { accessorKey: 'recipient_name', header: 'Nama' },
      { accessorKey: 'tax_object_code', header: 'Kode Objek Pajak' },
      { accessorKey: 'gross_income', header: 'Penghasilan Bruto (Rp)' },
      { accessorKey: 'income_tax', header: 'Pajak Penghasilan (Rp)' },
      { accessorKey: 'tax_facility', header: 'Fasilitas Pajak' }
    ]
  }

  return [
    ...commonStart,
    { accessorKey: 'electronic_signature_status', header: 'Status Tanda Tangan Elektronik' },
    { accessorKey: 'document_nitku', header: 'NITKU/Nomor Identitas Sub Unit Organisasi' },
    { accessorKey: 'tax_type', header: 'Jenis Pajak' },
    { accessorKey: 'tax_object_code', header: 'Kode Objek Pajak' },
    { accessorKey: 'recipient_identity_number', header: 'Nomor Identitas WP' },
    { accessorKey: 'recipient_name', header: 'Nama' },
    { accessorKey: 'dpp', header: 'Dasar Pengenaan Pajak (Rp)' },
    { accessorKey: 'income_tax', header: 'Pajak Penghasilan (Rp)' },
    { accessorKey: 'tax_facility', header: 'Fasilitas Pajak' }
  ]
})

const columns = computed<TableColumn<BupotRow>[]>(() => [
  ...baseColumns.value,
  ...(activeStatus.value === 'issued'
    ? sptFlagColumns.map(flag => ({ id: flag.value, accessorKey: 'spt_flag', header: flag.label }))
    : []),
  { id: 'actions' }
])

async function refreshAll() {
  await Promise.all([refreshList(), refreshSummary()])
}

function clearFilters() {
  filterMonth.value = undefined
  filterYear.value = undefined
  filterFacility.value = undefined
  filterSptFlag.value = undefined
}

// --- Toolbar & row actions ---------------------------------------------------

async function downloadPdf(slip: BupotRow) {
  try {
    const blob = await apiFetch<Blob>(`${apiBase.value}/${slip.id}/pdf`, { responseType: 'blob' } as never)
    window.open(URL.createObjectURL(blob), '_blank')
  } catch (error) {
    toast.add({
      title: 'Gagal mengunduh BPE',
      description: apiErrorMessage(error),
      color: 'error',
      icon: 'i-lucide-circle-alert'
    })
  }
}

async function cancelSlip(slip: BupotRow) {
  try {
    await apiFetch<BupotRow>(`${apiBase.value}/${slip.id}/cancel`, {
      method: 'POST',
      body: { reason: 'Dibatalkan oleh pemotong' }
    })
    toast.add({
      title: `${config.value.shortLabel} dibatalkan`,
      description: 'Dokumen dipindahkan ke tab Tidak Valid.',
      color: 'warning',
      icon: 'i-lucide-ban'
    })
    await refreshAll()
  } catch (error) {
    toast.add({
      title: `Gagal membatalkan ${config.value.shortLabel}`,
      description: apiErrorMessage(error),
      color: 'error',
      icon: 'i-lucide-circle-alert'
    })
  }
}

async function deleteSelected() {
  const ids = [...selectedIds.value]
  if (!ids.length) return
  let deleted = 0
  for (const id of ids) {
    try {
      await apiFetch(`${apiBase.value}/${id}`, { method: 'DELETE' })
      deleted += 1
    } catch {
      // keep going; report the aggregate below
    }
  }
  toast.add({
    title: `${deleted} dari ${ids.length} ${config.value.shortLabel} dihapus`,
    color: deleted === ids.length ? 'success' : 'warning',
    icon: 'i-lucide-trash-2'
  })
  await refreshAll()
}

// --- Downloads (Monitoring / Bulk Process / template) ------------------------

async function downloadFile(path: string, filename: string) {
  try {
    const blob = await apiFetch<Blob>(path, { responseType: 'blob' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  } catch (error) {
    toast.add({
      title: 'Unduhan gagal',
      description: apiErrorMessage(error),
      color: 'error',
      icon: 'i-lucide-circle-alert'
    })
  }
}

function exportQuery(withStatus?: Bp21Status) {
  const query = new URLSearchParams()
  if (withStatus) query.set('status', withStatus)
  if (filterMonth.value !== undefined) query.set('tax_month', String(filterMonth.value))
  if (filterYear.value) query.set('tax_year', String(filterYear.value))
  const text = query.toString()
  return text ? `?${text}` : ''
}

const monitoringItems = computed<DropdownMenuItem[]>(() => [
  {
    label: 'XML',
    icon: 'i-lucide-file-code',
    onSelect: () => { void downloadFile(`${apiBase.value}/export-xml${exportQuery(activeStatus.value)}`, `${props.module}_export.xml`) }
  },
  {
    label: 'Diterbitkan Masa Pajak',
    icon: 'i-lucide-calendar-check',
    onSelect: () => { void downloadFile(`${apiBase.value}/export-xml${exportQuery('issued')}`, `${props.module}_issued.xml`) }
  },
  {
    label: 'Unduh CSV per Masa',
    icon: 'i-lucide-file-spreadsheet',
    onSelect: () => { void downloadFile(`${apiBase.value}/export-csv${exportQuery(activeStatus.value)}`, `${props.module}_export.csv`) }
  }
])

const bulkProcessItems = computed<DropdownMenuItem[]>(() => [
  {
    label: 'Diterbitkan Masa Pajak',
    icon: 'i-lucide-send',
    disabled: activeStatus.value !== 'draft' || selectedIds.value.size === 0,
    onSelect: () => { issueSelected() }
  },
  {
    label: 'Unduh CSV per Masa',
    icon: 'i-lucide-file-spreadsheet',
    onSelect: () => { void downloadFile(`${apiBase.value}/export-csv${exportQuery(activeStatus.value)}`, `${props.module}_export.csv`) }
  }
])

// --- Import modal -------------------------------------------------------------

const importOpen = ref(false)
const importFile = ref<File | null>(null)
const importing = ref(false)
const importResult = ref<BupotImportData | null>(null)
const importError = ref<string | null>(null)

function openImport() {
  importOpen.value = true
}

function onImportFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  importFile.value = input.files?.[0] ?? null
  importResult.value = null
  importError.value = null
}

async function submitImport() {
  if (!importFile.value) return
  importing.value = true
  importError.value = null
  importResult.value = null
  try {
    const body = new FormData()
    body.append('file', importFile.value)
    importResult.value = await apiFetch<BupotImportData>(`${apiBase.value}/import-xml`, {
      method: 'POST',
      body
    })
    await refreshAll()
  } catch (error) {
    importError.value = apiErrorMessage(error, 'Impor gagal. Periksa format file.')
  } finally {
    importing.value = false
  }
}

function closeImport() {
  importOpen.value = false
  importFile.value = null
  importResult.value = null
  importError.value = null
}

function formatNitku(row: BupotRow): string {
  return row.document_nitku || row.withholder_nitku || '-'
}

function formatTaxType(row: BupotRow): string {
  if (config.value.tableVariant === 'setor') {
    return row.tax_type || row.income_type || '-'
  }
  return row.tax_type || '-'
}

function formatFacility(row: BupotRow): string {
  return config.value.taxFacilityDisplay === 'label'
    ? facilityLabel[row.tax_facility]
    : row.tax_facility
}

function showScoreBadge(row: BupotRow): boolean {
  if (row.score === null) return false
  return config.value.scoreBadgeIssuedOnly ? row.status !== 'draft' : true
}
</script>

<template>
  <div class="bupot-page">
    <div class="bupot-breadcrumb">
      <NuxtLink to="/siswa">Beranda</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <span>eBupot</span>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <strong>{{ config.breadcrumbLabel }}</strong>
    </div>

    <SiswaGuruExamplesCard
      v-if="config.guruExamples"
      :module="config.guruExamples.module"
      :label="config.guruExamples.label"
    />

    <div class="bupot-shell">
      <aside class="bupot-side">
        <div class="bupot-side__identity">
          <strong>{{ auth.user.value?.username || auth.user.value?.tenant_name || '0000000000000000' }}</strong>
          <span>{{ auth.user.value?.full_name }}</span>
        </div>
        <div class="bupot-side__title">
          {{ config.sideTitle }}
        </div>
        <nav class="bupot-side__tabs" :aria-label="`Status ${config.shortLabel}`">
          <button
            v-for="tab in statusTabs"
            :key="tab.value"
            type="button"
            :class="{ active: activeStatus === tab.value }"
            @click="activeStatus = tab.value"
          >
            <span>{{ tab.label }}</span>
            <UBadge color="neutral" variant="subtle">
              {{ summary[tab.value] }}
            </UBadge>
          </button>
        </nav>
      </aside>

      <section class="bupot-main">
        <div class="bupot-main__header">
          <h1>{{ bupotTitle(props.module, activeStatus) }}</h1>
          <div class="bupot-actions">
            <UButton
              v-if="bupotToolbarVisible('create', activeStatus)"
              :to="createPath"
              icon="i-lucide-plus"
              :label="config.createButtonLabel"
              class="bupot-primary-button"
            />
            <UButton
              v-if="bupotToolbarVisible('delete', activeStatus)"
              icon="i-lucide-trash-2"
              label="Hapus"
              color="neutral"
              :disabled="activeStatus !== 'draft' || selectedIds.size === 0"
              @click="() => { void deleteSelected() }"
            />
            <UButton
              v-if="bupotToolbarVisible('issue', activeStatus)"
              icon="i-lucide-send"
              label="Terbitkan"
              color="neutral"
              :disabled="activeStatus !== 'draft' || selectedIds.size === 0"
              @click="() => { issueSelected() }"
            />
            <UButton
              v-if="bupotToolbarVisible('cancel', activeStatus)"
              icon="i-lucide-ban"
              label="Batal"
              color="neutral"
              :loading="cancelling"
              :disabled="selectedIds.size === 0"
              @click="() => { void cancelSelected() }"
            />
            <UDropdownMenu v-if="bupotToolbarVisible('monitoring', activeStatus)" :items="monitoringItems">
              <UButton icon="i-lucide-monitor" label="Monitoring" color="neutral" variant="soft" />
            </UDropdownMenu>
            <UButton
              v-if="config.hasImport && bupotToolbarVisible('import', activeStatus)"
              icon="i-lucide-upload"
              label="Impor data"
              color="neutral"
              variant="soft"
              @click="openImport"
            />
            <UDropdownMenu v-if="bupotToolbarVisible('bulk', activeStatus)" :items="bulkProcessItems">
              <UButton icon="i-lucide-layers" label="Bulk Process" color="neutral" variant="soft" />
            </UDropdownMenu>
            <UButton icon="i-lucide-refresh-cw" color="neutral" variant="soft" @click="() => { void refreshAll() }" />
          </div>
        </div>

        <div class="bupot-toolbar">
          <USelect v-model="filterMonth" :items="monthFilterOptions" class="w-40" />
          <UInput
            v-model="filterYear"
            type="number"
            placeholder="Tahun Pajak"
            class="w-32"
          />
          <USelect
            v-if="config.hasExtraFilters"
            v-model="filterFacility"
            :items="facilityFilterOptions"
            class="w-48"
          />
          <USelect
            v-if="config.hasExtraFilters"
            v-model="filterSptFlag"
            :items="sptFlagFilterOptions"
            class="w-48"
          />
          <UButton
            icon="i-lucide-filter-x"
            color="neutral"
            variant="soft"
            @click="clearFilters"
          />
        </div>

        <div class="bupot-table">
          <UTable
            :data="listData?.items ?? []"
            :columns="columns"
            :loading="listStatus === 'pending'"
          >
            <template #select-cell="{ row }">
              <UCheckbox
                :model-value="selectedIds.has(row.original.id)"
                @update:model-value="toggleSelected(row.original.id)"
              />
            </template>

            <template #tax_month-cell="{ row }">
              <span class="font-medium">{{ formatPeriod(row.original) }}</span>
            </template>

            <template #withholding_number-cell="{ row }">
              <span>{{ row.original.withholding_number || '-' }}</span>
            </template>

            <template #status-cell="{ row }">
              <UBadge :color="statusColor[row.original.status]" variant="subtle">
                {{ statusLabel[row.original.status] }}
              </UBadge>
            </template>

            <template #electronic_signature_status-cell="{ row }">
              <span>{{ electronicSignatureLabel(row.original.electronic_signature_status) }}</span>
            </template>

            <template #document_nitku-cell="{ row }">
              <span>{{ formatNitku(row.original) }}</span>
            </template>

            <template #tax_type-cell="{ row }">
              {{ formatTaxType(row.original) }}
            </template>

            <template #tax_object_code-cell="{ row }">
              <UBadge v-if="config.taxObjectAsBadge" color="neutral" variant="subtle">
                {{ row.original.tax_object_code }}
              </UBadge>
              <span v-else>{{ row.original.tax_object_code }}</span>
            </template>

            <template #gross_income-cell="{ row }">
              Rp {{ formatCurrency(row.original.gross_income ?? row.original.dpp) }}
            </template>

            <template #dpp-cell="{ row }">
              Rp {{ formatCurrency(row.original.dpp) }}
            </template>

            <template #income_tax-cell="{ row }">
              <span :title="`Bruto Rp ${formatCurrency(row.original.gross_income ?? row.original.dpp)} • PPh Rp ${formatCurrency(row.original.income_tax)}`">Rp {{ formatCurrency(row.original.income_tax) }}</span>
            </template>

            <template #tax_facility-cell="{ row }">
              {{ formatFacility(row.original) }}
            </template>

            <template
              v-for="flag in sptFlagColumns"
              :key="flag.value"
              #[`${flag.value}-cell`]="{ row }"
            >
              <UIcon v-if="row.original.spt_flag === flag.value" name="i-lucide-check" />
            </template>

            <template #actions-cell="{ row }">
              <div class="flex justify-end gap-1">
                <UButton
                  v-if="row.original.status === 'draft'"
                  :to="`${createPath}?edit=${row.original.id}`"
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
                  @click="() => { issueSlip(row.original) }"
                />
                <template v-if="row.original.status === 'issued'">
                  <template v-if="config.bpeBeforeCancel">
                    <UButton
                      icon="i-lucide-file-down"
                      label="BPE"
                      size="xs"
                      color="neutral"
                      variant="soft"
                      @click="() => { void downloadPdf(row.original) }"
                    />
                    <UButton
                      v-if="config.rowCancelButton"
                      icon="i-lucide-ban"
                      label="Batal"
                      color="error"
                      variant="soft"
                      size="xs"
                      @click="() => { void cancelSlip(row.original) }"
                    />
                  </template>
                  <template v-else>
                    <UButton
                      v-if="config.rowCancelButton"
                      icon="i-lucide-ban"
                      label="Batal"
                      color="error"
                      variant="soft"
                      size="xs"
                      @click="() => { void cancelSlip(row.original) }"
                    />
                    <UButton
                      icon="i-lucide-file-down"
                      label="BPE"
                      size="xs"
                      color="neutral"
                      variant="soft"
                      @click="() => { void downloadPdf(row.original) }"
                    />
                  </template>
                </template>
                <UBadge
                  v-if="showScoreBadge(row.original)"
                  color="success"
                  variant="subtle"
                >
                  Nilai {{ row.original.score }}
                </UBadge>
              </div>
            </template>

            <template #empty>
              <p class="py-8 text-center text-sm text-muted">
                Tidak ada data yang ditemukan.
              </p>
            </template>
          </UTable>
        </div>

        <div class="bupot-footer">
          <p>Total: {{ listData?.total ?? 0 }} data</p>
          <UPagination
            v-model:page="page"
            :total="listData?.total ?? 0"
            :items-per-page="pageSize"
          />
        </div>
      </section>
    </div>

    <UModal
      v-if="config.hasImport"
      v-model:open="importOpen"
      :title="`Impor data ${config.shortLabel}`"
      description="Unggah file XML sesuai format template."
    >
      <template #body>
        <div class="space-y-4">
          <UAlert
            v-if="importError"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="importError"
          />

          <UFormField label="Pilih File" name="import_file" required>
            <input
              type="file"
              accept=".xml"
              class="bupot-file-input"
              @change="onImportFileChange"
            >
          </UFormField>

          <div class="flex flex-wrap gap-2">
            <UButton
              icon="i-lucide-download"
              label="Unduh Format Data"
              color="neutral"
              variant="soft"
              @click="() => { void downloadFile(`${apiBase}/import-template`, `${props.module}_import_template.xml`) }"
            />
            <UButton
              icon="i-lucide-upload"
              label="Impor"
              :disabled="!importFile"
              :loading="importing"
              @click="() => { void submitImport() }"
            />
            <UButton label="Tutup" color="neutral" variant="ghost" @click="closeImport" />
          </div>

          <div v-if="importResult" class="space-y-2">
            <UAlert
              :color="importResult.failed === 0 ? 'success' : 'warning'"
              variant="subtle"
              :icon="importResult.failed === 0 ? 'i-lucide-check-circle' : 'i-lucide-triangle-alert'"
              :title="`${importResult.imported} baris berhasil, ${importResult.failed} gagal dari ${importResult.total_rows} baris.`"
            />
            <ul class="bupot-import-results">
              <li v-for="item in importResult.results" :key="item.row">
                <UIcon
                  :name="item.success ? 'i-lucide-check' : 'i-lucide-x'"
                  :class="item.success ? 'text-success' : 'text-error'"
                  class="size-4"
                />
                <span>Baris {{ item.row }}: {{ item.success ? `tersimpan (ID ${item.id})` : item.error }}</span>
              </li>
            </ul>
          </div>
        </div>
      </template>
    </UModal>

    <DocumentSignModal v-model:open="signOpen" :loading="issuing" @confirm="confirmSign" />
  </div>
</template>

<style scoped>
.bupot-file-input {
  display: block;
  width: 100%;
  border: 1px solid oklch(0.89 0.014 255);
  border-radius: 0.35rem;
  font-size: 0.85rem;
  padding: 0.5rem;
}

.bupot-import-results {
  display: grid;
  gap: 0.3rem;
  max-height: 12rem;
  overflow-y: auto;
  font-size: 0.83rem;
}

.bupot-import-results li {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
</style>
