<script setup lang="ts">
definePageMeta({ middleware: 'role', roles: ['guru', 'admin'] })
</script>

<template>
  <FakturMasukanForm mode="guru-broadcast" />
</template>
