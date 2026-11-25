<script setup lang="ts">
import {
  formatCategoryAverage,
  type EvaluationCategoryScore,
  type EvaluationRatingAnswer,
  type EvaluationTextAnswer
} from '~/utils/student-evaluation-result'

const { t } = useI18n()

export interface CohortBenchmark {
  readonly available: boolean
  readonly cohortSize: number
  readonly minimum?: number
  readonly hardSkillMean?: number | null
  readonly softSkillMean?: number | null
  readonly scaleMax?: number | null
  readonly unavailableReason?: 'error'
}

defineProps<{
  readonly hardSkillScore: EvaluationCategoryScore | null
  readonly softSkillScore: EvaluationCategoryScore | null
  readonly hardSkillQuestions: readonly EvaluationRatingAnswer[]
  readonly softSkillQuestions: readonly EvaluationRatingAnswer[]
  readonly suggestions: readonly EvaluationTextAnswer[]
  readonly cohortMean?: CohortBenchmark | null
}>()

function formatRating(answer: EvaluationRatingAnswer): string {
  if (answer.score === null) return t('components.notAnswered')
  return `${answer.score.toFixed(1)} / ${answer.scaleMax ?? '—'}`
}
</script>

<template>
  <section
    class="rounded-xl border border-default bg-default p-5 shadow-sm space-y-5"
  >
    <header class="flex items-start gap-3 border-b border-default/70 pb-4">
      <span
        class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
      >
        <UIcon name="i-lucide-chart-no-axes-combined" class="size-4" />
      </span>
      <div>
        <h3 class="font-bold text-highlighted">
          {{ $t('components.competencyEvaluationResults') }}
        </h3>
        <p class="mt-1 text-xs text-muted">
          {{ $t('components.scoresByCategoryFromTheFinal') }}
        </p>
      </div>
    </header>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <article class="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
        <p class="text-xs font-semibold text-blue-700 dark:text-blue-300">
          {{ $t('components.hardSkills') }}
        </p>
        <p class="mt-1 text-2xl font-bold text-highlighted">
          {{ formatCategoryAverage(hardSkillScore) }}
          <span class="text-sm font-medium text-muted">
            {{ hardSkillScore?.scaleMax ? `/ ${hardSkillScore.scaleMax}` : '' }}
          </span>
        </p>
        <p class="mt-1 text-[11px] text-muted">
          {{ $t('components.answered') }}
          {{ hardSkillScore?.answeredCount ?? 0 }}
          {{ $t('components.questions') }}
        </p>
      </article>

      <article
        class="rounded-xl border border-purple-500/20 bg-purple-500/5 p-4"
      >
        <p class="text-xs font-semibold text-purple-700 dark:text-purple-300">
          {{ $t('components.softSkills') }}
        </p>
        <p class="mt-1 text-2xl font-bold text-highlighted">
          {{ formatCategoryAverage(softSkillScore) }}
          <span class="text-sm font-medium text-muted">
            {{ softSkillScore?.scaleMax ? `/ ${softSkillScore.scaleMax}` : '' }}
          </span>
        </p>
        <p class="mt-1 text-[11px] text-muted">
          {{ $t('components.answered') }}
          {{ softSkillScore?.answeredCount ?? 0 }}
          {{ $t('components.questions') }}
        </p>
      </article>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <article class="space-y-2">
        <h4 class="text-sm font-bold text-highlighted">
          {{ $t('components.hardSkills') }}
        </h4>
        <p v-if="hardSkillQuestions.length === 0" class="text-xs text-muted">
          {{ $t('components.theFormHasNoScoredQuestions') }}
        </p>
        <div
          v-for="answer in hardSkillQuestions"
          :key="answer.id"
          class="flex items-start justify-between gap-3 rounded-lg border border-default/70 bg-muted/10 p-3 text-xs"
        >
          <span class="text-highlighted">{{ answer.label.th }}</span>
          <span
            class="shrink-0 font-mono font-semibold text-blue-700 dark:text-blue-300"
          >
            {{ formatRating(answer) }}
          </span>
        </div>
      </article>

      <article class="space-y-2">
        <h4 class="text-sm font-bold text-highlighted">
          {{ $t('components.softSkills') }}
        </h4>
        <p v-if="softSkillQuestions.length === 0" class="text-xs text-muted">
          {{ $t('components.theFormHasNoScoredQuestions') }}
        </p>
        <div
          v-for="answer in softSkillQuestions"
          :key="answer.id"
          class="flex items-start justify-between gap-3 rounded-lg border border-default/70 bg-muted/10 p-3 text-xs"
        >
          <span class="text-highlighted">{{ answer.label.th }}</span>
          <span
            class="shrink-0 font-mono font-semibold text-purple-700 dark:text-purple-300"
          >
            {{ formatRating(answer) }}
          </span>
        </div>
      </article>
    </div>

    <article v-if="cohortMean !== undefined" class="pt-1">
      <div
        v-if="cohortMean?.available"
        class="rounded-xl border border-default p-4 space-y-2.5 bg-muted/10"
      >
        <p class="text-xs font-semibold text-highlighted">
          {{ $t('components.cohortMeanSameProgramAndYear') }}
          {{ cohortMean.cohortSize }} {{ $t('components.students') }}
        </p>
        <div class="grid gap-2.5 sm:grid-cols-2 text-xs">
          <div class="rounded-lg bg-default border border-default/70 p-2.5">
            <span class="text-muted block">{{
              $t('components.hardSkillsCohortMean')
            }}</span>
            <strong class="text-sm text-highlighted">{{
              typeof cohortMean.hardSkillMean === 'number'
                ? cohortMean.hardSkillMean.toFixed(2)
                : '—'
            }}</strong>
            <span v-if="cohortMean.scaleMax" class="text-muted">
              / {{ cohortMean.scaleMax }}</span
            >
          </div>
          <div class="rounded-lg bg-default border border-default/70 p-2.5">
            <span class="text-muted block">{{
              $t('components.softSkillsCohortMean')
            }}</span>
            <strong class="text-sm text-highlighted">{{
              typeof cohortMean.softSkillMean === 'number'
                ? cohortMean.softSkillMean.toFixed(2)
                : '—'
            }}</strong>
            <span v-if="cohortMean.scaleMax" class="text-muted">
              / {{ cohortMean.scaleMax }}</span
            >
          </div>
        </div>
      </div>
      <UAlert
        v-else-if="cohortMean"
        color="neutral"
        icon="i-lucide-info"
        :title="$t('components.noCohortMeanYet')"
        :description="
          cohortMean.unavailableReason === 'error'
            ? $t('components.couldNotLoadTheCohortMean')
            : $t('components.atLeastP0StudentsInThe', {
                p0: cohortMean.minimum ?? 3,
                p1: cohortMean.cohortSize
              })
        "
        variant="soft"
      />
    </article>

    <article v-if="suggestions.length > 0" class="space-y-2">
      <h4 class="text-sm font-bold text-highlighted">
        {{ $t('components.feedback') }}
      </h4>
      <div
        v-for="suggestion in suggestions"
        :key="suggestion.id"
        class="rounded-lg border border-default/70 bg-muted/10 p-3 text-xs"
      >
        <p class="font-semibold text-highlighted">{{ suggestion.label.th }}</p>
        <p class="mt-1 whitespace-pre-wrap leading-relaxed text-muted">
          {{ suggestion.value }}
        </p>
      </div>
    </article>
  </section>
</template>
