/**
 * Types, reference catalogs, and helper functions for SPT Tahunan OP & Badan (PER-11/PJ/2025).
 */
import type { TaxReturnRead, TaxReturnType } from '~/types/api'

export function isSptTahunan(returnType: TaxReturnType | string | null | undefined): boolean {
  return returnType === 'pph_op_tahunan' || returnType === 'pph_badan_tahunan'
}

export function formatSptPeriod(spt: Pick<TaxReturnRead, 'return_type' | 'tax_month' | 'tax_year'>): string {
  if (isSptTahunan(spt.return_type)) return `Tahun ${spt.tax_year}`
  return `${monthLabels[spt.tax_month] ?? spt.tax_month} ${spt.tax_year}`
}

export const PTKP_OPTIONS = [
  { label: 'TK/0 — Tidak Kawin, 0 Tanggungan (Rp 54.000.000)', value: 'TK/0', amount: 54_000_000 },
  { label: 'TK/1 — Tidak Kawin, 1 Tanggungan (Rp 58.500.000)', value: 'TK/1', amount: 58_500_000 },
  { label: 'TK/2 — Tidak Kawin, 2 Tanggungan (Rp 63.000.000)', value: 'TK/2', amount: 63_000_000 },
  { label: 'TK/3 — Tidak Kawin, 3 Tanggungan (Rp 67.500.000)', value: 'TK/3', amount: 67_500_000 },
  { label: 'K/0 — Kawin, 0 Tanggungan (Rp 58.500.000)', value: 'K/0', amount: 58_500_000 },
  { label: 'K/1 — Kawin, 1 Tanggungan (Rp 63.000.000)', value: 'K/1', amount: 63_000_000 },
  { label: 'K/2 — Kawin, 2 Tanggungan (Rp 67.500.000)', value: 'K/2', amount: 67_500_000 },
  { label: 'K/3 — Kawin, 3 Tanggungan (Rp 72.000.000)', value: 'K/3', amount: 72_000_000 },
  { label: 'K/I/0 — Kawin Penghasilan Istri Digabung, 0 Tanggungan (Rp 112.500.000)', value: 'K/I/0', amount: 112_500_000 },
  { label: 'K/I/1 — Kawin Penghasilan Istri Digabung, 1 Tanggungan (Rp 117.000.000)', value: 'K/I/1', amount: 117_000_000 },
  { label: 'K/I/2 — Kawin Penghasilan Istri Digabung, 2 Tanggungan (Rp 121.500.000)', value: 'K/I/2', amount: 121_500_000 },
  { label: 'K/I/3 — Kawin Penghasilan Istri Digabung, 3 Tanggungan (Rp 126.000.000)', value: 'K/I/3', amount: 126_000_000 }
]

export const OP_SUMBER_OPTIONS = [
  { label: 'Pekerjaan (Karyawan / Pegawai)', value: 'pekerjaan' },
  { label: 'Kegiatan Usaha (UMKM / Pembukuan)', value: 'kegiatan_usaha' },
  { label: 'Pekerjaan Bebas (Dokter / Konsultan / Freelancer)', value: 'pekerjaan_bebas' },
  { label: 'Kombinasi (Pekerjaan & Usaha / Pekerjaan Bebas)', value: 'kombinasi' }
]

export const OP_METODE_OPTIONS = [
  { label: 'Pencatatan', value: 'pencatatan' },
  { label: 'Pembukuan', value: 'pembukuan' }
]

export const OP_SUAMI_ISTRI_OPTIONS = [
  { label: 'KK — Kepala Keluarga (NPWP Gabung)', value: 'KK' },
  { label: 'HB — Hidup Berpisah (Putusan Hakim)', value: 'HB' },
  { label: 'PH — Pisah Harta (Memicu Lampiran L-4B)', value: 'PH' },
  { label: 'MT — Memilih Terpisah (Memicu Lampiran L-4B)', value: 'MT' }
]

export const OP_HARTA_KELOMPOK_OPTIONS = [
  { label: 'Kas dan Setara Kas (0101–0109)', value: 'kas' },
  { label: 'Piutang', value: 'piutang' },
  { label: 'Investasi / Sekuritas', value: 'investasi' },
  { label: 'Harta Bergerak (Alat Transportasi)', value: 'bergerak' },
  { label: 'Harta Tidak Bergerak (Tanah & Bangunan)', value: 'tidak_bergerak' },
  { label: 'Harta Lainnya (Emas, Elektronik, dll.)', value: 'lainnya' }
]

export const OP_KAS_CODE_OPTIONS = [
  { label: '0101 — Uang Tunai / Bank Note / Koin', value: '0101' },
  { label: '0102 — Tabungan', value: '0102' },
  { label: '0103 — Giro', value: '0103' },
  { label: '0104 — Deposito', value: '0104' },
  { label: '0105 — Uang Elektronik (e-Wallet)', value: '0105' },
  { label: '0106 — Cek', value: '0106' },
  { label: '0107 — Wesel', value: '0107' },
  { label: '0108 — Commercial Paper', value: '0108' },
  { label: '0109 — Setara Kas Lainnya', value: '0109' }
]

export const OP_SEKTOR_PEMBUKUAN_OPTIONS = [
  { label: 'Dagang (L-3A-1)', value: 'dagang' },
  { label: 'Jasa (L-3A-2)', value: 'jasa' },
  { label: 'Industri (L-3A-3)', value: 'industri' }
]

export const BADAN_SEKTOR_OPTIONS = [
  { label: 'L-1A — Sektor Usaha Umum', value: 'L-1A' },
  { label: 'L-1B — Sektor Manufaktur', value: 'L-1B' },
  { label: 'L-1C — Sektor Dagang / Perdagangan', value: 'L-1C' },
  { label: 'L-1D — Sektor Jasa', value: 'L-1D' },
  { label: 'L-1E — Bank Konvensional', value: 'L-1E' },
  { label: 'L-1F — Dana Pensiun', value: 'L-1F' },
  { label: 'L-1G — Asuransi', value: 'L-1G' },
  { label: 'L-1H — Properti / Real Estate', value: 'L-1H' },
  { label: 'L-1I — Bank Syariah', value: 'L-1I' },
  { label: 'L-1J — Infrastruktur', value: 'L-1J' },
  { label: 'L-1K — Sekuritas / Pasar Modal', value: 'L-1K' },
  { label: 'L-1L — Lembaga Pembiayaan', value: 'L-1L' }
]

export const BADAN_OPINI_OPTIONS = [
  { label: 'Wajar Tanpa Pengecualian (WTP)', value: 'WTP' },
  { label: 'WTP dengan Paragraf Penjelasan', value: 'WTP_PENJELASAN' },
  { label: 'Wajar Dengan Pengecualian (WDP)', value: 'WDP' },
  { label: 'Tidak Wajar', value: 'TIDAK_WAJAR' },
  { label: 'Tidak Menyatakan Pendapat (Disclaimer)', value: 'DISCLAIMER' }
]

export const BADAN_TARIF_OPTIONS = [
  { label: 'Tarif Fasilitas Pasal 31E Ayat (1) — Omzet s.d. Rp50 M (Mengaktifkan L-8)', value: 'pasal_31e' },
  { label: 'Tarif Ketentuan Umum Pasal 17(1)b — 22%', value: 'umum_22' },
  { label: 'Tarif Fasilitas Perusahaan Terbuka (Tbk) Pasal 17(2b) — 19%', value: 'tbk_19' },
  { label: 'UMKM PPh Final 0,5% (PP 55/2022) — Omzet s.d. Rp4,8 M (L-5B)', value: 'umkm_final' }
]

/** Official PER-11/PJ/2025 fiscal adjustment codes (note: FPO-03 omitted per DJP regulation). */
export const KODE_PENYESUAIAN_FISKAL = [
  { label: 'FPO-01 — Biaya kepentingan pribadi WP/tanggungan', value: 'FPO-01' },
  { label: 'FPO-02 — Premi asuransi kesehatan/jiwa dibayar WP', value: 'FPO-02' },
  { label: 'FPO-04 — Imbalan melebihi kewajaran pihak afiliasi', value: 'FPO-04' },
  { label: 'FPO-05 — Harta dihibahkan, bantuan, atau sumbangan', value: 'FPO-05' },
  { label: 'FPO-06 — Pajak Penghasilan (PPh) dibebankan sebagai biaya', value: 'FPO-06' },
  { label: 'FPO-07 — Gaji dibayarkan kepada pemilik/sekutu CV', value: 'FPO-07' },
  { label: 'FPO-08 — Sanksi administratif perpajakan (denda/bunga)', value: 'FPO-08' },
  { label: 'FPO-09 — Selisih lebih penyusutan komersial > fiskal', value: 'FPO-09' },
  { label: 'FPO-10 — Selisih lebih amortisasi komersial > fiskal', value: 'FPO-10' },
  { label: 'FPO-11 — Biaya 3M penghasilan Final / Non-Objek', value: 'FPO-11' },
  { label: 'FPO-12 — Penyesuaian fiskal positif lainnya', value: 'FPO-12' },
  { label: 'FNE-01 — Penghasilan PPh Final / Bukan Objek Pajak', value: 'FNE-01' },
  { label: 'FNE-02 — Selisih kurang penyusutan komersial < fiskal', value: 'FNE-02' },
  { label: 'FNE-03 — Selisih kurang amortisasi komersial < fiskal', value: 'FNE-03' },
  { label: 'FNE-04 — Penyesuaian fiskal negatif lainnya', value: 'FNE-04' }
]

export const DEPRECIATION_KELOMPOK_OPTIONS = [
  { label: 'Kelompok 1 (4 thn — GL 25% / SM 50%)', value: 'kel_1', gl: 0.25, sm: 0.5 },
  { label: 'Kelompok 2 (8 thn — GL 12,5% / SM 25%)', value: 'kel_2', gl: 0.125, sm: 0.25 },
  { label: 'Kelompok 3 (16 thn — GL 6,25% / SM 12,5%)', value: 'kel_3', gl: 0.0625, sm: 0.125 },
  { label: 'Kelompok 4 (20 thn — GL 5% / SM 10%)', value: 'kel_4', gl: 0.05, sm: 0.1 },
  { label: 'Bangunan Permanen (20 thn — GL 5%)', value: 'bangunan_permanen', gl: 0.05, sm: 0.05 },
  { label: 'Bangunan Tidak Permanen (10 thn — GL 10%)', value: 'bangunan_tidak_permanen', gl: 0.1, sm: 0.1 }
]

export const LR_KATEGORI_OPTIONS = [
  { label: 'Pendapatan Usaha', value: 'pendapatan' },
  { label: 'HPP / Beban Pokok', value: 'hpp' },
  { label: 'Beban Usaha', value: 'beban_usaha' },
  { label: 'Pendapatan Luar Usaha', value: 'pendapatan_lain' },
  { label: 'Beban Luar Usaha', value: 'beban_lain' }
]

export const NERACA_KATEGORI_OPTIONS = [
  { label: 'Aset Lancar', value: 'aset_lancar' },
  { label: 'Aset Tidak Lancar', value: 'aset_tidak_lancar' },
  { label: 'Liabilitas Jangka Pendek', value: 'liabilitas_pendek' },
  { label: 'Liabilitas Jangka Panjang', value: 'liabilitas_panjang' },
  { label: 'Ekuitas', value: 'ekuitas' }
]

export function calcDepreciationFiscal(harga: number, kelompok: string, metode: 'GL' | 'SM'): number {
  const item = DEPRECIATION_KELOMPOK_OPTIONS.find(k => k.value === kelompok)
  const rate = item ? (metode === 'SM' ? item.sm : item.gl) : 0.25
  return Math.round(Math.max(0, Number(harga) || 0) * rate)
}

export function calcBadanLrRow(row: {
  kategori: string
  nilai_komersial: number
  tidak_objek: number
  pph_final: number
  penyesuaian_positif: number
  penyesuaian_negatif: number
}) {
  const kom = Number(row.nilai_komersial) || 0
  const nonObj = Number(row.tidak_objek) || 0
  const fin = Number(row.pph_final) || 0
  const fpo = Number(row.penyesuaian_positif) || 0
  const fne = Number(row.penyesuaian_negatif) || 0
  const objekTidakFinal = kom - nonObj - fin
  const isRev = row.kategori === 'pendapatan' || row.kategori === 'pendapatan_lain'
  const nilaiFiskal = isRev ? objekTidakFinal + fpo - fne : objekTidakFinal - fpo + fne
  return { objekTidakFinal, nilaiFiskal }
}
