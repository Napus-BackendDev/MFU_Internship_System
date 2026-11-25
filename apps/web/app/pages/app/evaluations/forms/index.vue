<script setup lang="ts">
const { t } = useI18n()
definePageMeta({ layout: 'app', middleware: 'auth' })

interface LocalizedText {
  th: string
  en: string
}

interface CompetencySet {
  id: string
  code: string
  name: LocalizedText
  status: 'active' | 'inactive' | 'archived'
  createdAt?: string
  updatedAt?: string
}

interface PageResult<T> {
  items: T[]
  meta: {
    total: number
    page: number
    pageSize: number
  }
}

const api = useApi()
const auth = useAuthStore()
const toast = useToast()

const canManage = computed(() =>
  auth.actor?.roles.some((r) => ['systemAdmin', 'internshipStaff'].includes(r))
)

// Main list state
const searchQuery = ref('')
const statusFilter = ref<'all' | 'active' | 'inactive'>('all')

// Fetch Competency Sets (Forms)
const {
  data: formsData,
  error: formsError,
  pending: formsPending,
  refresh: refreshForms
} = useAsyncData(
  'competency-sets-list',
  () =>
    api<PageResult<CompetencySet>>('/competency-sets', {
      query: { page: 1, pageSize: 50 }
    }),
  { lazy: true }
)

// Filtered forms
const filteredForms = computed(() => {
  let list = formsData.value?.items ?? []
  if (statusFilter.value !== 'all') {
    list = list.filter((f) => f.status === statusFilter.value)
  }
  const q = searchQuery.value.trim().toLowerCase()
  if (q) {
    list = list.filter(
      (f) =>
        f.code.toLowerCase().includes(q) ||
        f.name.th.toLowerCase().includes(q) ||
        f.name.en.toLowerCase().includes(q)
    )
  }
  return list
})

const hasActiveFilters = computed(
  () => !!searchQuery.value.trim() || statusFilter.value !== 'all'
)

function resetFilters() {
  searchQuery.value = ''
  statusFilter.value = 'all'
  page.value = 1
}

// Pagination
const page = ref(1)
const pageSize = ref(10)
const paginatedForms = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredForms.value.slice(start, start + pageSize.value)
})

watch([searchQuery, statusFilter, pageSize], () => {
  page.value = 1
})

function navigateToCreate(): void {
  void navigateTo('/app/evaluations/forms/create')
}

function navigateToEdit(formId: string): void {
  void navigateTo(`/app/evaluations/forms/create?id=${formId}`)
}

function navigateToPreview(formId: string): void {
  void navigateTo(`/app/evaluations/forms/create?id=${formId}&preview=true`)
}

const formToDelete = ref<CompetencySet | null>(null)
const isDeletingForm = ref(false)

function openDeleteFormModal(form: CompetencySet) {
  formToDelete.value = form
}

async function confirmDeleteForm() {
  if (!formToDelete.value) return
  isDeletingForm.value = true
  const targetForm = formToDelete.value
  try {
    await api(`/competency-sets/${targetForm.id}`, {
      method: 'DELETE'
    })
    toast.add({
      title: t('formsList.formDeleted'),
      description: t('formsList.deletedTheFormP0', { p0: targetForm.name.th }),
      color: 'success'
    })
    formToDelete.value = null
    await refreshForms()
  } catch (err: unknown) {
    let msg = t('formsList.couldNotDeleteTheForm')
    if (err && typeof err === 'object') {
      const code =
        (
          err as {
            data?: { code?: string }
            response?: { _data?: { code?: string } }
          }
        ).data?.code ||
        (err as { response?: { _data?: { code?: string } } }).response?._data
          ?.code
      if (code === 'COMPETENCY_SET_IN_USE') {
        msg = t('formsList.thisFormIsUsedByAn')
      } else if (err instanceof Error) {
        msg = err.message
      }
    }
    toast.add({
      title: t('formsList.couldNotDeleteTheForm'),
      description: msg,
      color: 'error'
    })
  } finally {
    isDeletingForm.value = false
  }
}

const updatingFormId = ref<string | null>(null)

async function toggleFormStatus(form: CompetencySet, activate: boolean) {
  updatingFormId.value = form.id
  try {
    const newStatus = activate ? 'active' : 'inactive'
    await api(`/competency-sets/${form.id}`, {
      method: 'PATCH',
      body: { status: newStatus }
    })
    toast.add({
      title: activate
        ? t('formsList.formActivated')
        : t('formsList.formDeactivated'),
      description: activate
        ? t('formsList.p0IsNowTheActiveMain', { p0: form.name.th })
        : t('formsList.deactivatedTheFormP0', { p0: form.name.th }),
      color: 'success'
    })
    await refreshForms()
  } catch (err: unknown) {
    toast.add({
      title: t('formsList.couldNotChangeTheFormStatus'),
      description:
        err instanceof Error ? err.message : t('formsList.somethingWentWrong'),
      color: 'error'
    })
  } finally {
    updatingFormId.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <header
      class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <h1 class="text-xl sm:text-2xl font-bold text-highlighted">
          {{ $t('formsList.evaluationForms') }}
        </h1>
        <p class="mt-1 text-xs sm:text-sm text-muted">
          {{ $t('formsList.designCompetencyCriteriaSetScoreWeights') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UButton
          color="neutral"
          icon="i-lucide-refresh-cw"
          :label="$t('formsList.refresh')"
          :loading="formsPending"
          variant="outline"
          @click="() => refreshForms()"
        />
        <UButton
          v-if="canManage"
          color="primary"
          icon="i-lucide-plus"
          :label="$t('formsList.createForm')"
          @click="navigateToCreate"
        />
      </div>
    </header>

    <!-- Info Banner Explain General vs Special vs Suggestion -->
    <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
      <div
        class="flex items-start gap-3.5 rounded-xl border border-default bg-muted/20 p-4"
      >
        <span
          class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
        >
          <UIcon name="i-lucide-layers" class="size-5" />
        </span>
        <div>
          <h3 class="text-sm font-bold text-highlighted">
            {{ $t('formsList.generalSection') }}
          </h3>
          <p class="mt-1 text-xs text-muted leading-relaxed">
            {{ $t('formsList.everyStudentInEverySchoolGets') }}
          </p>
        </div>
      </div>

      <div
        class="flex items-start gap-3.5 rounded-xl border border-default bg-muted/20 p-4"
      >
        <span
          class="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary/10 text-secondary"
        >
          <UIcon name="i-lucide-sparkles" class="size-5" />
        </span>
        <div>
          <h3 class="text-sm font-bold text-highlighted">
            {{ $t('formsList.schoolSpecificSection') }}
          </h3>
          <p class="mt-1 text-xs text-muted leading-relaxed">
            {{ $t('formsList.questionsShownOnlyToStudentsOf') }}
          </p>
        </div>
      </div>

      <div
        class="flex items-start gap-3.5 rounded-xl border border-default bg-muted/20 p-4"
      >
        <span
          class="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400"
        >
          <UIcon name="i-lucide-message-square" class="size-5" />
        </span>
        <div>
          <h3 class="text-sm font-bold text-highlighted">
            {{ $t('formsList.suggestionSection') }}
          </h3>
          <p class="mt-1 text-xs text-muted leading-relaxed">
            {{ $t('formsList.questionsWhereEvaluatorsRecordStrengthsAreas') }}
          </p>
        </div>
      </div>
    </div>

    <!-- Error Alert -->
    <UAlert
      v-if="formsError"
      color="error"
      icon="i-lucide-circle-alert"
      :title="$t('formsList.couldNotLoadEvaluationForms')"
      :description="$t('formsList.pleaseCheckTheApiConnectionOr')"
      variant="soft"
    />

    <!-- Filter & Search Bar -->
    <div
      class="rounded-xl border border-default bg-default p-4 shadow-xs space-y-3"
    >
      <div class="flex flex-col gap-3 md:flex-row md:items-center">
        <!-- Live Search with Clear Button -->
        <div class="relative flex-1">
          <UInput
            v-model="searchQuery"
            class="w-full"
            icon="i-lucide-search"
            :placeholder="$t('formsList.searchFormNameThaiEnglish')"
            size="md"
          >
            <template #trailing>
              <button
                v-if="searchQuery"
                type="button"
                class="text-muted hover:text-highlighted cursor-pointer p-0.5"
                :title="$t('formsList.clearSearch')"
                @click="searchQuery = ''"
              >
                <UIcon name="i-lucide-x" class="size-4" />
              </button>
            </template>
          </UInput>
        </div>

        <!-- Status Filter Dropdown -->
        <div class="flex items-center gap-2">
          <label
            for="form-status-filter"
            class="text-xs font-semibold text-muted whitespace-nowrap"
            >{{ $t('formsList.status') }}</label
          >
          <select
            id="form-status-filter"
            v-model="statusFilter"
            class="rounded-lg border border-default bg-default px-3 py-2 text-xs text-highlighted focus:outline-none focus:ring-1 focus:ring-primary font-medium"
          >
            <option value="all">{{ $t('formsList.allStatuses') }}</option>
            <option value="active">{{ $t('formsList.active') }}</option>
            <option value="inactive">{{ $t('formsList.inactive') }}</option>
          </select>
        </div>
      </div>

      <!-- Filter Summary & Reset Bar -->
      <div
        class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-default/70 text-xs text-muted"
      >
        <div class="flex items-center gap-2">
          <span
            class="inline-flex items-center gap-1.5 font-medium text-highlighted"
          >
            <UIcon name="i-lucide-filter" class="size-3.5 text-primary" />
            <span>{{ $t('formsList.results') }}</span>
            <span class="font-bold text-primary">{{
              filteredForms.length
            }}</span>
            {{ $t('formsList.forms') }}
          </span>
          <span
            v-if="(formsData?.items.length ?? 0) > filteredForms.length"
            class="text-muted"
          >
            {{ $t('formsList.of') }} {{ formsData?.items.length ?? 0 }}
            {{ $t('formsList.forms2') }}
          </span>
        </div>

        <button
          v-if="hasActiveFilters"
          type="button"
          class="inline-flex items-center gap-1 font-medium text-primary hover:underline cursor-pointer"
          @click="resetFilters"
        >
          <UIcon name="i-lucide-rotate-ccw" class="size-3.5" />
          <span>{{ $t('formsList.clearAllFilters') }}</span>
        </button>
      </div>
    </div>

    <!-- Forms List Table -->
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <div class="overflow-x-auto">
        <table class="data-table">
          <thead>
            <tr>
              <th>{{ $t('formsList.thaiName') }}</th>
              <th>{{ $t('formsList.englishName') }}</th>
              <th class="w-28 text-center">{{ $t('formsList.status2') }}</th>
              <th class="w-24 text-right">{{ $t('formsList.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="filteredForms.length === 0">
              <td colspan="4" class="py-12 text-center text-muted">
                <UIcon
                  name="i-lucide-clipboard-check"
                  class="mx-auto mb-2 size-8 text-muted"
                />
                <p class="font-medium">
                  {{ $t('formsList.thereAreNoEvaluationFormsYet') }}
                </p>
                <p class="text-xs">
                  {{ $t('formsList.clickCreateFormToStartDesigning') }}
                </p>
              </td>
            </tr>
            <tr v-for="form in paginatedForms" :key="form.id">
              <td class="font-medium text-highlighted">
                {{ form.name.th }}
              </td>
              <td class="text-muted">
                {{ form.name.en }}
              </td>
              <td class="text-center">
                <div class="flex items-center justify-center gap-2">
                  <USwitch
                    v-if="canManage"
                    :model-value="form.status === 'active'"
                    :loading="updatingFormId === form.id"
                    :disabled="updatingFormId === form.id"
                    size="xs"
                    :title="$t('formsList.turnTheFormOnOrOff')"
                    @update:model-value="(val) => toggleFormStatus(form, val)"
                  />
                  <UBadge
                    :color="
                      form.status === 'active'
                        ? 'success'
                        : form.status === 'inactive'
                          ? 'neutral'
                          : 'warning'
                    "
                    :label="
                      form.status === 'active'
                        ? $t('formsList.active')
                        : form.status === 'inactive'
                          ? $t('formsList.inactive')
                          : $t('formsList.archived')
                    "
                    size="sm"
                    variant="subtle"
                  />
                </div>
              </td>
              <td class="text-right">
                <div class="flex items-center justify-end gap-1">
                  <UButton
                    color="neutral"
                    icon="i-lucide-pencil"
                    size="xs"
                    :title="$t('formsList.editDesignForm')"
                    variant="ghost"
                    class="hidden sm:inline-flex cursor-pointer"
                    @click="navigateToEdit(form.id)"
                  />
                  <UButton
                    color="error"
                    icon="i-lucide-trash-2"
                    size="xs"
                    :title="$t('formsList.deleteForm')"
                    variant="ghost"
                    class="hidden sm:inline-flex cursor-pointer hover:bg-red-500/10 text-red-600 dark:text-red-400"
                    @click="openDeleteFormModal(form)"
                  />
                  <UDropdownMenu
                    :items="[
                      [
                        {
                          label:
                            form.status === 'active'
                              ? $t('formsList.deactivateForm')
                              : $t('formsList.activateAsMainForm'),
                          icon:
                            form.status === 'active'
                              ? 'i-lucide-power-off'
                              : 'i-lucide-power',
                          onSelect: () =>
                            toggleFormStatus(form, form.status !== 'active')
                        },
                        {
                          label: $t('formsList.editDesignForm'),
                          icon: 'i-lucide-pencil',
                          onSelect: () => navigateToEdit(form.id)
                        },
                        {
                          label: $t('formsList.previewForm'),
                          icon: 'i-lucide-eye',
                          onSelect: () => navigateToPreview(form.id)
                        }
                      ],
                      [
                        {
                          label: $t('formsList.deleteForm2'),
                          icon: 'i-lucide-trash-2',
                          color: 'error',
                          onSelect: () => openDeleteFormModal(form)
                        }
                      ]
                    ]"
                    :content="{ align: 'end' }"
                  >
                    <UButton
                      :aria-label="$t('formsList.formActions')"
                      color="neutral"
                      icon="i-lucide-ellipsis-vertical"
                      size="sm"
                      variant="ghost"
                      class="!rounded-full size-8 p-0 flex items-center justify-center cursor-pointer hover:bg-muted/60"
                    />
                  </UDropdownMenu>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <AppPagination
        v-model:page="page"
        v-model:page-size="pageSize"
        :total="filteredForms.length"
        :items-name="$t('formsList.forms')"
      />
    </UCard>

    <!-- Modal: ยืนยันการลบแบบฟอร์มประเมิน -->
    <AppModal
      v-if="formToDelete"
      :open="true"
      :title="$t('formsList.confirmFormDeletion')"
      @update:open="
        (open) => {
          if (!open) formToDelete = null
        }
      "
    >
      <div class="space-y-4 p-6">
        <div class="flex items-center gap-3">
          <div
            class="p-2.5 rounded-full bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400"
          >
            <UIcon
              name="i-lucide-trash-2"
              class="size-6 text-red-600 dark:text-red-400"
            />
          </div>
          <div>
            <h2 class="text-lg font-semibold text-foreground">
              {{ $t('formsList.confirmFormDeletion') }}
            </h2>
            <p class="text-xs text-muted">
              {{ $t('formsList.theFormWillBeArchived') }}
            </p>
          </div>
        </div>
        <p class="text-sm text-foreground">
          {{ $t('formsList.doYouWantToDeleteThe') }}
          <strong class="font-medium text-red-600 dark:text-red-400">{{
            formToDelete.name.th
          }}</strong>
          {{ $t('formsList.text') }}
        </p>
        <div class="flex justify-end gap-2 pt-2 border-t border-default">
          <UButton
            :label="$t('formsList.cancel')"
            color="neutral"
            variant="outline"
            :disabled="isDeletingForm"
            @click="formToDelete = null"
          />
          <UButton
            :label="$t('formsList.delete')"
            color="error"
            icon="i-lucide-trash-2"
            :loading="isDeletingForm"
            @click="confirmDeleteForm"
          />
        </div>
      </div>
    </AppModal>
  </div>
</template>
