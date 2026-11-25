<script setup lang="ts">
// Thai / English switch shown in every layout header. The choice is stored
// in the i18n cookie, so it is kept across pages and visits.
const { locale, setLocale, t } = useI18n()

const options = [
  { code: 'th', label: 'ไทย' },
  { code: 'en', label: 'EN' }
] as const

async function choose(code: 'th' | 'en'): Promise<void> {
  if (locale.value === code) return
  await setLocale(code)
  // Option lists built when a page loads are not reactive to the locale;
  // one reload re-renders every page and the server in the chosen language.
  window.location.reload()
}
</script>

<template>
  <div
    role="group"
    :aria-label="t('language.switcher')"
    class="inline-flex shrink-0 items-center rounded-lg border border-default bg-default p-0.5"
  >
    <button
      v-for="option in options"
      :key="option.code"
      type="button"
      :lang="option.code"
      :aria-pressed="locale === option.code"
      :aria-label="t(`language.${option.code}`)"
      class="min-h-9 min-w-11 rounded-md px-2.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      :class="
        locale === option.code
          ? 'bg-primary text-inverted'
          : 'text-muted hover:bg-elevated hover:text-highlighted'
      "
      @click="choose(option.code)"
    >
      {{ option.label }}
    </button>
  </div>
</template>
