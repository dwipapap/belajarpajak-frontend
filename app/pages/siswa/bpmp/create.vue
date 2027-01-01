<script setup lang="ts">
import BupotFormPage from '~/components/bupot/BupotFormPage.vue'

definePageMeta({ middleware: 'role', roles: ['siswa'] })
</script>

<template>
  <BupotFormPage module="bpmp" />
</template>
