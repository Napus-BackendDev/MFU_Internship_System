<script setup lang="ts">
const { t } = useI18n()
definePageMeta({ layout: 'app', middleware: 'auth' })

interface Province {
  id: string
  code: string
  nameTh: string
  nameEn: string
  region: string
  status: 'active' | 'inactive'
  isCustom?: boolean
  createdAt?: string
  updatedAt?: string
}

interface GeneralConfig {
  institutionNameTh: string
  institutionNameEn: string
  departmentName: string
  defaultInternshipHours: number
  currentAcademicYear: number
  currentSemester: string
  contactEmail: string
  contactPhone: string
  companyTypes: string[]
}

const api = useApi()
const toast = useToast()

// Tabs
const activeTab = ref<'provinces' | 'companyTypes'>('provinces')

// Filters for Provinces
const search = ref('')
const selectedRegion = ref('all')
const selectedStatus = ref('all')

const REGIONS = [
  'ภาคเหนือ',
  'ภาคกลาง',
  'ภาคตะวันออกเฉียงเหนือ',
  'ภาคใต้',
  'ภาคตะวันออก',
  'ภาคตะวันตก'
] as const

// Region names are stored in Thai; English mode only changes how they read.
const REGION_EN: Readonly<Record<string, string>> = {
  ภาคเหนือ: 'Northern',
  ภาคกลาง: 'Central',
  ภาคตะวันออกเฉียงเหนือ: 'Northeastern',
  ภาคใต้: 'Southern',
  ภาคตะวันออก: 'Eastern',
  ภาคตะวันตก: 'Western',
  ต่างประเทศ: 'Overseas'
}
const { locale: uiLocale } = useI18n()
function regionLabel(region: string): string {
  return uiLocale.value === 'en' ? (REGION_EN[region] ?? region) : region
}

interface ProvinceResponse {
  items: Province[]
  total: number
  stats?: {
    total: number
    active: number
    inactive: number
  }
}

// Fetch provinces
const {
  data: provincesData,
  pending: provincesFetching,
  status: provincesStatus,
  error: provincesError,
  refresh: refreshProvinces
} = useAsyncData(
  'settings-provinces',
  () =>
    api<ProvinceResponse>('/system-settings/provinces', {
      query: {
        search: search.value || undefined,
        region:
          selectedRegion.value !== 'all' ? selectedRegion.value : undefined,
        status:
          selectedStatus.value !== 'all' ? selectedStatus.value : undefined
      }
    }),
  { lazy: true, server: false, watch: [selectedRegion, selectedStatus] }
)

// A lazy fetch is 'idle' during SSR; treat that as loading so server and client render the same state.
const provincesPending = computed(
  () => provincesFetching.value || provincesStatus.value === 'idle'
)

// Fetch general config
const {
  data: configData,
  pending: configFetching,
  status: configStatus,
  error: configError,
  refresh: refreshConfig
} = useAsyncData(
  'settings-general-config',
  () => api<GeneralConfig>('/system-settings/general'),
  { lazy: true, server: false }
)
const configPending = computed(
  () => configFetching.value || configStatus.value === 'idle'
)
const auth = useAuthStore()
const canManage = computed(
  () => auth.actor?.roles.includes('systemAdmin') ?? false
)
const canEditCompanyTypes = computed(
  () =>
    canManage.value &&
    !configPending.value &&
    !configError.value &&
    Boolean(configData.value)
)

// Province stats computed
const totalProvinces = computed(
  () =>
    provincesData.value?.stats?.total ?? provincesData.value?.items?.length ?? 0
)
const activeProvincesCount = computed(
  () =>
    provincesData.value?.stats?.active ??
    provincesData.value?.items?.filter((p) => p.status === 'active').length ??
    0
)
const inactiveProvincesCount = computed(
  () =>
    provincesData.value?.stats?.inactive ??
    provincesData.value?.items?.filter((p) => p.status === 'inactive').length ??
    0
)

// Pagination (Configurable: 5, 10, 15, 20 items per page)
const page = ref(1)
const pageSize = ref(5)
const paginatedProvinces = computed(() => {
  const items = provincesData.value?.items ?? []
  const start = (page.value - 1) * pageSize.value
  return items.slice(start, start + pageSize.value)
})

watch([selectedRegion, selectedStatus, search, pageSize], () => {
  page.value = 1
})

function getRegionBadgeColor(
  region: string
):
  | 'primary'
  | 'secondary'
  | 'success'
  | 'info'
  | 'warning'
  | 'error'
  | 'neutral' {
  switch (region) {
    case 'ภาคเหนือ':
      return 'info'
    case 'ภาคกลาง':
      return 'primary'
    case 'ภาคตะวันออกเฉียงเหนือ':
      return 'warning'
    case 'ภาคใต้':
      return 'success'
    case 'ภาคตะวันออก':
      return 'secondary'
    case 'ภาคตะวันตก':
      return 'neutral'
    default:
      return 'neutral'
  }
}

// Modal: Create / Edit Province
const isProvinceModalOpen = ref(false)
const isSubmittingProvince = ref(false)
const editingProvinceId = ref<string | null>(null)

const provinceForm = ref({
  code: '',
  nameTh: '',
  nameEn: '',
  region: 'ภาคเหนือ',
  status: 'active' as 'active' | 'inactive'
})

function openCreateProvinceModal() {
  editingProvinceId.value = null
  provinceForm.value = {
    code: '',
    nameTh: '',
    nameEn: '',
    region: 'ภาคเหนือ',
    status: 'active'
  }
  isProvinceModalOpen.value = true
}

function openEditProvinceModal(p: Province) {
  editingProvinceId.value = p.id
  provinceForm.value = {
    code: p.code,
    nameTh: p.nameTh,
    nameEn: p.nameEn,
    region: p.region,
    status: p.status
  }
  isProvinceModalOpen.value = true
}

async function handleSaveProvince() {
  if (!canManage.value || provincesPending.value || provincesError.value) return
  if (
    !provinceForm.value.code.trim() ||
    !provinceForm.value.nameTh.trim() ||
    !provinceForm.value.nameEn.trim()
  ) {
    toast.add({
      title: t('settingsgeneral.pleaseFillInAllFields'),
      description: t('settingsgeneral.pleaseEnterTheProvinceCodeThai'),
      color: 'error'
    })
    return
  }

  isSubmittingProvince.value = true
  try {
    if (editingProvinceId.value) {
      await api(`/system-settings/provinces/${editingProvinceId.value}`, {
        method: 'PATCH',
        body: provinceForm.value
      })
      toast.add({
        title: t('settingsgeneral.saved'),
        description: t('settingsgeneral.updatedTheProvinceP0', {
          p0: provinceForm.value.nameTh
        }),
        color: 'success'
      })
    } else {
      await api('/system-settings/provinces', {
        method: 'POST',
        body: provinceForm.value
      })
      toast.add({
        title: t('settingsgeneral.provinceAdded'),
        description: t('settingsgeneral.addedTheProvinceP0', {
          p0: provinceForm.value.nameTh
        }),
        color: 'success'
      })
    }

    isProvinceModalOpen.value = false
    await refreshProvinces()
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : t('settingsgeneral.couldNotSave')
    toast.add({
      title: t('settingsgeneral.saveFailed'),
      description: msg,
      color: 'error'
    })
  } finally {
    isSubmittingProvince.value = false
  }
}

async function toggleProvinceStatus(province: Province) {
  if (!canManage.value || provincesPending.value || provincesError.value) return
  const newStatus = province.status === 'active' ? 'inactive' : 'active'
  try {
    await api(`/system-settings/provinces/${province.id}`, {
      method: 'PATCH',
      body: { status: newStatus }
    })
    toast.add({
      title: t('settingsgeneral.statusChanged'),
      description:
        newStatus === 'active'
          ? t('settingsgeneral.p0IsNowActive', { p0: province.nameTh })
          : t('settingsgeneral.p0IsNowInactive', { p0: province.nameTh }),
      color: 'success'
    })
    await refreshProvinces()
  } catch (err: unknown) {
    const msg =
      err instanceof Error
        ? err.message
        : t('settingsgeneral.couldNotChangeTheStatus')
    toast.add({
      title: t('settingsgeneral.somethingWentWrong'),
      description: msg,
      color: 'error'
    })
  }
}

async function handleDeleteProvince(province: Province) {
  if (!canManage.value || provincesPending.value || provincesError.value) return
  if (
    !confirm(
      t('settingsgeneral.stopUsingTheProvinceP0Existing', {
        p0: province.nameTh
      })
    )
  ) {
    return
  }

  try {
    await api(`/system-settings/provinces/${province.id}`, {
      method: 'DELETE'
    })
    toast.add({
      title: t('settingsgeneral.removed'),
      description: t('settingsgeneral.keptP0WithoutDeletingReferencedData', {
        p0: province.nameTh
      }),
      color: 'success'
    })
    await refreshProvinces()
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : t('settingsgeneral.couldNotRemove')
    toast.add({
      title: t('settingsgeneral.removeFailed'),
      description: msg,
      color: 'error'
    })
  }
}

// Reset 77 Provinces
const isResetting = ref(false)
async function handleResetProvinces() {
  if (!canManage.value || provincesPending.value || provincesError.value) return
  if (!confirm(t('settingsgeneral.resetAllProvincesToThailandS'))) {
    return
  }

  isResetting.value = true
  try {
    await api('/system-settings/provinces/reset', { method: 'POST' })
    toast.add({
      title: t('settingsgeneral.resetComplete'),
      description: t('settingsgeneral.restoredThailandSStandard77Provinces'),
      color: 'success'
    })
    await refreshProvinces()
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : t('settingsgeneral.couldNotReset')
    toast.add({
      title: t('settingsgeneral.resetFailed'),
      description: msg,
      color: 'error'
    })
  } finally {
    isResetting.value = false
  }
}

// Company Types State
const newCompanyType = ref('')
const companyTypesList = ref<string[]>([])

watchEffect(() => {
  if (configData.value?.companyTypes) {
    companyTypesList.value = [...configData.value.companyTypes]
  }
})

function addCompanyType() {
  if (!canEditCompanyTypes.value) return
  const val = newCompanyType.value.trim()
  if (!val) return
  if (companyTypesList.value.includes(val)) {
    toast.add({
      title: t('settingsgeneral.alreadyInTheList'),
      description: t('settingsgeneral.p0IsAlreadyInTheList', { p0: val }),
      color: 'warning'
    })
    return
  }
  companyTypesList.value.push(val)
  newCompanyType.value = ''
}

function removeCompanyType(idx: number) {
  if (!canEditCompanyTypes.value) return
  companyTypesList.value.splice(idx, 1)
}

const isSavingCompanyTypes = ref(false)
async function handleSaveCompanyTypes() {
  if (!canEditCompanyTypes.value || isSavingCompanyTypes.value) return
  isSavingCompanyTypes.value = true
  try {
    await api('/system-settings/general', {
      method: 'PUT',
      body: {
        companyTypes: companyTypesList.value
      }
    })
    toast.add({
      title: t('settingsgeneral.organizationTypesSaved'),
      description: t('settingsgeneral.theListOfOrganizationTypesWas'),
      color: 'success'
    })
    await refreshConfig()
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : t('settingsgeneral.couldNotSave')
    toast.add({
      title: t('settingsgeneral.saveFailed'),
      description: msg,
      color: 'error'
    })
  } finally {
    isSavingCompanyTypes.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header Section -->
    <header
      class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <p class="mfu-eyebrow">
          {{ $t('settingsgeneral.systemSettingsAndReferenceData') }}
        </p>
        <h1 class="mt-2 text-3xl font-bold text-highlighted">
          {{ $t('settingsgeneral.systemSettings') }}
        </h1>
        <p class="mt-1 text-xs text-muted">
          {{ $t('settingsgeneral.manageProvincesAndOrganizationTypes') }}
        </p>
      </div>

      <div class="flex items-center gap-2">
        <UButton
          v-if="activeTab === 'provinces' && canManage"
          :disabled="provincesPending || Boolean(provincesError)"
          color="neutral"
          icon="i-lucide-rotate-ccw"
          :label="$t('settingsgeneral.resetTo77Provinces')"
          size="md"
          variant="outline"
          :loading="isResetting"
          @click="handleResetProvinces"
        />
        <UButton
          v-if="activeTab === 'provinces' && canManage"
          :disabled="provincesPending || Boolean(provincesError)"
          color="primary"
          icon="i-lucide-plus"
          :label="$t('settingsgeneral.addProvince')"
          size="md"
          @click="openCreateProvinceModal"
        />
        <UButton
          v-if="activeTab === 'companyTypes'"
          color="primary"
          icon="i-lucide-save"
          :label="$t('settingsgeneral.saveOrganizationTypes')"
          size="md"
          :loading="isSavingCompanyTypes"
          :disabled="!canEditCompanyTypes"
          @click="handleSaveCompanyTypes"
        />
      </div>
    </header>

    <!-- Navigation Tabs -->
    <div class="flex border-b border-default">
      <button
        class="flex items-center gap-2 px-5 py-3 text-sm font-semibold transition-colors border-b-2"
        :class="
          activeTab === 'provinces'
            ? 'border-primary text-primary bg-primary/5'
            : 'border-transparent text-muted hover:text-highlighted'
        "
        @click="activeTab = 'provinces'"
      >
        <UIcon name="i-lucide-map-pin" class="size-4" />
        <span>{{ $t('settingsgeneral.provinces2') }}</span>
        <UBadge :label="String(totalProvinces)" size="xs" variant="subtle" />
      </button>

      <button
        class="flex items-center gap-2 px-5 py-3 text-sm font-semibold transition-colors border-b-2"
        :class="
          activeTab === 'companyTypes'
            ? 'border-primary text-primary bg-primary/5'
            : 'border-transparent text-muted hover:text-highlighted'
        "
        @click="activeTab = 'companyTypes'"
      >
        <UIcon name="i-lucide-tag" class="size-4" />
        <span>{{ $t('settingsgeneral.organizationTypes') }}</span>
        <UBadge
          :label="String(companyTypesList.length)"
          size="xs"
          variant="subtle"
        />
      </button>
    </div>

    <!-- ================================================================= -->
    <!-- TAB 1: PROVINCES (จังหวัด)                                       -->
    <!-- ================================================================= -->
    <div v-if="activeTab === 'provinces'" class="space-y-6">
      <UAlert
        v-if="provincesError"
        color="error"
        :title="$t('settingsgeneral.couldNotLoadProvinces')"
        :description="$t('settingsgeneral.tryReloadingSavedDataHasNot')"
      >
        <template #actions
          ><UButton
            :label="$t('settingsgeneral.reloadProvinces')"
            @click="refreshProvinces()"
        /></template>
      </UAlert>
      <!-- Stats Overview Cards -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <UCard class="border-l-4 border-l-primary">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-xs text-muted">
                {{ $t('settingsgeneral.allProvinces') }}
              </p>
              <p class="text-2xl font-bold font-mono text-highlighted mt-1">
                {{ totalProvinces }}
              </p>
            </div>
            <UIcon name="i-lucide-map" class="size-8 text-primary/30" />
          </div>
        </UCard>

        <UCard class="border-l-4 border-l-emerald-500">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-xs text-muted">
                {{ $t('settingsgeneral.active2') }}
              </p>
              <p
                class="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1"
              >
                {{ activeProvincesCount }}
              </p>
            </div>
            <UIcon
              name="i-lucide-circle-check"
              class="size-8 text-emerald-500/30"
            />
          </div>
        </UCard>

        <UCard class="border-l-4 border-l-rose-500">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-xs text-muted">
                {{ $t('settingsgeneral.inactive2') }}
              </p>
              <p
                class="text-2xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-1"
              >
                {{ inactiveProvincesCount }}
              </p>
            </div>
            <UIcon name="i-lucide-circle-x" class="size-8 text-rose-500/30" />
          </div>
        </UCard>

        <UCard class="border-l-4 border-l-blue-500">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-xs text-muted">
                {{ $t('settingsgeneral.regionsCovered') }}
              </p>
              <p
                class="text-2xl font-bold font-mono text-blue-600 dark:text-blue-400 mt-1"
              >
                {{ $t('settingsgeneral.n6Regions') }}
              </p>
            </div>
            <UIcon name="i-lucide-globe" class="size-8 text-blue-500/30" />
          </div>
        </UCard>
      </div>

      <!-- Search & Filters -->
      <UCard>
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
          <UInput
            v-model="search"
            :aria-label="$t('settingsgeneral.searchProvinces')"
            class="flex-1"
            icon="i-lucide-search"
            :placeholder="$t('settingsgeneral.searchProvinceNameThaiEnglishOr')"
            size="md"
            @keyup.enter="() => refreshProvinces()"
          />

          <div class="flex items-center gap-2">
            <select
              v-model="selectedRegion"
              :aria-label="$t('settingsgeneral.filterByRegion')"
              class="h-9 rounded-lg border border-default bg-default px-3 text-xs text-highlighted focus:border-primary focus:outline-none"
            >
              <option value="all">
                {{ $t('settingsgeneral.allRegions') }}
              </option>
              <option v-for="r in REGIONS" :key="r" :value="r">
                {{ regionLabel(r) }}
              </option>
            </select>

            <select
              v-model="selectedStatus"
              :aria-label="$t('settingsgeneral.filterByStatus')"
              class="h-9 rounded-lg border border-default bg-default px-3 text-xs text-highlighted focus:border-primary focus:outline-none"
            >
              <option value="all">
                {{ $t('settingsgeneral.allStatuses') }}
              </option>
              <option value="active">
                {{ $t('settingsgeneral.active2') }}
              </option>
              <option value="inactive">
                {{ $t('settingsgeneral.inactive2') }}
              </option>
            </select>

            <UButton
              color="primary"
              icon="i-lucide-search"
              :label="$t('settingsgeneral.search')"
              size="md"
              :loading="provincesPending"
              @click="() => refreshProvinces()"
            />
          </div>
        </div>
      </UCard>

      <!-- Provinces Table -->
      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th class="w-12 text-center">#</th>
                <th class="w-24">{{ $t('settingsgeneral.code') }}</th>
                <th>{{ $t('settingsgeneral.thaiName') }}</th>
                <th>{{ $t('settingsgeneral.englishName') }}</th>
                <th class="w-44">{{ $t('settingsgeneral.region') }}</th>
                <th class="w-28 text-center">
                  {{ $t('settingsgeneral.status') }}
                </th>
                <th
                  class="w-28 text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-muted"
                >
                  {{ $t('settingsgeneral.actions') }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(province, idx) in paginatedProvinces"
                :key="province.id"
                class="hover:bg-muted/10 transition-colors"
              >
                <td class="text-center font-mono text-xs text-muted">
                  {{ (page - 1) * pageSize + idx + 1 }}
                </td>

                <td class="font-mono text-xs font-bold text-highlighted">
                  {{ province.code }}
                </td>

                <td>
                  <div class="flex items-center gap-2">
                    <UIcon
                      name="i-lucide-map-pin"
                      class="size-4 text-primary shrink-0"
                    />
                    <span class="font-semibold text-highlighted">
                      {{ province.nameTh }}
                    </span>
                    <UBadge
                      v-if="province.isCustom"
                      color="secondary"
                      :label="$t('settingsgeneral.custom')"
                      size="xs"
                      variant="subtle"
                    />
                  </div>
                </td>

                <td class="text-muted text-sm font-medium">
                  {{ province.nameEn }}
                </td>

                <td>
                  <UBadge
                    :color="getRegionBadgeColor(province.region)"
                    :label="regionLabel(province.region)"
                    size="sm"
                    variant="subtle"
                  />
                </td>

                <td class="text-center">
                  <button
                    class="cursor-pointer transition-opacity hover:opacity-80"
                    :title="$t('settingsgeneral.clickToChangeTheStatus')"
                    :disabled="!canManage || Boolean(provincesError)"
                    @click="toggleProvinceStatus(province)"
                  >
                    <UBadge
                      :color="
                        province.status === 'active' ? 'success' : 'neutral'
                      "
                      :label="
                        province.status === 'active'
                          ? $t('settingsgeneral.active')
                          : $t('settingsgeneral.inactive')
                      "
                      size="sm"
                      variant="subtle"
                    />
                  </button>
                </td>

                <td
                  class="text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-default"
                >
                  <div class="flex items-center justify-end gap-1">
                    <UButton
                      color="neutral"
                      icon="i-lucide-pencil"
                      size="xs"
                      variant="ghost"
                      :title="$t('settingsgeneral.editProvince')"
                      class="!rounded-full size-7 p-0 flex items-center justify-center cursor-pointer hover:bg-muted/60"
                      :disabled="!canManage || Boolean(provincesError)"
                      @click="openEditProvinceModal(province)"
                    />
                    <UButton
                      v-if="province.isCustom"
                      color="error"
                      icon="i-lucide-trash-2"
                      size="xs"
                      variant="ghost"
                      :title="$t('settingsgeneral.removeProvince')"
                      class="!rounded-full size-7 p-0 flex items-center justify-center cursor-pointer hover:bg-red-500/10"
                      :disabled="!canManage || Boolean(provincesError)"
                      @click="handleDeleteProvince(province)"
                    />
                  </div>
                </td>
              </tr>

              <tr
                v-if="
                  !provincesPending &&
                  !provincesError &&
                  !provincesData?.items.length
                "
              >
                <td class="py-12 text-center text-muted" colspan="7">
                  <UIcon
                    name="i-lucide-map-pin"
                    class="mx-auto mb-2 size-8 text-muted"
                  />
                  <p class="font-medium">
                    {{ $t('settingsgeneral.noProvincesMatchTheFilters') }}
                  </p>
                  <p class="text-xs text-muted">
                    {{ $t('settingsgeneral.clickResetTo77ProvincesTo') }}
                  </p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <AppPagination
          v-model:page="page"
          v-model:page-size="pageSize"
          :total="provincesData?.items?.length ?? 0"
          :items-name="$t('settingsgeneral.provinces')"
        />
      </UCard>
    </div>

    <!-- ================================================================= -->
    <!-- TAB 2: COMPANY TYPES (ประเภทสถานประกอบการ)                         -->
    <!-- ================================================================= -->
    <div v-if="activeTab === 'companyTypes'" class="space-y-6">
      <UAlert
        v-if="configError"
        color="error"
        :title="$t('settingsgeneral.couldNotLoadOrganizationTypes')"
        :description="$t('settingsgeneral.reloadBeforeEditingOrSaving')"
      >
        <template #actions
          ><UButton
            :label="$t('settingsgeneral.reloadOrganizationTypes')"
            @click="refreshConfig()"
        /></template>
      </UAlert>
      <UCard>
        <template #header>
          <div class="flex items-center justify-between">
            <div>
              <h2 class="text-base font-bold text-highlighted">
                {{ $t('settingsgeneral.organizationTypes2') }}
              </h2>
              <p class="text-xs text-muted">
                {{ $t('settingsgeneral.setTheTypesOfOrganizationsThat') }}
              </p>
            </div>
            <UBadge
              :label="
                $t('settingsgeneral.p0Types', { p0: companyTypesList.length })
              "
              size="md"
              variant="subtle"
            />
          </div>
        </template>

        <div class="space-y-6">
          <!-- Add New Company Type -->
          <div class="flex gap-2">
            <UInput
              v-model="newCompanyType"
              :aria-label="$t('settingsgeneral.newOrganizationType')"
              :disabled="!canEditCompanyTypes"
              class="flex-1"
              icon="i-lucide-tag"
              :placeholder="$t('settingsgeneral.enterAnOrganizationTypeEG')"
              size="md"
              @keyup.enter="addCompanyType"
            />
            <UButton
              color="primary"
              icon="i-lucide-plus"
              :label="$t('settingsgeneral.addType')"
              :disabled="!canEditCompanyTypes"
              size="md"
              @click="addCompanyType"
            />
          </div>

          <!-- List of Company Types -->
          <div class="space-y-2">
            <h3
              class="text-xs font-semibold text-highlighted uppercase tracking-wider"
            >
              {{ $t('settingsgeneral.currentTypes') }}
            </h3>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div
                v-for="(type, idx) in companyTypesList"
                :key="idx"
                class="flex items-center justify-between p-3 rounded-xl border border-default bg-muted/10 hover:border-primary/50 transition-colors"
              >
                <div class="flex items-center gap-2.5">
                  <span
                    class="grid size-7 place-items-center rounded-md bg-primary/10 text-primary text-xs font-bold font-mono"
                  >
                    {{ idx + 1 }}
                  </span>
                  <span class="text-sm font-medium text-highlighted">
                    {{ type }}
                  </span>
                </div>
                <UButton
                  color="error"
                  icon="i-lucide-x"
                  size="xs"
                  variant="ghost"
                  :title="$t('settingsgeneral.removeThisType')"
                  :aria-label="$t('settingsgeneral.removeTypeP0', { p0: type })"
                  :disabled="!canEditCompanyTypes"
                  class="!rounded-full size-7 p-0 flex items-center justify-center cursor-pointer hover:bg-red-500/10"
                  @click="removeCompanyType(idx)"
                />
              </div>
            </div>
          </div>

          <!-- Bottom Save bar -->
          <div
            class="flex items-center justify-end pt-4 border-t border-default"
          >
            <UButton
              color="primary"
              icon="i-lucide-save"
              :label="$t('settingsgeneral.saveOrganizationTypes')"
              size="md"
              :loading="isSavingCompanyTypes"
              :disabled="!canEditCompanyTypes"
              @click="handleSaveCompanyTypes"
            />
          </div>
        </div>
      </UCard>
    </div>

    <!-- ================================================================= -->
    <!-- MODAL: ADD / EDIT PROVINCE                                        -->
    <!-- ================================================================= -->
    <AppModal
      v-if="isProvinceModalOpen"
      :open="true"
      :title="$t('settingsgeneral.manageData')"
      :ui="{
        content:
          'w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto'
      }"
      @update:open="
        ($event) => {
          if (!$event) {
            isProvinceModalOpen = false
          }
        }
      "
    >
      <div
        class="w-full max-w-lg rounded-2xl border border-default bg-default p-6 shadow-2xl space-y-5"
        @click.stop
      >
        <div
          class="flex items-center justify-between border-b border-default pb-4"
        >
          <div class="flex items-center gap-2.5">
            <span
              class="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary"
            >
              <UIcon name="i-lucide-map-pin" class="size-5" />
            </span>
            <div>
              <h2 class="text-lg font-bold text-highlighted">
                {{
                  editingProvinceId
                    ? $t('settingsgeneral.editProvince2')
                    : $t('settingsgeneral.addProvince')
                }}
              </h2>
              <p class="text-xs text-muted">
                {{ $t('settingsgeneral.setTheCodeThaiEnglishNames') }}
              </p>
            </div>
          </div>
          <UButton
            :aria-label="$t('settingsgeneral.close')"
            color="neutral"
            icon="i-lucide-x"
            size="sm"
            variant="ghost"
            @click="isProvinceModalOpen = false"
          />
        </div>

        <form class="space-y-4" @submit.prevent="handleSaveProvince">
          <div>
            <label class="block text-xs font-semibold text-highlighted mb-1">
              {{ $t('settingsgeneral.provinceCode') }}
              <span class="text-rose-500">*</span>
            </label>
            <UInput
              v-model="provinceForm.code"
              :placeholder="$t('settingsgeneral.eGTh57CriTh')"
              size="md"
              required
            />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-highlighted mb-1">
                {{ $t('settingsgeneral.thaiName') }}
                <span class="text-rose-500">*</span>
              </label>
              <UInput
                v-model="provinceForm.nameTh"
                :placeholder="$t('settingsgeneral.eG')"
                size="md"
                required
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-highlighted mb-1">
                {{ $t('settingsgeneral.englishName') }}
                <span class="text-rose-500">*</span>
              </label>
              <UInput
                v-model="provinceForm.nameEn"
                :placeholder="$t('settingsgeneral.eGChiangRai')"
                size="md"
                required
              />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-highlighted mb-1">
                {{ $t('settingsgeneral.region') }}
              </label>
              <select
                v-model="provinceForm.region"
                class="w-full h-10 rounded-lg border border-default bg-default px-3 text-sm text-highlighted focus:border-primary focus:outline-none"
              >
                <option v-for="r in REGIONS" :key="r" :value="r">
                  {{ regionLabel(r) }}
                </option>
                <option value="ต่างประเทศ">
                  {{ $t('settingsgeneral.overseas') }}
                </option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-semibold text-highlighted mb-1">
                {{ $t('settingsgeneral.status') }}
              </label>
              <select
                v-model="provinceForm.status"
                class="w-full h-10 rounded-lg border border-default bg-default px-3 text-sm text-highlighted focus:border-primary focus:outline-none"
              >
                <option value="active">
                  {{ $t('settingsgeneral.active2') }}
                </option>
                <option value="inactive">
                  {{ $t('settingsgeneral.inactive2') }}
                </option>
              </select>
            </div>
          </div>

          <div
            class="flex items-center justify-end gap-2.5 pt-4 border-t border-default"
          >
            <UButton
              color="neutral"
              :label="$t('settingsgeneral.cancel')"
              variant="outline"
              @click="isProvinceModalOpen = false"
            />
            <UButton
              color="primary"
              icon="i-lucide-save"
              :label="
                editingProvinceId
                  ? $t('settingsgeneral.saveChanges')
                  : $t('settingsgeneral.addProvince2')
              "
              :loading="isSubmittingProvince"
              type="submit"
            />
          </div>
        </form>
      </div>
    </AppModal>
  </div>
</template>
