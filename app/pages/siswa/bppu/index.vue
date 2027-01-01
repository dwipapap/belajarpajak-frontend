<script setup lang="ts">
import BupotIndexPage from '~/components/bupot/BupotIndexPage.vue'

definePageMeta({ middleware: 'role', roles: ['siswa'] })
</script>

<template>
  <BupotIndexPage module="bppu" />
</template>
