<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'
import { EBUPOT_KEYS, EFAKTUR_KEYS, SPT_KEYS, isAnyModuleEnabled, isModuleEnabled } from '~/utils/modules'

const auth = useAuth()
const route = useRoute()
const router = useRouter()

const homePath = computed(() => roleHome(auth.user.value?.role))

const isSuperadmin = computed(() => auth.user.value?.role === 'superadmin')

function modulePath(slug: string) {
  switch (auth.user.value?.role) {
    case 'guru':
      return `/guru/${slug}`
    case 'siswa':
      return `/siswa/${slug}`
    case 'admin':
    case 'superadmin':
      return '/admin'
    default:
      return homePath.value
  }
}

function efakturHeading(label: string) {
  return { label, disabled: true, class: 'efaktur-heading' }
}

const moduleItems = computed<NavigationMenuItem[]>(() => {
  const user = auth.user.value
  const has = (key: string) => isModuleEnabled(user, key)
  const hasAny = (keys: string[]) => isAnyModuleEnabled(user, keys)

  // Superadmin is a platform operator, not a taxpayer: show only the
  // platform-management menu (all point at routes that exist today).
  // Institution + cross-tenant user management live on the /admin dashboard.
  if (isSuperadmin.value) {
    return [
      {
        label: 'Dasbor',
        icon: 'i-lucide-layout-dashboard',
        to: '/admin',
        active: route.path === '/admin'
      },
      {
        label: 'Kelas',
        icon: 'i-lucide-book-open',
        to: '/admin/kelas',
        active: route.path.includes('/admin/kelas')
      },
      {
        label: 'Pengaturan',
        icon: 'i-lucide-sliders-horizontal',
        to: '/admin/pengaturan',
        active: route.path.includes('/admin/pengaturan')
      },
      {
        label: 'Tarif Pajak',
        icon: 'i-lucide-percent',
        to: '/admin/tarif-pajak',
        active: route.path.includes('/admin/tarif-pajak')
      },
      {
        label: 'Log Audit',
        icon: 'i-lucide-scroll-text',
        to: '/admin/audit',
        active: route.path.includes('/admin/audit')
      }
    ]
  }

  // Build e-Faktur children dynamically based on enabled modules
  const efakturMainItems: NavigationMenuItem[] = [
    ...(has('faktur_keluaran') ? [{ label: 'Pajak Keluaran', icon: 'i-lucide-file-output', to: modulePath('e-faktur/keluaran') }] : []),
    ...(has('faktur_masukan') ? [{ label: 'Pajak Masukan', icon: 'i-lucide-file-input', to: modulePath('e-faktur/masukan') }] : []),
    ...(has('retur')
      ? [
          { label: 'Retur Pajak Keluaran', icon: 'i-lucide-undo-2', to: modulePath('e-faktur/retur-keluaran') },
          { label: 'Retur Pajak Masukan', icon: 'i-lucide-undo-2', to: modulePath('e-faktur/retur-masukan') }
        ]
      : [])
  ]
  const efakturOtherItems: NavigationMenuItem[] = [
    ...(has('faktur_keluaran') ? [{ label: 'Pajak Keluaran', icon: 'i-lucide-files', to: modulePath('e-faktur/dokumen-lain-keluaran') }] : []),
    ...(has('faktur_masukan') ? [{ label: 'Pajak Masukan', icon: 'i-lucide-files', to: modulePath('e-faktur/dokumen-lain-masukan') }] : []),
    ...(has('retur')
      ? [
          { label: 'Retur Dokumen Lain Keluaran', icon: 'i-lucide-undo-2', to: modulePath('e-faktur/retur-dokumen-lain-keluaran') },
          { label: 'Retur Dokumen Lain Masukan', icon: 'i-lucide-undo-2', to: modulePath('e-faktur/retur-dokumen-lain-masukan') }
        ]
      : [])
  ]

  // Build eBupot children dynamically
  const ebupotChildren: NavigationMenuItem[] = [
    ...(hasAny(EBUPOT_KEYS) ? [{ label: 'Bukti Potong Saya', icon: 'i-lucide-file-user', to: modulePath('bukti-potong-saya') }] : []),
    ...(has('bppu') ? [{ label: 'BPPU', icon: 'i-lucide-files', to: modulePath('bppu') }] : []),
    ...(has('bpnr') ? [{ label: 'BPNR', icon: 'i-lucide-files', to: modulePath('bpnr') }] : []),
    ...(has('sp') ? [{ label: 'Penyetoran Sendiri', icon: 'i-lucide-wallet-cards', to: modulePath('sp') }] : []),
    ...(has('cy') ? [{ label: 'Pemotongan Secara Digunggung', icon: 'i-lucide-layers-3', to: modulePath('cy') }] : []),
    { label: 'Dokumen yang Dipersamakan dengan Bukti Potong', icon: 'i-lucide-file-check-2', disabled: true, badge: 'Segera hadir' },
    ...(has('bp21') ? [{ label: 'BP 21 - Bukti Pemotongan Selain Pegawai Tetap', icon: 'i-lucide-file-text', to: modulePath('bp21') }] : []),
    ...(has('bp26') ? [{ label: 'BP 26 - Bukti Pemotongan Wajib Pajak Luar Negeri', icon: 'i-lucide-globe', to: modulePath('bp26') }] : []),
    ...(has('bpmp')
      ? [
          { label: 'BP A1 - Bukti Pemotongan A1 Masa Pajak Terakhir', icon: 'i-lucide-file-lock-2', to: modulePath('a1') },
          { label: 'BP A2 - Bukti Pemotongan A2 Masa Pajak Terakhir', icon: 'i-lucide-file-lock-2', to: modulePath('a2') },
          { label: 'Bukti Pemotongan Bulanan Pegawai Tetap', icon: 'i-lucide-file-stack', to: modulePath('bpmp') }
        ]
      : [])
  ]

  return [
  ...(auth.user.value?.role === 'siswa'
    ? [
        {
          label: 'Portal Saya',
          icon: 'i-lucide-shield-user',
          active: route.path === homePath.value || route.path.includes('/dokumen-saya') || route.path.includes('/siswa/tugas'),
          children: [
            { label: 'Dasbor', icon: 'i-lucide-layout-dashboard', to: homePath.value, active: route.path === homePath.value },
            ...(has('tugas') ? [{ label: 'Tugas', icon: 'i-lucide-clipboard-check', to: '/siswa/tugas', active: route.path.includes('/siswa/tugas') }] : []),
            { label: 'Dokumen Saya', icon: 'i-lucide-folder-open', to: '/siswa/dokumen-saya', active: route.path.includes('/dokumen-saya') },
            { label: 'Profil Saya', icon: 'i-lucide-id-card', disabled: true, badge: 'Segera hadir' }
          ]
        }
      ]
    : [
        {
          label: 'Portal Saya',
          icon: 'i-lucide-shield-user',
          to: homePath.value,
          active: route.path === homePath.value
        }
      ]),
  ...(auth.user.value?.role === 'guru' && has('tugas')
    ? [
        {
          label: 'Tugas',
          icon: 'i-lucide-clipboard-check',
          to: '/guru/tugas',
          active: route.path.includes('/guru/tugas')
        }
      ]
    : []),
  ...(auth.user.value?.role === 'admin'
    ? [
        {
          label: 'Kelas',
          icon: 'i-lucide-book-open',
          to: '/admin/kelas',
          active: route.path.includes('/admin/kelas')
        },
        {
          label: 'Pengaturan',
          icon: 'i-lucide-sliders-horizontal',
          to: '/admin/pengaturan',
          active: route.path.includes('/admin/pengaturan')
        }
      ]
    : []),
  ...(hasAny(EFAKTUR_KEYS)
    ? [
        {
          label: 'e-Faktur',
          icon: 'i-lucide-receipt-text',
          active: route.path.includes('/e-faktur'),
          ui: { childList: 'grid-cols-1 gap-0.5 min-w-80' },
          children: [
            efakturHeading('Dasbor e-Faktur'),
            { label: 'Dashboard', icon: 'i-lucide-layout-dashboard', to: modulePath('e-faktur'), exact: true },
            efakturHeading('e-Faktur'),
            ...efakturMainItems,
            efakturHeading('Dokumen Lain'),
            ...efakturOtherItems
          ]
        }
      ]
    : []),
  ...(hasAny(EBUPOT_KEYS)
    ? [
        {
          label: 'eBUPOT',
          icon: 'i-lucide-scroll-text',
          active: route.path.includes('/bp21') || route.path.includes('/bp26') || route.path.includes('/bppu') || route.path.includes('/bpnr') || route.path.includes('/bukti-potong') || route.path.includes('/sp') || route.path.includes('/cy') || route.path.includes('/bpmp') || route.path.includes('/a1') || route.path.includes('/a2'),
          children: ebupotChildren
        }
      ]
    : []),
  ...(hasAny(SPT_KEYS)
    ? [
        {
          label: 'SPT',
          icon: 'i-lucide-clipboard-list',
          active: route.path.includes('/siswa/spt') || route.path.includes('/guru/spt'),
          children: [
            { label: 'Surat Pemberitahuan (SPT)', icon: 'i-lucide-file-spreadsheet', to: modulePath('spt') },
            ...(has('spt_tahunan_op')
              ? [{ label: 'SPT Tahunan PPh Orang Pribadi', icon: 'i-lucide-user-check', to: `${modulePath('spt')}?type=pph_op_tahunan` }]
              : []),
            ...(has('spt_tahunan_badan')
              ? [{ label: 'SPT Tahunan PPh Badan', icon: 'i-lucide-building-2', to: `${modulePath('spt')}?type=pph_badan_tahunan` }]
              : []),
            { label: 'Formulir Pajak', icon: 'i-lucide-clipboard-pen', disabled: true, badge: 'Segera hadir' },
            { label: 'Pencatatan', icon: 'i-lucide-book-text', disabled: true, badge: 'Segera hadir' },
            { label: 'Dasbor Kompensasi', icon: 'i-lucide-layout-dashboard', disabled: true, badge: 'Segera hadir' },
            { label: 'Pengungkapan Ketidakbenaran SPT', icon: 'i-lucide-file-warning', disabled: true, badge: 'Segera hadir' }
          ]
        }
      ]
    : []),
  {
    label: 'Pembayaran',
    icon: 'i-lucide-badge-dollar-sign',
    active: route.path.includes('/siswa/pembayaran') || route.path.includes('/pembayaran/mandiri'),
    children: [
      ...(has('pbk') ? [{ label: 'Permohonan Pemindahbukuan', icon: 'i-lucide-arrow-left-right', to: modulePath('pembayaran/pbk') }] : []),
      { label: 'Layanan Mandiri Kode Billing', icon: 'i-lucide-receipt', to: modulePath('pembayaran/mandiri') },
      ...(has('tagihan') ? [{ label: 'Tagihan Pajak', icon: 'i-lucide-file-plus-2', to: modulePath('pembayaran/tagihan') }] : []),
      ...(has('angsuran') ? [{ label: 'Angsuran', icon: 'i-lucide-calendar-clock', to: modulePath('pembayaran/angsuran') }] : []),
      ...(has('deposit') ? [{ label: 'Deposit Pajak', icon: 'i-lucide-wallet', to: modulePath('pembayaran/deposit') }] : []),
      { label: 'Daftar Kode Billing', icon: 'i-lucide-list-checks', to: modulePath('pembayaran') },
      { label: 'Formulir Restitusi Pajak', icon: 'i-lucide-file-input', disabled: true, badge: 'Segera hadir' },
      { label: 'Permohonan Pemberian Imbalan Bunga', icon: 'i-lucide-circle-dollar-sign', disabled: true, badge: 'Segera hadir' },
      { label: 'Permohonan PPh DTP atas Penghasilan PDAM', icon: 'i-lucide-landmark', disabled: true, badge: 'Segera hadir' }
    ]
  },
  {
    label: 'Buku Besar',
    icon: 'i-lucide-book-open-check',
    disabled: true,
    badge: 'Segera hadir'
  },
  {
    label: 'Layanan WP',
    icon: 'i-lucide-layout-grid',
    children: [
      { label: 'Profil Wajib Pajak', icon: 'i-lucide-id-card', disabled: true, badge: 'Segera hadir' },
      { label: 'Permohonan', icon: 'i-lucide-inbox', disabled: true, badge: 'Segera hadir' }
    ]
  },
  ...(auth.user.value?.role === 'siswa'
    ? []
    : [
        {
          label: 'Manajemen Akses',
          icon: 'i-lucide-key-round',
          children: [
            { label: 'Role Akses', icon: 'i-lucide-key-round', disabled: true, badge: 'Segera hadir' },
            { label: 'Pengguna', icon: 'i-lucide-users', disabled: true, badge: 'Segera hadir' }
          ]
        }
      ])
  ]
})

const roleLabel = computed(() => {
  switch (auth.user.value?.role) {
    case 'superadmin': return 'Super Admin'
    case 'admin': return 'Admin'
    case 'guru': return 'Guru'
    case 'siswa': return 'Siswa'
    default: return ''
  }
})

const displayName = computed(() => auth.user.value?.full_name || 'Pengguna')

const shortDisplayName = computed(() => {
  const name = displayName.value.toUpperCase()
  return name.length > 20 ? `${name.slice(0, 20)}...` : name
})

const userMenuItems = computed(() => [
  [
    {
      label: displayName.value,
      icon: 'i-lucide-user',
      disabled: true
    },
    {
      label: auth.user.value?.tenant_name || 'Semua Institusi',
      icon: 'i-lucide-building-2',
      disabled: true
    }
  ],
  [
    {
      label: 'Ganti Kata Sandi',
      icon: 'i-lucide-key-round',
      to: '/ganti-password'
    },
    {
      label: 'Panduan Penggunaan',
      icon: 'i-lucide-book-open',
      to: '/panduan.html',
      target: '_blank' as const
    },
    {
      label: 'Keluar',
      icon: 'i-lucide-log-out',
      color: 'error' as const,
      onSelect: onLogout
    }
  ]
])

interface SearchableCommand {
  label: string
  group?: string
  icon?: string
  to: string
  external?: boolean
}

function collectCommands(items: NavigationMenuItem[], parentGroup?: string): SearchableCommand[] {
  const result: SearchableCommand[] = []
  for (const item of items) {
    if (item.disabled) continue
    if (typeof item.to === 'string' && item.to) {
      result.push({
        label: item.label ?? '',
        group: parentGroup,
        icon: typeof item.icon === 'string' ? item.icon : undefined,
        to: item.to
      })
    }
    if (Array.isArray(item.children) && item.children.length > 0) {
      result.push(...collectCommands(item.children, item.label || parentGroup))
    }
  }
  return result
}

const searchableCommands = computed<SearchableCommand[]>(() => [
  ...collectCommands(moduleItems.value),
  {
    label: 'Ganti Kata Sandi',
    group: 'Akun',
    icon: 'i-lucide-key-round',
    to: '/ganti-password'
  },
  {
    label: 'Panduan Penggunaan',
    group: 'Akun',
    icon: 'i-lucide-book-open',
    to: '/panduan.html',
    external: true
  }
])

const commandPaletteOpen = ref(false)
const commandQuery = ref('')
const activeCommandIndex = ref(0)
const commandInputWrapperRef = ref<HTMLElement | null>(null)
const commandListRef = ref<HTMLElement | null>(null)

const filteredCommands = computed(() => {
  const q = commandQuery.value.trim().toLowerCase()
  if (!q) return searchableCommands.value
  return searchableCommands.value.filter(cmd =>
    cmd.label.toLowerCase().includes(q)
    || (cmd.group && cmd.group.toLowerCase().includes(q))
  )
})

watch(filteredCommands, () => {
  activeCommandIndex.value = 0
})

watch(commandPaletteOpen, async (isOpen) => {
  if (!isOpen) return
  await nextTick()
  requestAnimationFrame(() => {
    commandInputWrapperRef.value?.querySelector('input')?.focus()
  })
})

function openCommandPalette(initialQuery = '') {
  commandQuery.value = initialQuery
  activeCommandIndex.value = 0
  commandPaletteOpen.value = true
}

function onTriggerKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    openCommandPalette()
    return
  }
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault()
    openCommandPalette(e.key)
  }
}

async function executeCommand(cmd: SearchableCommand) {
  commandPaletteOpen.value = false
  if (cmd.external) {
    window.open(cmd.to, '_blank', 'noopener')
    return
  }
  await navigateTo(cmd.to)
}

function scrollActiveCommandIntoView() {
  nextTick(() => {
    commandListRef.value?.querySelector(`[data-cmd-idx="${activeCommandIndex.value}"]`)?.scrollIntoView({ block: 'nearest' })
  })
}

function onPaletteKeydown(e: KeyboardEvent) {
  const list = filteredCommands.value
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (list.length > 0) {
      activeCommandIndex.value = (activeCommandIndex.value + 1) % list.length
      scrollActiveCommandIntoView()
    }
    return
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (list.length > 0) {
      activeCommandIndex.value = (activeCommandIndex.value - 1 + list.length) % list.length
      scrollActiveCommandIntoView()
    }
    return
  }
  if (e.key === 'Enter') {
    const selected = list[activeCommandIndex.value]
    if (selected) {
      e.preventDefault()
      void executeCommand(selected)
    }
    return
  }
  if (e.key === 'Escape') {
    e.preventDefault()
    commandPaletteOpen.value = false
  }
}

function onGlobalKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    openCommandPalette()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
})

function onBack() {
  router.back()
}

async function onLogout() {
  await auth.logout()
}
</script>

<template>
  <div class="app-shell">
    <header class="app-shell__header">
      <div class="app-shell__topbar">
        <div class="app-shell__brand" aria-label="Identitas aplikasi">
          <div class="app-shell__crest" aria-hidden="true">
            <UIcon name="i-lucide-landmark" class="size-5" />
          </div>
          <span class="app-shell__divider" aria-hidden="true" />
          <strong class="app-shell__title"><span>Sistem Pembelajaran Pajak Online</span></strong>
        </div>

        <UInput
          model-value=""
          icon="i-lucide-search"
          placeholder="Cari layanan..."
          readonly
          aria-label="Cari layanan"
          class="app-shell__search cursor-pointer"
          :ui="{ base: 'h-10 text-[0.86rem] cursor-pointer' }"
          @click="openCommandPalette()"
          @keydown="onTriggerKeydown"
        >
          <template #trailing>
            <div class="app-shell__search-kbd" aria-hidden="true">
              <UKbd value="Ctrl" />
              <UKbd value="K" />
            </div>
          </template>
        </UInput>

        <div class="app-shell__actions">
          <UButton
            icon="i-lucide-chevron-left"
            color="neutral"
            variant="ghost"
            aria-label="Kembali"
            class="app-shell__icon-button"
            @click="onBack"
          />
          <UButton
            icon="i-lucide-bell"
            color="neutral"
            variant="ghost"
            aria-label="Notifikasi"
            class="app-shell__icon-button"
          />
          <UButton
            icon="i-lucide-circle"
            label="ID"
            color="neutral"
            variant="ghost"
            trailing-icon="i-lucide-chevron-down"
            class="app-shell__language"
          />
          <UDropdownMenu :items="userMenuItems">
            <UButton
              color="neutral"
              variant="outline"
              trailing-icon="i-lucide-chevron-down"
              class="app-shell__account"
            >
              <template #leading>
                <UIcon name="i-lucide-badge-check" class="size-5" />
              </template>
              <span>
                <strong>{{ shortDisplayName }}</strong>
                <small>{{ roleLabel }}</small>
              </span>
            </UButton>
          </UDropdownMenu>

          <UButton
            :to="homePath"
            icon="i-lucide-house"
            color="neutral"
            variant="ghost"
            aria-label="Beranda"
            class="app-shell__icon-button"
          />
        </div>
      </div>

      <div class="app-shell__menubar">
        <UNavigationMenu
          :items="moduleItems"
          highlight
          highlight-color="warning"
          class="app-shell__nav"
          :ui="{
            root: 'w-full',
            list: 'w-full flex-wrap justify-between gap-0.5 min-[1500px]:gap-2',
            item: 'min-w-max',
            link: 'h-11 px-2.5 min-[1500px]:px-5 text-[0.86rem] min-[1500px]:text-[0.92rem] font-semibold rounded-lg text-default items-center gap-1.5',
            linkLeadingIcon: 'size-5 text-default self-center',
            linkTrailingIcon: 'size-4 text-default self-center',
            viewportWrapper: 'z-50',
            content: 'z-50'
          }"
        />
      </div>
    </header>

    <main class="app-shell__main">
      <slot />
    </main>

    <UModal v-model:open="commandPaletteOpen" title="Cari Layanan">
      <template #body>
        <div ref="commandInputWrapperRef" class="space-y-3" @keydown="onPaletteKeydown">
          <UInput
            v-model="commandQuery"
            icon="i-lucide-search"
            placeholder="Ketik nama menu, mis. BPPU, Faktur, SPT, Tugas, Kelas..."
            autofocus
            class="w-full"
          />

          <div
            v-if="filteredCommands.length > 0"
            ref="commandListRef"
            class="max-h-80 overflow-y-auto space-y-1 pr-0.5"
            role="listbox"
            aria-label="Daftar layanan"
          >
            <button
              v-for="(cmd, idx) in filteredCommands"
              :key="cmd.to"
              type="button"
              :data-cmd-idx="idx"
              role="option"
              :aria-selected="idx === activeCommandIndex"
              class="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors"
              :class="idx === activeCommandIndex ? 'bg-primary/10 text-primary font-semibold' : 'text-default hover:bg-elevated'"
              @mouseenter="activeCommandIndex = idx"
              @click="executeCommand(cmd)"
            >
              <span class="flex min-w-0 items-center gap-2.5">
                <UIcon
                  :name="cmd.icon || 'i-lucide-arrow-right'"
                  class="size-4 shrink-0"
                  :class="idx === activeCommandIndex ? 'text-primary' : 'text-muted'"
                />
                <span class="truncate">{{ cmd.label }}</span>
              </span>
              <span v-if="cmd.group" class="flex shrink-0 items-center gap-1 text-xs text-muted">
                <span>{{ cmd.group }}</span>
                <UIcon v-if="cmd.external" name="i-lucide-external-link" class="size-3" />
              </span>
            </button>
          </div>

          <div v-else class="py-8 text-center text-sm text-muted">
            Tidak ada layanan yang cocok dengan "{{ commandQuery }}".
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100dvh;
  background:
    radial-gradient(circle at 95% 0%, oklch(0.93 0.035 255 / 0.62), transparent 26rem),
    oklch(0.972 0.008 250);
  color: oklch(0.28 0.075 270);
  padding-top: 1rem;
}

.app-shell__header {
  min-width: 0;
  position: sticky;
  z-index: 20;
  top: 0.75rem;
  border: 1px solid oklch(0.88 0.014 255);
  border-radius: 0.55rem;
  background: oklch(0.99 0.004 250 / 0.98);
  box-shadow: 0 0.65rem 1.6rem oklch(0.42 0.03 255 / 0.12);
  margin: 0 1.5rem;
}

.app-shell__topbar {
  display: grid;
  min-height: 4.08rem;
  grid-template-columns: minmax(16rem, 1fr) minmax(16rem, 28rem) minmax(25rem, auto);
  align-items: center;
  gap: clamp(0.9rem, 2vw, 2.5rem);
  border-bottom: 1px solid oklch(0.9 0.013 255);
  padding: 0 1.15rem;
}

.app-shell__brand,
.app-shell__actions {
  display: flex;
  align-items: center;
}

.app-shell__brand {
  gap: 0.6rem;
  min-width: 0;
}

.app-shell__crest {
  display: grid;
  width: 2rem;
  height: 2rem;
  place-items: center;
  border: 1px solid oklch(0.81 0.05 83);
  border-radius: 0.36rem;
  background: linear-gradient(145deg, oklch(0.46 0.13 257), oklch(0.3 0.1 265));
  color: oklch(0.9 0.14 92);
  box-shadow: inset 0 0 0 2px oklch(0.98 0.005 250 / 0.3);
}

.app-shell__divider {
  width: 1px;
  height: 2.2rem;
  background: oklch(0.82 0.018 258);
}

.app-shell__title {
  font-size: 1.12rem;
  font-weight: 900;
  white-space: nowrap;
}

.app-shell__title span {
  color: oklch(0.31 0.095 270);
}

.app-shell__actions {
  justify-content: end;
  gap: 0.55rem;
  min-width: 0;
}

.app-shell__search {
  width: 100%;
  min-width: 0;
}

.app-shell__search-kbd {
  display: flex;
  gap: 0.25rem;
}

.app-shell__icon-button {
  border-radius: 0.55rem;
}

.app-shell__language {
  border-radius: 0.55rem;
  font-weight: 750;
}

.app-shell__account {
  min-width: 13.7rem;
  justify-content: flex-start;
  border-radius: 0.62rem;
  padding-inline: 0.7rem;
}

.app-shell__account span {
  display: grid;
  min-width: 0;
  text-align: left;
  line-height: 1.05;
}

.app-shell__account small {
  color: oklch(0.45 0.045 260);
  font-size: 0.67rem;
  font-weight: 750;
}

.app-shell__account strong {
  overflow: hidden;
  color: oklch(0.28 0.075 270);
  font-size: 0.78rem;
  font-weight: 850;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-shell__menubar {
  padding: 0.42rem 1rem 0.33rem;
  overflow: visible;
}

.app-shell__nav {
  min-width: 0;
}

.app-shell__nav :deep(a),
.app-shell__nav :deep(button) {
  align-items: center;
  color: oklch(0.31 0.095 270);
  line-height: 1;
}

.app-shell__nav :deep(svg) {
  display: block;
  flex-shrink: 0;
  color: oklch(0.31 0.095 270);
}

.app-shell__nav :deep(span) {
  line-height: 1;
}

.app-shell__nav :deep(.efaktur-heading) {
  opacity: 1 !important;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: oklch(0.45 0.05 265);
  pointer-events: none;
}

.app-shell__nav :deep([aria-disabled="true"]),
.app-shell__nav :deep([data-disabled]) {
  opacity: 0.58;
}

.app-shell__nav :deep([role="menuitem"]:hover),
.app-shell__nav :deep(a:hover),
.app-shell__nav :deep(button:hover) {
  color: oklch(0.27 0.095 270);
}

.app-shell__nav :deep([aria-current="page"]),
.app-shell__nav :deep([data-active]),
.app-shell__nav :deep([data-state="open"]) {
  color: oklch(0.22 0.08 270);
}

.app-shell__nav :deep([aria-current="page"]::before),
.app-shell__nav :deep([data-active]::before) {
  background: oklch(0.88 0.15 88);
}

.app-shell__nav :deep([aria-current="page"]::after),
.app-shell__nav :deep([data-active]::after) {
  background: oklch(0.79 0.16 82);
  height: 0.13rem;
}

.app-shell__main {
  min-height: calc(100dvh - 7.2rem);
  padding: 1.25rem 1.5rem 2rem;
}

@media (max-width: 1180px) {
  .app-shell__topbar {
    grid-template-columns: 1fr auto;
    gap: 1rem;
    padding-block: 0.75rem;
  }

  .app-shell__search {
    grid-column: 1 / -1;
    grid-row: 2;
  }

  .app-shell__actions {
    grid-column: 2;
  }
}

@media (max-width: 720px) {
  .app-shell__topbar {
    grid-template-columns: 1fr;
    padding: 0.8rem 1rem;
  }

  .app-shell__header {
    margin: 0 0.75rem;
  }

  .app-shell__brand {
    justify-content: space-between;
  }

  .app-shell__title {
    display: none;
  }

  .app-shell__actions {
    grid-column: 1;
    justify-content: flex-start;
    overflow-x: auto;
    padding-bottom: 0.1rem;
  }

  .app-shell__search {
    grid-column: 1;
    grid-row: 2;
  }

  .app-shell__account {
    min-width: 12rem;
  }

  .app-shell__menubar {
    padding-inline: 0.8rem;
  }

  .app-shell__main {
    padding: 1rem;
  }
}
</style>
