<script setup lang="ts">
import { isSafeAppRedirect } from '~/utils/safe-invitation-path'

const { t } = useI18n()

definePageMeta({ layout: 'public' })

onMounted(async () => {
  const saved = sessionStorage.getItem('post_login_redirect')
  if (!isSafeAppRedirect(saved)) return
  const auth = useAuthStore()
  if (!auth.loaded) {
    try {
      await auth.load()
    } catch {
      return
    }
  }
  if (auth.actor) {
    await navigateTo(saved)
  }
})

const features = [
  [
    'i-lucide-users',
    t('home.dataManagement'),
    t('home.accessScopedBySchoolAndProgram')
  ],
  [
    'i-lucide-clipboard-check',
    t('home.mobileEvaluation'),
    t('home.saveDraftsPreventOverwritesAndSubmit')
  ],
  [
    'i-lucide-mail-check',
    t('home.emailTracking'),
    t('home.reliableSendQueueWithTraceableRetries')
  ],
  [
    'i-lucide-file-check-2',
    t('home.personalDocuments'),
    t('home.pdfsGeneratedOnTheServerDownloaded')
  ]
] as const
</script>

<template>
  <UContainer
    class="grid min-h-[calc(100dvh-4.25rem)] items-center gap-12 py-12 lg:grid-cols-[1.05fr_0.95fr] lg:py-20"
  >
    <section class="max-w-2xl">
      <p class="mfu-eyebrow">{{ $t('home.mfuInternshipSecureWorkflow') }}</p>
      <div aria-hidden="true" class="mfu-section-rule mt-4" />
      <h1
        class="font-heading mt-6 text-balance text-[2.5rem] font-bold leading-[1.15] tracking-tight text-highlighted sm:text-5xl"
      >
        {{ $t('home.everyInternshipStep') }}<br class="hidden sm:block" />{{
          $t('home.inOneSystem')
        }}
      </h1>
      <p class="mt-6 max-w-xl text-lg leading-8 text-muted">
        {{ $t('home.manageStudentsEvaluationCyclesEvaluatorsCommunic') }}
      </p>
      <div class="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <UButton
          class="justify-center"
          icon="i-lucide-log-in"
          :label="$t('home.signIn')"
          size="xl"
          :to="$localePath('/login')"
        />
        <UButton
          class="justify-center"
          color="neutral"
          icon="i-lucide-clipboard-check"
          :label="$t('home.openEvaluation')"
          size="xl"
          to="/evaluate"
          variant="outline"
        />
      </div>
      <p class="mt-5 flex items-center gap-2 text-sm text-muted">
        <UIcon
          aria-hidden="true"
          class="size-4 text-secondary"
          name="i-lucide-shield-check"
        />
        {{ $t('home.accessIsSetByEachUser') }}
      </p>
    </section>

    <section
      :aria-label="$t('home.systemFeatures')"
      class="mfu-surface overflow-hidden"
    >
      <header class="mfu-brand-panel p-6 sm:p-8">
        <p
          class="text-xs font-semibold uppercase tracking-[0.05em] text-secondary"
        >
          {{ $t('home.internshipOperations') }}
        </p>
        <h2 class="font-heading mt-3 text-2xl font-semibold text-highlighted">
          {{ $t('home.simplerWorkWithoutLessSecurity') }}
        </h2>
        <p class="mt-3 text-sm leading-6 text-muted">
          {{ $t('home.designedForStaffEvaluatorsAndStudents') }}
        </p>
      </header>

      <div class="divide-y divide-default">
        <article
          v-for="item in features"
          :key="item[1]"
          class="flex min-h-24 items-start gap-4 p-4 transition-colors duration-150 hover:bg-muted/60 sm:px-6"
        >
          <span
            class="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary/10 text-secondary"
          >
            <UIcon aria-hidden="true" class="size-5" :name="item[0]" />
          </span>
          <div class="min-w-0">
            <h3 class="font-heading font-semibold text-highlighted">
              {{ item[1] }}
            </h3>
            <p class="mt-1 text-sm leading-6 text-muted">{{ item[2] }}</p>
          </div>
        </article>
      </div>
    </section>
  </UContainer>
</template>
