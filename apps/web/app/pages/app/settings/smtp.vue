<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { z } from 'zod'

const { t, locale } = useI18n()

definePageMeta({ layout: 'app', middleware: 'auth' })

interface SmtpSettings {
  readonly enabled: boolean
  readonly source: 'database' | 'environment'
  readonly host: string
  readonly port: number
  readonly secure: boolean
  readonly username: string
  readonly from: string
  readonly passwordConfigured: boolean
  readonly effectivePasswordConfigured: boolean
  readonly deliveryMode?: 'capture' | 'smtp'
  readonly effectiveConnection?: {
    readonly host: string
    readonly port: number
    readonly secure: boolean
    readonly from: string
    readonly usernameConfigured: boolean
    readonly version: number
  }
  readonly version: number
  readonly updatedAt: string | null
  readonly updatedBy: string | null
}

interface SmtpTestResult {
  readonly id: string
  readonly status: 'queued' | 'sending' | 'sent' | 'failed'
  readonly configurationSource: 'database' | 'environment'
  readonly configurationVersion: number
  readonly failureCode: string | null
  readonly createdAt: string | null
  readonly completedAt: string | null
}

const formSchema = z.object({
  enabled: z.boolean(),
  host: z
    .string()
    .trim()
    .min(1, t('settingssmtp.pleaseEnterTheSmtpHost'))
    .max(253)
    .regex(/^[a-zA-Z0-9.-]+$/, t('settingssmtp.enterAHostnameOrIpAddress')),
  port: z.coerce
    .number()
    .int(t('settingssmtp.thePortMustBeAWhole'))
    .min(1, t('settingssmtp.thePortMustBeBetween1'))
    .max(65_535, t('settingssmtp.thePortMustBeBetween1')),
  secure: z.boolean(),
  username: z.string().trim().max(320),
  password: z.string().max(1024),
  clearPassword: z.boolean(),
  sender: z
    .string()
    .trim()
    .min(3, t('settingssmtp.pleaseEnterTheSenderEmail'))
    .max(320),
  version: z.number().int().min(0)
})

const testSchema = z.object({
  recipientEmail: z
    .string()
    .trim()
    .email(t('settingssmtp.theEmailFormatIsInvalid'))
    .max(320)
})

type SmtpForm = z.infer<typeof formSchema>
type TestForm = z.infer<typeof testSchema>

const api = useApi()
const auth = useAuthStore()
const toast = useToast()
const canManage = computed(() => auth.actor?.roles.includes('systemAdmin'))
const isCaptureMode = computed(() => settings.value?.deliveryMode === 'capture')
const effectiveConnection = computed(
  () => settings.value?.effectiveConnection ?? settings.value
)

const showPassword = ref(false)
const actionError = ref<string>()
const testResult = ref<SmtpTestResult>()
const testing = ref(false)

const {
  data: settings,
  error: loadError,
  pending,
  refresh: refreshSettings
} = await useAsyncData('smtp-settings', async () => {
  if (!canManage.value) return null
  return api<SmtpSettings>('/system-settings/smtp')
})

const form = reactive<SmtpForm>({
  enabled: settings.value?.enabled ?? false,
  host: settings.value?.host ?? '',
  port: settings.value?.port ?? 1025,
  secure: settings.value?.secure ?? false,
  username: settings.value?.username ?? '',
  password: '',
  clearPassword: false,
  sender: settings.value?.from ?? '',
  version: settings.value?.version ?? 0
})
const testForm = reactive<TestForm>({ recipientEmail: auth.actor?.email ?? '' })

watch(
  settings,
  (value) => {
    if (!value) return
    Object.assign(form, {
      enabled: value.enabled,
      host: value.host,
      port: value.port,
      secure: value.secure,
      username: value.username,
      password: '',
      clearPassword: false,
      sender: value.from,
      version: value.version
    })
  },
  { immediate: true }
)

watch(
  () => auth.actor?.email,
  async (email) => {
    await nextTick()
    if (email && !testForm.recipientEmail) testForm.recipientEmail = email
  },
  { flush: 'post', immediate: true }
)

const sourceLabel = computed(() =>
  settings.value?.source === 'database'
    ? t('settingssmtp.savedSettings')
    : t('settingssmtp.serverEnvironment')
)

const sourceColor = computed(() =>
  settings.value?.source === 'database' ? 'primary' : 'neutral'
)

const testColor = computed(() => {
  if (testResult.value?.status === 'sent') return 'success'
  if (testResult.value?.status === 'failed') return 'error'
  return 'warning'
})

const connectionLabel = computed(() =>
  effectiveConnection.value
    ? `${effectiveConnection.value.host}:${effectiveConnection.value.port}`
    : '—'
)

const securityLabel = computed(() =>
  effectiveConnection.value?.secure
    ? t('settingssmtp.tlsFromTheStart')
    : t('settingssmtp.tlsWhenTheServerSupportsIt')
)

const credentialLabel = computed(() => {
  if (settings.value?.effectivePasswordConfigured) {
    return t('settingssmtp.encryptedCredentials')
  }
  if (
    settings.value?.effectiveConnection?.usernameConfigured ??
    Boolean(settings.value?.username)
  )
    return t('settingssmtp.usernameWithoutAPassword')
  return t('settingssmtp.noAuthentication')
})

const lastUpdatedLabel = computed(() => {
  if (!settings.value?.updatedAt) return t('settingssmtp.neverSaved')
  return new Intl.DateTimeFormat(
    locale.value === 'en' ? 'en-GB' : 'th-TH-u-ca-gregory',
    {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Bangkok'
    }
  ).format(new Date(settings.value.updatedAt))
})

const testStatusLabel = computed(() => {
  if (testResult.value?.status === 'queued') return t('settingssmtp.queued')
  if (testResult.value?.status === 'sending')
    return t('settingssmtp.connectingToSmtp')
  if (testResult.value?.status === 'sent')
    return t('settingssmtp.testEmailSent')
  if (testResult.value?.status === 'failed')
    return t('settingssmtp.testEmailFailed')
  return ''
})

const testStatusIcon = computed(() => {
  if (testResult.value?.status === 'sent') return 'i-lucide-circle-check'
  if (testResult.value?.status === 'failed') return 'i-lucide-circle-x'
  return 'i-lucide-clock'
})

const isDirty = computed(() => {
  const current = settings.value
  if (!current) return false
  return (
    form.enabled !== current.enabled ||
    form.host !== current.host ||
    form.port !== current.port ||
    form.secure !== current.secure ||
    form.username !== current.username ||
    form.sender !== current.from ||
    form.password.length > 0 ||
    form.clearPassword
  )
})

function resetForm(): void {
  const current = settings.value
  if (!current) return
  Object.assign(form, {
    enabled: current.enabled,
    host: current.host,
    port: current.port,
    secure: current.secure,
    username: current.username,
    password: '',
    clearPassword: false,
    sender: current.from,
    version: current.version
  })
  actionError.value = undefined
}

function applyPreset(preset: 'gmail' | 'office365' | 'mailpit'): void {
  if (preset === 'gmail') {
    form.host = 'smtp.gmail.com'
    form.port = 587
    form.secure = false
    form.enabled = true
    if (!form.sender || form.sender.includes('@localhost')) {
      form.sender = form.username
        ? `Internship <${form.username}>`
        : 'Internship Transcript <no-reply@gmail.com>'
    }
    toast.add({
      title: t('settingssmtp.gmailPresetApplied'),
      description: t('settingssmtp.hostSmtpGmailCom587Enter'),
      color: 'info',
      icon: 'i-lucide-mail'
    })
  } else if (preset === 'office365') {
    form.host = 'smtp.office365.com'
    form.port = 587
    form.secure = false
    form.enabled = true
    toast.add({
      title: t('settingssmtp.microsoft365PresetApplied'),
      description: t('settingssmtp.hostSmtpOffice365Com587'),
      color: 'info',
      icon: 'i-lucide-mail'
    })
  } else if (preset === 'mailpit') {
    form.host = 'localhost'
    form.port = 1025
    form.secure = false
    form.enabled = true
    toast.add({
      title: t('settingssmtp.localMailpitPresetApplied'),
      description: t('settingssmtp.hostLocalhost1025'),
      color: 'info',
      icon: 'i-lucide-mail'
    })
  }
}

async function save(event: FormSubmitEvent<SmtpForm>): Promise<void> {
  if (!canManage.value || pending.value || loadError.value || !settings.value)
    return
  actionError.value = undefined

  try {
    const password = event.data.password.trim()
    const saved = await api<SmtpSettings>('/system-settings/smtp', {
      method: 'PUT',
      body: {
        enabled: event.data.enabled,
        host: event.data.host,
        port: event.data.port,
        secure: event.data.secure,
        username: event.data.username,
        ...(password ? { password } : {}),
        clearPassword: event.data.clearPassword,
        from: event.data.sender,
        version: event.data.version
      }
    })
    settings.value = saved
    toast.add({
      title: t('settingssmtp.smtpSettingsSaved'),
      description:
        saved.source === 'database'
          ? t('settingssmtp.theWorkerWillUseTheseSettings')
          : t('settingssmtp.theWorkerWillKeepUsingThe'),
      color: 'success',
      icon: 'i-lucide-circle-check'
    })
  } catch (error: unknown) {
    actionError.value = readApiError(error)
  }
}

async function sendTest(event: FormSubmitEvent<TestForm>): Promise<void> {
  if (!canManage.value || pending.value || loadError.value || !settings.value)
    return
  actionError.value = undefined
  testing.value = true
  testResult.value = undefined

  try {
    testResult.value = await api<SmtpTestResult>('/system-settings/smtp/test', {
      method: 'POST',
      body: { recipientEmail: event.data.recipientEmail }
    })
    await pollTest(testResult.value.id)
  } catch (error: unknown) {
    actionError.value = readApiError(error)
  } finally {
    testing.value = false
  }
}

async function pollTest(testId: string): Promise<void> {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const result = await api<SmtpTestResult>(
      `/system-settings/smtp/tests/${testId}`
    )
    testResult.value = result

    if (result.status === 'sent') {
      toast.add({
        title: t('settingssmtp.testEmailSent2'),
        description: isCaptureMode.value
          ? t('settingssmtp.checkTheConfiguredTestMailInbox')
          : t('settingssmtp.checkTheRecipientSInbox'),
        color: 'success',
        icon: 'i-lucide-send'
      })
      return
    }
    if (result.status === 'failed') return
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
}

function readApiError(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'data' in error &&
    typeof error.data === 'object' &&
    error.data !== null &&
    'error' in error.data &&
    typeof error.data.error === 'object' &&
    error.data.error !== null &&
    'message' in error.data.error &&
    typeof error.data.error.message === 'string'
  ) {
    return error.data.error.message
  }
  return t('settingssmtp.thatDidNotWorkPleaseTry')
}
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6 pb-10">
    <header
      class="overflow-hidden rounded-lg border border-default bg-elevated"
    >
      <div
        class="flex flex-col gap-5 px-5 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-7"
      >
        <div class="flex min-w-0 items-start gap-4">
          <div
            class="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary text-inverted"
          >
            <UIcon aria-hidden="true" class="size-6" name="i-lucide-mail" />
          </div>
          <div class="min-w-0">
            <p class="mfu-eyebrow">
              {{ $t('settingssmtp.systemIntegration') }}
            </p>
            <h1
              class="mt-1 text-2xl font-bold text-highlighted sm:text-3xl sm:leading-10"
            >
              {{ $t('settingssmtp.emailDeliverySettings') }}
            </h1>
            <p class="mt-2 max-w-2xl text-sm leading-6 text-muted sm:text-base">
              {{
                $t('settingssmtp.connectSmtpForSystemNotificationsCredentials')
              }}
            </p>
          </div>
        </div>

        <div v-if="canManage" class="flex shrink-0 items-center gap-3">
          <div class="text-left sm:text-right">
            <p class="text-xs font-medium text-muted">
              {{ $t('settingssmtp.activeSource') }}
            </p>
            <p class="mt-1 text-sm font-semibold text-highlighted">
              {{ sourceLabel }}
            </p>
          </div>
          <UBadge
            :color="sourceColor"
            :icon="
              settings?.source === 'database'
                ? 'i-lucide-database'
                : 'i-lucide-server'
            "
            :label="
              settings?.source === 'database' ? 'Database' : 'Environment'
            "
            size="lg"
            variant="soft"
          />
        </div>
      </div>

      <div
        v-if="canManage"
        class="grid border-t border-default bg-muted/40 sm:grid-cols-3 sm:divide-x sm:divide-default"
      >
        <div
          class="flex items-center gap-3 border-b border-default px-5 py-4 sm:border-b-0"
        >
          <UIcon
            aria-hidden="true"
            class="size-5 shrink-0 text-primary"
            name="i-lucide-server"
          />
          <div class="min-w-0">
            <p class="text-xs font-medium text-muted">
              {{ $t('settingssmtp.smtpEndpoint') }}
            </p>
            <p class="truncate text-sm font-semibold text-highlighted">
              {{ connectionLabel }}
            </p>
          </div>
        </div>
        <div
          class="flex items-center gap-3 border-b border-default px-5 py-4 sm:border-b-0"
        >
          <UIcon
            aria-hidden="true"
            class="size-5 shrink-0 text-primary"
            name="i-lucide-shield-check"
          />
          <div class="min-w-0">
            <p class="text-xs font-medium text-muted">
              {{ $t('settingssmtp.connectionSecurity') }}
            </p>
            <p class="text-sm font-semibold text-highlighted">
              {{ securityLabel }}
            </p>
          </div>
        </div>
        <div class="flex items-center gap-3 px-5 py-4">
          <UIcon
            aria-hidden="true"
            class="size-5 shrink-0 text-primary"
            name="i-lucide-lock-keyhole"
          />
          <div class="min-w-0">
            <p class="text-xs font-medium text-muted">
              {{ $t('settingssmtp.credentials') }}
            </p>
            <p class="text-sm font-semibold text-highlighted">
              {{ credentialLabel }}
            </p>
          </div>
        </div>
      </div>
    </header>

    <UAlert
      v-if="!canManage"
      color="error"
      :description="$t('settingssmtp.onlyAdministratorsWithSystemConfigManage')"
      icon="i-lucide-shield-alert"
      :title="$t('settingssmtp.noAccessToSettings')"
      variant="soft"
    />

    <template v-else>
      <UAlert
        :color="isCaptureMode ? 'info' : 'warning'"
        :description="
          isCaptureMode
            ? $t('settingssmtp.emailsGoToTheTestMail')
            : $t('settingssmtp.theTestEmailGoesToA')
        "
        :icon="isCaptureMode ? 'i-lucide-flask-conical' : 'i-lucide-send'"
        :title="
          isCaptureMode
            ? $t('settingssmtp.testMailCaptureMode')
            : $t('settingssmtp.smtpDeliveryRealSending')
        "
        variant="soft"
      />

      <UAlert
        v-if="loadError || actionError"
        color="error"
        :description="
          actionError ?? $t('settingssmtp.couldNotLoadTheSettingsPlease')
        "
        icon="i-lucide-circle-alert"
        :title="$t('settingssmtp.actionFailed')"
        variant="soft"
      >
        <template v-if="loadError" #actions
          ><UButton
            :label="$t('settingssmtp.reloadSmtpSettings')"
            @click="refreshSettings()"
        /></template>
      </UAlert>

      <div v-if="pending" class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <USkeleton class="h-[44rem] rounded-lg" />
        <div class="space-y-6">
          <USkeleton class="h-72 rounded-lg" />
          <USkeleton class="h-64 rounded-lg" />
        </div>
      </div>

      <div
        v-else-if="!loadError && settings"
        class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]"
      >
        <UCard :ui="{ body: 'p-0 sm:p-0' }">
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 class="text-lg font-semibold text-highlighted">
                  {{ $t('settingssmtp.deliverySettings') }}
                </h2>
                <p class="mt-1 text-sm leading-5 text-muted">
                  {{ $t('settingssmtp.setTheServerSenderAndCredentials') }}
                </p>
              </div>
              <UBadge
                :color="isDirty ? 'warning' : 'success'"
                :icon="
                  isDirty ? 'i-lucide-pencil-line' : 'i-lucide-circle-check'
                "
                :label="
                  isDirty
                    ? $t('settingssmtp.changed')
                    : $t('settingssmtp.saved')
                "
                variant="soft"
              />
            </div>
          </template>

          <UForm
            :schema="formSchema"
            :state="form"
            :disabled="pending"
            loading-auto
            @submit="save"
          >
            <section class="p-5 sm:p-6" aria-labelledby="smtp-mode-heading">
              <div
                class="flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
                :class="
                  form.enabled
                    ? 'border-primary bg-primary/5'
                    : 'border-default bg-muted/50'
                "
              >
                <div class="flex min-w-0 items-start gap-3">
                  <div
                    class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-elevated"
                  >
                    <UIcon
                      aria-hidden="true"
                      class="size-5 text-primary"
                      :name="
                        form.enabled ? 'i-lucide-database' : 'i-lucide-server'
                      "
                    />
                  </div>
                  <div>
                    <h3
                      id="smtp-mode-heading"
                      class="text-sm font-semibold text-highlighted"
                    >
                      {{
                        form.enabled
                          ? $t('settingssmtp.useSavedSettings')
                          : $t('settingssmtp.useTheServerEnvironment')
                      }}
                    </h3>
                    <p class="mt-1 text-sm leading-5 text-muted">
                      {{
                        form.enabled
                          ? $t('settingssmtp.theWorkerReadsTheseSettingsFor')
                          : $t('settingssmtp.theSettingsBelowCanBeSaved')
                      }}
                    </p>
                  </div>
                </div>
                <USwitch
                  v-model="form.enabled"
                  :label="$t('settingssmtp.useTheSettingsOnThisPage')"
                  size="lg"
                />
              </div>
            </section>

            <section
              class="border-t border-default p-5 sm:p-6"
              aria-labelledby="smtp-endpoint-heading"
            >
              <div class="mb-5 flex items-start gap-3">
                <div
                  class="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-inverted"
                  aria-hidden="true"
                >
                  1
                </div>
                <div>
                  <h3
                    id="smtp-endpoint-heading"
                    class="font-semibold text-highlighted"
                  >
                    {{ $t('settingssmtp.smtpEndpoint') }}
                  </h3>
                  <p class="mt-1 text-sm leading-5 text-muted">
                    {{ $t('settingssmtp.setTheServerAndConnectionType') }}
                  </p>
                </div>
              </div>

              <div class="mb-4 flex flex-wrap items-center gap-2">
                <span class="text-xs font-medium text-muted">{{
                  $t('settingssmtp.presets')
                }}</span>
                <UButton
                  color="neutral"
                  icon="i-lucide-mail"
                  label="Gmail (smtp.gmail.com)"
                  size="xs"
                  type="button"
                  variant="subtle"
                  @click="applyPreset('gmail')"
                />
                <UButton
                  color="neutral"
                  icon="i-lucide-mail"
                  label="Microsoft 365 (smtp.office365.com)"
                  size="xs"
                  type="button"
                  variant="subtle"
                  @click="applyPreset('office365')"
                />
                <UButton
                  color="neutral"
                  icon="i-lucide-laptop"
                  label="Mailpit (localhost:1025)"
                  size="xs"
                  type="button"
                  variant="subtle"
                  @click="applyPreset('mailpit')"
                />
              </div>

              <UAlert
                v-if="
                  form.username.toLowerCase().includes('@gmail.com') &&
                  (form.host === 'localhost' || form.host === '127.0.0.1')
                "
                class="mb-4"
                color="warning"
                :description="$t('settingssmtp.aGmailAccountIsSetBut')"
                icon="i-lucide-alert-triangle"
                :title="$t('settingssmtp.gmailSetupTip')"
                variant="soft"
              >
                <template #actions>
                  <UButton
                    color="warning"
                    :label="$t('settingssmtp.switchToSmtpGmailCom')"
                    size="xs"
                    type="button"
                    @click="applyPreset('gmail')"
                  />
                </template>
              </UAlert>

              <fieldset class="space-y-5">
                <legend class="sr-only">
                  {{ $t('settingssmtp.smtpServer') }}
                </legend>
                <div class="grid gap-5 sm:grid-cols-[minmax(0,1fr)_9rem]">
                  <UFormField
                    :description="$t('settingssmtp.eGSmtpExampleComOr')"
                    :label="$t('settingssmtp.smtpHost')"
                    name="host"
                    required
                  >
                    <UInput
                      v-model="form.host"
                      autocomplete="url"
                      class="w-full"
                      icon="i-lucide-server"
                      placeholder="smtp.example.com"
                      size="xl"
                    />
                  </UFormField>
                  <UFormField
                    description="1–65535"
                    :label="$t('settingssmtp.port')"
                    name="port"
                    required
                  >
                    <UInput
                      v-model.number="form.port"
                      class="w-full"
                      inputmode="numeric"
                      max="65535"
                      min="1"
                      placeholder="587"
                      size="xl"
                      type="number"
                    />
                  </UFormField>
                </div>

                <div class="rounded-lg border border-default bg-muted/40 p-4">
                  <USwitch
                    v-model="form.secure"
                    :description="$t('settingssmtp.useTlsFromTheStartSuits')"
                    :label="$t('settingssmtp.secureConnectionSslTls')"
                    size="lg"
                  />
                </div>
              </fieldset>
            </section>

            <section
              class="border-t border-default p-5 sm:p-6"
              aria-labelledby="smtp-identity-heading"
            >
              <div class="mb-5 flex items-start gap-3">
                <div
                  class="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-inverted"
                  aria-hidden="true"
                >
                  2
                </div>
                <div>
                  <h3
                    id="smtp-identity-heading"
                    class="font-semibold text-highlighted"
                  >
                    {{ $t('settingssmtp.senderAndAuthentication') }}
                  </h3>
                  <p class="mt-1 text-sm leading-5 text-muted">
                    {{ $t('settingssmtp.setTheSenderAndTheAccount') }}
                  </p>
                </div>
              </div>

              <fieldset class="space-y-5">
                <legend class="sr-only">
                  {{ $t('settingssmtp.senderAndSmtpAccount') }}
                </legend>
                <UFormField
                  :description="$t('settingssmtp.acceptsNoReplyExampleComOr')"
                  :label="$t('settingssmtp.senderEmail')"
                  name="sender"
                  required
                >
                  <UInput
                    v-model="form.sender"
                    autocomplete="email"
                    class="w-full"
                    icon="i-lucide-mail"
                    placeholder="Internship <no-reply@example.com>"
                    size="xl"
                    type="text"
                  />
                </UFormField>

                <div class="grid gap-5 md:grid-cols-2">
                  <UFormField
                    :description="$t('settingssmtp.leaveBlankIfTheServerNeeds')"
                    :label="$t('settingssmtp.username')"
                    name="username"
                  >
                    <UInput
                      v-model="form.username"
                      autocomplete="username"
                      class="w-full"
                      icon="i-lucide-user"
                      placeholder="smtp-user@example.com"
                      size="xl"
                    />
                  </UFormField>

                  <UFormField
                    :description="
                      settings?.passwordConfigured
                        ? $t('settingssmtp.leaveBlankToKeepTheCurrent')
                        : $t('settingssmtp.enterIfTheServerNeedsAuthentication')
                    "
                    :label="$t('settingssmtp.password')"
                    name="password"
                  >
                    <UInput
                      v-model="form.password"
                      :autocomplete="
                        settings?.passwordConfigured
                          ? 'new-password'
                          : 'current-password'
                      "
                      class="w-full"
                      :disabled="form.clearPassword"
                      icon="i-lucide-key-round"
                      placeholder="••••••••••••"
                      size="xl"
                      :type="showPassword ? 'text' : 'password'"
                    >
                      <template #trailing>
                        <UButton
                          :aria-label="
                            showPassword
                              ? $t('settingssmtp.hidePassword')
                              : $t('settingssmtp.showPassword')
                          "
                          :icon="
                            showPassword ? 'i-lucide-eye-off' : 'i-lucide-eye'
                          "
                          color="neutral"
                          size="sm"
                          type="button"
                          variant="ghost"
                          @click="showPassword = !showPassword"
                        />
                      </template>
                    </UInput>
                  </UFormField>
                </div>

                <div
                  class="flex items-start gap-3 rounded-lg border border-default bg-muted/40 p-4"
                >
                  <UIcon
                    aria-hidden="true"
                    class="mt-0.5 size-5 shrink-0 text-primary"
                    name="i-lucide-lock-keyhole"
                  />
                  <p class="text-sm leading-5 text-muted">
                    {{ $t('settingssmtp.thePasswordIsWriteOnlyIt') }}
                  </p>
                </div>

                <USwitch
                  v-if="settings?.passwordConfigured"
                  v-model="form.clearPassword"
                  color="error"
                  :description="$t('settingssmtp.useWhenSwitchingToAnSmtp')"
                  :label="$t('settingssmtp.deleteTheSavedPasswordOnSave')"
                />
              </fieldset>
            </section>

            <footer
              class="flex flex-col gap-4 border-t border-default bg-muted/40 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
            >
              <div aria-live="polite" class="flex min-w-0 items-center gap-2">
                <UIcon
                  aria-hidden="true"
                  class="size-4 shrink-0"
                  :class="isDirty ? 'text-warning' : 'text-success'"
                  :name="
                    isDirty ? 'i-lucide-pencil-line' : 'i-lucide-circle-check'
                  "
                />
                <p class="text-sm text-muted">
                  {{
                    isDirty
                      ? $t('settingssmtp.unsavedChanges')
                      : $t('settingssmtp.lastSavedP0', { p0: lastUpdatedLabel })
                  }}
                </p>
              </div>
              <div class="flex flex-col-reverse gap-3 sm:flex-row">
                <UButton
                  class="w-full sm:w-auto"
                  color="neutral"
                  :disabled="!isDirty"
                  icon="i-lucide-rotate-ccw"
                  :label="$t('settingssmtp.reset')"
                  size="xl"
                  type="button"
                  variant="ghost"
                  @click="resetForm"
                />
                <UButton
                  class="w-full sm:w-auto"
                  color="primary"
                  :disabled="!isDirty"
                  icon="i-lucide-save"
                  :label="
                    form.enabled
                      ? $t('settingssmtp.saveAndTurnOn')
                      : $t('settingssmtp.saveSettings')
                  "
                  size="xl"
                  type="submit"
                />
              </div>
            </footer>
          </UForm>
        </UCard>

        <aside class="space-y-6 lg:sticky lg:top-6">
          <UCard>
            <template #header>
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-3">
                  <div
                    class="flex size-10 items-center justify-center rounded-lg bg-muted"
                  >
                    <UIcon
                      aria-hidden="true"
                      class="size-5 text-primary"
                      name="i-lucide-activity"
                    />
                  </div>
                  <div>
                    <h2 class="font-semibold text-highlighted">
                      {{ $t('settingssmtp.settingsStatus') }}
                    </h2>
                    <p class="text-xs text-muted">
                      {{ $t('settingssmtp.whatTheWorkerWillUse') }}
                    </p>
                  </div>
                </div>
                <UBadge
                  color="neutral"
                  :label="`Version ${effectiveConnection?.version ?? 0}`"
                  variant="soft"
                />
              </div>
            </template>

            <dl class="divide-y divide-default text-sm">
              <div class="py-3 first:pt-0">
                <dt class="text-xs font-medium text-muted">
                  {{ $t('settingssmtp.settingsSource') }}
                </dt>
                <dd class="mt-1.5">
                  <UBadge
                    :color="sourceColor"
                    :label="sourceLabel"
                    variant="soft"
                  />
                </dd>
              </div>
              <div class="py-3">
                <dt class="text-xs font-medium text-muted">
                  {{ $t('settingssmtp.server') }}
                </dt>
                <dd
                  class="mt-1 font-mono text-sm font-semibold text-highlighted"
                >
                  {{ connectionLabel }}
                </dd>
              </div>
              <div class="py-3">
                <dt class="text-xs font-medium text-muted">
                  {{ $t('settingssmtp.senderInUse') }}
                </dt>
                <dd
                  class="mt-1 [overflow-wrap:anywhere] font-medium text-highlighted"
                >
                  {{ effectiveConnection?.from ?? '—' }}
                </dd>
              </div>
              <div class="grid grid-cols-2 gap-4 py-3">
                <div>
                  <dt class="text-xs font-medium text-muted">
                    {{ $t('settingssmtp.version') }}
                  </dt>
                  <dd class="mt-1 font-mono font-semibold text-highlighted">
                    {{ effectiveConnection?.version ?? 0 }}
                  </dd>
                </div>
                <div>
                  <dt class="text-xs font-medium text-muted">
                    {{ $t('settingssmtp.password') }}
                  </dt>
                  <dd class="mt-1 font-medium text-highlighted">
                    {{
                      settings?.effectivePasswordConfigured
                        ? $t('settingssmtp.set')
                        : $t('settingssmtp.notUsed')
                    }}
                  </dd>
                </div>
              </div>
              <div class="pt-3">
                <dt class="text-xs font-medium text-muted">
                  {{ $t('settingssmtp.lastUpdated') }}
                </dt>
                <dd class="mt-1 font-medium text-highlighted">
                  {{ lastUpdatedLabel }}
                </dd>
              </div>
            </dl>
          </UCard>

          <UCard>
            <template #header>
              <div class="flex items-start gap-3">
                <div
                  class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted"
                >
                  <UIcon
                    aria-hidden="true"
                    class="size-5 text-primary"
                    name="i-lucide-send"
                  />
                </div>
                <div>
                  <h2 class="font-semibold text-highlighted">
                    {{ $t('settingssmtp.sendTestEmail') }}
                  </h2>
                  <p class="mt-1 text-xs leading-5 text-muted">
                    {{ $t('settingssmtp.showsTheSettingsInEffectNow') }}
                  </p>
                </div>
              </div>
            </template>

            <UForm
              :schema="testSchema"
              :state="testForm"
              class="space-y-4"
              loading-auto
              @submit="sendTest"
            >
              <UFormField
                :description="
                  isCaptureMode
                    ? $t('settingssmtp.sendsToTheTestInboxThrough', {
                        p0: connectionLabel
                      })
                    : $t('settingssmtp.sendsToARealRecipientThrough', {
                        p0: connectionLabel
                      })
                "
                :label="$t('settingssmtp.recipientEmail')"
                name="recipientEmail"
                required
              >
                <UInput
                  v-model="testForm.recipientEmail"
                  autocomplete="email"
                  class="w-full"
                  icon="i-lucide-at-sign"
                  placeholder="admin@example.com"
                  size="xl"
                  type="email"
                />
              </UFormField>
              <UButton
                block
                color="neutral"
                icon="i-lucide-send"
                :label="$t('settingssmtp.sendTestEmail')"
                :loading="testing"
                size="xl"
                type="submit"
                variant="soft"
              />
            </UForm>

            <UAlert
              v-if="testResult"
              class="mt-4"
              :color="testColor"
              :description="
                testResult.failureCode
                  ? `${testStatusLabel} · Error code: ${testResult.failureCode}`
                  : testStatusLabel
              "
              :icon="testStatusIcon"
              :title="$t('settingssmtp.testResult')"
              variant="soft"
            />
          </UCard>
        </aside>
      </div>
    </template>
  </div>
</template>
