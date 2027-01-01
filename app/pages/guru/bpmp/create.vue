<script setup lang="ts">
import BupotFormPage from '~/components/bupot/BupotFormPage.vue'

definePageMeta({ middleware: 'role', roles: ['guru'] })
</script>

<template>
  <BupotFormPage module="bpmp" role="guru" />
</template>
