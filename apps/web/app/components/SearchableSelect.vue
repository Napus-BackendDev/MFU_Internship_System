<script setup lang="ts">
export interface SelectOption {
  readonly value: string | number
  readonly label: string
  readonly icon?: string
  readonly disabled?: boolean
  readonly group?: string
}

type RawOption = string | number | SelectOption

const props = withDefaults(
  defineProps<{
    modelValue: string | number | undefined | null
    options: readonly RawOption[]
    placeholder?: string
    searchPlaceholder?: string
    disabled?: boolean
    required?: boolean
    controlClass?: string
    ariaLabel?: string
  }>(),
  {
    placeholder: '',
    searchPlaceholder: '',
    disabled: false,
    required: false,
    controlClass: '',
    ariaLabel: ''
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string | number]
  change: [value: string | number]
}>()

const isOpen = ref(false)
const search = ref('')
const containerRef = ref<HTMLElement | null>(null)
const searchInputRef = ref<HTMLInputElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)

function handleInvalid(event: Event): void {
  const control = event.target as HTMLInputElement
  if (!control.form || control.form.querySelector(':invalid') === control) {
    openDropdown()
  }
}

const normalizedOptions = computed<readonly SelectOption[]>(() => {
  return props.options.map((opt) => {
    if (typeof opt === 'string' || typeof opt === 'number') {
      return {
        value: opt,
        label: String(opt)
      }
    }
    return opt
  })
})

const selectedOption = computed(() => {
  return normalizedOptions.value.find(
    (opt) => String(opt.value) === String(props.modelValue)
  )
})

const { t } = useI18n()
const searchPlaceholderText = computed(
  () => props.searchPlaceholder || t('common.searchEllipsis')
)
const ariaLabelText = computed(() => props.ariaLabel || t('common.chooseItem'))

const displayLabel = computed(() => {
  if (selectedOption.value) {
    return selectedOption.value.label
  }
  return props.placeholder || t('common.pleaseChoose')
})

const filteredOptions = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return normalizedOptions.value
  return normalizedOptions.value.filter((opt) => {
    const labelMatch = opt.label.toLowerCase().includes(q)
    const valueMatch = String(opt.value).toLowerCase().includes(q)
    const groupMatch = opt.group ? opt.group.toLowerCase().includes(q) : false
    return labelMatch || valueMatch || groupMatch
  })
})

const groupedFilteredOptions = computed(() => {
  const groups: Array<{ groupName: string; items: SelectOption[] }> = []
  const noGroup: SelectOption[] = []

  for (const opt of filteredOptions.value) {
    if (!opt.group) {
      noGroup.push(opt)
    } else {
      let g = groups.find((grp) => grp.groupName === opt.group)
      if (!g) {
        g = { groupName: opt.group, items: [] }
        groups.push(g)
      }
      g.items.push(opt)
    }
  }

  return { groups, noGroup }
})

const alignRight = ref(false)

function openDropdown(): void {
  if (props.disabled) return
  if (containerRef.value) {
    const rect = containerRef.value.getBoundingClientRect()
    alignRight.value = window.innerWidth - rect.left < 260
  }
  isOpen.value = true
  search.value = ''
  void nextTick(() => {
    searchInputRef.value?.focus()
  })
}

function handleEscape(event: KeyboardEvent): void {
  if (!isOpen.value) return
  event.stopPropagation()
  event.preventDefault()
  closeDropdown(true)
}

function closeDropdown(restoreFocus = false): void {
  isOpen.value = false
  if (restoreFocus) triggerRef.value?.focus()
}

function moveOptionFocus(event: KeyboardEvent, direction: number): void {
  if (!isOpen.value) return
  const options = Array.from(
    containerRef.value?.querySelectorAll<HTMLButtonElement>(
      '[data-dropdown-option]:not(:disabled)'
    ) ?? []
  )
  if (!options.length) return
  event.preventDefault()
  const current = options.indexOf(document.activeElement as HTMLButtonElement)
  const next =
    current < 0
      ? direction > 0
        ? 0
        : options.length - 1
      : (current + direction + options.length) % options.length
  options[next]?.focus()
}

function clearSearch(): void {
  search.value = ''
  searchInputRef.value?.focus()
}

function toggleDropdown(): void {
  if (props.disabled) return
  if (isOpen.value) {
    isOpen.value = false
  } else {
    openDropdown()
  }
}

function selectOption(opt: SelectOption): void {
  if (opt.disabled) return
  emit('update:modelValue', opt.value)
  emit('change', opt.value)
  closeDropdown(true)
}

function handleClickOutside(event: MouseEvent | TouchEvent): void {
  if (
    isOpen.value &&
    containerRef.value &&
    !containerRef.value.contains(event.target as Node)
  ) {
    isOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', handleClickOutside)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleClickOutside)
})
</script>

<template>
  <div
    ref="containerRef"
    class="relative w-full"
    @keydown.esc="handleEscape"
    @keydown.down="moveOptionFocus($event, 1)"
    @keydown.up="moveOptionFocus($event, -1)"
  >
    <!-- Trigger Button -->
    <button
      ref="triggerRef"
      type="button"
      :disabled="disabled"
      :aria-label="ariaLabelText"
      :aria-expanded="isOpen"
      class="w-full rounded-lg border border-default bg-default px-3 py-2 text-xs text-highlighted flex items-center justify-between gap-2 text-left focus:outline-none focus:ring-1 focus:ring-primary transition-all select-none"
      :class="[
        controlClass,
        {
          'ring-1 ring-primary border-primary': isOpen,
          'opacity-50 cursor-not-allowed': disabled,
          'cursor-pointer': !disabled
        }
      ]"
      @click="toggleDropdown"
      @keydown.down.stop.prevent="openDropdown"
      @keydown.enter.prevent="toggleDropdown"
    >
      <div class="flex items-center gap-2 truncate">
        <UIcon
          v-if="selectedOption?.icon"
          :name="selectedOption.icon"
          class="size-3.5 shrink-0 text-primary"
        />
        <span
          class="truncate"
          :class="{
            'text-muted':
              modelValue === undefined ||
              modelValue === null ||
              modelValue === '' ||
              (!selectedOption && !modelValue)
          }"
        >
          {{ displayLabel }}
        </span>
      </div>
      <UIcon
        name="i-lucide-chevron-down"
        class="size-4 shrink-0 text-muted transition-transform duration-200"
        :class="{ 'rotate-180': isOpen }"
      />
    </button>

    <!-- Hidden Input for Form Compatibility -->
    <input
      type="text"
      class="sr-only"
      tabindex="-1"
      aria-hidden="true"
      :disabled="disabled"
      :value="modelValue ?? ''"
      :required="required"
      @invalid.prevent="handleInvalid"
    />

    <!-- Dropdown Popover -->
    <Transition
      enter-active-class="transition duration-100 ease-out"
      enter-from-class="transform scale-95 opacity-0"
      enter-to-class="transform scale-100 opacity-100"
      leave-active-class="transition duration-75 ease-in"
      leave-from-class="transform scale-100 opacity-100"
      leave-to-class="transform scale-95 opacity-0"
    >
      <div
        v-if="isOpen"
        class="absolute z-50 mt-1 w-full min-w-[240px] max-w-[480px] rounded-xl border border-default bg-default shadow-xl overflow-hidden focus:outline-none"
        :class="alignRight ? 'right-0' : 'left-0'"
      >
        <!-- Search Input Bar -->
        <div class="p-2 border-b border-default bg-muted/20">
          <div class="relative flex items-center">
            <UIcon
              name="i-lucide-search"
              class="absolute left-2.5 size-3.5 text-muted pointer-events-none"
            />
            <input
              ref="searchInputRef"
              v-model="search"
              :aria-label="$t('common.searchIn', { p0: ariaLabelText })"
              type="search"
              :placeholder="searchPlaceholderText"
              class="w-full rounded-lg border border-default bg-default pl-8 pr-7 py-1.5 text-xs text-highlighted placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <button
              v-if="search"
              type="button"
              class="absolute right-2 text-muted hover:text-highlighted p-0.5 rounded"
              :aria-label="$t('common.clearSearchFor', { p0: ariaLabelText })"
              @click="clearSearch"
            >
              <UIcon name="i-lucide-x" class="size-3.5" />
            </button>
          </div>
        </div>

        <!-- Options List -->
        <div class="max-h-60 overflow-y-auto p-1 text-xs">
          <!-- Empty State -->
          <div
            v-if="!filteredOptions.length"
            class="py-6 text-center text-muted text-xs"
          >
            {{ $t('components.noMatchesFound') }}
          </div>

          <template v-else>
            <!-- Items without group -->
            <button
              v-for="opt in groupedFilteredOptions.noGroup"
              :key="String(opt.value)"
              data-dropdown-option
              type="button"
              :disabled="opt.disabled"
              class="w-full text-left px-3 py-2 rounded-lg transition-colors flex items-center justify-between gap-2"
              :class="[
                opt.disabled
                  ? 'opacity-40 cursor-not-allowed'
                  : String(modelValue) === String(opt.value)
                    ? 'bg-primary/10 text-primary font-medium'
                    : 'text-highlighted hover:bg-muted/50'
              ]"
              @click="selectOption(opt)"
            >
              <div class="flex items-center gap-2 truncate">
                <UIcon
                  v-if="opt.icon"
                  :name="opt.icon"
                  class="size-3.5 shrink-0 text-primary"
                />
                <span class="truncate">{{ opt.label }}</span>
              </div>
              <UIcon
                v-if="String(modelValue) === String(opt.value)"
                name="i-lucide-check"
                class="size-4 text-primary shrink-0"
              />
            </button>

            <!-- Grouped Items -->
            <div
              v-for="grp in groupedFilteredOptions.groups"
              :key="grp.groupName"
              class="mt-1.5 pt-1.5 border-t border-default/40 first:mt-0 first:pt-0 first:border-0"
            >
              <div
                class="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-muted select-none"
              >
                {{ grp.groupName }}
              </div>
              <button
                v-for="opt in grp.items"
                :key="String(opt.value)"
                data-dropdown-option
                type="button"
                :disabled="opt.disabled"
                class="w-full text-left px-3 py-2 rounded-lg transition-colors flex items-center justify-between gap-2"
                :class="[
                  opt.disabled
                    ? 'opacity-40 cursor-not-allowed'
                    : String(modelValue) === String(opt.value)
                      ? 'bg-primary/10 text-primary font-medium'
                      : 'text-highlighted hover:bg-muted/50'
                ]"
                @click="selectOption(opt)"
              >
                <div class="flex items-center gap-2 truncate">
                  <UIcon
                    v-if="opt.icon"
                    :name="opt.icon"
                    class="size-3.5 shrink-0 text-primary"
                  />
                  <span class="truncate">{{ opt.label }}</span>
                </div>
                <UIcon
                  v-if="String(modelValue) === String(opt.value)"
                  name="i-lucide-check"
                  class="size-4 text-primary shrink-0"
                />
              </button>
            </div>
          </template>
        </div>

        <!-- Footer -->
        <div
          class="flex items-center justify-between border-t border-default bg-muted/10 px-3 py-1.5 text-[11px] text-muted"
        >
          <span>{{ filteredOptions.length }} {{ $t('components.items') }}</span>
          <span v-if="search" class="text-[11px] text-primary">{{
            $t('components.filtering')
          }}</span>
        </div>
      </div>
    </Transition>
  </div>
</template>
