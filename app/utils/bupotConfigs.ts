import type { BupotModule } from '~/utils/bupot'
import type { Bp21SptFlag, Bp21Status, Bp21TaxFacility, Bp21TaxNature, BpnrExtra } from '~/types/api'

export type BupotRole = 'siswa' | 'guru'

export type BupotTaxAmountMode = 'dpp' | 'gross_percent'
export type BupotTableVariant = 'standard' | 'setor' | 'bpmp'
export type BupotFacilityMode = 'none' | 'standard' | 'non_resident'
export type BupotValidationMode = 'bupot' | 'bppu_dpp' | 'setor' | 'bpnr'

/**
 * Unified read row shape across all 7 e-Bupot modules so <BupotIndexPage> and
 * <BupotFormPage> can operate without `any`.
 */
export interface BupotRow extends Partial<BpnrExtra> {
  id: number
  class_id: number | null
  status: Bp21Status
  withholding_number: string | null
  spt_flag: Bp21SptFlag | null
  tax_month: number
  tax_year: number
  electronic_signature_status: string
  withholder_npwp?: string | null
  withholder_name?: string | null
  withholder_nitku?: string | null
  recipient_identity_number: string | null
  recipient_name: string | null
  recipient_nitku?: string | null
  ptkp_status?: string | null
  ter_category?: string | null
  tax_type?: string | null
  tax_object_code: string
  tax_object_name?: string | null
  income_type?: string | null
  tax_nature: Bp21TaxNature
  tax_facility: Bp21TaxFacility
  previous_gross_income?: number
  gross_income?: number
  dpp: number
  dpp_percent?: number
  rate_percent: number
  income_tax: number
  kap_kjs: string | null
  nomor_skd?: string | null
  document_type: string | null
  document_number: string | null
  document_date: string | null
  document_nitku: string | null
  score: number | null
}

export interface BupotListData {
  items: BupotRow[]
  total: number
  page: number
  size: number
}

export interface BupotImportRowResult {
  row: number
  success: boolean
  id?: number | null
  error?: string | null
}

export interface BupotImportData {
  total_rows: number
  imported: number
  failed: number
  results: BupotImportRowResult[]
}

export interface BupotSlipConfig {
  module: BupotModule
  /** Short uppercase code used in toasts, modals, and headings (e.g. BPPU, BP21, MP). */
  shortLabel: string
  /** Breadcrumb label on index and create pages. */
  breadcrumbLabel: string
  /** Sidebar title on index page (bp26 differs slightly from breadcrumb). */
  sideTitle: string
  /** Primary button label on index page toolbar. */
  createButtonLabel: string
  /** Create/edit page main heading (after "Edit Konsep " when editing). */
  formTitle: string
  /** Optional guru create/edit labels (only bp21 and bpmp have guru pages). */
  guru?: {
    breadcrumbName: string
    createBreadcrumb: string
    editBreadcrumb: string
    createTitle: string
    editTitle: string
    recipientLabel: string
  }
  /** Optional SiswaGuruExamplesCard shown on siswa index page. */
  guruExamples?: {
    module: 'bp21' | 'bpmp'
    label: string
  }
  /** Index page features. */
  hasImport: boolean
  hasExtraFilters: boolean
  tableVariant: BupotTableVariant
  taxObjectAsBadge: boolean
  rowCancelButton: boolean
  bpeBeforeCancel: boolean
  scoreBadgeIssuedOnly: boolean
  taxFacilityDisplay: 'label' | 'raw'
  /** Form page features. */
  hasCounterparty: boolean
  counterpartyPlacement: 'info' | 'tax' | 'none'
  hasRecipientNitku: boolean
  hasRecipientIdentityHelp?: string
  recipientNameLabel: string
  facilityMode: BupotFacilityMode
  facilityFieldLabel: string
  taxSectionTitle: string
  taxObjectUsesTaxTypeField: boolean
  taxAmountMode: BupotTaxAmountMode
  dppPercentLabel: string
  defaultTaxNature: Bp21TaxNature
  defaultTaxType: string
  defaultRatePercent: number
  rateLabel: string
  rateDescription?: string
  rateStep?: string
  manualRate: boolean
  manualIncomeTax: boolean
  incomeTaxDescription?: string
  kapLabel: string
  /** Show PTKP dropdown inside tax section (bp21) or dedicated section (bpmp). */
  ptkpMode: 'none' | 'tax_section' | 'dedicated_section'
  /** Show "Nama Fasilitas: Tanpa Fasilitas" read-only input (bpmp siswa). */
  showStaticNoFacilityLabel: boolean
  /** Show previous_gross_income & calculation_method (bp21 siswa). */
  hasBp21Extras: boolean
  /** Show BPNR foreign-recipient and payment/SP2D fields. */
  hasBpnrExtras: boolean
  /** Apply Pasal 23 x2 no-NPWP multiplier preview (bppu). */
  pasal23NoNpwpDouble: boolean
  /** Validation strategy matching existing helpers in utils/bupot.ts. */
  validationMode: BupotValidationMode
  /** Include withholder_npwp/name/nitku in form payload. */
  includeWithholderFields: boolean
  /** Include tax_type / tax_object_name / income_type in form payload. */
  includeTaxTypeInPayload: boolean
  includeTaxObjectNameInPayload: boolean
  includeIncomeTypeInPayload: boolean
  includeTreatyNullFields: boolean
  /** Apply SKB/rate_0 zeroing rule in preview tax calculation. */
  zeroOnSkbOrRate0: boolean
  zeroOnSkbOnly: boolean
  /** Keep form status/nature fields cleanly formatted. */
  showInfoNoteOnForm: boolean
}

export const bupotPtkpFallbackOptions = [
  'TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'
]

/** PMK 168/2023 Art. 3: PTKP status determines TER category. */
export const bupotTerCategoryByPtkp: Record<string, string> = {
  'TK/0': 'A',
  'TK/1': 'A',
  'K/0': 'A',
  'TK/2': 'B',
  'TK/3': 'B',
  'K/1': 'B',
  'K/2': 'B',
  'K/3': 'C'
}

// TODO(paritas): the reference's Metode Pembayaran options are not captured yet.
export const bupotPaymentMethodOptions = ['Transfer / Pemindahbukuan', 'Tunai']

export const bupotConfigs: Record<BupotModule, BupotSlipConfig> = {
  bppu: {
    module: 'bppu',
    shortLabel: 'BPPU',
    breadcrumbLabel: 'BPPU - Bukti Pemotongan PPh Unifikasi',
    sideTitle: 'BPPU - Bukti Pemotongan PPh Unifikasi',
    createButtonLabel: 'Create eBupot BPU',
    formTitle: 'EBUPOT BPU',
    hasImport: true,
    hasExtraFilters: true,
    tableVariant: 'standard',
    taxObjectAsBadge: false,
    rowCancelButton: true,
    bpeBeforeCancel: false,
    scoreBadgeIssuedOnly: false,
    taxFacilityDisplay: 'label',
    hasCounterparty: true,
    counterpartyPlacement: 'info',
    hasRecipientNitku: true,
    recipientNameLabel: 'Nama',
    facilityMode: 'standard',
    facilityFieldLabel: 'Fasilitas Pajak yang Dimiliki oleh Penerima Penghasilan',
    taxSectionTitle: 'Pajak Penghasilan (Rp)',
    taxObjectUsesTaxTypeField: true,
    taxAmountMode: 'dpp',
    dppPercentLabel: 'DPP (%)',
    defaultTaxNature: 'final',
    defaultTaxType: '',
    defaultRatePercent: 0,
    rateLabel: 'Tarif (%)',
    rateDescription: 'Terisi otomatis sesuai Nama Objek Pajak yang dipilih',
    rateStep: '0.01',
    manualRate: false,
    manualIncomeTax: false,
    kapLabel: 'KAP',
    ptkpMode: 'none',
    showStaticNoFacilityLabel: false,
    hasBp21Extras: false,
    hasBpnrExtras: false,
    pasal23NoNpwpDouble: true,
    validationMode: 'bppu_dpp',
    includeWithholderFields: true,
    includeTaxTypeInPayload: true,
    includeTaxObjectNameInPayload: true,
    includeIncomeTypeInPayload: true,
    includeTreatyNullFields: false,
    zeroOnSkbOrRate0: true,
    zeroOnSkbOnly: false,
    showInfoNoteOnForm: true
  },

  bp21: {
    module: 'bp21',
    shortLabel: 'BP21',
    breadcrumbLabel: 'BP 21 - Bukti Pemotongan Selain Pegawai Tetap',
    sideTitle: 'BP 21 - Bukti Pemotongan Selain Pegawai Tetap',
    createButtonLabel: 'Create eBupot BP21',
    formTitle: 'EBUPOT BP21',
    guru: {
      breadcrumbName: 'eBupot BP21',
      createBreadcrumb: 'Buat Simulasi BP21 Guru',
      editBreadcrumb: 'Edit Simulasi BP21 Guru',
      createTitle: 'Simulasi BP21 — Selain Pegawai Tetap',
      editTitle: 'Edit Simulasi BP21 (Guru)',
      recipientLabel: 'Nama Penerima'
    },
    guruExamples: { module: 'bp21', label: 'BP21' },
    hasImport: true,
    hasExtraFilters: true,
    tableVariant: 'standard',
    taxObjectAsBadge: false,
    rowCancelButton: false,
    bpeBeforeCancel: true,
    scoreBadgeIssuedOnly: true,
    taxFacilityDisplay: 'raw',
    hasCounterparty: true,
    counterpartyPlacement: 'info',
    hasRecipientNitku: true,
    recipientNameLabel: 'Nama',
    facilityMode: 'standard',
    facilityFieldLabel: 'Fasilitas Pajak yang Dimiliki oleh Penerima Penghasilan',
    taxSectionTitle: 'Pajak Penghasilan (Rp)',
    taxObjectUsesTaxTypeField: false,
    taxAmountMode: 'gross_percent',
    dppPercentLabel: 'DPP (%)',
    defaultTaxNature: 'non_final',
    defaultTaxType: '',
    defaultRatePercent: 5,
    rateLabel: 'Tarif (%)',
    rateDescription: 'Isi tarif manual sesuai Nama Objek Pajak yang dipilih',
    rateStep: '0.01',
    manualRate: true,
    manualIncomeTax: false,
    kapLabel: 'KAP-KJS',
    ptkpMode: 'tax_section',
    showStaticNoFacilityLabel: false,
    hasBp21Extras: true,
    hasBpnrExtras: false,
    pasal23NoNpwpDouble: false,
    validationMode: 'bupot',
    includeWithholderFields: true,
    includeTaxTypeInPayload: false,
    includeTaxObjectNameInPayload: false,
    includeIncomeTypeInPayload: true,
    includeTreatyNullFields: false,
    zeroOnSkbOrRate0: true,
    zeroOnSkbOnly: false,
    showInfoNoteOnForm: true
  },

  bp26: {
    module: 'bp26',
    shortLabel: 'BP26',
    breadcrumbLabel: 'BP 26 - Bukti Pemotongan WP Luar Negeri',
    sideTitle: 'BP 26 - Bukti Pemotongan Wajib Pajak Luar Negeri',
    createButtonLabel: 'Create eBupot BP26',
    formTitle: 'EBUPOT BP26',
    hasImport: true,
    hasExtraFilters: true,
    tableVariant: 'standard',
    taxObjectAsBadge: false,
    rowCancelButton: true,
    bpeBeforeCancel: true,
    scoreBadgeIssuedOnly: false,
    taxFacilityDisplay: 'label',
    hasCounterparty: true,
    counterpartyPlacement: 'tax',
    hasRecipientNitku: false,
    recipientNameLabel: 'Nama',
    facilityMode: 'non_resident',
    facilityFieldLabel: 'Nama Fasilitas',
    taxSectionTitle: 'Penghitungan Pajak Penghasilan',
    taxObjectUsesTaxTypeField: true,
    taxAmountMode: 'gross_percent',
    dppPercentLabel: 'DPP (%)',
    defaultTaxNature: 'final',
    defaultTaxType: '',
    defaultRatePercent: 0,
    rateLabel: 'Tarif (%)',
    manualRate: false,
    manualIncomeTax: false,
    kapLabel: 'KAP',
    ptkpMode: 'none',
    showStaticNoFacilityLabel: false,
    hasBp21Extras: false,
    hasBpnrExtras: false,
    pasal23NoNpwpDouble: false,
    validationMode: 'bupot',
    includeWithholderFields: false,
    includeTaxTypeInPayload: true,
    includeTaxObjectNameInPayload: true,
    includeIncomeTypeInPayload: false,
    includeTreatyNullFields: true,
    zeroOnSkbOrRate0: false,
    zeroOnSkbOnly: true,
    showInfoNoteOnForm: true
  },

  bpnr: {
    module: 'bpnr',
    shortLabel: 'BPNR',
    breadcrumbLabel: 'BPNR - Bukti Potong Non-Residen',
    sideTitle: 'BPNR - Bukti Potong Non-Residen',
    createButtonLabel: 'Create eBupot BPNR',
    formTitle: 'EBUPOT BPNR',
    hasImport: false,
    hasExtraFilters: false,
    tableVariant: 'standard',
    taxObjectAsBadge: true,
    rowCancelButton: false,
    bpeBeforeCancel: true,
    scoreBadgeIssuedOnly: true,
    taxFacilityDisplay: 'raw',
    hasCounterparty: true,
    counterpartyPlacement: 'tax',
    hasRecipientNitku: false,
    hasRecipientIdentityHelp: 'TIN dari negara asal (1–30 karakter: huruf, angka, - / .)',
    recipientNameLabel: 'Name',
    facilityMode: 'non_resident',
    facilityFieldLabel: 'Nama Fasilitas',
    taxSectionTitle: 'Penghitungan Pajak Penghasilan',
    taxObjectUsesTaxTypeField: true,
    taxAmountMode: 'gross_percent',
    dppPercentLabel: 'Tingkat Penghasilan Neto yang Dianggap (%)',
    defaultTaxNature: 'final',
    defaultTaxType: '',
    defaultRatePercent: 0,
    rateLabel: 'Tarif (%)(BPNR)',
    manualRate: false,
    manualIncomeTax: false,
    kapLabel: 'KAP',
    ptkpMode: 'none',
    showStaticNoFacilityLabel: false,
    hasBp21Extras: false,
    hasBpnrExtras: true,
    pasal23NoNpwpDouble: false,
    validationMode: 'bpnr',
    includeWithholderFields: false,
    includeTaxTypeInPayload: true,
    includeTaxObjectNameInPayload: true,
    includeIncomeTypeInPayload: false,
    includeTreatyNullFields: true,
    zeroOnSkbOrRate0: false,
    zeroOnSkbOnly: true,
    showInfoNoteOnForm: true
  },

  sp: {
    module: 'sp',
    shortLabel: 'SP',
    breadcrumbLabel: 'SP - Penyetoran Sendiri',
    sideTitle: 'SP - Penyetoran Sendiri',
    createButtonLabel: 'Create eBupot SP',
    formTitle: 'EBUPOT SETOR SENDIRI',
    hasImport: false,
    hasExtraFilters: false,
    tableVariant: 'setor',
    taxObjectAsBadge: true,
    rowCancelButton: false,
    bpeBeforeCancel: true,
    scoreBadgeIssuedOnly: true,
    taxFacilityDisplay: 'label',
    hasCounterparty: false,
    counterpartyPlacement: 'none',
    hasRecipientNitku: false,
    recipientNameLabel: 'Nama',
    facilityMode: 'standard',
    facilityFieldLabel: 'Fasilitas Pajak yang Dimiliki oleh Penyetor',
    taxSectionTitle: 'Pajak Penghasilan (Rp)',
    taxObjectUsesTaxTypeField: false,
    taxAmountMode: 'dpp',
    dppPercentLabel: 'DPP (%)',
    defaultTaxNature: 'non_final',
    defaultTaxType: '',
    defaultRatePercent: 0,
    rateLabel: 'Tarif (%)',
    manualRate: false,
    manualIncomeTax: false,
    kapLabel: 'KAP',
    ptkpMode: 'none',
    showStaticNoFacilityLabel: false,
    hasBp21Extras: false,
    hasBpnrExtras: false,
    pasal23NoNpwpDouble: false,
    validationMode: 'setor',
    includeWithholderFields: true,
    includeTaxTypeInPayload: false,
    includeTaxObjectNameInPayload: false,
    includeIncomeTypeInPayload: true,
    includeTreatyNullFields: false,
    zeroOnSkbOrRate0: true,
    zeroOnSkbOnly: false,
    showInfoNoteOnForm: true
  },

  cy: {
    module: 'cy',
    shortLabel: 'CY',
    breadcrumbLabel: 'CY - Pemotongan Digunggung',
    sideTitle: 'CY - Pemotongan Digunggung',
    createButtonLabel: 'Create eBupot CY',
    formTitle: 'EBUPOT PENYETORAN SECARA DIGUNGGUNG',
    hasImport: false,
    hasExtraFilters: false,
    tableVariant: 'setor',
    taxObjectAsBadge: true,
    rowCancelButton: false,
    bpeBeforeCancel: true,
    scoreBadgeIssuedOnly: true,
    taxFacilityDisplay: 'label',
    hasCounterparty: false,
    counterpartyPlacement: 'none',
    hasRecipientNitku: false,
    recipientNameLabel: 'Nama',
    facilityMode: 'standard',
    facilityFieldLabel: 'Fasilitas Pajak yang Dimiliki oleh Penyetor',
    taxSectionTitle: 'Pajak Penghasilan (Rp)',
    taxObjectUsesTaxTypeField: false,
    taxAmountMode: 'dpp',
    dppPercentLabel: 'DPP (%)',
    defaultTaxNature: 'non_final',
    defaultTaxType: '',
    defaultRatePercent: 0,
    rateLabel: 'Tarif (%)',
    manualRate: false,
    manualIncomeTax: false,
    kapLabel: 'KAP',
    ptkpMode: 'none',
    showStaticNoFacilityLabel: false,
    hasBp21Extras: false,
    hasBpnrExtras: false,
    pasal23NoNpwpDouble: false,
    validationMode: 'setor',
    includeWithholderFields: true,
    includeTaxTypeInPayload: false,
    includeTaxObjectNameInPayload: false,
    includeIncomeTypeInPayload: true,
    includeTreatyNullFields: false,
    zeroOnSkbOrRate0: true,
    zeroOnSkbOnly: false,
    showInfoNoteOnForm: true
  },

  bpmp: {
    module: 'bpmp',
    shortLabel: 'BPMP',
    breadcrumbLabel: 'BPMP - Bukti Pemotongan Bulanan Pegawai Tetap',
    sideTitle: 'BPMP - Bukti Pemotongan Bulanan Pegawai Tetap',
    createButtonLabel: 'Create eBupot MP',
    formTitle: 'EBUPOT MP',
    guru: {
      breadcrumbName: 'eBupot BPMP',
      createBreadcrumb: 'Buat Simulasi BPMP Guru',
      editBreadcrumb: 'Edit Simulasi BPMP Guru',
      createTitle: 'Simulasi BPMP — Bulanan Pegawai Tetap',
      editTitle: 'Edit Simulasi BPMP (Guru)',
      recipientLabel: 'Nama Pegawai'
    },
    guruExamples: { module: 'bpmp', label: 'BPMP' },
    hasImport: true,
    hasExtraFilters: true,
    tableVariant: 'bpmp',
    taxObjectAsBadge: false,
    rowCancelButton: true,
    bpeBeforeCancel: false,
    scoreBadgeIssuedOnly: false,
    taxFacilityDisplay: 'label',
    hasCounterparty: true,
    counterpartyPlacement: 'info',
    hasRecipientNitku: false,
    recipientNameLabel: 'Nama',
    facilityMode: 'none',
    facilityFieldLabel: 'Nama Fasilitas',
    taxSectionTitle: 'Penghitungan Pajak Penghasilan',
    taxObjectUsesTaxTypeField: true,
    taxAmountMode: 'gross_percent',
    dppPercentLabel: 'DPP (%)',
    defaultTaxNature: 'non_final',
    defaultTaxType: 'PPh 21',
    defaultRatePercent: 0,
    rateLabel: 'Tarif (%)',
    rateDescription: 'Hitung dan isi tarif (%) secara manual',
    rateStep: '0.01',
    manualRate: true,
    manualIncomeTax: true,
    incomeTaxDescription: 'Hitung dan isi nominal PPh (Rp) secara manual',
    kapLabel: 'KAP',
    ptkpMode: 'dedicated_section',
    showStaticNoFacilityLabel: true,
    hasBp21Extras: false,
    hasBpnrExtras: false,
    pasal23NoNpwpDouble: false,
    validationMode: 'bupot',
    includeWithholderFields: false,
    includeTaxTypeInPayload: true,
    includeTaxObjectNameInPayload: true,
    includeIncomeTypeInPayload: false,
    includeTreatyNullFields: false,
    zeroOnSkbOrRate0: false,
    zeroOnSkbOnly: false,
    showInfoNoteOnForm: true
  }
}
