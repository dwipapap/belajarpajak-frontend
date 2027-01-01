<script setup lang="ts">
import type { SignerCapacity, TaxReturnRead } from '~/types/api'
import { sptDocumentTitle, sptKindLabel, sptStatusLabel, sptTypeLabel } from '~/utils/spt'
import { formatSptPeriod, isSptTahunan } from '~/utils/sptTahunan'

definePageMeta({ middleware: 'role', roles: ['guru'] })

const route = useRoute()
const auth = useAuth()
const { apiFetch } = useApi()
const toast = useToast()

const sptId = computed(() => Number(route.params.id))

const { data: spt, refresh: refreshSpt, status: sptStatus } = useAsyncData(
  `guru-spt-detail-${sptId.value}`,
  () => apiFetch<TaxReturnRead>(`/api/v1/spt/${sptId.value}`)
)

const isOwnPractice = computed(() => spt.value?.siswa_id === auth.user.value?.id)
const isDraft = computed(() => spt.value?.status === 'draft')
const isAnnual = computed(() => isSptTahunan(spt.value?.return_type))

const signerName = ref('')
const signerNpwp = ref('')
const signerCapacity = ref<SignerCapacity>('wajib_pajak')
const agreed = ref(false)
const signOpen = ref(false)
const signing = ref(false)
const busy = ref(false)
const guruWorkspaceRef = ref<{ savePayload: (silent?: boolean) => Promise<boolean> } | null>(null)

function openSignModal() {
  signOpen.value = true
}

const scoreInput = ref<number | undefined>(undefined)
const feedbackInput = ref('')
const gradingBusy = ref(false)

watch(spt, (v) => {
  signerName.value = v?.signer_name ?? auth.user.value?.full_name ?? ''
  signerNpwp.value = v?.signer_npwp ?? ''
  signerCapacity.value = v?.signer_capacity ?? 'wajib_pajak'
  if (v?.signer_name) agreed.value = true
  scoreInput.value = v?.score ?? undefined
  feedbackInput.value = v?.teacher_feedback ?? ''
}, { immediate: true })

async function downloadSptPdf() {
  if (!spt.value) return
  try {
    const blob = await apiFetch<Blob>(`/api/v1/spt/${spt.value.id}/pdf`, { responseType: 'blob' })
    window.open(URL.createObjectURL(blob), '_blank')
  } catch (error) {
    toast.add({ title: 'Gagal membuka PDF', description: apiErrorMessage(error), color: 'error' })
  }
}

async function savePracticeKonsep() {
  if (!signerName.value.trim() || !agreed.value) {
    toast.add({ title: 'Lengkapi pernyataan', description: 'Centang pernyataan dan isi nama penanda tangan.', color: 'warning' })
    return
  }
  busy.value = true
  try {
    if (isAnnual.value && guruWorkspaceRef.value) {
      const ok = await guruWorkspaceRef.value.savePayload(true)
      if (!ok) return
    }
    await apiFetch(`/api/v1/spt/${sptId.value}/pernyataan`, {
      method: 'POST',
      body: {
        signer_name: signerName.value,
        signer_npwp: signerNpwp.value || null,
        signer_capacity: signerCapacity.value
      }
    })
    toast.add({ title: 'Pernyataan tersimpan', color: 'success' })
    await refreshSpt()
  } catch (error) {
    toast.add({ title: 'Gagal menyimpan', description: apiErrorMessage(error), color: 'error' })
  } finally {
    busy.value = false
  }
}

async function confirmPracticeSign(payload: { kode_otorisasi: string }) {
  signing.value = true
  try {
    const res = await apiFetch<TaxReturnRead>(`/api/v1/spt/${sptId.value}/submit?metode=billing`, {
      method: 'POST',
      body: { passphrase: payload.kode_otorisasi }
    })
    toast.add({
      title: res.status === 'reported' ? 'Simulasi SPT dilaporkan' : 'Kode billing diterbitkan',
      description: res.status === 'reported' ? `BPE ${res.bpe_number ?? ''} diterbitkan.` : 'SPT berstatus Menunggu Pembayaran.',
      color: 'success'
    })
    signOpen.value = false
    await refreshSpt()
  } catch (error) {
    toast.add({ title: 'Gagal melaporkan', description: apiErrorMessage(error), color: 'error' })
  } finally {
    signing.value = false
  }
}

async function saveGrade() {
  if (scoreInput.value === undefined) {
    toast.add({ title: 'Isi skor (0-100)', color: 'warning' })
    return
  }
  gradingBusy.value = true
  try {
    await apiFetch(`/api/v1/spt/${sptId.value}/review`, {
      method: 'PATCH',
      body: { score: scoreInput.value, teacher_feedback: feedbackInput.value || null }
    })
    toast.add({ title: 'Penilaian SPT disimpan', color: 'success', icon: 'i-lucide-check-circle' })
    await refreshSpt()
  } catch (error) {
    toast.add({ title: 'Gagal menyimpan penilaian', description: apiErrorMessage(error), color: 'error' })
  } finally {
    gradingBusy.value = false
  }
}
</script>

<template>
  <div class="bupot-page">
    <div class="bupot-breadcrumb">
      <NuxtLink to="/guru">Beranda</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <NuxtLink to="/guru/spt">SPT</NuxtLink>
      <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      <strong>Detail SPT</strong>
    </div>

    <div v-if="spt" class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div>
          <h1 class="text-base font-extrabold">{{ sptDocumentTitle[spt.return_type] }}</h1>
          <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
            <span>{{ sptTypeLabel[spt.return_type] }} — {{ formatSptPeriod(spt) }}</span>
            <UBadge color="neutral" variant="subtle">{{ sptKindLabel[spt.kind] }}</UBadge>
            <UBadge :color="spt.status === 'reported' ? 'success' : spt.status === 'awaiting_payment' ? 'info' : 'warning'" variant="subtle">
              {{ sptStatusLabel[spt.status] }}
            </UBadge>
            <span v-if="!isOwnPractice">Siswa: <strong>{{ spt.siswa_name || `#${spt.siswa_id}` }}</strong></span>
            <UBadge v-else color="primary" variant="subtle">Simulasi Guru</UBadge>
          </div>
        </div>
        <div class="flex gap-2">
          <UButton to="/guru/spt" icon="i-lucide-arrow-left" color="neutral" variant="soft" label="Kembali" />
          <UButton
            v-if="spt.status !== 'draft' || isAnnual"
            icon="i-lucide-file-text"
            variant="soft"
            label="PDF SPT"
            @click="downloadSptPdf"
          />
        </div>
      </div>

      <!-- Annual OP / Badan Workspace -->
      <LazySptTahunanOpWorkspace
        v-if="spt.return_type === 'pph_op_tahunan'"
        ref="guruWorkspaceRef"
        :spt="spt"
        :readonly="!(isOwnPractice && isDraft)"
        v-model:signer-name="signerName"
        v-model:signer-npwp="signerNpwp"
        v-model:signer-capacity="signerCapacity"
        v-model:agreed="agreed"
        @updated="refreshSpt"
      />
      <LazySptTahunanBadanWorkspace
        v-else-if="spt.return_type === 'pph_badan_tahunan'"
        ref="guruWorkspaceRef"
        :spt="spt"
        :readonly="!(isOwnPractice && isDraft)"
        v-model:signer-name="signerName"
        v-model:signer-npwp="signerNpwp"
        v-model:signer-capacity="signerCapacity"
        v-model:agreed="agreed"
        @updated="refreshSpt"
      />
      <SptIndukPpn
        v-else-if="spt.return_type === 'ppn'"
        :spt="spt"
        v-model:signer-name="signerName"
        v-model:signer-npwp="signerNpwp"
        v-model:signer-capacity="signerCapacity"
        v-model:agreed="agreed"
      />
      <SptIndukPph
        v-else
        :spt="spt"
        v-model:signer-name="signerName"
        v-model:signer-npwp="signerNpwp"
        v-model:signer-capacity="signerCapacity"
        v-model:agreed="agreed"
      />

      <!-- Guru practice submit controls -->
      <div v-if="isOwnPractice && isDraft" class="flex flex-wrap items-center justify-end gap-2 rounded-lg border border-slate-200 bg-white p-4">
        <UButton icon="i-lucide-save" label="Simpan Pernyataan" color="neutral" variant="soft" :loading="busy" @click="savePracticeKonsep" />
        <UButton icon="i-lucide-send" label="Bayar dan Lapor (Simulasi)" color="success" :disabled="!spt.signer_name" @click="openSignModal" />
      </div>

      <!-- Guru grading box for student SPT -->
      <div v-if="!isOwnPractice" class="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
        <h2 class="mb-3 text-sm font-bold text-emerald-950">Penilaian Guru</h2>
        <div class="grid gap-3 md:grid-cols-3">
          <UFormField label="Skor (0–100)" required>
            <UInputNumber v-model="scoreInput" :min="0" :max="100" class="w-full" />
          </UFormField>
          <UFormField label="Umpan Balik untuk Siswa" class="md:col-span-2">
            <UTextarea v-model="feedbackInput" :rows="2" class="w-full" placeholder="Catatan pemeriksaan Induk, Lampiran, dan rekonsiliasi fiskal..." />
          </UFormField>
        </div>
        <div class="mt-3 flex justify-end">
          <UButton icon="i-lucide-check" label="Simpan Penilaian" color="success" :loading="gradingBusy" @click="saveGrade" />
        </div>
      </div>
    </div>

    <div v-else-if="sptStatus === 'pending'" class="py-16 text-center text-sm text-muted">Memuat detail SPT...</div>

    <DocumentSignModal v-model:open="signOpen" :loading="signing" use-account-password @confirm="confirmPracticeSign" />
  </div>
</template>
