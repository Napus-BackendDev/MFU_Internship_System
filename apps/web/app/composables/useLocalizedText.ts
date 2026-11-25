export interface LocalizedValue {
  readonly th?: string | null
  readonly en?: string | null
}

// Picks the Thai or English side of a bilingual value (form questions,
// school and program names). Falls back to the other language when one side
// is empty, so content is never blank.
export function pickLocalized(
  value: LocalizedValue | null | undefined,
  locale: string
): string {
  if (!value) return ''
  const th = value.th?.trim() ?? ''
  const en = value.en?.trim() ?? ''
  return locale === 'en' ? en || th : th || en
}

export interface LocalizedText {
  readonly localized: (value: LocalizedValue | null | undefined) => string
  readonly dateLocale: ComputedRef<string>
  readonly locale: Ref<string>
  /** 'th' | 'en' for utilities such as friendlyApiMessage. */
  readonly messageLocale: ComputedRef<'th' | 'en'>
}

export function useLocalizedText(): LocalizedText {
  const { locale } = useI18n()
  const localized = (value: LocalizedValue | null | undefined): string =>
    pickLocalized(value, locale.value)
  // BCP 47 tag for dates and numbers; Thai keeps the Buddhist calendar.
  const dateLocale = computed(() => (locale.value === 'en' ? 'en-GB' : 'th-TH'))
  const messageLocale = computed<'th' | 'en'>(() =>
    locale.value === 'en' ? 'en' : 'th'
  )
  return { localized, dateLocale, locale, messageLocale }
}
