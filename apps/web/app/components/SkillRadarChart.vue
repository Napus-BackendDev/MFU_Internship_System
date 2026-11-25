<script setup lang="ts">
import {
  Chart as ChartJS,
  Filler,
  LineElement,
  PointElement,
  RadialLinearScale,
  Tooltip,
  type ChartData,
  type ChartOptions,
  type TooltipItem
} from 'chart.js'
import { Radar } from 'vue-chartjs'

const { t } = useI18n()

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip)

export interface SkillRadarItem {
  readonly id: string
  readonly title: string
  readonly titleEn: string
  readonly score: number | null
  readonly maxScore: number | null
}

// One chart per competency category: the student's item scores against the
// cohort mean of that category.
const props = defineProps<{
  readonly category: 'hard' | 'soft'
  readonly items: readonly SkillRadarItem[]
  readonly myMean?: number | null
  readonly cohortMean?: number | null
}>()

const CATEGORY = {
  hard: {
    title: 'Hard Skill',
    subtitle: t('components.professionalSkills'),
    token: '--ui-primary',
    dot: 'bg-primary',
    text: 'text-primary'
  },
  soft: {
    title: 'Soft Skill',
    subtitle: t('components.generalSkillsAndConduct'),
    token: '--ui-success',
    dot: 'bg-success',
    text: 'text-success'
  }
} as const

const meta = computed(() => CATEGORY[props.category])

interface Palette {
  readonly line: string
  readonly fill: string
  readonly cohort: string
  readonly grid: string
  readonly text: string
  readonly surface: string
  readonly font: string
}

// Chart.js paints on a canvas, which cannot read CSS variables. Each theme
// token is painted onto a 1px canvas and read back as rgba.
function resolveToken(name: string, alpha = 1): string {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim()
  const context = document.createElement('canvas').getContext('2d')
  if (!value || !context) return 'currentColor'
  context.fillStyle = value
  context.fillRect(0, 0, 1, 1)
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

const palette = ref<Palette | null>(null)

function readPalette(): void {
  palette.value = {
    line: resolveToken(meta.value.token),
    fill: resolveToken(meta.value.token, 0.16),
    cohort: resolveToken('--ui-secondary'),
    grid: resolveToken('--ui-border'),
    text: resolveToken('--ui-text-muted'),
    surface: resolveToken('--ui-bg-elevated'),
    font: getComputedStyle(document.body).fontFamily
  }
}

// Narrow charts get shorter axis labels so the plot keeps most of the width.
const narrow = ref(false)
const frame = ref<HTMLElement | null>(null)
onMounted(() => {
  narrow.value = (frame.value?.clientWidth ?? Infinity) < 420
  readPalette()
})

const rated = computed(() => props.items.filter((item) => item.score !== null))
const scaleMax = computed(() =>
  Math.max(5, ...rated.value.map((item) => item.maxScore ?? 0))
)
const hasCohort = computed(() => typeof props.cohortMean === 'number')

// Axis labels are shortened; the tooltip shows the full Thai and English title.
// Thai has no spaces and stacks vowels and tone marks, so lines are broken at
// word boundaries and never inside a character cluster.
const wordSegmenter = new Intl.Segmenter('th', { granularity: 'word' })

function wrapWords(
  text: string,
  lineLength: number,
  maxLines = Number.POSITIVE_INFINITY
): string[] {
  const lines: string[] = []
  let line = ''
  for (const { segment } of wordSegmenter.segment(text)) {
    if (line && (line + segment).trim().length > lineLength) {
      lines.push(line.trim())
      line = ''
      if (lines.length === maxLines) break
    }
    line += segment
  }
  if (lines.length < maxLines && line.trim()) lines.push(line.trim())
  const shown = lines.join('').replace(/\s/g, '')
  if (shown.length < text.replace(/\s/g, '').length) {
    lines[lines.length - 1] = `${lines[lines.length - 1]}…`
  }
  return lines
}

const shortLabel = (title: string): string[] =>
  wrapWords(title, narrow.value ? 10 : 16, 2)

const chartData = computed<ChartData<'radar', (number | null)[], string[]>>(
  () => {
    const colors = palette.value
    const datasets: ChartData<
      'radar',
      (number | null)[],
      string[]
    >['datasets'] = [
      {
        label: t('components.myScore'),
        data: rated.value.map((item) => item.score),
        borderColor: colors?.line,
        backgroundColor: colors?.fill,
        borderWidth: 2,
        fill: true,
        pointBackgroundColor: colors?.line,
        pointBorderColor: colors?.surface,
        pointBorderWidth: 2,
        pointRadius: 5,
        pointHoverRadius: 8,
        pointHitRadius: 14
      }
    ]
    if (hasCohort.value) {
      datasets.push({
        label: t('components.cohortMean'),
        data: rated.value.map(() => props.cohortMean ?? null),
        borderColor: colors?.cohort,
        backgroundColor: 'transparent',
        borderWidth: 2,
        borderDash: [6, 4],
        fill: false,
        pointBackgroundColor: colors?.cohort,
        pointRadius: 3,
        pointHoverRadius: 6,
        pointHitRadius: 10
      })
    }
    return {
      labels: rated.value.map((item) => shortLabel(item.title)),
      datasets
    }
  }
)

const chartOptions = computed<ChartOptions<'radar'>>(() => {
  const colors = palette.value
  const font = { family: colors?.font, size: narrow.value ? 10 : 11 }
  return {
    responsive: true,
    maintainAspectRatio: false,
    onResize: (_chart, size) => {
      narrow.value = size.width < 420
    },
    interaction: { mode: 'index', intersect: true },
    scales: {
      r: {
        min: 0,
        max: scaleMax.value,
        ticks: {
          stepSize: 1,
          color: colors?.text,
          backdropColor: 'transparent',
          font
        },
        grid: { color: colors?.grid },
        angleLines: { color: colors?.grid },
        pointLabels: { color: colors?.text, font }
      }
    },
    plugins: {
      // The caption below the canvas is the legend, so it follows the theme.
      legend: { display: false },
      tooltip: {
        backgroundColor: colors?.surface,
        titleColor: colors?.text,
        bodyColor: colors?.text,
        borderColor: colors?.grid,
        borderWidth: 1,
        padding: 10,
        titleFont: { ...font, size: 12, weight: 'bold' },
        bodyFont: font,
        callbacks: {
          title: (tooltipItems: TooltipItem<'radar'>[]) => {
            const item = rated.value[tooltipItems[0]?.dataIndex ?? -1]
            return item ? wrapWords(item.title, 26) : ''
          },
          afterTitle: (tooltipItems: TooltipItem<'radar'>[]) => {
            const item = rated.value[tooltipItems[0]?.dataIndex ?? -1]
            return item ? wrapWords(item.titleEn, 34) : ''
          },
          label: (tooltipItem: TooltipItem<'radar'>) => {
            const item = rated.value[tooltipItem.dataIndex]
            const value = tooltipItem.parsed.r
            const max = item?.maxScore ?? scaleMax.value
            return ` ${tooltipItem.dataset.label}: ${value.toFixed(2)} / ${max}`
          }
        }
      }
    }
  }
})

const formatMean = (value: number | null | undefined): string =>
  typeof value === 'number' ? value.toFixed(2) : '—'

const summary = computed(() =>
  rated.value
    .map((item) =>
      t('components.p0P1OutOfP2', {
        p0: item.title,
        p1: item.score?.toFixed(1),
        p2: item.maxScore ?? scaleMax.value
      })
    )
    .join(', ')
)
</script>

<template>
  <figure
    class="flex flex-col gap-3 rounded-lg border border-default/70 bg-default/60 p-4"
  >
    <header class="flex flex-wrap items-start justify-between gap-2">
      <div>
        <p class="text-sm font-bold" :class="meta.text">{{ meta.title }}</p>
        <p class="text-[11px] text-muted">{{ meta.subtitle }}</p>
      </div>
      <p class="text-right text-xs text-muted">
        {{ $t('components.mine') }}
        <strong class="text-highlighted">{{ formatMean(myMean) }}</strong>
        <template v-if="hasCohort">
          &nbsp;{{ $t('components.cohortMean2') }}
          <strong class="text-highlighted">{{ formatMean(cohortMean) }}</strong>
        </template>
        / {{ scaleMax }}
      </p>
    </header>

    <div v-if="rated.length >= 3" ref="frame" class="relative h-72 sm:h-80">
      <ClientOnly>
        <Radar
          v-if="palette"
          :data="chartData"
          :options="chartOptions"
          role="img"
          :aria-label="
            $t('components.p0RadarChartP1', { p0: meta.title, p1: summary })
          "
        />
        <template #fallback>
          <div class="grid h-full place-items-center text-xs text-muted">
            {{ $t('components.loadingChart') }}
          </div>
        </template>
      </ClientOnly>
    </div>
    <p v-else class="text-xs text-muted">
      {{ $t('components.atLeast3ScoredQuestionsAre') }}
    </p>

    <figcaption
      class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted"
    >
      <span class="inline-flex items-center gap-1.5">
        <span
          class="size-2.5 rounded-full"
          :class="meta.dot"
          aria-hidden="true"
        />
        {{ $t('components.myScore') }}
      </span>
      <span v-if="hasCohort" class="inline-flex items-center gap-1.5">
        <span
          class="w-5 border-t-2 border-dashed border-secondary"
          aria-hidden="true"
        />
        {{ $t('components.cohortMean') }}
      </span>
      <span>{{ $t('components.pointToOrTapADot') }}</span>
    </figcaption>
  </figure>
</template>
