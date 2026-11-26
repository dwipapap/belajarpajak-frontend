<script setup lang="ts">
definePageMeta({ middleware: 'role', roles: ['siswa'] })

const route = useRoute()
const fromTugasId = computed(() => {
  const q = route.query.from_tugas
  const val = Array.isArray(q) ? q[0] : q
  return val ? String(val) : null
})
</script>

<template>
  <div class="space-y-3">
    <UAlert
      v-if="fromTugasId"
      color="primary"
      variant="subtle"
      icon="i-lucide-clipboard-check"
      title="Anda sedang mengerjakan tugas kelas."
      :actions="[{ label: 'Kembali ke Tugas untuk Mengumpulkan', to: `/siswa/tugas/${fromTugasId}`, icon: 'i-lucide-arrow-left', color: 'primary', variant: 'soft' }]"
    />
    <FakturKeluaranForm />
  </div>
</template>
