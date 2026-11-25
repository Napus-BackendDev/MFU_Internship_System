<script setup lang="ts">
const { t } = useI18n()
const { dateLocale } = useLocalizedText()
definePageMeta({ layout: 'app', middleware: 'auth' })

interface AuditItem {
  readonly id: string
  readonly occurredAt: string
  readonly actorId: string
  readonly action: string
  readonly requestId: string
}
interface AuditPage {
  readonly items: readonly AuditItem[]
  readonly meta?: { readonly total: number }
}

const api = useApi()
const searchQuery = ref('')
const selectedAction = ref('all')
const actionFilterOptions = [
  { value: 'all', label: t('audit.allActions') },
  { value: 'auth', label: t('audit.signIn') },
  { value: 'create', label: t('audit.postRequests') },
  { value: 'update', label: t('audit.putRequests') },
  { value: 'delete', label: t('audit.deleteRequests') },
  { value: 'patch', label: t('audit.patchRequests') }
]
const page = ref(1)
const pageSize = ref(5)

const { data, error, pending, refresh } = useAsyncData(
  'audit',
  () =>
    api<AuditPage>('/audit-logs', {
      query: {
        page: page.value,
        pageSize: pageSize.value,
        requestId: searchQuery.value.trim() || undefined,
        actionCategory:
          selectedAction.value === 'all' ? undefined : selectedAction.value
      }
    }),
  { lazy: true, watch: [page, pageSize] }
)

const filteredItems = computed(() => data.value?.items ?? [])

watch(selectedAction, () => {
  page.value = 1
  void refresh()
})

const hasActiveFilters = computed(
  () => !!searchQuery.value.trim() || selectedAction.value !== 'all'
)

function resetFilters() {
  searchQuery.value = ''
  selectedAction.value = 'all'
  page.value = 1
  void refresh()
}

function handleSearch() {
  page.value = 1
  void refresh()
}

function clearSearch() {
  searchQuery.value = ''
  handleSearch()
}

watch(pageSize, () => {
  page.value = 1
})
</script>

<template>
  <div class="space-y-6">
    <header>
      <p class="mfu-eyebrow">
        {{ $t('audit.recordsOfDataChangesWithoutTokens') }}
      </p>
      <h1 class="mt-2 text-3xl font-bold text-highlighted">
        {{ $t('audit.auditLog') }}
      </h1>
    </header>

    <!-- Standardized Modern Multi-Filter Card -->
    <div
      class="rounded-xl border border-default bg-default p-4 shadow-sm space-y-3"
    >
      <form
        class="flex flex-col gap-3 md:flex-row md:items-center"
        @submit.prevent="handleSearch"
      >
        <!-- Live Search Input with Clear Button -->
        <div class="relative flex-1">
          <UInput
            v-model="searchQuery"
            class="w-full"
            icon="i-lucide-fingerprint"
            :placeholder="$t('audit.searchRequestId')"
            size="md"
          >
            <template #trailing>
              <button
                v-if="searchQuery"
                type="button"
                class="text-muted hover:text-highlighted cursor-pointer p-0.5"
                :title="$t('audit.clearSearch')"
                @click="clearSearch"
              >
                <UIcon name="i-lucide-x" class="size-4" />
              </button>
            </template>
          </UInput>
        </div>

        <!-- Action Category Filter -->
        <div class="flex items-center gap-2">
          <label
            for="audit-action-filter"
            class="text-xs font-semibold text-muted whitespace-nowrap"
            >{{ $t('audit.actionType2') }}</label
          >
          <SearchableSelect
            v-model="selectedAction"
            :options="actionFilterOptions"
            :search-placeholder="$t('audit.searchActionType')"
            :aria-label="$t('audit.actionType')"
          />
        </div>

        <UButton
          icon="i-lucide-search"
          :label="$t('audit.search')"
          :loading="pending"
          size="md"
          type="submit"
        />
      </form>

      <!-- Filter Summary & Reset Bar -->
      <div
        class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-default/70 text-xs text-muted"
      >
        <div class="flex items-center gap-2">
          <span
            class="inline-flex items-center gap-1.5 font-medium text-highlighted"
          >
            <UIcon name="i-lucide-filter" class="size-3.5 text-primary" />
            <span>{{ $t('audit.results') }}</span>
            <span class="font-bold text-primary">{{
              data?.meta?.total ?? filteredItems.length
            }}</span>
            {{ $t('audit.items') }}
          </span>
        </div>

        <button
          v-if="hasActiveFilters"
          type="button"
          class="inline-flex items-center gap-1 font-medium text-primary hover:underline cursor-pointer"
          @click="resetFilters"
        >
          <UIcon name="i-lucide-rotate-ccw" class="size-3.5" />
          <span>{{ $t('audit.clearAllFilters') }}</span>
        </button>
      </div>
    </div>
    <UAlert
      v-if="error"
      color="error"
      icon="i-lucide-shield-alert"
      :title="$t('audit.noAccessOrTheAuditLog')"
      variant="soft"
    />
    <UCard :ui="{ body: 'p-0 sm:p-0' }"
      ><div class="overflow-x-auto">
        <table class="data-table">
          <thead>
            <tr>
              <th>{{ $t('audit.time') }}</th>
              <th>{{ $t('audit.actor') }}</th>
              <th>{{ $t('audit.action') }}</th>
              <th>{{ $t('audit.requestId') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in filteredItems" :key="item.id">
              <td class="whitespace-nowrap">
                {{
                  new Date(item.occurredAt).toLocaleString(dateLocale, {
                    timeZone: 'Asia/Bangkok'
                  })
                }}
              </td>
              <td>{{ item.actorId }}</td>
              <td class="font-medium text-highlighted">{{ item.action }}</td>
              <td class="font-mono text-xs">{{ item.requestId }}</td>
            </tr>
            <tr v-if="!pending && !filteredItems.length">
              <td class="py-12 text-center text-muted" colspan="4">
                {{ $t('audit.noAuditEventsFound') }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <AppPagination
        v-model:page="page"
        v-model:page-size="pageSize"
        :total="data?.meta?.total ?? data?.items?.length ?? 0"
        :items-name="$t('audit.items')"
      />
    </UCard>
  </div>
</template>
