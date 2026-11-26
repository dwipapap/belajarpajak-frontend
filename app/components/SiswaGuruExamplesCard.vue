<script setup lang="ts">
import type { Bp21Read } from '~/types/api'

const props = defineProps<{
  module: 'bp21' | 'bpmp'
  label: string
}>()

const { apiFetch } = useApi()
const toast = useToast()

const { data: examples } = useAsyncData(
  `siswa-${props.module}-guru-examples`,
  () => apiFetch<Bp21Read[]>(`/api/v1/${props.module}/guru-examples`),
  { default: () => [] as Bp21Read[] }
)

async function openPdf(slip: Bp21Read) {
  try {
    const blob = await apiFetch<Blob>(`/api/v1/${props.module}/${slip.id}/pdf`, { responseType: 'blob' } as never)
    window.open(URL.createObjectURL(blob), '_blank')
  } catch (error) {
    toast.add({
      title: 'Gagal membuka PDF contoh guru',
      description: apiErrorMessage(error),
      color: 'error',
      icon: 'i-lucide-circle-alert'
    })
  }
}
</script>

<template>
  <UCard v-if="examples.length > 0" class="mb-4 border-primary/20 bg-primary/5">
    <template #header>
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-graduation-cap" class="size-5 text-primary" />
          <div>
            <h2 class="text-sm font-semibold">Contoh {{ props.label }} dari Guru ({{ examples.length }})</h2>
            <p class="text-xs text-muted">Referensi bukti potong yang dibagikan guru ke kelas Anda (hanya baca).</p>
          </div>
        </div>
      </div>
    </template>

    <div class="divide-y divide-default">
      <div
        v-for="item in examples"
        :key="item.id"
        class="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
      >
        <div class="min-w-0 space-y-0.5">
          <div class="flex flex-wrap items-center gap-2 text-sm font-medium">
            <span>{{ item.withholding_number || `#${item.id}` }}</span>
            <UBadge color="primary" variant="subtle" size="xs">
              {{ formatPeriod(item) }}
            </UBadge>
            <span class="text-xs text-muted">oleh {{ item.siswa_name || 'Guru' }}</span>
          </div>
          <p class="text-xs text-muted">
            Penerima: <strong>{{ item.recipient_name }}</strong> · Objek: {{ item.tax_object_code }}
            · DPP: Rp {{ formatCurrency(item.dpp) }} · Tarif: {{ item.rate_percent }}% · PPh: <strong>Rp {{ formatCurrency(item.income_tax) }}</strong>
          </p>
        </div>
        <UButton
          icon="i-lucide-file-down"
          label="Lihat PDF"
          size="xs"
          color="primary"
          variant="soft"
          @click="openPdf(item)"
        />
      </div>
    </div>
  </UCard>
</template>
