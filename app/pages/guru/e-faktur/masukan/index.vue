<script setup lang="ts">
definePageMeta({ middleware: 'role', roles: ['guru'] })
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-default bg-default/90 px-4 py-3">
      <div>
        <h2 class="text-sm font-semibold">Distribusi Pajak Masukan ke Siswa</h2>
        <p class="text-xs text-muted">
          Buat 1 faktur pajak masukan dan kirim sekaligus ke seluruh siswa di kelas untuk latihan pengkreditan &amp; SPT PPN.
        </p>
      </div>
      <UButton
        to="/guru/e-faktur/masukan/create"
        icon="i-lucide-send"
        label="Kirim Pajak Masukan ke Semua Siswa"
        class="bupot-primary-button"
        size="sm"
      />
    </div>

    <DocumentGuruMonitor
      module="faktur-masukan"
      api-base="/api/v1/faktur-masukan"
      label="Pajak Masukan"
      group="e-Faktur"
      number-header="Nomor Faktur"
      code-header="Kode Transaksi"
      base-header="Harga Jual/DPP (Rp)"
      tax-header="PPN (Rp)"
      :fields="{
        number: 'invoice_number',
        name: 'seller_name',
        code: 'transaction_code',
        base: 'total_dpp',
        tax: 'total_ppn'
      }"
      :invalidate="null"
      :spt-flag="false"
      :show-origin="true"
    />
  </div>
</template>
