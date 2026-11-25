<script setup lang="ts">
import { resolveSafeDownloadUrl } from '~/utils/safe-download-url'

const { t } = useI18n()

// Stable link used by the Excel export: it signs a fresh short-lived URL on each
// visit, so the workbook never holds an expiring storage link.
definePageMeta({ layout: 'app', middleware: 'auth' })

const route = useRoute()
const api = useApi()
const localePath = useLocalePath()
const errorMessage = ref('')
const downloadUrl = ref('')

function mapDocumentError(error: unknown): string {
  const status =
    error && typeof error === 'object' && 'statusCode' in error
      ? (error as { statusCode?: number }).statusCode
      : error && typeof error === 'object' && 'status' in error
        ? (error as { status?: number }).status
        : undefined
  if (status === 403) return t('documentOpen.youDoNotHaveAccessTo')
  if (status === 404) return t('documentOpen.theDocumentWasNotFoundOr')
  if (status === 409) return t('documentOpen.theDocumentIsNotReadyYet')
  return error instanceof Error
    ? error.message
    : t('documentOpen.couldNotOpenTheDocument')
}

onMounted(async () => {
  const id = String(route.params.id ?? '')
  try {
    const response = await api<{ url: string }>(
      `/generated-documents/${encodeURIComponent(id)}/download-url`
    )
    const signedUrl = resolveSafeDownloadUrl(
      response.url,
      window.location.protocol
    )
    if (!signedUrl) throw new Error(t('documentOpen.theDocumentLinkIsInvalid'))
    downloadUrl.value = signedUrl
    window.location.replace(signedUrl)
  } catch (error: unknown) {
    errorMessage.value = mapDocumentError(error)
  }
})
</script>

<template>
  <div class="mx-auto max-w-xl py-16 text-center space-y-4">
    <UAlert
      v-if="errorMessage"
      color="error"
      icon="i-lucide-circle-alert"
      :title="$t('documentOpen.couldNotOpenTheDocument')"
      :description="errorMessage"
    />
    <div v-else-if="downloadUrl" class="space-y-3">
      <p class="text-sm font-medium text-highlighted">
        {{ $t('documentOpen.theDownloadHasStartedIfIt') }}
      </p>
      <div class="flex flex-wrap justify-center gap-3">
        <UButton
          :to="downloadUrl"
          external
          color="primary"
          icon="i-lucide-download"
          :label="$t('documentOpen.downloadAgain')"
          size="md"
          class="min-h-11"
        />
        <UButton
          :to="localePath('/app')"
          color="neutral"
          variant="outline"
          :label="$t('documentOpen.backToHome')"
          size="md"
          class="min-h-11"
        />
      </div>
    </div>
    <p v-else class="text-sm text-muted">
      {{ $t('documentOpen.openingDocument') }}
    </p>
  </div>
</template>
