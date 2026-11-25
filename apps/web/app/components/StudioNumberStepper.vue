<script setup lang="ts">
// A compact −/value/+ control for the document designer, like Canva's font size box.
const props = withDefaults(
  defineProps<{
    modelValue: number | undefined
    label: string
    min?: number
    max?: number
    step?: number
    suffix?: string
    fallback?: number
  }>(),
  {
    min: -Infinity,
    max: Infinity,
    step: 1,
    suffix: '',
    fallback: 0
  }
)
const emit = defineEmits<{ 'update:modelValue': [value: number] }>()
const { t } = useI18n()

const current = computed(() => props.modelValue ?? props.fallback)

function commit(value: number): void {
  if (!Number.isFinite(value)) return
  emit(
    'update:modelValue',
    Math.round(Math.min(props.max, Math.max(props.min, value)))
  )
}
function onInput(event: Event): void {
  const raw = (event.target as HTMLInputElement).value
  if (raw.trim() !== '') commit(Number(raw))
}
function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
  event.preventDefault()
  const step = event.shiftKey ? props.step * 10 : props.step
  commit(current.value + (event.key === 'ArrowUp' ? step : -step))
}
</script>

<template>
  <div
    class="inline-flex h-8 items-stretch overflow-hidden rounded-md border border-default bg-default text-xs"
    role="group"
    :aria-label="label"
  >
    <button
      type="button"
      class="grid w-7 place-items-center text-toned hover:bg-elevated hover:text-highlighted disabled:opacity-40"
      :aria-label="t('documents.stepperDecrease', { p0: label })"
      :disabled="current <= min"
      @click="commit(current - step)"
    >
      <UIcon name="i-lucide-minus" class="size-3.5" />
    </button>
    <label class="flex items-center border-x border-default px-1">
      <span class="sr-only">{{ label }}</span>
      <input
        :value="current"
        type="number"
        inputmode="numeric"
        :min="Number.isFinite(min) ? min : undefined"
        :max="Number.isFinite(max) ? max : undefined"
        class="w-10 bg-transparent text-center font-semibold text-highlighted [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        @change="onInput"
        @keydown="onKeydown"
      />
      <span v-if="suffix" class="pr-0.5 text-muted">{{ suffix }}</span>
    </label>
    <button
      type="button"
      class="grid w-7 place-items-center text-toned hover:bg-elevated hover:text-highlighted disabled:opacity-40"
      :aria-label="t('documents.stepperIncrease', { p0: label })"
      :disabled="current >= max"
      @click="commit(current + step)"
    >
      <UIcon name="i-lucide-plus" class="size-3.5" />
    </button>
  </div>
</template>
