<script setup lang="ts">
import type { RoleKey } from '@internship/shared-types'
import type { NavigationMenuItem } from '@nuxt/ui'

interface AppNavigationItem extends Omit<NavigationMenuItem, 'label'> {
  readonly labelKey: string
  readonly allowedRoles?: readonly RoleKey[]
}

const auth = useAuthStore()
const route = useRoute()
const localePath = useLocalePath()
const { t } = useI18n()
const runtimeConfig = useRuntimeConfig()

const sidebarCollapsed = ref(false)
const signingOut = ref(false)

const allNavigationItems: readonly AppNavigationItem[] = [
  {
    labelKey: 'nav.overview',
    to: '/app',
    icon: 'i-lucide-layout-dashboard',
    exact: true,
    allowedRoles: [
      'systemAdmin',
      'internshipStaff',
      'coordinator',
      'auditor',
      'evaluator'
    ]
  },
  {
    labelKey: 'nav.internship',
    to: '/app',
    icon: 'i-lucide-layout-dashboard',
    exact: true,
    allowedRoles: ['student']
  },
  {
    labelKey: 'nav.students',
    to: '/app/students',
    icon: 'i-lucide-graduation-cap',
    allowedRoles: ['systemAdmin', 'internshipStaff', 'coordinator', 'auditor']
  },
  {
    labelKey: 'nav.evaluations',
    to: '/app/evaluations',
    icon: 'i-lucide-clipboard-check',
    exact: true,
    allowedRoles: [
      'systemAdmin',
      'internshipStaff',
      'coordinator',
      'auditor',
      'evaluator'
    ]
  },
  {
    labelKey: 'nav.forms',
    to: '/app/evaluations/forms',
    icon: 'i-lucide-form-input',
    allowedRoles: ['systemAdmin', 'internshipStaff']
  },
  {
    labelKey: 'nav.documents',
    to: '/app/documents',
    icon: 'i-lucide-file-text',
    allowedRoles: ['systemAdmin', 'internshipStaff', 'coordinator', 'auditor']
  },
  {
    labelKey: 'nav.users',
    to: '/app/users',
    icon: 'i-lucide-users',
    allowedRoles: ['systemAdmin', 'internshipStaff']
  },
  {
    labelKey: 'nav.audit',
    to: '/app/audit',
    icon: 'i-lucide-shield-check',
    allowedRoles: ['systemAdmin', 'auditor']
  },
  {
    labelKey: 'nav.academic',
    to: '/app/settings/academic',
    icon: 'i-lucide-building-2',
    allowedRoles: ['systemAdmin', 'internshipStaff']
  },
  {
    labelKey: 'nav.email',
    to: '/app/settings/email',
    icon: 'i-lucide-mails',
    allowedRoles: ['systemAdmin', 'internshipStaff']
  },
  {
    labelKey: 'nav.smtp',
    to: '/app/settings/smtp',
    icon: 'i-lucide-mail',
    allowedRoles: ['systemAdmin']
  }
]

const isStudent = computed(() => {
  const roles = auth.actor?.roles ?? []
  return Boolean(
    roles.includes('student') &&
    !roles.some((r) =>
      ['systemAdmin', 'internshipStaff', 'coordinator', 'auditor'].includes(r)
    )
  )
})

const links = computed<NavigationMenuItem[]>(() => {
  const currentRoles = (auth.actor?.roles ?? []) as RoleKey[]
  if (currentRoles.length === 0) return []

  // If student only, return student-targeted menu items
  if (isStudent.value) {
    return allNavigationItems
      .filter((item) => item.allowedRoles?.includes('student'))
      .map(({ allowedRoles: _a, labelKey, ...item }) => ({
        ...item,
        label: t(labelKey),
        to: typeof item.to === 'string' ? localePath(item.to) : item.to
      }))
  }

  // Filter items based on actor's assigned roles
  return allNavigationItems
    .filter((item) => {
      if (!item.allowedRoles || item.allowedRoles.length === 0) return true
      return item.allowedRoles.some((r) => currentRoles.includes(r))
    })
    .map(({ allowedRoles: _a, labelKey, ...item }) => ({
      ...item,
      label: t(labelKey),
      to: typeof item.to === 'string' ? localePath(item.to) : item.to
    }))
})

const canManageAcademic = computed(() =>
  Boolean(
    auth.actor?.roles.some((r) =>
      ['systemAdmin', 'internshipStaff'].includes(r)
    )
  )
)

interface PageHeaderMeta {
  readonly title: string
  readonly description: string
}

// Page header keys under `pageHeader.*` in the locale files.
const pageHeaderKeys: Readonly<Record<string, string>> = {
  '/app': 'overview',
  '/app/students': 'students',
  '/app/evaluations/forms': 'forms',
  '/app/evaluations/forms/create': 'formCreate',
  '/app/evaluations': 'evaluations',
  '/app/documents': 'documents',
  '/app/users': 'users',
  '/app/audit': 'audit',
  '/app/settings/academic': 'academic',
  '/app/settings/general': 'general',
  '/app/settings/email': 'email',
  '/app/settings/smtp': 'smtp',
  '/app/support': 'support'
}

function pageHeader(key: string): PageHeaderMeta {
  return {
    title: t(`pageHeader.${key}.title`),
    description: t(`pageHeader.${key}.description`)
  }
}

const pageTitle = computed(() => {
  const currentLink = links.value.find((link) => {
    if (link.exact) return route.path === link.to
    return route.path === link.to || route.path.startsWith(`${link.to}/`)
  })

  return currentLink?.label ?? t('pageHeader.default.title')
})

const currentPageInfo = computed<PageHeaderMeta>(() => {
  const currentPath = route.path

  if (isStudent.value && currentPath === '/app')
    return pageHeader('studentHome')

  const directMatch = pageHeaderKeys[currentPath]
  if (directMatch) return pageHeader(directMatch)

  const sortedKeys = Object.keys(pageHeaderKeys).sort(
    (a, b) => b.length - a.length
  )
  for (const key of sortedKeys) {
    const nestedMatch = pageHeaderKeys[key]
    if (key !== '/app' && currentPath.startsWith(key) && nestedMatch) {
      return pageHeader(nestedMatch)
    }
  }

  return {
    title: pageTitle.value,
    description: t('pageHeader.default.description')
  }
})

const actorName = computed(
  () => auth.actor?.displayName ?? t('roles.unknownUser')
)

const actorRole = computed(() => {
  const primaryRole = auth.actor?.roles[0]
  return primaryRole ? t(`roles.${primaryRole}`) : t('roles.account')
})

const actorAvatar = computed(() => {
  const actor = auth.actor
  return actor?.avatarUrl || actor?.picture || undefined
})

const isProduction = computed(
  () =>
    String(runtimeConfig.public.appEnvironment).toLowerCase() === 'production'
)

async function signOut(): Promise<void> {
  signingOut.value = true

  try {
    await auth.logout()
    await navigateTo(localePath('/login'))
  } finally {
    signingOut.value = false
  }
}
</script>

<template>
  <UDashboardGroup
    class="bg-[var(--semantic-bg-canvas)]"
    storage-key="internship-app-shell"
    unit="px"
  >
    <UDashboardSidebar
      id="main-navigation"
      v-model:collapsed="sidebarCollapsed"
      :collapsed-size="72"
      :default-size="256"
      :max-size="256"
      :menu="{
        side: 'left',
        title: t('nav.menuTitle'),
        description: t('nav.menuDescription')
      }"
      :min-size="256"
      :ui="{
        root: 'border-r border-default bg-default transition-[width] duration-300 ease-in-out will-change-[width] overflow-x-hidden',
        header: sidebarCollapsed
          ? 'border-b border-default p-3 flex items-center justify-center transition-all duration-300 ease-in-out'
          : 'border-b border-default px-4 transition-all duration-300 ease-in-out',
        body: 'gap-2 px-3 py-4 transition-all duration-300 ease-in-out overflow-x-hidden',
        footer:
          'border-t border-default bg-muted/40 px-3 py-3 transition-all duration-300 ease-in-out overflow-x-hidden'
      }"
      collapsible
      mode="slideover"
    >
      <template #toggle="{ open, toggle }">
        <UButton
          :aria-label="open ? t('nav.closeMenu') : t('nav.openMenu')"
          :icon="open ? 'i-lucide-x' : 'i-lucide-menu'"
          color="neutral"
          size="xl"
          variant="ghost"
          @click="toggle"
        />
      </template>

      <template #header="{ collapsed: isCollapsed }">
        <div
          class="flex h-11 w-full items-center justify-between overflow-hidden"
        >
          <NuxtLink
            :aria-label="t('brand.goHome')"
            class="flex min-w-0 items-center gap-3 rounded-lg transition-all duration-300 ease-in-out"
            :class="
              isCollapsed
                ? 'max-w-0 opacity-0 pointer-events-none'
                : 'max-w-[190px] opacity-100 flex-1'
            "
            :to="$localePath('/app')"
          >
            <MfuBrandMark alt="" class="transition-transform duration-300" />
            <span class="min-w-0 whitespace-nowrap">
              <strong
                class="font-heading block truncate text-sm font-bold text-highlighted"
              >
                MFU Internship
              </strong>
              <span class="block truncate text-xs font-medium text-secondary">
                Transcript System
              </span>
            </span>
          </NuxtLink>

          <UDashboardSidebarCollapse
            :aria-label="
              isCollapsed ? t('nav.expandMenu') : t('nav.collapseMenu')
            "
            class="shrink-0 transition-all duration-300 ease-in-out"
            :class="
              isCollapsed
                ? 'size-11 flex items-center justify-center mx-auto'
                : 'ms-auto'
            "
            size="lg"
          />
        </div>
      </template>

      <template #default="{ collapsed }">
        <nav :aria-label="t('nav.menuTitle')" class="w-full">
          <UNavigationMenu
            :collapsed="collapsed"
            :items="links"
            :tooltip="{
              delayDuration: 0,
              content: { side: 'right', align: 'center' }
            }"
            :ui="{
              item: collapsed ? 'flex justify-center' : '',
              link: [
                'min-h-11 rounded-lg border border-transparent transition-colors',
                'data-[active]:border-primary/20 data-[active]:bg-primary/10 data-[active]:font-semibold data-[active]:text-primary data-[active]:before:hidden',
                collapsed
                  ? 'size-11 justify-center px-0 mx-auto'
                  : 'w-full px-3 gap-2.5'
              ].join(' '),
              linkLeadingIcon: 'size-5 shrink-0'
            }"
            class="w-full"
            color="primary"
            orientation="vertical"
            variant="pill"
          />
        </nav>

        <div class="mt-auto pt-2 border-t border-default space-y-1">
          <UTooltip
            :disabled="!collapsed"
            :text="t('nav.support')"
            :content="{ side: 'right', align: 'center' }"
          >
            <UButton
              :aria-label="t('nav.support')"
              :block="!collapsed"
              :class="[
                'min-h-11 rounded-lg border border-transparent transition-colors',
                collapsed
                  ? 'size-11 justify-center p-0 mx-auto'
                  : 'w-full justify-start px-3 gap-2.5',
                $route.path === '/app/support'
                  ? 'bg-primary/10 text-primary font-semibold border-primary/20'
                  : 'text-muted hover:text-highlighted hover:bg-muted/50'
              ]"
              color="neutral"
              icon="i-lucide-life-buoy"
              :label="collapsed ? undefined : t('nav.support')"
              size="md"
              :to="$localePath('/app/support')"
              variant="ghost"
            />
          </UTooltip>

          <UTooltip
            v-if="canManageAcademic"
            :disabled="!collapsed"
            :text="t('nav.settings')"
            :content="{ side: 'right', align: 'center' }"
          >
            <UButton
              :aria-label="t('nav.settings')"
              :block="!collapsed"
              :class="[
                'min-h-11 rounded-lg border border-transparent transition-colors',
                collapsed
                  ? 'size-11 justify-center p-0 mx-auto'
                  : 'w-full justify-start px-3 gap-2.5',
                $route.path.startsWith('/app/settings/general')
                  ? 'bg-primary/10 text-primary font-semibold border-primary/20'
                  : 'text-muted hover:text-highlighted hover:bg-muted/50'
              ]"
              color="neutral"
              icon="i-lucide-settings"
              :label="collapsed ? undefined : t('nav.settings')"
              size="md"
              :to="$localePath('/app/settings/general')"
              variant="ghost"
            />
          </UTooltip>
        </div>
      </template>

      <template #footer="{ collapsed }">
        <!-- โหมดปกติ (Expanded): Account และปุ่มออกจากระบบรวมอยู่ในบรรทัดเดียว (ไม่ใช่ 2 บรรทัด) -->
        <div
          v-if="!collapsed"
          class="flex w-full items-center justify-between gap-2 px-1 py-1 transition-all duration-300 ease-in-out"
        >
          <!-- ฝั่งซ้าย: ข้อมูลบัญชีผู้ใช้ (Avatar + ชื่อ + บทบาท) -->
          <div class="flex min-w-0 flex-1 items-center gap-2.5">
            <UAvatar
              :src="actorAvatar"
              icon="i-lucide-user"
              :alt="actorName"
              class="shrink-0 ring-1 ring-default/70"
              color="primary"
              size="md"
            />

            <div class="min-w-0 flex-1">
              <p
                class="truncate text-sm font-semibold text-highlighted leading-tight"
                :title="actorName"
              >
                {{ actorName }}
              </p>
              <p
                class="truncate text-xs text-muted leading-tight mt-0.5"
                :title="actorRole"
              >
                {{ actorRole }}
              </p>
            </div>
          </div>

          <!-- ฝั่งขวา (อยู่ข้างหลังตัว Account ในบรรทัดเดียว): ปุ่มออกจากระบบ -->
          <UTooltip
            :text="t('nav.signOut')"
            :content="{ side: 'top', align: 'end' }"
          >
            <UButton
              :aria-label="t('nav.signOut')"
              color="neutral"
              icon="i-lucide-log-out"
              size="sm"
              variant="ghost"
              class="shrink-0 text-muted hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
              :loading="signingOut"
              @click="signOut"
            />
          </UTooltip>
        </div>

        <!-- โหมดกดย่อ (Collapsed): แสดง Avatar กึ่งกลาง พร้อมปุ่มออกจากระบบ -->
        <div
          v-else
          class="flex w-full flex-col items-center gap-2 py-0.5 transition-all duration-300 ease-in-out"
        >
          <UTooltip
            :text="`${actorName} (${actorRole})`"
            :content="{ side: 'right', align: 'center' }"
          >
            <UAvatar
              :src="actorAvatar"
              icon="i-lucide-user"
              :alt="actorName"
              class="shrink-0 ring-1 ring-default/70 cursor-pointer"
              color="primary"
              size="md"
            />
          </UTooltip>

          <UTooltip
            :text="t('nav.signOut')"
            :content="{ side: 'right', align: 'center' }"
          >
            <UButton
              :aria-label="t('nav.signOut')"
              color="neutral"
              icon="i-lucide-log-out"
              size="sm"
              variant="ghost"
              class="size-10 justify-center p-0 text-muted hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors mx-auto"
              :loading="signingOut"
              @click="signOut"
            />
          </UTooltip>
        </div>
      </template>
    </UDashboardSidebar>

    <UDashboardPanel id="main-content-panel">
      <UDashboardNavbar
        :toggle="false"
        :ui="{
          root: 'border-b border-default bg-default',
          left: 'min-w-0 flex-1'
        }"
      >
        <template #toggle>
          <UDashboardSidebarToggle
            :aria-label="t('nav.openMenu')"
            class="lg:hidden"
          />
        </template>
        <template #left>
          <div class="flex min-w-0 items-center gap-3">
            <span class="min-w-0 truncate text-base font-bold text-highlighted">
              {{ currentPageInfo.title }}
            </span>
            <span
              v-if="currentPageInfo.description"
              class="hidden truncate text-xs font-normal text-muted lg:inline-block border-l border-default pl-3"
            >
              {{ currentPageInfo.description }}
            </span>
          </div>
        </template>

        <template #right>
          <UBadge
            v-if="!isProduction"
            class="hidden sm:inline-flex"
            color="warning"
            :label="t('nav.development')"
            variant="subtle"
          />
          <LanguageSwitcher />
        </template>
      </UDashboardNavbar>

      <main
        id="main-content"
        class="min-h-0 flex-1 overflow-y-auto bg-[var(--semantic-bg-canvas)]"
      >
        <UContainer class="max-w-none w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <slot />
        </UContainer>
      </main>
    </UDashboardPanel>
  </UDashboardGroup>
</template>

<style scoped>
:deep([data-slot='root']) {
  transition: width 300ms cubic-bezier(0.4, 0, 0.2, 1);
  will-change: width;
}
:deep([data-slot='root'][data-dragging='true']) {
  transition: none !important;
}
</style>
