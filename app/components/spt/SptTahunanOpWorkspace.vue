<script setup lang="ts">
import type { SignerCapacity, SptPrepopulateResult, TaxReturnRead } from '~/types/api'
import { signerCapacityOptions } from '~/utils/spt'
import {
  OP_HARTA_KELOMPOK_OPTIONS,
  OP_KAS_CODE_OPTIONS,
  OP_METODE_OPTIONS,
  OP_SEKTOR_PEMBUKUAN_OPTIONS,
  OP_SUAMI_ISTRI_OPTIONS,
  OP_SUMBER_OPTIONS,
  PTKP_OPTIONS
} from '~/utils/sptTahunan'

const props = defineProps<{
  spt: TaxReturnRead
  readonly?: boolean
}>()

const emit = defineEmits<{
  updated: []
}>()

const signerName = defineModel<string>('signerName', { default: '' })
const signerNpwp = defineModel<string>('signerNpwp', { default: '' })
const signerCapacity = defineModel<SignerCapacity>('signerCapacity', { default: 'wajib_pajak' })
const agreed = defineModel<boolean>('agreed', { default: false })

const { apiFetch } = useApi()
const toast = useToast()

const activeTab = ref<string>('induk')
const saving = ref(false)
const prepopBusy = ref(false)
const dirty = ref(false)

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function clonePayload(raw: Record<string, any> | null | undefined) {
  const base = raw ? JSON.parse(JSON.stringify(raw)) : {}
  return {
    header: {
      jenis_periode: 'tahunan',
      npwp_nik: '',
      nama_wp: '',
      sumber_penghasilan: 'pekerjaan',
      metode_pembukuan: 'pencatatan',
      status_suami_istri: 'KK',
      ptkp_status: 'TK/0',
      npwp_pasangan: '',
      ...(base.header || {})
    },
    triggers: {
      ada_pekerjaan: true,
      ada_usaha_bebas: false,
      menggunakan_umkm: false,
      menggunakan_nppn: false,
      sektor_pembukuan: 'dagang',
      ada_penghasilan_dn_lainnya: false,
      ada_penghasilan_ln: false,
      ada_pph_final: false,
      ada_non_objek: false,
      ada_penyusutan: false,
      ada_biaya_tertentu: false,
      ada_kompensasi_rugi: false,
      ada_zakat: false,
      ada_pengurang_pph: false,
      hitung_pph25_sendiri: false,
      adalah_oppt: false,
      ...(base.triggers || {})
    },
    l1_harta: Array.isArray(base.l1_harta) ? base.l1_harta : [],
    l1_utang: Array.isArray(base.l1_utang) ? base.l1_utang : [],
    l1_keluarga: Array.isArray(base.l1_keluarga) ? base.l1_keluarga : [],
    l1_pekerjaan: Array.isArray(base.l1_pekerjaan) ? base.l1_pekerjaan : [],
    l1_bukti_potong: Array.isArray(base.l1_bukti_potong) ? base.l1_bukti_potong : [],
    l2_final: Array.isArray(base.l2_final) ? base.l2_final : [],
    l2_non_objek: Array.isArray(base.l2_non_objek) ? base.l2_non_objek : [],
    l2_luar_negeri: Array.isArray(base.l2_luar_negeri) ? base.l2_luar_negeri : [],
    l3a_pembukuan: Array.isArray(base.l3a_pembukuan) ? base.l3a_pembukuan : [],
    l3a_nppn: Array.isArray(base.l3a_nppn) ? base.l3a_nppn : [],
    l3a_dn_lainnya: Array.isArray(base.l3a_dn_lainnya) ? base.l3a_dn_lainnya : [],
    l3b_umkm: Array.isArray(base.l3b_umkm) && base.l3b_umkm.length === 12
      ? base.l3b_umkm
      : Array.from({ length: 12 }, (_, i) => ({ bulan: i + 1, peredaran_bruto: 0, pph_final_dibayar: 0 })),
    l3c_penyusutan: Array.isArray(base.l3c_penyusutan) ? base.l3c_penyusutan : [],
    l3d_biaya_tertentu: {
      biaya_entertainment: 0,
      biaya_promosi: 0,
      piutang_tak_tertagih: 0,
      catatan: '',
      ...(base.l3d_biaya_tertentu || {})
    },
    l4a_pph25: {
      penghasilan_neto_teratur: 0,
      kompensasi_rugi: 0,
      omzet_oppt_bulanan: 0,
      ...(base.l4a_pph25 || {})
    },
    l4b_ph_mt: {
      penghasilan_neto_pasangan: 0,
      zakat_pasangan: 0,
      ...(base.l4b_ph_mt || {})
    },
    l5_kompensasi_rugi: Array.isArray(base.l5_kompensasi_rugi) ? base.l5_kompensasi_rugi : [],
    l5_zakat: Array.isArray(base.l5_zakat) ? base.l5_zakat : [],
    l5_pengurang_pph: Array.isArray(base.l5_pengurang_pph) ? base.l5_pengurang_pph : [],
    kredit_pph25: {
      angsuran_pph25_dibayar: 0,
      stp_pokok_pph25: 0,
      ...(base.kredit_pph25 || {})
    },
    lebih_bayar: {
      opsi_restitusi: 'pengembalian_pendahuluan',
      nama_bank: '',
      nomor_rekening: '',
      nama_pemilik_rekening: '',
      ...(base.lebih_bayar || {})
    },
    pembetulan_pph_sebelumnya: Number(base.pembetulan_pph_sebelumnya || 0),
    pernyataan_transaksi: {
      ada_hubungan_istimewa: false,
      ada_utang_luar_negeri: false,
      catatan: '',
      ...(base.pernyataan_transaksi || {})
    },
    lampiran_tambahan: {
      checklist: [],
      catatan: '',
      ...(base.lampiran_tambahan || {})
    },
    calculated: base.calculated || {}
  }
}

const form = ref(clonePayload(props.spt.payload))

watch(
  () => props.spt.payload,
  (val) => {
    form.value = clonePayload(val)
    dirty.value = false
  }
)

watch(form, () => {
  dirty.value = true
}, { deep: true })

const calc = computed(() => form.value.calculated || {})
const isReadonly = computed(() => props.readonly || props.spt.status !== 'draft')

// Dynamic Coretax Induk-first tabs
const visibleTabs = computed(() => {
  const t = form.value.triggers
  const tabs: { value: string, label: string, badge?: string }[] = [
    { value: 'induk', label: 'INDUK' },
    { value: 'l1', label: 'L-1 (Harta, Utang, Keluarga, Pekerjaan)' }
  ]
  if (t.ada_pph_final || t.ada_non_objek || t.ada_penghasilan_ln) {
    tabs.push({ value: 'l2', label: 'L-2 (Final, Non-Objek, LN)' })
  }
  if (t.ada_usaha_bebas || t.ada_penghasilan_dn_lainnya || t.ada_penyusutan || t.ada_biaya_tertentu) {
    tabs.push({ value: 'l3', label: 'L-3 (Usaha, UMKM, NPPN)' })
  }
  if (t.hitung_pph25_sendiri || t.adalah_oppt || form.value.header.status_suami_istri === 'PH' || form.value.header.status_suami_istri === 'MT') {
    tabs.push({ value: 'l4', label: 'L-4 (PPh 25 & PH/MT)' })
  }
  if (t.ada_kompensasi_rugi || t.ada_zakat || t.ada_pengurang_pph) {
    tabs.push({ value: 'l5', label: 'L-5 (Rugi, Zakat, Pengurang)' })
  }
  return tabs
})

watch(visibleTabs, (tabs) => {
  if (!tabs.some(t => t.value === activeTab.value)) {
    activeTab.value = 'induk'
  }
})

async function savePayload(silent = false) {
  if (isReadonly.value) return true
  saving.value = true
  try {
    const updated = await apiFetch<TaxReturnRead>(`/api/v1/spt/${props.spt.id}/payload`, {
      method: 'PATCH',
      body: { payload: form.value }
    })
    form.value = clonePayload(updated.payload)
    dirty.value = false
    if (!silent) {
      toast.add({
        title: 'Isian SPT OP tersimpan & dihitung ulang',
        color: 'success',
        icon: 'i-lucide-check-circle'
      })
    }
    emit('updated')
    return true
  } catch (error) {
    toast.add({ title: 'Gagal menyimpan SPT OP', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
    return false
  } finally {
    saving.value = false
  }
}

async function prepopulate() {
  if (isReadonly.value) return
  prepopBusy.value = true
  try {
    // Save current edits first so prepopulate merges cleanly
    await apiFetch(`/api/v1/spt/${props.spt.id}/payload`, {
      method: 'PATCH',
      body: { payload: form.value }
    })
    const res = await apiFetch<SptPrepopulateResult>(`/api/v1/spt/${props.spt.id}/prepopulate`, {
      method: 'POST'
    })
    form.value = clonePayload(res.tax_return.payload)
    dirty.value = false
    toast.add({
      title: 'Prepopulate selesai',
      description: res.notes.join(' '),
      color: 'info',
      icon: 'i-lucide-download-cloud'
    })
    emit('updated')
  } catch (error) {
    toast.add({ title: 'Gagal menarik data prepopulate', description: apiErrorMessage(error), color: 'error' })
  } finally {
    prepopBusy.value = false
  }
}

defineExpose({ savePayload })

// Row helpers
function addHarta() {
  form.value.l1_harta.push({
    kelompok: 'kas',
    kode: '0102',
    nama_harta: '',
    tahun_perolehan: props.spt.tax_year,
    harga_perolehan: 0,
    nilai_saat_ini: 0,
    nomor_akun: '',
    nama_institusi: '',
    keterangan: ''
  })
}

function addUtang() {
  form.value.l1_utang.push({
    kode: '101',
    nik_npwp_kreditur: '',
    nama_kreditur: '',
    negara: 'Indonesia',
    tahun_pinjam: props.spt.tax_year,
    saldo_akhir: 0,
    keterangan: ''
  })
}

function addKeluarga() {
  form.value.l1_keluarga.push({ nik: '', nama: '', hubungan: 'Anak', pekerjaan: '-' })
}

function addPekerjaan() {
  form.value.l1_pekerjaan.push({
    npwp_pemberi_kerja: '',
    nama_pemberi_kerja: '',
    penghasilan_bruto: 0,
    pengurang: 0,
    penghasilan_neto: 0,
    source_slip_id: null
  })
}

function addBuktiPotong() {
  form.value.l1_bukti_potong.push({
    npwp_pemotong: '',
    nama_pemotong: '',
    nomor_bukti: '',
    tanggal_bukti: `${props.spt.tax_year}-12-31`,
    jenis_pajak: 'PPh Pasal 21',
    pph_dipotong: 0,
    source_slip_id: null
  })
}

function addFinal() {
  form.value.l2_final.push({ jenis_penghasilan: 'Bunga Deposito / Tabungan', dasar_pengenaan: 0, pph_terutang: 0, keterangan: '' })
}

function addNonObjek() {
  form.value.l2_non_objek.push({ jenis_penghasilan: 'Warisan / Hibah', jumlah: 0, keterangan: '' })
}

function addLuarNegeri() {
  form.value.l2_luar_negeri.push({ negara: '', jenis_penghasilan: '', penghasilan_neto: 0, pph_dibayar_ln: 0, kredit_pajak_maks: 0 })
}

function addPembukuanRow() {
  form.value.l3a_pembukuan.push({
    kode_akun: '4001',
    nama_akun: '',
    kategori: 'pendapatan',
    nilai_komersial: 0,
    koreksi_positif: 0,
    koreksi_negatif: 0,
    kode_koreksi: ''
  })
}

function addNppn() {
  form.value.l3a_nppn.push({ nama_usaha: '', klu: '', peredaran_bruto: 0, persen_norma: 50 })
}

function addDnLainnya() {
  form.value.l3a_dn_lainnya.push({ jenis: 'Royalti / Sewa / Hadiah', jumlah: 0, keterangan: '' })
}

function addPenyusutan() {
  form.value.l3c_penyusutan.push({
    nama_harta: '',
    kelompok: 'kel_1',
    tahun_perolehan: props.spt.tax_year,
    harga_perolehan: 0,
    metode: 'GL',
    penyusutan_fiskal: 0,
    nilai_sisa_buku: 0
  })
}

function addRugi() {
  form.value.l5_kompensasi_rugi.push({ tahun_rugi: props.spt.tax_year - 1, jumlah_rugi: 0, sudah_dikompensasi: 0, kompensasi_tahun_ini: 0 })
}

function addZakat() {
  form.value.l5_zakat.push({ nama_lembaga: 'BAZNAS', npwp_lembaga: '', tanggal: `${props.spt.tax_year}-12-01`, jumlah: 0 })
}

function addPengurangPph() {
  form.value.l5_pengurang_pph.push({ uraian: '', jumlah: 0 })
}

function money(val: number | undefined | null) {
  return formatCurrency(Number(val) || 0)
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- Top action & live summary strip -->
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50/60 p-3.5">
      <div class="flex flex-wrap items-center gap-4 text-xs">
        <div>
          <span class="block text-muted">Penghasilan Neto</span>
          <strong class="text-sm">Rp {{ money(calc.total_penghasilan_neto) }}</strong>
        </div>
        <div>
          <span class="block text-muted">PTKP ({{ form.header.ptkp_status }})</span>
          <strong class="text-sm">Rp {{ money(calc.ptkp) }}</strong>
        </div>
        <div>
          <span class="block text-muted">PKP</span>
          <strong class="text-sm">Rp {{ money(calc.pkp) }}</strong>
        </div>
        <div>
          <span class="block text-muted">PPh Terutang</span>
          <strong class="text-sm">Rp {{ money(calc.pph_terutang) }}</strong>
        </div>
        <div>
          <span class="block text-muted">Kredit Pajak</span>
          <strong class="text-sm">Rp {{ money(calc.total_kredit_pajak) }}</strong>
        </div>
        <div>
          <span class="block text-muted">Status Akhir</span>
          <UBadge v-if="(calc.pph_kurang_bayar ?? 0) > 0" color="warning" variant="solid">
            Kurang Bayar (PPh 29): Rp {{ money(calc.pph_kurang_bayar) }}
          </UBadge>
          <UBadge v-else-if="(calc.pph_lebih_bayar ?? 0) > 0" color="info" variant="solid">
            Lebih Bayar (PPh 28A): Rp {{ money(calc.pph_lebih_bayar) }}
          </UBadge>
          <UBadge v-else color="success" variant="solid">NIHIL</UBadge>
        </div>
      </div>
      <div v-if="!isReadonly" class="flex flex-wrap gap-2">
        <UButton
          icon="i-lucide-download-cloud"
          size="xs"
          color="info"
          variant="soft"
          label="Prepopulate Bukti Potong & Billing"
          :loading="prepopBusy"
          @click="prepopulate"
        />
        <UButton
          icon="i-lucide-calculator"
          size="xs"
          :color="dirty ? 'primary' : 'neutral'"
          :variant="dirty ? 'solid' : 'soft'"
          label="Simpan & Hitung Ulang"
          :loading="saving"
          @click="() => { void savePayload(false) }"
        />
      </div>
    </div>

    <!-- Dynamic Induk-first Tabs -->
    <nav class="flex flex-wrap gap-1.5" aria-label="Tab SPT Tahunan OP">
      <button
        v-for="tab in visibleTabs"
        :key="tab.value"
        type="button"
        class="rounded-md border px-3.5 py-2 text-xs font-bold transition"
        :class="activeTab === tab.value
          ? 'border-blue-600 bg-blue-600 text-white'
          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'"
        @click="activeTab = tab.value"
      >
        {{ tab.label }}
      </button>
    </nav>

    <!-- ===================== INDUK ===================== -->
    <template v-if="activeTab === 'induk'">
      <UAlert
        color="info"
        variant="subtle"
        icon="i-lucide-info"
        title="Alur Coretax (Induk-First — PER-11/PJ/2025)"
        description="Isi Formulir Induk dari atas ke bawah. Jawaban Ya/Tidak di Bagian B, C, dan H akan otomatis memunculkan tab Lampiran (L-1 s.d. L-5) di atas. Klik 'Simpan & Hitung Ulang' setiap kali mengubah angka agar PKP & PPh Terutang diperbarui."
      />

      <!-- Bagian A -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold text-slate-800">Bagian A — Identitas Wajib Pajak</h2>
        <div class="grid gap-3 md:grid-cols-3">
          <UFormField label="NIK / NPWP 16 Digit">
            <UInput v-model="form.header.npwp_nik" :disabled="isReadonly" placeholder="16 digit NIK/NPWP" class="w-full" />
          </UFormField>
          <UFormField label="Nama Wajib Pajak">
            <UInput v-model="form.header.nama_wp" :disabled="isReadonly" class="w-full" />
          </UFormField>
          <UFormField label="Sumber Penghasilan">
            <USelect v-model="form.header.sumber_penghasilan" :items="OP_SUMBER_OPTIONS" :disabled="isReadonly" class="w-full" />
          </UFormField>
          <UFormField label="Metode Pembukuan / Pencatatan">
            <USelect v-model="form.header.metode_pembukuan" :items="OP_METODE_OPTIONS" :disabled="isReadonly" class="w-full" />
          </UFormField>
          <UFormField label="Status Kewajiban Suami-Istri">
            <USelect v-model="form.header.status_suami_istri" :items="OP_SUAMI_ISTRI_OPTIONS" :disabled="isReadonly" class="w-full" />
          </UFormField>
          <UFormField label="Status PTKP">
            <USelect v-model="form.header.ptkp_status" :items="PTKP_OPTIONS" :disabled="isReadonly" class="w-full" />
          </UFormField>
          <UFormField v-if="form.header.status_suami_istri === 'PH' || form.header.status_suami_istri === 'MT'" label="NPWP / NIK Suami atau Istri">
            <UInput v-model="form.header.npwp_pasangan" :disabled="isReadonly" placeholder="16 digit" class="w-full" />
          </UFormField>
        </div>
      </section>

      <!-- Bagian B -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold text-slate-800">Bagian B — Ikhtisar Penghasilan Neto (Pertanyaan Pemicu Lampiran)</h2>
        <div class="flex flex-col gap-2.5 text-sm">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-slate-200 pb-2">
            <UCheckbox v-model="form.triggers.ada_pekerjaan" :disabled="isReadonly" label="1.a Apakah Anda menerima penghasilan dalam negeri dari pekerjaan?" />
            <div class="flex items-center gap-2">
              <button
                v-if="form.triggers.ada_pekerjaan"
                type="button"
                class="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800 hover:bg-sky-200"
                @click="activeTab = 'l1'"
              >
                <UIcon name="i-lucide-info" class="size-3.5" />
                Ya, silakan mengisi Lampiran L-1 Bagian D &amp; E
              </button>
              <span v-else class="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                Tidak, silakan lanjut pertanyaan berikutnya
              </span>
              <strong class="font-mono text-xs">Rp {{ money(calc.neto_pekerjaan) }}</strong>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-slate-200 pb-2">
            <UCheckbox v-model="form.triggers.ada_usaha_bebas" :disabled="isReadonly" label="1.b.1 Apakah Anda menerima penghasilan dalam negeri dari usaha dan/atau pekerjaan bebas?" />
            <div class="flex items-center gap-2">
              <button
                v-if="form.triggers.ada_usaha_bebas"
                type="button"
                class="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800 hover:bg-sky-200"
                @click="activeTab = 'l3'"
              >
                <UIcon name="i-lucide-info" class="size-3.5" />
                Ya, silakan mengisi Lampiran L-3
              </button>
              <span v-else class="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                Tidak, silakan lanjut pertanyaan berikutnya
              </span>
              <strong class="font-mono text-xs">Rp {{ money(calc.neto_usaha_bebas) }}</strong>
            </div>
          </div>

          <div v-if="form.triggers.ada_usaha_bebas" class="ml-6 flex flex-col gap-2 rounded bg-slate-50 p-3">
            <UCheckbox v-model="form.triggers.menggunakan_umkm" :disabled="isReadonly" label="1.b.2 Termasuk WP OP UMKM PP 55/2022 (PPh Final 0,5%, bebas pajak omzet s.d. Rp500 jt)? → L-3B" />
            <UCheckbox v-model="form.triggers.menggunakan_nppn" :disabled="isReadonly" label="1.b.3 Menggunakan Norma Penghitungan Penghasilan Neto (NPPN)? → L-3A-4" />
            <div v-if="!form.triggers.menggunakan_nppn && form.header.metode_pembukuan === 'pembukuan'" class="flex items-center gap-3">
              <span class="text-xs font-medium">1.b.4 Sektor Pembukuan:</span>
              <USelect v-model="form.triggers.sektor_pembukuan" :items="OP_SEKTOR_PEMBUKUAN_OPTIONS" :disabled="isReadonly" size="xs" class="w-52" />
            </div>
            <UCheckbox v-model="form.triggers.ada_penyusutan" :disabled="isReadonly" label="Membebankan penyusutan / amortisasi fiskal? → L-3C" />
            <UCheckbox v-model="form.triggers.ada_biaya_tertentu" :disabled="isReadonly" label="Memiliki biaya entertainment / promosi / piutang tak tertagih? → L-3D" />
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-slate-200 pb-2">
            <UCheckbox v-model="form.triggers.ada_penghasilan_dn_lainnya" :disabled="isReadonly" label="1.c Apakah Anda menerima penghasilan dalam negeri lainnya (royalti, sewa, hadiah)?" />
            <div class="flex items-center gap-2">
              <button
                v-if="form.triggers.ada_penghasilan_dn_lainnya"
                type="button"
                class="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800 hover:bg-sky-200"
                @click="activeTab = 'l3'"
              >
                <UIcon name="i-lucide-info" class="size-3.5" />
                Ya, silakan mengisi Lampiran L-3A-4 Bagian B
              </button>
              <span v-else class="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                Tidak, silakan lanjut pertanyaan berikutnya
              </span>
              <strong class="font-mono text-xs">Rp {{ money(calc.neto_dn_lainnya) }}</strong>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-slate-200 pb-2">
            <UCheckbox v-model="form.triggers.ada_penghasilan_ln" :disabled="isReadonly" label="1.d Apakah Anda menerima penghasilan dari luar negeri?" />
            <div class="flex items-center gap-2">
              <button
                v-if="form.triggers.ada_penghasilan_ln"
                type="button"
                class="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800 hover:bg-sky-200"
                @click="activeTab = 'l2'"
              >
                <UIcon name="i-lucide-info" class="size-3.5" />
                Ya, silakan mengisi Lampiran L-2 Bagian C
              </button>
              <span v-else class="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                Tidak, silakan lanjut pertanyaan berikutnya
              </span>
              <strong class="font-mono text-xs">Rp {{ money(calc.neto_luar_negeri) }}</strong>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-slate-200 pb-2">
            <UCheckbox v-model="form.triggers.ada_pph_final" :disabled="isReadonly" label="Apakah Anda memiliki penghasilan dikenakan PPh Final (termasuk Istri 1 Pemberi Kerja)?" />
            <div class="flex items-center gap-2">
              <button
                v-if="form.triggers.ada_pph_final"
                type="button"
                class="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800 hover:bg-sky-200"
                @click="activeTab = 'l2'"
              >
                <UIcon name="i-lucide-info" class="size-3.5" />
                Ya, silakan mengisi Lampiran L-2 Bagian A
              </button>
              <span v-else class="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                Tidak, silakan lanjut pertanyaan berikutnya
              </span>
              <strong class="font-mono text-xs">DPP Rp {{ money(calc.total_final_dpp) }}</strong>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2">
            <UCheckbox v-model="form.triggers.ada_non_objek" :disabled="isReadonly" label="Apakah Anda memiliki penghasilan tidak termasuk objek pajak (warisan, hibah, bantuan)?" />
            <div class="flex items-center gap-2">
              <button
                v-if="form.triggers.ada_non_objek"
                type="button"
                class="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800 hover:bg-sky-200"
                @click="activeTab = 'l2'"
              >
                <UIcon name="i-lucide-info" class="size-3.5" />
                Ya, silakan mengisi Lampiran L-2 Bagian B
              </button>
              <span v-else class="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                Tidak, silakan lanjut pertanyaan berikutnya
              </span>
              <strong class="font-mono text-xs">Rp {{ money(calc.total_non_objek) }}</strong>
            </div>
          </div>
        </div>
      </section>

      <!-- Bagian C -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold text-slate-800">Bagian C — Penghitungan PPh Terutang</h2>
        <div class="mb-3 flex flex-wrap gap-4">
          <UCheckbox v-model="form.triggers.ada_kompensasi_rugi" :disabled="isReadonly" label="Kompensasi Kerugian Fiskal (L-5A)" />
          <UCheckbox v-model="form.triggers.ada_zakat" :disabled="isReadonly" label="Zakat / Sumbangan Keagamaan Wajib (L-5B)" />
          <UCheckbox v-model="form.triggers.ada_pengurang_pph" :disabled="isReadonly" label="Pengurang PPh Terutang (L-5C)" />
        </div>
        <div class="grid gap-2 text-sm md:grid-cols-2">
          <div class="flex justify-between border-b border-dashed border-slate-200 py-1"><span>Jumlah Penghasilan Neto</span><strong>Rp {{ money(calc.total_penghasilan_neto) }}</strong></div>
          <div class="flex justify-between border-b border-dashed border-slate-200 py-1"><span>Zakat / Sumbangan Wajib (L-5B)</span><strong>Rp {{ money(calc.zakat_total) }}</strong></div>
          <div class="flex justify-between border-b border-dashed border-slate-200 py-1"><span>Kompensasi Kerugian Fiskal (L-5A)</span><strong>Rp {{ money(calc.kompensasi_rugi) }}</strong></div>
          <div class="flex justify-between border-b border-dashed border-slate-200 py-1"><span>PTKP ({{ form.header.ptkp_status }})</span><strong>Rp {{ money(calc.ptkp) }}</strong></div>
          <div class="flex justify-between border-b border-dashed border-slate-200 py-1"><span>Penghasilan Kena Pajak (PKP — Dibulatkan Ribuan)</span><strong>Rp {{ money(calc.pkp) }}</strong></div>
          <div class="flex justify-between border-b border-dashed border-slate-200 py-1 text-blue-800"><span>PPh Terutang (Pasal 17 UU HPP)</span><strong>Rp {{ money(calc.pph_terutang) }}</strong></div>
        </div>
        <div v-if="(calc.bracket_breakdown || []).length" class="mt-3 rounded bg-slate-50 p-2.5 text-xs">
          <strong class="mb-1 block text-slate-700">Rincian Lapisan Tarif Progresif Pasal 17 UU HPP:</strong>
          <div v-for="(b, idx) in calc.bracket_breakdown" :key="idx" class="flex justify-between py-0.5">
            <span>Lapisan {{ Number(idx) + 1 }} ({{ b.tarif_persen }}% × Rp {{ money(b.pkp_lapisan) }})</span>
            <strong>Rp {{ money(b.pph_lapisan) }}</strong>
          </div>
        </div>
      </section>

      <!-- Bagian D & E & G -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold text-slate-800">Bagian D, E, F &amp; G — Kredit Pajak &amp; PPh Kurang / Lebih Bayar</h2>
        <div class="grid gap-3 md:grid-cols-3">
          <UFormField label="Kredit Pajak Bukti Potong (L-1E)">
            <UInput :model-value="`Rp ${money(calc.kredit_bukti_potong)}`" disabled class="w-full" />
          </UFormField>
          <UFormField label="Angsuran PPh Pasal 25 Dibayar Sendiri">
            <UInputNumber v-model="form.kredit_pph25.angsuran_pph25_dibayar" :min="0" :disabled="isReadonly" class="w-full" />
          </UFormField>
          <UFormField label="STP Pokok PPh Pasal 25">
            <UInputNumber v-model="form.kredit_pph25.stp_pokok_pph25" :min="0" :disabled="isReadonly" class="w-full" />
          </UFormField>
          <UFormField v-if="spt.kind === 'pembetulan'" label="Bagian F: PPh Dibayar pada SPT Normal/Sebelumnya">
            <UInputNumber v-model="form.pembetulan_pph_sebelumnya" :min="0" :disabled="isReadonly" class="w-full" />
          </UFormField>
        </div>

        <div v-if="(calc.pph_lebih_bayar ?? 0) > 0" class="mt-4 rounded border border-sky-200 bg-sky-50/70 p-3">
          <h3 class="mb-2 text-xs font-bold text-sky-900">Bagian G — Permohonan Pengembalian PPh Lebih Bayar (Rp {{ money(calc.pph_lebih_bayar) }})</h3>
          <div class="grid gap-3 md:grid-cols-3">
            <UFormField label="Metode Pengembalian">
              <USelect
                v-model="form.lebih_bayar.opsi_restitusi"
                :items="[
                  { label: 'Pengembalian Pendahuluan (Pasal 17D/17C)', value: 'pengembalian_pendahuluan' },
                  { label: 'Restitusi melalui Pemeriksaan (Pasal 17B)', value: 'pemeriksaan' }
                ]"
                :disabled="isReadonly"
                class="w-full"
              />
            </UFormField>
            <UFormField label="Nama Bank">
              <UInput v-model="form.lebih_bayar.nama_bank" :disabled="isReadonly" placeholder="mis. Bank Mandiri" class="w-full" />
            </UFormField>
            <UFormField label="Nomor Rekening">
              <UInput v-model="form.lebih_bayar.nomor_rekening" :disabled="isReadonly" class="w-full" />
            </UFormField>
          </div>
        </div>
      </section>

      <!-- Bagian H & I -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold text-slate-800">Bagian H &amp; I — Angsuran PPh Pasal 25 &amp; Pernyataan Transaksi</h2>
        <div class="flex flex-col gap-2">
          <UCheckbox v-model="form.triggers.adalah_oppt" :disabled="isReadonly" label="Pengusaha Tertentu (OPPT — Angsuran 0,75% per bulan per TKU) → L-4A" />
          <UCheckbox v-model="form.triggers.hitung_pph25_sendiri" :disabled="isReadonly" label="Menyusun Perhitungan Tersendiri Angsuran PPh Pasal 25 Tahun Berikutnya (1/12) → L-4A" />
          <p class="text-xs text-muted">Estimasi Angsuran PPh Pasal 25 Tahun Berikutnya: <strong>Rp {{ money(calc.angsuran_pph25_berikutnya) }}/bulan</strong></p>
        </div>
      </section>

      <!-- Pernyataan -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold text-slate-800">Pernyataan dan Tanda Tangan</h2>
        <div class="flex flex-col gap-3">
          <UCheckbox
            v-model="agreed"
            :disabled="isReadonly"
            label="Dengan menyadari sepenuhnya akan segala akibatnya termasuk sanksi-sanksi sesuai ketentuan perundang-undangan yang berlaku, saya menyatakan bahwa apa yang telah saya beritahukan di atas beserta lampiran-lampirannya adalah benar, lengkap, dan jelas."
          />
          <UFormField label="Kapasitas Penanda Tangan" required>
            <URadioGroup v-model="signerCapacity" :items="signerCapacityOptions" :disabled="isReadonly" orientation="horizontal" />
          </UFormField>
          <div class="grid gap-3 md:grid-cols-2">
            <UFormField label="NPWP / NIK Penanda Tangan" :required="signerCapacity === 'kuasa_wajib_pajak'">
              <UInput v-model="signerNpwp" :disabled="isReadonly || signerCapacity === 'wajib_pajak'" placeholder="16 digit NPWP" class="w-full" />
            </UFormField>
            <UFormField label="Nama Penanda Tangan" required>
              <UInput v-model="signerName" :disabled="isReadonly" placeholder="Nama lengkap wajib pajak / kuasa" class="w-full" />
            </UFormField>
          </div>
        </div>
      </section>
    </template>

    <!-- ===================== L-1 ===================== -->
    <template v-else-if="activeTab === 'l1'">
      <!-- L-1A Harta -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-extrabold">L-1 Bagian A — Harta pada Akhir Tahun Pajak (Wajib)</h2>
            <p class="text-xs text-muted">Coretax mencatat Harga Perolehan dan Nilai Saat Ini (31 Desember). Total Nilai Saat Ini: <strong>Rp {{ money(calc.total_harta_saat_ini) }}</strong></p>
          </div>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Harta" @click="addHarta" />
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="border-b bg-slate-50 text-left">
                <th class="p-2">Kelompok</th>
                <th class="p-2">Kode (4 Digit Kas)</th>
                <th class="p-2">Nama / Deskripsi Harta</th>
                <th class="p-2">Tahun</th>
                <th class="p-2">Harga Perolehan / Saldo</th>
                <th class="p-2">Nilai Saat Ini (31 Des)</th>
                <th class="p-2" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in form.l1_harta" :key="i" class="border-b">
                <td class="p-1.5"><USelect v-model="row.kelompok" :items="OP_HARTA_KELOMPOK_OPTIONS" :disabled="isReadonly" size="xs" class="min-w-40" /></td>
                <td class="p-1.5">
                  <USelect v-if="row.kelompok === 'kas'" v-model="row.kode" :items="OP_KAS_CODE_OPTIONS" :disabled="isReadonly" size="xs" class="min-w-36" />
                  <UInput v-else v-model="row.kode" :disabled="isReadonly" size="xs" class="w-20" />
                </td>
                <td class="p-1.5"><UInput v-model="row.nama_harta" :disabled="isReadonly" size="xs" placeholder="mis. Tabungan BRI / Motor" class="min-w-40" /></td>
                <td class="p-1.5"><UInputNumber v-model="row.tahun_perolehan" :min="1950" :max="2100" :increment="false" :decrement="false" :format-options="{ useGrouping: false }" :disabled="isReadonly" size="xs" class="w-20" /></td>
                <td class="p-1.5"><UInputNumber v-model="row.harga_perolehan" :min="0" :increment="false" :decrement="false" :disabled="isReadonly" size="xs" class="min-w-32" /></td>
                <td class="p-1.5"><UInputNumber v-model="row.nilai_saat_ini" :min="0" :increment="false" :decrement="false" :disabled="isReadonly" size="xs" class="min-w-32" /></td>
                <td class="p-1.5">
                  <UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l1_harta.splice(i, 1)" />
                </td>
              </tr>
              <tr v-if="!form.l1_harta.length">
                <td colspan="7" class="py-4 text-center text-muted">Belum ada data harta. Klik "Tambah Harta" untuk mengisi.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- L-1B Utang -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-extrabold">L-1 Bagian B — Utang pada Akhir Tahun Pajak</h2>
            <p class="text-xs text-muted">Total Sisa Saldo Utang: <strong>Rp {{ money(calc.total_utang) }}</strong></p>
          </div>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Utang" @click="addUtang" />
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="border-b bg-slate-50 text-left">
                <th class="p-2">NIK/NPWP Kreditur</th>
                <th class="p-2">Nama Kreditur / Bank</th>
                <th class="p-2">Tahun Pinjam</th>
                <th class="p-2">Sisa Saldo Utang (Rp)</th>
                <th class="p-2">Keterangan</th>
                <th class="p-2" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in form.l1_utang" :key="i" class="border-b">
                <td class="p-1.5"><UInput v-model="row.nik_npwp_kreditur" :disabled="isReadonly" size="xs" class="min-w-36" /></td>
                <td class="p-1.5"><UInput v-model="row.nama_kreditur" :disabled="isReadonly" size="xs" placeholder="mis. Bank BTN (KPR)" class="min-w-40" /></td>
                <td class="p-1.5"><UInputNumber v-model="row.tahun_pinjam" :min="1980" :max="2100" :increment="false" :decrement="false" :format-options="{ useGrouping: false }" :disabled="isReadonly" size="xs" class="w-20" /></td>
                <td class="p-1.5"><UInputNumber v-model="row.saldo_akhir" :min="0" :increment="false" :decrement="false" :disabled="isReadonly" size="xs" class="min-w-36" /></td>
                <td class="p-1.5"><UInput v-model="row.keterangan" :disabled="isReadonly" size="xs" class="min-w-32" /></td>
                <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l1_utang.splice(i, 1)" /></td>
              </tr>
              <tr v-if="!form.l1_utang.length">
                <td colspan="6" class="py-4 text-center text-muted">Tidak ada utang tercatat.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- L-1C Keluarga -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-extrabold">L-1 Bagian C — Daftar Anggota Keluarga yang Menjadi Tanggungan (DUK)</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Anggota Keluarga" @click="addKeluarga" />
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="border-b bg-slate-50 text-left">
                <th class="p-2">NIK</th>
                <th class="p-2">Nama Anggota Keluarga</th>
                <th class="p-2">Hubungan Keluarga</th>
                <th class="p-2">Pekerjaan</th>
                <th class="p-2" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in form.l1_keluarga" :key="i" class="border-b">
                <td class="p-1.5"><UInput v-model="row.nik" :disabled="isReadonly" size="xs" class="min-w-36" /></td>
                <td class="p-1.5"><UInput v-model="row.nama" :disabled="isReadonly" size="xs" class="min-w-40" /></td>
                <td class="p-1.5"><UInput v-model="row.hubungan" :disabled="isReadonly" size="xs" placeholder="Istri / Suami / Anak" class="min-w-32" /></td>
                <td class="p-1.5"><UInput v-model="row.pekerjaan" :disabled="isReadonly" size="xs" class="min-w-32" /></td>
                <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l1_keluarga.splice(i, 1)" /></td>
              </tr>
              <tr v-if="!form.l1_keluarga.length">
                <td colspan="5" class="py-4 text-center text-muted">Belum ada anggota keluarga tanggungan.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- L-1D Pekerjaan -->
      <section v-if="form.triggers.ada_pekerjaan" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-extrabold">L-1 Bagian D — Penghasilan Neto Dalam Negeri dari Pekerjaan (BPA1 / BPA2)</h2>
            <p class="text-xs text-muted">Tips Coretax: jika status KK dan Istri hanya bekerja pada 1 pemberi kerja, hapus baris istri di sini dan masukkan ke L-2 Bagian A (PPh Final).</p>
          </div>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Pemberi Kerja" @click="addPekerjaan" />
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="border-b bg-slate-50 text-left">
                <th class="p-2">NPWP Pemberi Kerja</th>
                <th class="p-2">Nama Pemberi Kerja</th>
                <th class="p-2">Penghasilan Bruto</th>
                <th class="p-2">Pengurang (Biaya Jabatan/Iuran)</th>
                <th class="p-2">Penghasilan Neto</th>
                <th class="p-2" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in form.l1_pekerjaan" :key="i" class="border-b">
                <td class="p-1.5"><UInput v-model="row.npwp_pemberi_kerja" :disabled="isReadonly" size="xs" class="min-w-36" /></td>
                <td class="p-1.5"><UInput v-model="row.nama_pemberi_kerja" :disabled="isReadonly" size="xs" class="min-w-44" /></td>
                <td class="p-1.5"><UInputNumber v-model="row.penghasilan_bruto" :min="0" :increment="false" :decrement="false" :disabled="isReadonly" size="xs" class="min-w-32" /></td>
                <td class="p-1.5"><UInputNumber v-model="row.pengurang" :min="0" :increment="false" :decrement="false" :disabled="isReadonly" size="xs" class="min-w-32" /></td>
                <td class="p-1.5"><UInputNumber v-model="row.penghasilan_neto" :min="0" :increment="false" :decrement="false" :disabled="isReadonly" size="xs" class="min-w-32" /></td>
                <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l1_pekerjaan.splice(i, 1)" /></td>
              </tr>
              <tr v-if="!form.l1_pekerjaan.length">
                <td colspan="6" class="py-4 text-center text-muted">Belum ada data pekerjaan. Klik "Prepopulate" atau "Tambah Pemberi Kerja".</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- L-1E Bukti Potong -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-extrabold">L-1 Bagian E — Daftar Bukti Pemotongan / Pemungutan PPh oleh Pihak Lain</h2>
            <p class="text-xs text-muted">Total Kredit Pajak Bukti Potong: <strong>Rp {{ money(calc.kredit_bukti_potong) }}</strong></p>
          </div>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Bukti Potong" @click="addBuktiPotong" />
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="border-b bg-slate-50 text-left">
                <th class="p-2">NPWP Pemotong</th>
                <th class="p-2">Nama Pemotong</th>
                <th class="p-2">Nomor Bukti</th>
                <th class="p-2">Tanggal</th>
                <th class="p-2">Jenis Pajak</th>
                <th class="p-2">PPh Dipotong (Rp)</th>
                <th class="p-2" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in form.l1_bukti_potong" :key="i" class="border-b">
                <td class="p-1.5"><UInput v-model="row.npwp_pemotong" :disabled="isReadonly" size="xs" class="min-w-32" /></td>
                <td class="p-1.5"><UInput v-model="row.nama_pemotong" :disabled="isReadonly" size="xs" class="min-w-36" /></td>
                <td class="p-1.5"><UInput v-model="row.nomor_bukti" :disabled="isReadonly" size="xs" class="min-w-32" /></td>
                <td class="p-1.5"><UInput v-model="row.tanggal_bukti" :disabled="isReadonly" size="xs" type="date" class="w-36" /></td>
                <td class="p-1.5"><UInput v-model="row.jenis_pajak" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
                <td class="p-1.5"><UInputNumber v-model="row.pph_dipotong" :min="0" :increment="false" :decrement="false" :disabled="isReadonly" size="xs" class="min-w-32" /></td>
                <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l1_bukti_potong.splice(i, 1)" /></td>
              </tr>
              <tr v-if="!form.l1_bukti_potong.length">
                <td colspan="7" class="py-4 text-center text-muted">Belum ada bukti potong tercatat.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <!-- ===================== L-2 ===================== -->
    <template v-else-if="activeTab === 'l2'">
      <section v-if="form.triggers.ada_pph_final" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-2 Bagian A — Penghasilan yang Dikenakan PPh Bersifat Final</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Baris Final" @click="addFinal" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">Jenis Penghasilan (mis. Bunga Deposito / Istri 1 Pemberi Kerja)</th>
              <th class="p-2">Dasar Pengenaan / Bruto (Rp)</th>
              <th class="p-2">PPh Final Terutang (Rp)</th>
              <th class="p-2">Keterangan</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l2_final" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.jenis_penghasilan" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.dasar_pengenaan" :min="0" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.pph_terutang" :min="0" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UInput v-model="row.keterangan" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l2_final.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="form.triggers.ada_non_objek" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-2 Bagian B — Penghasilan Tidak Termasuk Objek Pajak</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Baris" @click="addNonObjek" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">Jenis Penghasilan (Warisan / Hibah / Bagian Laba CV)</th>
              <th class="p-2">Jumlah (Rp)</th>
              <th class="p-2">Keterangan</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l2_non_objek" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.jenis_penghasilan" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.jumlah" :min="0" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UInput v-model="row.keterangan" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l2_non_objek.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="form.triggers.ada_penghasilan_ln" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-2 Bagian C — Penghasilan Neto Luar Negeri &amp; Kredit PPh Pasal 24</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Penghasilan LN" @click="addLuarNegeri" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">Negara</th>
              <th class="p-2">Jenis Penghasilan</th>
              <th class="p-2">Penghasilan Neto (Rp)</th>
              <th class="p-2">PPh Dibayar di LN (Rp)</th>
              <th class="p-2">Batas Kredit PPh 24 (Rp)</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l2_luar_negeri" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.negara" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UInput v-model="row.jenis_penghasilan" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.penghasilan_neto" :min="0" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.pph_dibayar_ln" :min="0" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.kredit_pajak_maks" :min="0" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l2_luar_negeri.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>

    <!-- ===================== L-3 ===================== -->
    <template v-else-if="activeTab === 'l3'">
      <!-- L-3B UMKM -->
      <section v-if="form.triggers.menggunakan_umkm" class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-1 text-sm font-extrabold">L-3B — Rekapitulasi Peredaran Bruto UMKM (PP 55/2022 — 0,5%)</h2>
        <p class="mb-3 text-xs text-muted">
          Khusus WP Orang Pribadi: omzet kumulatif sampai dengan <strong>Rp 500.000.000/tahun tidak dikenai PPh</strong>.
          Total Bruto: <strong>Rp {{ money(calc.umkm_total_bruto) }}</strong> · Kena Pajak (&gt;500jt): <strong>Rp {{ money(calc.umkm_bruto_kena_pajak) }}</strong> · PPh Final 0,5%: <strong>Rp {{ money(calc.umkm_pph_terutang) }}</strong> · Sudah Dibayar: <strong>Rp {{ money(calc.umkm_pph_dibayar) }}</strong>
        </p>
        <div class="grid gap-2 md:grid-cols-3">
          <div v-for="row in form.l3b_umkm" :key="row.bulan" class="rounded border border-slate-200 p-2 text-xs">
            <strong class="mb-1 block">{{ monthLabels[row.bulan] }}</strong>
            <div class="flex flex-col gap-1.5">
              <UFormField label="Omzet (Rp)">
                <UInputNumber v-model="row.peredaran_bruto" :min="0" :disabled="isReadonly" size="xs" class="w-full" />
              </UFormField>
              <UFormField label="PPh Final Dibayar (Rp)">
                <UInputNumber v-model="row.pph_final_dibayar" :min="0" :disabled="isReadonly" size="xs" class="w-full" />
              </UFormField>
            </div>
          </div>
        </div>
      </section>

      <!-- L-3A-4 NPPN -->
      <section v-if="form.triggers.menggunakan_nppn" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-3A-4 Bagian A — Usaha / Pekerjaan Bebas via Pencatatan (NPPN)</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Usaha / Jasa" @click="addNppn" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">Nama Usaha / Pekerjaan Bebas</th>
              <th class="p-2">KLU</th>
              <th class="p-2">Peredaran Bruto (Rp)</th>
              <th class="p-2">Norma (%)</th>
              <th class="p-2">Penghasilan Neto (Auto)</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l3a_nppn" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.nama_usaha" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UInput v-model="row.klu" :disabled="isReadonly" size="xs" class="w-24" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.peredaran_bruto" :min="0" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.persen_norma" :min="0" :max="100" :step="0.5" :disabled="isReadonly" size="xs" class="w-24" /></td>
              <td class="p-1.5 font-mono font-bold">Rp {{ money(Math.round((row.peredaran_bruto || 0) * (row.persen_norma || 0) / 100)) }}</td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l3a_nppn.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- L-3A-1/2/3 Pembukuan -->
      <section v-if="form.triggers.ada_usaha_bebas && !form.triggers.menggunakan_nppn && form.header.metode_pembukuan === 'pembukuan'" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-3A Pembukuan — Rekonsiliasi Laporan Keuangan ({{ form.triggers.sektor_pembukuan.toUpperCase() }})</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Akun" @click="addPembukuanRow" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">Kode</th>
              <th class="p-2">Nama Akun</th>
              <th class="p-2">Kategori</th>
              <th class="p-2">Komersial (Rp)</th>
              <th class="p-2">Koreksi (+)</th>
              <th class="p-2">Koreksi (-)</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l3a_pembukuan" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.kode_akun" :disabled="isReadonly" size="xs" class="w-20" /></td>
              <td class="p-1.5"><UInput v-model="row.nama_akun" :disabled="isReadonly" size="xs" class="min-w-40" /></td>
              <td class="p-1.5">
                <USelect
                  v-model="row.kategori"
                  :items="[
                    { label: 'Pendapatan', value: 'pendapatan' },
                    { label: 'HPP', value: 'hpp' },
                    { label: 'Beban Usaha', value: 'beban_usaha' },
                    { label: 'Pendapatan Lain', value: 'pendapatan_lain' },
                    { label: 'Beban Lain', value: 'beban_lain' }
                  ]"
                  :disabled="isReadonly"
                  size="xs"
                />
              </td>
              <td class="p-1.5"><UInputNumber v-model="row.nilai_komersial" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.koreksi_positif" :min="0" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.koreksi_negatif" :min="0" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l3a_pembukuan.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- L-3A-4B DN Lainnya -->
      <section v-if="form.triggers.ada_penghasilan_dn_lainnya" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-3A-4 Bagian B — Penghasilan Neto Dalam Negeri Lainnya</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Penghasilan" @click="addDnLainnya" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">Jenis Penghasilan</th>
              <th class="p-2">Jumlah (Rp)</th>
              <th class="p-2">Keterangan</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l3a_dn_lainnya" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.jenis" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.jumlah" :min="0" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UInput v-model="row.keterangan" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l3a_dn_lainnya.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- L-3C Penyusutan & L-3D Biaya Tertentu -->
      <section v-if="form.triggers.ada_penyusutan" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-3C — Daftar Penyusutan dan Amortisasi Fiskal</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Aset" @click="addPenyusutan" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">Nama Harta</th>
              <th class="p-2">Harga Perolehan</th>
              <th class="p-2">Penyusutan Fiskal</th>
              <th class="p-2">Nilai Sisa Buku</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l3c_penyusutan" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.nama_harta" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.harga_perolehan" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.penyusutan_fiskal" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.nilai_sisa_buku" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l3c_penyusutan.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="form.triggers.ada_biaya_tertentu" class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold">L-3D — Rincian Biaya Tertentu (Nominatif)</h2>
        <div class="grid gap-3 md:grid-cols-3">
          <UFormField label="Biaya Entertainment (Rp)"><UInputNumber v-model="form.l3d_biaya_tertentu.biaya_entertainment" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="Biaya Promosi & Natura (Rp)"><UInputNumber v-model="form.l3d_biaya_tertentu.biaya_promosi" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="Piutang Tak Tertagih (Rp)"><UInputNumber v-model="form.l3d_biaya_tertentu.piutang_tak_tertagih" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
        </div>
      </section>
    </template>

    <!-- ===================== L-4 ===================== -->
    <template v-else-if="activeTab === 'l4'">
      <section v-if="form.triggers.hitung_pph25_sendiri || form.triggers.adalah_oppt" class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold">L-4 Bagian A — Penghitungan Angsuran PPh Pasal 25 Tahun Pajak Berikutnya</h2>
        <div class="grid gap-3 md:grid-cols-3">
          <UFormField v-if="form.triggers.adalah_oppt" label="Rata-rata Omzet Bulanan OPPT (0,75%)">
            <UInputNumber v-model="form.l4a_pph25.omzet_oppt_bulanan" :min="0" :disabled="isReadonly" class="w-full" />
          </UFormField>
          <UFormField v-if="form.triggers.hitung_pph25_sendiri" label="Penghasilan Neto Teratur (Rp)">
            <UInputNumber v-model="form.l4a_pph25.penghasilan_neto_teratur" :min="0" :disabled="isReadonly" class="w-full" />
          </UFormField>
          <UFormField v-if="form.triggers.hitung_pph25_sendiri" label="Kompensasi Kerugian (Rp)">
            <UInputNumber v-model="form.l4a_pph25.kompensasi_rugi" :min="0" :disabled="isReadonly" class="w-full" />
          </UFormField>
        </div>
        <p class="mt-3 text-sm font-bold text-blue-800">Angsuran PPh 25 Tahun Berikutnya: Rp {{ money(calc.angsuran_pph25_berikutnya) }} / bulan</p>
      </section>

      <section v-if="form.header.status_suami_istri === 'PH' || form.header.status_suami_istri === 'MT'" class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold">L-4 Bagian B — Penghitungan PPh Terutang Suami-Istri ({{ form.header.status_suami_istri }})</h2>
        <div class="grid gap-3 md:grid-cols-2">
          <UFormField label="Penghasilan Neto Pasangan (Rp)">
            <UInputNumber v-model="form.l4b_ph_mt.penghasilan_neto_pasangan" :min="0" :disabled="isReadonly" class="w-full" />
          </UFormField>
          <UFormField label="Zakat / Sumbangan Wajib Pasangan (Rp)">
            <UInputNumber v-model="form.l4b_ph_mt.zakat_pasangan" :min="0" :disabled="isReadonly" class="w-full" />
          </UFormField>
        </div>
      </section>
    </template>

    <!-- ===================== L-5 ===================== -->
    <template v-else-if="activeTab === 'l5'">
      <section v-if="form.triggers.ada_kompensasi_rugi" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-5 Bagian A — Penghitungan Kompensasi Kerugian Fiskal</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Tahun Rugi" @click="addRugi" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">Tahun Rugi</th>
              <th class="p-2">Jumlah Rugi Fiskal</th>
              <th class="p-2">Sudah Dikompensasi</th>
              <th class="p-2">Kompensasi Tahun Ini</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l5_kompensasi_rugi" :key="i" class="border-b">
              <td class="p-1.5"><UInputNumber v-model="row.tahun_rugi" :min="2015" :max="2100" :disabled="isReadonly" size="xs" class="w-24" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.jumlah_rugi" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.sudah_dikompensasi" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.kompensasi_tahun_ini" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l5_kompensasi_rugi.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="form.triggers.ada_zakat" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-5 Bagian B — Zakat / Sumbangan Keagamaan Wajib</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Zakat" @click="addZakat" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">Nama Lembaga (BAZNAS/LAZ)</th>
              <th class="p-2">NPWP Lembaga</th>
              <th class="p-2">Tanggal</th>
              <th class="p-2">Jumlah (Rp)</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l5_zakat" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.nama_lembaga" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInput v-model="row.npwp_lembaga" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInput v-model="row.tanggal" type="date" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.jumlah" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l5_zakat.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="form.triggers.ada_pengurang_pph" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-5 Bagian C — Pengurang PPh Terutang</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Pengurang" @click="addPengurangPph" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">Uraian</th>
              <th class="p-2">Jumlah (Rp)</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l5_pengurang_pph" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.uraian" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.jumlah" :min="0" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l5_pengurang_pph.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>
