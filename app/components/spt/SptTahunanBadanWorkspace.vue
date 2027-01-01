<script setup lang="ts">
import type { SignerCapacity, SptPrepopulateResult, TaxReturnRead } from '~/types/api'
import { signerCapacityOptions } from '~/utils/spt'
import {
  BADAN_OPINI_OPTIONS,
  BADAN_SEKTOR_OPTIONS,
  BADAN_TARIF_OPTIONS,
  DEPRECIATION_KELOMPOK_OPTIONS,
  KODE_PENYESUAIAN_FISKAL,
  LR_KATEGORI_OPTIONS,
  NERACA_KATEGORI_OPTIONS,
  calcBadanLrRow,
  calcDepreciationFiscal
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
      npwp_badan: '',
      nama_badan: '',
      alamat: '',
      email: '',
      telepon: '',
      tahun_buku_mulai: '01',
      tahun_buku_akhir: '12',
      metode_pembukuan: 'akrual',
      sektor_usaha: 'L-1C',
      diaudit: false,
      opini_auditor: '',
      nama_kap: '',
      npwp_kap: '',
      nama_akuntan_publik: '',
      npwp_akuntan_publik: '',
      pilihan_tarif: 'pasal_31e',
      ...(base.header || {})
    },
    triggers: {
      ada_afiliasi_l2b: false,
      ada_penghasilan_ln_l3a: false,
      ada_kredit_pajak_l3b: true,
      ada_pph_final_l4a: false,
      ada_non_objek_l4b: false,
      ada_umkm_l5: false,
      hitung_pph25_l6: true,
      ada_kompensasi_rugi_l7: false,
      ada_penyusutan_l9: false,
      ada_tp_l10: false,
      ada_biaya_tertentu_l11a: false,
      ada_biaya_pinjaman_l11b: false,
      ada_utang_ln_l11c: false,
      adalah_but_l12: false,
      ada_fasilitas_l13: false,
      ada_sisa_lebih_l14: false,
      ...(base.triggers || {})
    },
    l1_laba_rugi: Array.isArray(base.l1_laba_rugi) ? base.l1_laba_rugi : [],
    l1_neraca: Array.isArray(base.l1_neraca) ? base.l1_neraca : [],
    l2_pemegang_saham: Array.isArray(base.l2_pemegang_saham) ? base.l2_pemegang_saham : [],
    l2_pengurus: Array.isArray(base.l2_pengurus) ? base.l2_pengurus : [],
    l2_afiliasi: Array.isArray(base.l2_afiliasi) ? base.l2_afiliasi : [],
    l3a_luar_negeri: Array.isArray(base.l3a_luar_negeri) ? base.l3a_luar_negeri : [],
    l3b_kredit_pajak: Array.isArray(base.l3b_kredit_pajak) ? base.l3b_kredit_pajak : [],
    l4a_final: Array.isArray(base.l4a_final) ? base.l4a_final : [],
    l4b_non_objek: Array.isArray(base.l4b_non_objek) ? base.l4b_non_objek : [],
    l5a_tku: Array.isArray(base.l5a_tku) ? base.l5a_tku : [],
    l5b_umkm: Array.isArray(base.l5b_umkm) && base.l5b_umkm.length === 12
      ? base.l5b_umkm
      : Array.from({ length: 12 }, (_, i) => ({ bulan: i + 1, peredaran_bruto: 0, pph_final_dibayar: 0 })),
    l6_pph25: {
      penghasilan_tidak_teratur: 0,
      kompensasi_kerugian: 0,
      ...(base.l6_pph25 || {})
    },
    l7_kompensasi_rugi: Array.isArray(base.l7_kompensasi_rugi) ? base.l7_kompensasi_rugi : [],
    l8_pasal_31e: {
      peredaran_bruto_override: null,
      ...(base.l8_pasal_31e || {})
    },
    l9_penyusutan: Array.isArray(base.l9_penyusutan) ? base.l9_penyusutan : [],
    l10_tp: {
      ada_transaksi_afiliasi: false,
      nilai_transaksi_afiliasi: 0,
      ada_tax_haven: false,
      wajib_tp_doc: false,
      catatan: '',
      ...(base.l10_tp || {})
    },
    l11_biaya_pinjaman: {
      biaya_promosi: 0,
      biaya_entertainment: 0,
      piutang_tak_tertagih: 0,
      total_utang_rata: 0,
      total_modal_rata: 0,
      ebitda: 0,
      biaya_pinjaman: 0,
      utang_luar_negeri: 0,
      catatan: '',
      ...(base.l11_biaya_pinjaman || {})
    },
    l12_but: {
      tarif_pph26_4_persen: 20,
      ditanamkan_kembali: false,
      catatan: '',
      ...(base.l12_but || {})
    },
    l13_fasilitas: {
      jenis_fasilitas: '',
      pengurangan_penghasilan_bruto: 0,
      pengurangan_pph_badan: 0,
      nomor_sk: '',
      catatan: '',
      ...(base.l13_fasilitas || {})
    },
    l14_sisa_lebih: {
      jumlah_sisa_lebih: 0,
      digunakan_sarana_prasarana: 0,
      catatan: '',
      ...(base.l14_sisa_lebih || {})
    },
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
    lampiran_lainnya: {
      nama_file_lapkeu: '',
      checklist: [],
      catatan: '',
      ...(base.lampiran_lainnya || {})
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

const hasSpecialLampiran = computed(() => {
  const t = form.value.triggers
  return t.ada_tp_l10 || t.ada_biaya_tertentu_l11a || t.ada_biaya_pinjaman_l11b || t.adalah_but_l12 || t.ada_fasilitas_l13 || t.ada_sisa_lebih_l14
})

const visibleTabs = computed(() => {
  const t = form.value.triggers
  const h = form.value.header
  const tabs: { value: string, label: string }[] = [
    { value: 'induk', label: 'INDUK (A–J)' },
    { value: 'l1', label: `${h.sektor_usaha} (Lapkeu & Rekonsiliasi)` },
    { value: 'l2', label: 'L-2 (Saham & Pengurus)' }
  ]
  if (t.ada_penghasilan_ln_l3a || t.ada_kredit_pajak_l3b) {
    tabs.push({ value: 'l3', label: 'L-3 (Kredit Pajak)' })
  }
  if (t.ada_pph_final_l4a || t.ada_non_objek_l4b) {
    tabs.push({ value: 'l4', label: 'L-4 (Final & Non-Objek)' })
  }
  if (t.ada_umkm_l5 || h.pilihan_tarif === 'umkm_final') {
    tabs.push({ value: 'l5', label: 'L-5 (TKU & UMKM 0,5%)' })
  }
  if (t.hitung_pph25_l6) {
    tabs.push({ value: 'l6', label: 'L-6 (PPh 25)' })
  }
  if (t.ada_kompensasi_rugi_l7) {
    tabs.push({ value: 'l7', label: 'L-7 (Rugi Fiskal)' })
  }
  if (h.pilihan_tarif === 'pasal_31e') {
    tabs.push({ value: 'l8', label: 'L-8 (Pasal 31E)' })
  }
  if (t.ada_penyusutan_l9) {
    tabs.push({ value: 'l9', label: 'L-9 (Penyusutan)' })
  }
  if (hasSpecialLampiran.value) {
    tabs.push({ value: 'l10_14', label: 'L-10 s.d. L-14 (Khusus)' })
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
        title: 'Isian SPT Badan tersimpan & dihitung ulang',
        color: 'success',
        icon: 'i-lucide-check-circle'
      })
    }
    emit('updated')
    return true
  } catch (error) {
    toast.add({ title: 'Gagal menyimpan SPT Badan', description: apiErrorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
    return false
  } finally {
    saving.value = false
  }
}

async function prepopulate() {
  if (isReadonly.value) return
  prepopBusy.value = true
  try {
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
      title: 'Prepopulate Badan selesai',
      description: res.notes.join(' '),
      color: 'info',
      icon: 'i-lucide-download-cloud'
    })
    emit('updated')
  } catch (error) {
    toast.add({ title: 'Gagal menarik prepopulate', description: apiErrorMessage(error), color: 'error' })
  } finally {
    prepopBusy.value = false
  }
}

defineExpose({ savePayload })

// Row helpers
function addLrRow() {
  form.value.l1_laba_rugi.push({
    kode_akun: '5399',
    nama_akun: '',
    kategori: 'beban_usaha',
    nilai_komersial: 0,
    tidak_objek: 0,
    pph_final: 0,
    penyesuaian_positif: 0,
    penyesuaian_negatif: 0,
    kode_penyesuaian: []
  })
}

function addNeracaRow() {
  form.value.l1_neraca.push({
    kode_akun: '1199',
    nama_akun: '',
    kategori: 'aset_lancar',
    nilai: 0
  })
}

function addPemegangSaham() {
  form.value.l2_pemegang_saham.push({ nama: '', npwp_nik: '', alamat: '', jumlah_modal: 0, persentase: 0, dividen: 0 })
}

function addPengurus() {
  form.value.l2_pengurus.push({ nama: '', npwp_nik: '', jabatan: 'Direktur', alamat: '' })
}

function addAfiliasi() {
  form.value.l2_afiliasi.push({ nama_perusahaan: '', npwp: '', negara: 'Indonesia', penyertaan_modal: 0, utang_afiliasi: 0, piutang_afiliasi: 0 })
}

function addLuarNegeri() {
  form.value.l3a_luar_negeri.push({ negara: '', jenis_penghasilan: '', penghasilan_neto: 0, pph_dibayar_ln: 0, kredit_pajak_pph24: 0 })
}

function addKreditPajak() {
  form.value.l3b_kredit_pajak.push({
    npwp_pemotong: '',
    nama_pemotong: '',
    nomor_bukti: '',
    tanggal_bukti: `${props.spt.tax_year}-12-01`,
    jenis_pajak: 'PPh Pasal 23',
    dpp: 0,
    pph_dipotong: 0,
    source_slip_id: null
  })
}

function addFinal() {
  form.value.l4a_final.push({ jenis_penghasilan: 'Bunga Deposito / Jasa Giro', dasar_pengenaan: 0, tarif_persen: 20, pph_terutang: 0 })
}

function addNonObjek() {
  form.value.l4b_non_objek.push({ jenis_penghasilan: 'Dividen Dalam Negeri (UU HPP)', jumlah: 0, keterangan: '' })
}

function addTku() {
  form.value.l5a_tku.push({ nitku: '', nama_tku: 'Kantor Pusat', alamat: '', status: 'Pusat' })
}

function addRugi() {
  form.value.l7_kompensasi_rugi.push({ tahun_rugi: props.spt.tax_year - 1, jumlah_rugi: 0, sudah_dikompensasi: 0, kompensasi_tahun_ini: 0 })
}

function addPenyusutan() {
  form.value.l9_penyusutan.push({
    nama_harta: '',
    jenis: 'berwujud',
    kelompok: 'kel_1',
    tahun_perolehan: props.spt.tax_year,
    harga_perolehan: 0,
    metode: 'GL',
    penyusutan_komersial: 0,
    penyusutan_fiskal: 0,
    nilai_sisa_buku_fiskal: 0
  })
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function autoCalcDep(row: any) {
  row.penyusutan_fiskal = calcDepreciationFiscal(row.harga_perolehan, row.kelompok, row.metode)
  row.nilai_sisa_buku_fiskal = Math.max(0, (Number(row.harga_perolehan) || 0) - row.penyusutan_fiskal)
}

function money(val: number | undefined | null) {
  return formatCurrency(Number(val) || 0)
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- Top action & live summary strip -->
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-indigo-200 bg-indigo-50/60 p-3.5">
      <div class="flex flex-wrap items-center gap-4 text-xs">
        <div>
          <span class="block text-muted">Laba Komersial</span>
          <strong class="text-sm">Rp {{ money(calc.laba_sebelum_pajak_komersial) }}</strong>
        </div>
        <div>
          <span class="block text-muted">Penghasilan Neto Fiskal</span>
          <strong class="text-sm">Rp {{ money(calc.penghasilan_neto_fiskal) }}</strong>
        </div>
        <div>
          <span class="block text-muted">PKP</span>
          <strong class="text-sm">Rp {{ money(calc.pkp) }}</strong>
        </div>
        <div>
          <span class="block text-muted">PPh Badan Terutang</span>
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
          label="Prepopulate BPPU & Billing"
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
    <nav class="flex flex-wrap gap-1.5" aria-label="Tab SPT Tahunan Badan">
      <button
        v-for="tab in visibleTabs"
        :key="tab.value"
        type="button"
        class="rounded-md border px-3 py-2 text-xs font-bold transition"
        :class="activeTab === tab.value
          ? 'border-indigo-600 bg-indigo-600 text-white'
          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'"
        @click="activeTab = tab.value"
      >
        {{ tab.label }}
      </button>
    </nav>

    <!-- ===================== INDUK (10 BAGIAN: A–J) ===================== -->
    <template v-if="activeTab === 'induk'">
      <UAlert
        color="info"
        variant="subtle"
        icon="i-lucide-info"
        title="Induk SPT Tahunan PPh Badan (10 Bagian: A–J — PER-11/PJ/2025)"
        description="Isi Bagian A s.d. J secara berurutan. Pilihan Sektor Usaha menentukan jenis Lampiran L-1A..L-1L, pilihan Tarif Pasal 31E mengaktifkan L-8, dan jawaban Ya/Tidak di Bagian C, E, G, H memunculkan Lampiran terkait."
      />

      <!-- Bagian A -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold text-slate-800">Bagian A — Identitas Wajib Pajak Badan</h2>
        <div class="grid gap-3 md:grid-cols-3">
          <UFormField label="NPWP Badan 16 Digit"><UInput v-model="form.header.npwp_badan" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="Nama Wajib Pajak Badan"><UInput v-model="form.header.nama_badan" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="Metode Pembukuan">
            <USelect
              v-model="form.header.metode_pembukuan"
              :items="[{ label: 'Stelsel Akrual', value: 'akrual' }, { label: 'Stelsel Kas', value: 'kas' }]"
              :disabled="isReadonly"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Alamat"><UInput v-model="form.header.alamat" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="Email"><UInput v-model="form.header.email" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="No. Telepon"><UInput v-model="form.header.telepon" :disabled="isReadonly" class="w-full" /></UFormField>
        </div>
      </section>

      <!-- Bagian B -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold text-slate-800">Bagian B — Informasi Laporan Keuangan</h2>
        <div class="grid gap-3 md:grid-cols-2">
          <UFormField label="Sektor Usaha Laporan Keuangan (Menentukan L-1A s.d. L-1L)">
            <USelect v-model="form.header.sektor_usaha" :items="BADAN_SEKTOR_OPTIONS" :disabled="isReadonly" class="w-full" />
          </UFormField>
          <div class="flex items-end pb-1">
            <UCheckbox v-model="form.header.diaudit" :disabled="isReadonly" label="Apakah Laporan Keuangan Diaudit oleh Akuntan Publik?" />
          </div>
        </div>
        <div v-if="form.header.diaudit" class="mt-3 grid gap-3 rounded bg-slate-50 p-3 md:grid-cols-3">
          <UFormField label="Opini Auditor"><USelect v-model="form.header.opini_auditor" :items="BADAN_OPINI_OPTIONS" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="Nama KAP"><UInput v-model="form.header.nama_kap" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="NPWP KAP"><UInput v-model="form.header.npwp_kap" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="Nama Akuntan Publik"><UInput v-model="form.header.nama_akuntan_publik" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="NPWP / NIK Akuntan Publik"><UInput v-model="form.header.npwp_akuntan_publik" :disabled="isReadonly" class="w-full" /></UFormField>
        </div>
      </section>

      <!-- Bagian C -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold text-slate-800">Bagian C — Penghasilan PPh Final &amp; Tidak Termasuk Objek Pajak</h2>
        <div class="flex flex-col gap-2.5 text-sm">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-slate-200 pb-2">
            <UCheckbox v-model="form.triggers.ada_umkm_l5" :disabled="isReadonly" label="1.a Apakah WP memiliki Daftar TKU / penghasilan peredaran bruto tertentu UMKM PP 55/2022 (0,5%)?" />
            <div class="flex items-center gap-2">
              <button
                v-if="form.triggers.ada_umkm_l5"
                type="button"
                class="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800 hover:bg-sky-200"
                @click="activeTab = 'l5'"
              >
                <UIcon name="i-lucide-info" class="size-3.5" />
                Ya, silakan mengisi Lampiran L-5 Bagian A &amp; B
              </button>
              <span v-else class="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                Tidak, silakan lanjut pertanyaan berikutnya
              </span>
              <strong class="font-mono text-xs">Omzet Rp {{ money(calc.umkm_total_bruto) }}</strong>
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-slate-200 pb-2">
            <UCheckbox v-model="form.triggers.ada_pph_final_l4a" :disabled="isReadonly" label="2. Apakah WP menerima/memperoleh penghasilan yang dikenakan PPh bersifat Final?" />
            <div class="flex items-center gap-2">
              <button
                v-if="form.triggers.ada_pph_final_l4a"
                type="button"
                class="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800 hover:bg-sky-200"
                @click="activeTab = 'l4'"
              >
                <UIcon name="i-lucide-info" class="size-3.5" />
                Ya, silakan mengisi Lampiran L-4 Bagian A
              </button>
              <span v-else class="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                Tidak, silakan lanjut pertanyaan berikutnya
              </span>
              <strong class="font-mono text-xs">DPP Rp {{ money(calc.total_final_dpp) }} / PPh Rp {{ money(calc.total_final_pph) }}</strong>
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <UCheckbox v-model="form.triggers.ada_non_objek_l4b" :disabled="isReadonly" label="3. Apakah WP menerima/memperoleh penghasilan yang Tidak Termasuk Objek Pajak?" />
            <div class="flex items-center gap-2">
              <button
                v-if="form.triggers.ada_non_objek_l4b"
                type="button"
                class="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800 hover:bg-sky-200"
                @click="activeTab = 'l4'"
              >
                <UIcon name="i-lucide-info" class="size-3.5" />
                Ya, silakan mengisi Lampiran L-4 Bagian B
              </button>
              <span v-else class="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                Tidak, silakan lanjut pertanyaan berikutnya
              </span>
              <strong class="font-mono text-xs">Rp {{ money(calc.total_non_objek) }}</strong>
            </div>
          </div>
        </div>
      </section>

      <!-- Bagian D -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold text-slate-800">Bagian D — Penghitungan PPh Badan</h2>
        <div class="mb-3 grid gap-3 md:grid-cols-2">
          <UFormField label="Angka 11 — Pilihan Jenis Tarif PPh Badan" required>
            <USelect v-model="form.header.pilihan_tarif" :items="BADAN_TARIF_OPTIONS" :disabled="isReadonly" class="w-full" />
          </UFormField>
          <div class="flex items-end pb-1">
            <UCheckbox v-model="form.triggers.ada_kompensasi_rugi_l7" :disabled="isReadonly" label="Mempunyai Kompensasi Kerugian Fiskal? → L-7" />
          </div>
        </div>
        <div class="grid gap-2 text-sm md:grid-cols-2">
          <div class="flex justify-between border-b border-dashed border-slate-200 py-1"><span>Penghasilan Neto Fiskal (L-1 + LN)</span><strong>Rp {{ money(calc.penghasilan_neto_fiskal) }}</strong></div>
          <div class="flex justify-between border-b border-dashed border-slate-200 py-1"><span>Kompensasi Kerugian Fiskal (L-7)</span><strong>Rp {{ money(calc.kompensasi_rugi) }}</strong></div>
          <div class="flex justify-between border-b border-dashed border-slate-200 py-1"><span>Penghasilan Kena Pajak (PKP — Dibulatkan Ribuan)</span><strong>Rp {{ money(calc.pkp) }}</strong></div>
          <div class="flex justify-between border-b border-dashed border-slate-200 py-1 text-indigo-800"><span>PPh Badan Terutang</span><strong>Rp {{ money(calc.pph_terutang) }}</strong></div>
        </div>
        <div v-if="form.header.pilihan_tarif === 'pasal_31e'" class="mt-2 rounded bg-indigo-50 p-2.5 text-xs text-indigo-950">
          <strong>Ringkasan L-8 (Fasilitas Pasal 31E Ayat 1):</strong>
          Peredaran Bruto Rp {{ money(calc.peredaran_bruto_31e) }} →
          PKP Fasilitas (11%): <strong>Rp {{ money(calc.pkp_fasilitas_31e) }}</strong> (PPh Rp {{ money(calc.pph_fasilitas_31e) }}) ·
          PKP Non-Fasilitas (22%): <strong>Rp {{ money(calc.pkp_non_fasilitas_31e) }}</strong> (PPh Rp {{ money(calc.pph_non_fasilitas_31e) }})
        </div>
      </section>

      <!-- Bagian E & F -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold text-slate-800">Bagian E &amp; F — Pengurang PPh Terutang, Kredit Pajak &amp; Kurang/Lebih Bayar</h2>
        <div class="mb-3 flex flex-wrap gap-4">
          <UCheckbox v-model="form.triggers.ada_kredit_pajak_l3b" :disabled="isReadonly" label="Kredit Pajak PPh 22/23 Dipotong Pihak Lain (L-3B)" />
          <UCheckbox v-model="form.triggers.ada_penghasilan_ln_l3a" :disabled="isReadonly" label="Penghasilan & Kredit Pajak Luar Negeri PPh 24 (L-3A)" />
        </div>
        <div class="grid gap-3 md:grid-cols-4">
          <UFormField label="Kredit PPh 22/23 (L-3B)"><UInput :model-value="`Rp ${money(calc.kredit_pph22_23)}`" disabled class="w-full" /></UFormField>
          <UFormField label="Kredit PPh 24 (L-3A)"><UInput :model-value="`Rp ${money(calc.kredit_pph24)}`" disabled class="w-full" /></UFormField>
          <UFormField label="Angsuran PPh 25 Dibayar Sendiri"><UInputNumber v-model="form.kredit_pph25.angsuran_pph25_dibayar" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="STP Pokok PPh 25"><UInputNumber v-model="form.kredit_pph25.stp_pokok_pph25" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField v-if="spt.kind === 'pembetulan'" label="PPh Dibayar pada SPT Sebelumnya"><UInputNumber v-model="form.pembetulan_pph_sebelumnya" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
        </div>

        <div v-if="(calc.pph_lebih_bayar ?? 0) > 0" class="mt-4 rounded border border-sky-200 bg-sky-50/70 p-3">
          <h3 class="mb-2 text-xs font-bold text-sky-900">Permohonan Pengembalian PPh Lebih Bayar 28A (Rp {{ money(calc.pph_lebih_bayar) }})</h3>
          <div class="grid gap-3 md:grid-cols-3">
            <UFormField label="Opsi Pengembalian">
              <USelect
                v-model="form.lebih_bayar.opsi_restitusi"
                :items="[
                  { label: 'Pengembalian Pendahuluan', value: 'pengembalian_pendahuluan' },
                  { label: 'Restitusi (Pemeriksaan)', value: 'pemeriksaan' }
                ]"
                :disabled="isReadonly"
                class="w-full"
              />
            </UFormField>
            <UFormField label="Nama Bank"><UInput v-model="form.lebih_bayar.nama_bank" :disabled="isReadonly" class="w-full" /></UFormField>
            <UFormField label="Nomor Rekening"><UInput v-model="form.lebih_bayar.nomor_rekening" :disabled="isReadonly" class="w-full" /></UFormField>
          </div>
        </div>
      </section>

      <!-- Bagian G & H -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold text-slate-800">Bagian G &amp; H — Angsuran PPh 25 &amp; Pernyataan Transaksi (Pemicu Lampiran)</h2>
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <UCheckbox v-model="form.triggers.hitung_pph25_l6" :disabled="isReadonly" label="Bagian G: Wajib menghitung angsuran PPh Pasal 25 tahun pajak berjalan?" />
          <div class="flex items-center gap-2">
            <button
              v-if="form.triggers.hitung_pph25_l6"
              type="button"
              class="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800 hover:bg-sky-200"
              @click="activeTab = 'l6'"
            >
              <UIcon name="i-lucide-info" class="size-3.5" />
              Ya, silakan mengisi Lampiran L-6
            </button>
            <strong class="text-xs text-indigo-800">Angsuran PPh 25: Rp {{ money(calc.angsuran_pph25_berikutnya) }}/bulan</strong>
          </div>
        </div>
        <div class="grid gap-2 text-xs md:grid-cols-2">
          <UCheckbox v-model="form.triggers.ada_afiliasi_l2b" :disabled="isReadonly" label="H.1 Penyertaan modal / utang / piutang afiliasi? → L-2B" />
          <UCheckbox v-model="form.triggers.ada_penyusutan_l9" :disabled="isReadonly" label="H.2 Membebankan penyusutan & amortisasi fiskal? → L-9" />
          <UCheckbox v-model="form.triggers.ada_tp_l10" :disabled="isReadonly" label="H.3 Transaksi hubungan istimewa / tax haven / TP Doc? → L-10" />
          <UCheckbox v-model="form.triggers.ada_biaya_tertentu_l11a" :disabled="isReadonly" label="H.4 Biaya promosi, entertainment, piutang tak tertagih, natura? → L-11A" />
          <UCheckbox v-model="form.triggers.ada_biaya_pinjaman_l11b" :disabled="isReadonly" label="H.5 Biaya pinjaman / DER 4:1 / EBITDA / Utang LN? → L-11B/C" />
          <UCheckbox v-model="form.triggers.adalah_but_l12" :disabled="isReadonly" label="H.6 Wajib Pajak Bentuk Usaha Tetap (BUT)? → L-12" />
          <UCheckbox v-model="form.triggers.ada_fasilitas_l13" :disabled="isReadonly" label="H.7 Fasilitas penanaman modal / Super Deduction / Tax Holiday? → L-13" />
          <UCheckbox v-model="form.triggers.ada_sisa_lebih_l14" :disabled="isReadonly" label="H.8 Penggunaan sisa lebih sarana prasarana (Nirlaba/Pendidikan)? → L-14" />
        </div>
      </section>

      <!-- Bagian I & J -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold text-slate-800">Bagian I &amp; J — Lampiran Lainnya &amp; Pernyataan Penandatangan</h2>
        <div class="mb-4 grid gap-3 md:grid-cols-2">
          <UFormField label="Bagian I — Nama Dokumen Laporan Keuangan / Audit (Simulasi)">
            <UInput v-model="form.lampiran_lainnya.nama_file_lapkeu" :disabled="isReadonly" placeholder="mis. Laporan_Keuangan_2025.pdf" class="w-full" />
          </UFormField>
          <UFormField label="Catatan Lampiran Tambahan">
            <UInput v-model="form.lampiran_lainnya.catatan" :disabled="isReadonly" placeholder="Opsional" class="w-full" />
          </UFormField>
        </div>
        <div class="flex flex-col gap-3 border-t border-slate-200 pt-3">
          <UCheckbox
            v-model="agreed"
            :disabled="isReadonly"
            label="Dengan menyadari sepenuhnya akan segala akibatnya termasuk sanksi-sanksi sesuai ketentuan perundang-undangan yang berlaku, saya menyatakan bahwa apa yang telah diberitahukan di atas beserta lampiran-lampirannya adalah benar, lengkap, dan jelas."
          />
          <UFormField label="Kapasitas Penanda Tangan (Pengurus / PIC / Kuasa)" required>
            <URadioGroup v-model="signerCapacity" :items="signerCapacityOptions" :disabled="isReadonly" orientation="horizontal" />
          </UFormField>
          <div class="grid gap-3 md:grid-cols-2">
            <UFormField label="NPWP / NIK Penanda Tangan" :required="signerCapacity === 'kuasa_wajib_pajak'">
              <UInput v-model="signerNpwp" :disabled="isReadonly || signerCapacity === 'wajib_pajak'" placeholder="16 digit NPWP" class="w-full" />
            </UFormField>
            <UFormField label="Nama Pengurus / Penanda Tangan" required>
              <UInput v-model="signerName" :disabled="isReadonly" placeholder="Nama Direktur / Pengurus / Kuasa" class="w-full" />
            </UFormField>
          </div>
        </div>
      </section>
    </template>

    <!-- ===================== L-1 REKONSILIASI LAPKEU & NERACA ===================== -->
    <template v-else-if="activeTab === 'l1'">
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-extrabold">{{ form.header.sektor_usaha }} Bagian I — Rekonsiliasi Laporan Laba Rugi (10 Kolom Coretax)</h2>
            <p class="text-xs text-muted">
              Laba Komersial: <strong>Rp {{ money(calc.laba_sebelum_pajak_komersial) }}</strong> ·
              Koreksi (+): <strong>Rp {{ money(calc.total_koreksi_positif) }}</strong> ·
              Koreksi (-): <strong>Rp {{ money(calc.total_koreksi_negatif) }}</strong> ·
              Penghasilan Neto Fiskal DN: <strong class="text-indigo-700">Rp {{ money(calc.penghasilan_neto_fiskal_dn) }}</strong>
            </p>
          </div>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Akun L/R" @click="addLrRow" />
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="border-b bg-slate-50 text-left">
                <th class="p-1.5">Kode</th>
                <th class="p-1.5">Nama Akun</th>
                <th class="p-1.5">Kategori</th>
                <th class="p-1.5">Komersial</th>
                <th class="p-1.5">Non-Objek</th>
                <th class="p-1.5">PPh Final</th>
                <th class="p-1.5">Objek Tdk Final</th>
                <th class="p-1.5">Fiskal (+)</th>
                <th class="p-1.5">Fiskal (-)</th>
                <th class="p-1.5">Kode FPO/FNE</th>
                <th class="p-1.5 text-right">Nilai Fiskal</th>
                <th class="p-1.5" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in form.l1_laba_rugi" :key="i" class="border-b">
                <td class="p-1"><UInput v-model="row.kode_akun" :disabled="isReadonly" size="xs" class="w-16" /></td>
                <td class="p-1"><UInput v-model="row.nama_akun" :disabled="isReadonly" size="xs" class="min-w-44" /></td>
                <td class="p-1"><USelect v-model="row.kategori" :items="LR_KATEGORI_OPTIONS" :disabled="isReadonly" size="xs" class="min-w-32" /></td>
                <td class="p-1"><UInputNumber v-model="row.nilai_komersial" :increment="false" :decrement="false" :disabled="isReadonly" size="xs" class="min-w-32" /></td>
                <td class="p-1"><UInputNumber v-model="row.tidak_objek" :min="0" :increment="false" :decrement="false" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
                <td class="p-1"><UInputNumber v-model="row.pph_final" :min="0" :increment="false" :decrement="false" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
                <td class="p-1 text-right font-mono text-muted">{{ money(calcBadanLrRow(row).objekTidakFinal) }}</td>
                <td class="p-1"><UInputNumber v-model="row.penyesuaian_positif" :min="0" :increment="false" :decrement="false" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
                <td class="p-1"><UInputNumber v-model="row.penyesuaian_negatif" :min="0" :increment="false" :decrement="false" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
                <td class="p-1">
                  <USelectMenu
                    v-model="row.kode_penyesuaian"
                    :items="KODE_PENYESUAIAN_FISKAL"
                    value-key="value"
                    multiple
                    placeholder="Kode"
                    :disabled="isReadonly"
                    size="xs"
                    class="min-w-32"
                  />
                </td>
                <td class="p-1 text-right font-mono font-bold">{{ money(calcBadanLrRow(row).nilaiFiskal) }}</td>
                <td class="p-1"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l1_laba_rugi.splice(i, 1)" /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- L-1 Neraca -->
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-extrabold">{{ form.header.sektor_usaha }} Bagian II — Laporan Posisi Keuangan (Neraca)</h2>
            <p class="text-xs text-muted">
              Total Aset: <strong>Rp {{ money(calc.total_aset) }}</strong> ·
              Liabilitas + Ekuitas: <strong>Rp {{ money((calc.total_liabilitas || 0) + (calc.total_ekuitas || 0)) }}</strong> ·
              <UBadge :color="calc.neraca_seimbang ? 'success' : 'error'" variant="subtle" size="xs">
                {{ calc.neraca_seimbang ? 'Seimbang ✓' : `Selisih Rp ${money(calc.neraca_selisih)}` }}
              </UBadge>
            </p>
          </div>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Akun Neraca" @click="addNeracaRow" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">Kode Akun</th>
              <th class="p-2">Nama Akun Neraca</th>
              <th class="p-2">Kelompok</th>
              <th class="p-2">Nilai (Rp)</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l1_neraca" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.kode_akun" :disabled="isReadonly" size="xs" class="w-24" /></td>
              <td class="p-1.5"><UInput v-model="row.nama_akun" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><USelect v-model="row.kategori" :items="NERACA_KATEGORI_OPTIONS" :disabled="isReadonly" size="xs" class="min-w-44" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.nilai" :increment="false" :decrement="false" :disabled="isReadonly" size="xs" class="min-w-36" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l1_neraca.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>

    <!-- ===================== L-2 KEPEMILIKAN ===================== -->
    <template v-else-if="activeTab === 'l2'">
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <div>
            <h2 class="text-sm font-extrabold">L-2 Bagian A.1 — Daftar Pemegang Saham / Pemilik Modal &amp; Dividen (Wajib)</h2>
            <p class="text-xs text-muted">Total Kepemilikan: <strong>{{ calc.total_saham_persen ?? 0 }}%</strong> · Total Dividen: <strong>Rp {{ money(calc.total_dividen) }}</strong></p>
          </div>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Pemegang Saham" @click="addPemegangSaham" />
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="border-b bg-slate-50 text-left">
                <th class="p-2">Nama</th>
                <th class="p-2">NPWP / NIK</th>
                <th class="p-2">Alamat</th>
                <th class="p-2">Modal Disetor (Rp)</th>
                <th class="p-2">%</th>
                <th class="p-2">Dividen (Rp)</th>
                <th class="p-2" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in form.l2_pemegang_saham" :key="i" class="border-b">
                <td class="p-1.5"><UInput v-model="row.nama" :disabled="isReadonly" size="xs" class="min-w-36" /></td>
                <td class="p-1.5"><UInput v-model="row.npwp_nik" :disabled="isReadonly" size="xs" class="min-w-36" /></td>
                <td class="p-1.5"><UInput v-model="row.alamat" :disabled="isReadonly" size="xs" class="min-w-36" /></td>
                <td class="p-1.5"><UInputNumber v-model="row.jumlah_modal" :min="0" :disabled="isReadonly" size="xs" class="min-w-32" /></td>
                <td class="p-1.5"><UInputNumber v-model="row.persentase" :min="0" :max="100" :step="0.5" :disabled="isReadonly" size="xs" class="w-24" /></td>
                <td class="p-1.5"><UInputNumber v-model="row.dividen" :min="0" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
                <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l2_pemegang_saham.splice(i, 1)" /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-2 Bagian A.2 — Daftar Susunan Pengurus dan Komisaris (Wajib)</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Pengurus" @click="addPengurus" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">Nama</th>
              <th class="p-2">NPWP / NIK</th>
              <th class="p-2">Jabatan</th>
              <th class="p-2">Alamat</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l2_pengurus" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.nama" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInput v-model="row.npwp_nik" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInput v-model="row.jabatan" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInput v-model="row.alamat" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l2_pengurus.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="form.triggers.ada_afiliasi_l2b" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-2 Bagian B — Penyertaan Modal, Utang &amp; Piutang Afiliasi</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Afiliasi" @click="addAfiliasi" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">Nama Perusahaan</th>
              <th class="p-2">NPWP</th>
              <th class="p-2">Penyertaan Modal</th>
              <th class="p-2">Utang Afiliasi</th>
              <th class="p-2">Piutang Afiliasi</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l2_afiliasi" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.nama_perusahaan" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInput v-model="row.npwp" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.penyertaan_modal" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.utang_afiliasi" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.piutang_afiliasi" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l2_afiliasi.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>

    <!-- ===================== L-3 KREDIT PAJAK ===================== -->
    <template v-else-if="activeTab === 'l3'">
      <section v-if="form.triggers.ada_kredit_pajak_l3b" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <div>
            <h2 class="text-sm font-extrabold">L-3 Bagian B — Daftar Bukti Pemotongan/Pemungutan PPh Dalam Negeri (PPh 22 &amp; PPh 23)</h2>
            <p class="text-xs text-muted">Total Kredit Pajak Dalam Negeri: <strong>Rp {{ money(calc.kredit_pph22_23) }}</strong></p>
          </div>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Kredit Pajak" @click="addKreditPajak" />
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="border-b bg-slate-50 text-left">
                <th class="p-2">NPWP Pemotong</th>
                <th class="p-2">Nama Pemotong</th>
                <th class="p-2">No. Bukti</th>
                <th class="p-2">Tanggal</th>
                <th class="p-2">Jenis Pajak</th>
                <th class="p-2">DPP (Rp)</th>
                <th class="p-2">PPh Dipotong (Rp)</th>
                <th class="p-2" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in form.l3b_kredit_pajak" :key="i" class="border-b">
                <td class="p-1.5"><UInput v-model="row.npwp_pemotong" :disabled="isReadonly" size="xs" class="min-w-32" /></td>
                <td class="p-1.5"><UInput v-model="row.nama_pemotong" :disabled="isReadonly" size="xs" class="min-w-36" /></td>
                <td class="p-1.5"><UInput v-model="row.nomor_bukti" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
                <td class="p-1.5"><UInput v-model="row.tanggal_bukti" type="date" :disabled="isReadonly" size="xs" class="w-36" /></td>
                <td class="p-1.5"><UInput v-model="row.jenis_pajak" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
                <td class="p-1.5"><UInputNumber v-model="row.dpp" :min="0" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
                <td class="p-1.5"><UInputNumber v-model="row.pph_dipotong" :min="0" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
                <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l3b_kredit_pajak.splice(i, 1)" /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section v-if="form.triggers.ada_penghasilan_ln_l3a" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-3 Bagian A — Penghasilan Luar Negeri &amp; Kredit PPh Pasal 24</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Penghasilan LN" @click="addLuarNegeri" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">Negara</th>
              <th class="p-2">Jenis Penghasilan</th>
              <th class="p-2">Penghasilan Neto</th>
              <th class="p-2">PPh Dibayar di LN</th>
              <th class="p-2">Kredit PPh 24 Maks</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l3a_luar_negeri" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.negara" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInput v-model="row.jenis_penghasilan" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.penghasilan_neto" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.pph_dibayar_ln" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.kredit_pajak_pph24" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l3a_luar_negeri.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>

    <!-- ===================== L-4 FINAL & NON-OBJEK ===================== -->
    <template v-else-if="activeTab === 'l4'">
      <section v-if="form.triggers.ada_pph_final_l4a" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-4 Bagian A — Penghasilan yang Dikenakan PPh Bersifat Final</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Baris Final" @click="addFinal" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">Jenis Penghasilan</th>
              <th class="p-2">Dasar Pengenaan (Rp)</th>
              <th class="p-2">Tarif (%)</th>
              <th class="p-2">PPh Final Terutang (Rp)</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l4a_final" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.jenis_penghasilan" :disabled="isReadonly" size="xs" class="w-full" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.dasar_pengenaan" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.tarif_persen" :min="0" :max="100" :step="0.5" :disabled="isReadonly" size="xs" class="w-24" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.pph_terutang" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l4a_final.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="form.triggers.ada_non_objek_l4b" class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-4 Bagian B — Penghasilan Tidak Termasuk Objek Pajak</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Baris" @click="addNonObjek" />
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
            <tr v-for="(row, i) in form.l4b_non_objek" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.jenis_penghasilan" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.jumlah" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInput v-model="row.keterangan" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l4b_non_objek.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>

    <!-- ===================== L-5 TKU & UMKM ===================== -->
    <template v-else-if="activeTab === 'l5'">
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-5 Bagian A — Daftar Tempat Kegiatan Usaha (TKU / NITKU)</h2>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah TKU" @click="addTku" />
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b bg-slate-50 text-left">
              <th class="p-2">NITKU (22 Digit)</th>
              <th class="p-2">Nama TKU</th>
              <th class="p-2">Alamat</th>
              <th class="p-2">Status</th>
              <th class="p-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in form.l5a_tku" :key="i" class="border-b">
              <td class="p-1.5"><UInput v-model="row.nitku" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInput v-model="row.nama_tku" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInput v-model="row.alamat" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInput v-model="row.status" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l5a_tku.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-1 text-sm font-extrabold">L-5 Bagian B — Rekapitulasi Peredaran Bruto UMKM Badan (PP 55/2022 — 0,5%)</h2>
        <p class="mb-3 text-xs text-muted">
          Catatan: WP Badan <strong>tidak mendapatkan batas bebas pajak Rp500 juta</strong> (seluruh omzet dikenai 0,5%).
          Total Omzet: <strong>Rp {{ money(calc.umkm_total_bruto) }}</strong> · PPh Final 0,5%: <strong>Rp {{ money(calc.umkm_pph_terutang) }}</strong> · Sudah Dibayar: <strong>Rp {{ money(calc.umkm_pph_dibayar) }}</strong>
        </p>
        <div class="grid gap-2 md:grid-cols-3">
          <div v-for="row in form.l5b_umkm" :key="row.bulan" class="rounded border border-slate-200 p-2 text-xs">
            <strong class="mb-1 block">{{ monthLabels[row.bulan] }}</strong>
            <div class="flex flex-col gap-1.5">
              <UFormField label="Peredaran Bruto (Rp)"><UInputNumber v-model="row.peredaran_bruto" :min="0" :disabled="isReadonly" size="xs" class="w-full" /></UFormField>
              <UFormField label="PPh Final Dibayar (Rp)"><UInputNumber v-model="row.pph_final_dibayar" :min="0" :disabled="isReadonly" size="xs" class="w-full" /></UFormField>
            </div>
          </div>
        </div>
      </section>
    </template>

    <!-- ===================== L-6 PPh 25 ===================== -->
    <template v-else-if="activeTab === 'l6'">
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold">L-6 — Penghitungan Angsuran PPh Pasal 25 Tahun Pajak Berikutnya</h2>
        <div class="grid gap-3 md:grid-cols-2">
          <UFormField label="Penghasilan Tidak Teratur yang Dikeluarkan (Rp)">
            <UInputNumber v-model="form.l6_pph25.penghasilan_tidak_teratur" :min="0" :disabled="isReadonly" class="w-full" />
          </UFormField>
          <UFormField label="Kompensasi Kerugian Fiskal untuk PPh 25 (Rp)">
            <UInputNumber v-model="form.l6_pph25.kompensasi_kerugian" :min="0" :disabled="isReadonly" class="w-full" />
          </UFormField>
        </div>
        <div class="mt-4 rounded bg-indigo-50 p-3 text-sm">
          <div>Dasar Penghitungan PPh 25 (PPh Teratur − Kredit PPh 22/23/24): <strong>Rp {{ money(calc.dasar_pph25) }}</strong></div>
          <div class="mt-1 text-base font-extrabold text-indigo-800">Angsuran PPh Pasal 25 per Bulan (÷ 12): Rp {{ money(calc.angsuran_pph25_berikutnya) }}</div>
        </div>
      </section>
    </template>

    <!-- ===================== L-7 KOMPENSASI RUGI ===================== -->
    <template v-else-if="activeTab === 'l7'">
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-extrabold">L-7 — Penghitungan Kompensasi Kerugian Fiskal (Maks. 5 Tahun)</h2>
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
            <tr v-for="(row, i) in form.l7_kompensasi_rugi" :key="i" class="border-b">
              <td class="p-1.5"><UInputNumber v-model="row.tahun_rugi" :min="2015" :max="2100" :disabled="isReadonly" size="xs" class="w-24" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.jumlah_rugi" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.sudah_dikompensasi" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UInputNumber v-model="row.kompensasi_tahun_ini" :min="0" :disabled="isReadonly" size="xs" /></td>
              <td class="p-1.5"><UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l7_kompensasi_rugi.splice(i, 1)" /></td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>

    <!-- ===================== L-8 PASAL 31E ===================== -->
    <template v-else-if="activeTab === 'l8'">
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-2 text-sm font-extrabold">L-8 — Penghitungan Fasilitas Pengurangan Tarif PPh Pasal 31E Ayat (1) UU PPh</h2>
        <p class="mb-3 text-xs text-muted">
          Berlaku untuk WP Badan dalam negeri dengan Peredaran Bruto ≤ Rp50 Miliar. Bagian PKP dari peredaran bruto sampai dengan Rp4,8 Miliar memperoleh pengurangan tarif 50% (tarif efektif <strong>11%</strong>), sisanya dikenai tarif umum <strong>22%</strong>.
        </p>
        <UFormField label="Override Peredaran Bruto (kosongkan untuk otomatis memakai total Pendapatan Usaha L-1)" class="mb-4 max-w-md">
          <UInputNumber v-model="form.l8_pasal_31e.peredaran_bruto_override" :min="0" :disabled="isReadonly" placeholder="Otomatis dari L-1" class="w-full" />
        </UFormField>
        <div class="grid gap-2 text-sm md:grid-cols-2">
          <div class="flex justify-between border-b border-dashed py-1"><span>Peredaran Bruto Dasar 31E</span><strong>Rp {{ money(calc.peredaran_bruto_31e) }}</strong></div>
          <div class="flex justify-between border-b border-dashed py-1"><span>Total PKP (Dibulatkan Ribuan)</span><strong>Rp {{ money(calc.pkp) }}</strong></div>
          <div class="flex justify-between border-b border-dashed py-1"><span>PKP Mendapat Fasilitas (11%)</span><strong>Rp {{ money(calc.pkp_fasilitas_31e) }}</strong></div>
          <div class="flex justify-between border-b border-dashed py-1"><span>PPh Bagian Fasilitas (11%)</span><strong>Rp {{ money(calc.pph_fasilitas_31e) }}</strong></div>
          <div class="flex justify-between border-b border-dashed py-1"><span>PKP Tidak Mendapat Fasilitas (22%)</span><strong>Rp {{ money(calc.pkp_non_fasilitas_31e) }}</strong></div>
          <div class="flex justify-between border-b border-dashed py-1"><span>PPh Bagian Non-Fasilitas (22%)</span><strong>Rp {{ money(calc.pph_non_fasilitas_31e) }}</strong></div>
          <div class="flex justify-between py-1 text-base font-extrabold text-indigo-800 md:col-span-2"><span>Total PPh Terutang (L-8 → Induk Bagian D)</span><strong>Rp {{ money(calc.pph_terutang_bruto) }}</strong></div>
        </div>
      </section>
    </template>

    <!-- ===================== L-9 PENYUSUTAN ===================== -->
    <template v-else-if="activeTab === 'l9'">
      <section class="rounded-lg border border-slate-200 bg-white p-4">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-extrabold">L-9 — Daftar Penyusutan dan Amortisasi Fiskal (UU PPh Pasal 11)</h2>
            <p class="text-xs text-muted">
              Komersial: <strong>Rp {{ money(calc.total_penyusutan_komersial) }}</strong> ·
              Fiskal: <strong>Rp {{ money(calc.total_penyusutan_fiskal) }}</strong> ·
              Selisih (FPO-09 / FNE-02): <strong>Rp {{ money(calc.selisih_penyusutan) }}</strong>
            </p>
          </div>
          <UButton v-if="!isReadonly" size="xs" icon="i-lucide-plus" label="Tambah Aset Tetap" @click="addPenyusutan" />
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="border-b bg-slate-50 text-left">
                <th class="p-1.5">Nama Harta</th>
                <th class="p-1.5">Kelompok</th>
                <th class="p-1.5">Metode</th>
                <th class="p-1.5">Harga Perolehan</th>
                <th class="p-1.5">Peny. Komersial</th>
                <th class="p-1.5">Peny. Fiskal</th>
                <th class="p-1.5">NSBF</th>
                <th class="p-1.5" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in form.l9_penyusutan" :key="i" class="border-b">
                <td class="p-1"><UInput v-model="row.nama_harta" :disabled="isReadonly" size="xs" class="min-w-36" /></td>
                <td class="p-1"><USelect v-model="row.kelompok" :items="DEPRECIATION_KELOMPOK_OPTIONS" :disabled="isReadonly" size="xs" class="min-w-44" /></td>
                <td class="p-1"><USelect v-model="row.metode" :items="[{ label: 'Garis Lurus (GL)', value: 'GL' }, { label: 'Saldo Menurun (SM)', value: 'SM' }]" :disabled="isReadonly" size="xs" class="w-32" /></td>
                <td class="p-1"><UInputNumber v-model="row.harga_perolehan" :min="0" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
                <td class="p-1"><UInputNumber v-model="row.penyusutan_komersial" :min="0" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
                <td class="p-1"><UInputNumber v-model="row.penyusutan_fiskal" :min="0" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
                <td class="p-1"><UInputNumber v-model="row.nilai_sisa_buku_fiskal" :min="0" :disabled="isReadonly" size="xs" class="min-w-28" /></td>
                <td class="p-1 flex gap-1">
                  <UButton v-if="!isReadonly" icon="i-lucide-calculator" size="xs" variant="soft" title="Hitung tarif fiskal otomatis" @click="autoCalcDep(row)" />
                  <UButton v-if="!isReadonly" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost" @click="form.l9_penyusutan.splice(i, 1)" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <!-- ===================== L-10 s.d. L-14 (RINGKAS / DEKLARASI) ===================== -->
    <template v-else-if="activeTab === 'l10_14'">
      <section v-if="form.triggers.ada_tp_l10" class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold">L-10A–D — Deklarasi Transaksi Hubungan Istimewa (Transfer Pricing)</h2>
        <div class="grid gap-3 md:grid-cols-2">
          <UCheckbox v-model="form.l10_tp.ada_transaksi_afiliasi" :disabled="isReadonly" label="Ada transaksi dipengaruhi hubungan istimewa (L-10A/B)" />
          <UCheckbox v-model="form.l10_tp.ada_tax_haven" :disabled="isReadonly" label="Ada transaksi dengan negara Tax Haven (L-10C)" />
          <UCheckbox v-model="form.l10_tp.wajib_tp_doc" :disabled="isReadonly" label="Wajib menyelenggarakan Master File & Local File (L-10D)" />
          <UFormField label="Total Nilai Transaksi Afiliasi (Rp)"><UInputNumber v-model="form.l10_tp.nilai_transaksi_afiliasi" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
        </div>
      </section>

      <section v-if="form.triggers.ada_biaya_tertentu_l11a || form.triggers.ada_biaya_pinjaman_l11b" class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold">L-11A–C — Biaya Tertentu, DER (4:1), EBITDA &amp; Utang Luar Negeri</h2>
        <div class="grid gap-3 md:grid-cols-3">
          <UFormField label="Biaya Promosi & Natura (L-11A)"><UInputNumber v-model="form.l11_biaya_pinjaman.biaya_promosi" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="Biaya Entertainment (L-11A)"><UInputNumber v-model="form.l11_biaya_pinjaman.biaya_entertainment" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="Piutang Tak Tertagih (L-11A)"><UInputNumber v-model="form.l11_biaya_pinjaman.piutang_tak_tertagih" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="Rata-rata Utang (L-11B DER)"><UInputNumber v-model="form.l11_biaya_pinjaman.total_utang_rata" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="Rata-rata Modal (L-11B DER)"><UInputNumber v-model="form.l11_biaya_pinjaman.total_modal_rata" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="Utang Swasta Luar Negeri (L-11C)"><UInputNumber v-model="form.l11_biaya_pinjaman.utang_luar_negeri" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
        </div>
      </section>

      <section v-if="form.triggers.adalah_but_l12" class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold">L-12A–B — Khusus Bentuk Usaha Tetap (BUT — PPh Pasal 26 Ayat 4)</h2>
        <div class="grid gap-3 md:grid-cols-2">
          <UFormField label="Tarif PPh 26(4) / P3B (%)"><UInputNumber v-model="form.l12_but.tarif_pph26_4_persen" :min="0" :max="100" :disabled="isReadonly" class="w-full" /></UFormField>
          <div class="flex items-end pb-1"><UCheckbox v-model="form.l12_but.ditanamkan_kembali" :disabled="isReadonly" label="PKP sesudah pajak ditanamkan kembali di Indonesia (L-12B)" /></div>
        </div>
      </section>

      <section v-if="form.triggers.ada_fasilitas_l13" class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold">L-13A–C — Fasilitas Penanaman Modal, Super Tax Deduction &amp; Tax Holiday</h2>
        <div class="grid gap-3 md:grid-cols-3">
          <UFormField label="Jenis Fasilitas / Nomor SK"><UInput v-model="form.l13_fasilitas.nomor_sk" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="L-13B Tambahan Pengurang Bruto (Super Deduction)"><UInputNumber v-model="form.l13_fasilitas.pengurangan_penghasilan_bruto" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="L-13C Fasilitas Pengurangan PPh Badan"><UInputNumber v-model="form.l13_fasilitas.pengurangan_pph_badan" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
        </div>
      </section>

      <section v-if="form.triggers.ada_sisa_lebih_l14" class="rounded-lg border border-slate-200 bg-white p-4">
        <h2 class="mb-3 text-sm font-extrabold">L-14 — Penggunaan Sisa Lebih Sarana &amp; Prasarana (Yayasan / Pendidikan)</h2>
        <div class="grid gap-3 md:grid-cols-2">
          <UFormField label="Jumlah Sisa Lebih (Rp)"><UInputNumber v-model="form.l14_sisa_lebih.jumlah_sisa_lebih" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
          <UFormField label="Digunakan untuk Sarana & Prasarana (Rp)"><UInputNumber v-model="form.l14_sisa_lebih.digunakan_sarana_prasarana" :min="0" :disabled="isReadonly" class="w-full" /></UFormField>
        </div>
      </section>
    </template>
  </div>
</template>
