<script setup lang="ts">
import { en, th } from '@nuxt/ui/locale'

const { locale } = useI18n()
// Nuxt UI's built-in labels (pagination, close buttons) follow the language.
const uiLocale = computed(() => (locale.value === 'en' ? en : th))

useHead({
  htmlAttrs: { lang: computed(() => (locale.value === 'en' ? 'en' : 'th')) }
})
</script>

<template>
  <UApp :locale="uiLocale">
    <a
      class="sr-only rounded-md bg-default px-4 py-2 text-highlighted focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
      href="#main-content"
    >
      {{ $t('accessibility.skipToContent') }}
    </a>
    <NuxtLoadingIndicator color="var(--ui-primary)" />
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
