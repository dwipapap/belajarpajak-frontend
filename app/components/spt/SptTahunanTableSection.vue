<script setup lang="ts">
export type SptTableColumn = string | { label: string, align?: 'left' | 'right' }

const props = withDefaults(defineProps<{
  title: string
  subtitle?: string
  addLabel?: string
  readonly?: boolean
  columns: SptTableColumn[]
  emptyText?: string
  rowCount?: number
  compact?: boolean
}>(), {
  subtitle: undefined,
  addLabel: undefined,
  readonly: false,
  emptyText: undefined,
  rowCount: undefined,
  compact: false
})

const emit = defineEmits<{
  add: []
}>()

const pad = computed(() => props.compact ? 'p-1.5' : 'p-2')
</script>

<template>
  <section class="rounded-lg border border-slate-200 bg-white p-4">
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-sm font-extrabold">{{ title }}</h2>
        <p v-if="subtitle || $slots.subtitle" class="text-xs text-muted">
          <slot name="subtitle">{{ subtitle }}</slot>
        </p>
      </div>
      <UButton v-if="!readonly && addLabel" size="xs" icon="i-lucide-plus" :label="addLabel" @click="emit('add')" />
    </div>
    <div class="overflow-x-auto">
      <table class="w-full text-xs">
        <thead>
          <tr class="border-b bg-slate-50 text-left">
            <th
              v-for="(col, idx) in columns"
              :key="idx"
              :class="[pad, typeof col === 'object' && col.align === 'right' ? 'text-right' : '']"
            >
              {{ typeof col === 'string' ? col : col.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <slot />
          <tr v-if="emptyText && rowCount === 0">
            <td :colspan="columns.length" class="py-4 text-center text-muted">{{ emptyText }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
