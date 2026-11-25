<script setup lang="ts">
import type { RoleKey } from '@internship/shared-types'

const { t } = useI18n()
const { localized } = useLocalizedText()

definePageMeta({ layout: 'app', middleware: 'auth' })

interface RoleAssignment {
  readonly role: RoleKey
  readonly tenant?: boolean
  readonly schoolIds?: readonly string[]
  readonly programIds?: readonly string[]
  readonly active?: boolean
}

interface UserItem {
  readonly id: string
  readonly email: string
  readonly displayName: string
  readonly status: 'active' | 'archived' | 'suspended'
  readonly oidcLinked?: boolean
  readonly roleAssignments?: readonly RoleAssignment[]
  readonly studentId?: string
  readonly avatarUrl?: string
  readonly createdAt?: string
  readonly updatedAt?: string
}

interface UserSummary {
  readonly total: number
  readonly systemAdmin: number
  readonly internshipStaff: number
  readonly coordinator: number
  readonly student: number
}

interface SchoolItem {
  readonly id: string
  readonly schoolCode: string
  readonly name: { readonly th: string; readonly en: string }
}

interface ProgramItem {
  readonly id: string
  readonly schoolId: string
  readonly programCode: string
  readonly name: { readonly th: string; readonly en: string }
}

const api = useApi()
const toast = useToast()
const auth = useAuthStore()
const config = useRuntimeConfig()
const { getSchools, getPrograms } = useReferenceData()
const canLinkOidc = computed(
  () => auth.actor?.roles.includes('systemAdmin') ?? false
)

const isDev = computed(
  () =>
    config.public.apiBaseUrl?.includes('localhost') ||
    config.public.apiBaseUrl?.includes('127.0.0.1')
)

// State
const loading = ref(false)
const usersError = ref(false)
const users = ref<UserItem[]>([])
const totalUsers = ref(0)
const page = ref(1)
const pageSize = ref(10)
const search = ref('')
const selectedRole = ref<string>('all')
const selectedStatus = ref<string>('all')
const selectedSchool = ref<string>('all')

const summary = ref<UserSummary>({
  total: 0,
  systemAdmin: 0,
  internshipStaff: 0,
  coordinator: 0,
  student: 0
})

const schools = ref<SchoolItem[]>([])
const programs = ref<ProgramItem[]>([])

// Modals
const isModalOpen = ref(false)
const modalMode = ref<'create' | 'edit'>('create')
const editingUserId = ref<string | null>(null)
const submitting = ref(false)
const isOidcLinkModalOpen = ref(false)
const oidcLinkTarget = ref<UserItem | null>(null)
const oidcSubject = ref('')
const oidcLinkReason = ref('')
const oidcLinkSubmitting = ref(false)
let pendingOidcLink: { fingerprint: string; key: string } | undefined

const form = ref<{
  displayName: string
  email: string
  role: RoleKey
  studentId: string
  schoolId: string
  programId: string
  status: 'active' | 'suspended'
}>({
  displayName: '',
  email: '',
  role: 'internshipStaff',
  studentId: '',
  schoolId: '',
  programId: '',
  status: 'active'
})

// Tab items for roles
const roleTabs = [
  { label: t('users.all'), key: 'all', icon: 'i-lucide-users' },
  {
    label: t('users.internshipStaff'),
    key: 'internshipStaff',
    icon: 'i-lucide-briefcase'
  },
  {
    label: t('users.advisors'),
    key: 'coordinator',
    icon: 'i-lucide-user-check'
  },
  {
    label: t('users.students'),
    key: 'student',
    icon: 'i-lucide-graduation-cap'
  },
  {
    label: t('users.administrators'),
    key: 'systemAdmin',
    icon: 'i-lucide-shield-check'
  }
]

const roleBadgeMap: Record<
  RoleKey,
  {
    label: string
    color: 'error' | 'warning' | 'info' | 'success' | 'primary'
    icon: string
  }
> = {
  systemAdmin: {
    label: t('users.administrator'),
    color: 'error',
    icon: 'i-lucide-shield-check'
  },
  internshipStaff: {
    label: t('users.internshipStaff'),
    color: 'warning',
    icon: 'i-lucide-briefcase'
  },
  coordinator: {
    label: t('users.advisor'),
    color: 'info',
    icon: 'i-lucide-user-check'
  },
  student: {
    label: t('users.student'),
    color: 'success',
    icon: 'i-lucide-graduation-cap'
  },
  evaluator: {
    label: t('users.externalEvaluator'),
    color: 'primary',
    icon: 'i-lucide-award'
  },
  auditor: {
    label: t('users.auditor'),
    color: 'primary',
    icon: 'i-lucide-file-search'
  }
}

// Helpers
function getPrimaryRole(user: UserItem): RoleKey {
  return (
    user.roleAssignments?.[0]?.role ??
    (user as unknown as { roles?: RoleKey[] }).roles?.[0] ??
    'student'
  )
}

function getSchoolName(schoolId?: string): string {
  if (!schoolId) return '-'
  const found = schools.value.find((s) => s.id === schoolId)
  return localized(found?.name) || schoolId
}

function getProgramName(programId?: string): string {
  if (!programId) return '-'
  const found = programs.value.find((p) => p.id === programId)
  return localized(found?.name) || programId
}

const filteredProgramsForForm = computed(() => {
  if (!form.value.schoolId) return programs.value
  return programs.value.filter((p) => p.schoolId === form.value.schoolId)
})

const roleFilterOptions = [
  { value: 'all', label: t('users.allRoles') },
  {
    value: 'internshipStaff',
    label: t('users.internshipStaff2')
  },
  { value: 'coordinator', label: t('users.advisor2') },
  { value: 'student', label: t('users.student2') },
  { value: 'systemAdmin', label: t('users.systemAdministrator') }
]

const schoolFilterOptions = computed(() => [
  { value: 'all', label: t('users.allSchools') },
  ...schools.value.map((s) => ({
    value: s.id,
    label:
      `${localized(s.name)} ${s.schoolCode ? `(${s.schoolCode})` : ''}`.trim()
  }))
])

const formSchoolOptions = computed(() => [
  { value: '', label: t('users.noneWholeSystem') },
  ...schools.value.map((s) => ({
    value: s.id,
    label: `${localized(s.name)} (${s.schoolCode})`.trim()
  }))
])

const formProgramOptions = computed(() => [
  { value: '', label: t('users.allProgramsInTheSchool') },
  ...filteredProgramsForForm.value.map((p) => ({
    value: p.id,
    label: `${localized(p.name)} (${p.programCode})`.trim()
  }))
])

const statusFilterOptions = [
  { value: 'all', label: t('users.allStatuses') },
  { value: 'active', label: t('users.active') },
  { value: 'suspended', label: t('users.suspended') }
]

// Data Loaders
async function loadSummary(): Promise<void> {
  try {
    const res = await api<UserSummary>('/users/summary')
    summary.value = res
  } catch (err) {
    console.error('Failed to load user summary:', err)
  }
}

async function loadAcademic(): Promise<void> {
  try {
    const [schoolsList, programsList] = await Promise.all([
      getSchools(),
      getPrograms()
    ])
    schools.value = (schoolsList || []) as SchoolItem[]
    programs.value = (programsList || []) as ProgramItem[]
  } catch (err) {
    console.error('Failed to load academic data:', err)
  }
}

let usersRequestSequence = 0
async function loadUsers(): Promise<void> {
  const requestSequence = ++usersRequestSequence
  loading.value = true
  usersError.value = false
  try {
    const query: Record<string, string | number> = {
      page: page.value,
      pageSize: pageSize.value
    }
    if (search.value.trim()) query.search = search.value.trim()
    if (selectedRole.value !== 'all') query.role = selectedRole.value
    if (selectedStatus.value !== 'all') query.status = selectedStatus.value
    if (selectedSchool.value !== 'all') query.schoolId = selectedSchool.value

    const res = await api<{
      items: UserItem[]
      meta: {
        total: number
        page: number
        pageSize: number
        totalPages: number
      }
    }>('/users', { query })

    if (requestSequence !== usersRequestSequence) return
    users.value = (res.items || []).map((u) => ({
      ...u,
      displayName:
        u.displayName ||
        (u as unknown as { name?: { th?: string; en?: string } }).name?.th ||
        (u as unknown as { name?: { th?: string; en?: string } }).name?.en ||
        (u.email ? u.email.split('@')[0] : '') ||
        t('users.user')
    }))
    totalUsers.value = res.meta?.total || 0
  } catch (err) {
    if (requestSequence !== usersRequestSequence) return
    usersError.value = true
    console.error('Failed to load users:', err)
    toast.add({
      title: t('users.error'),
      description: t('users.couldNotLoadUsers'),
      color: 'error'
    })
  } finally {
    if (requestSequence === usersRequestSequence) loading.value = false
  }
}

// Watchers
watch([page, pageSize, selectedRole, selectedStatus, selectedSchool], () => {
  void loadUsers()
})

let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null
function onSearchInput(): void {
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
  searchDebounceTimer = setTimeout(() => {
    page.value = 1
    void loadUsers()
  }, 350)
}

function selectTab(key: string): void {
  selectedRole.value = key
  page.value = 1
}

function resetFilters(): void {
  search.value = ''
  selectedRole.value = 'all'
  selectedSchool.value = 'all'
  selectedStatus.value = 'all'
  page.value = 1
  void loadUsers()
}

// Modal Actions
function openCreateModal(): void {
  if (schools.value.length === 0) void loadAcademic()
  modalMode.value = 'create'
  editingUserId.value = null
  form.value = {
    displayName: '',
    email: '',
    role:
      selectedRole.value !== 'all'
        ? (selectedRole.value as RoleKey)
        : 'internshipStaff',
    studentId: '',
    schoolId: '',
    programId: '',
    status: 'active'
  }
  isModalOpen.value = true
}

function openEditModal(user: UserItem): void {
  if (schools.value.length === 0) void loadAcademic()
  modalMode.value = 'edit'
  editingUserId.value = user.id
  const role = getPrimaryRole(user)
  const schoolId = user.roleAssignments?.[0]?.schoolIds?.[0] || ''
  const programId = user.roleAssignments?.[0]?.programIds?.[0] || ''

  form.value = {
    displayName: user.displayName,
    email: user.email,
    role,
    studentId: user.studentId || '',
    schoolId,
    programId,
    status: user.status === 'suspended' ? 'suspended' : 'active'
  }
  isModalOpen.value = true
}

function openOidcLinkModal(user: UserItem): void {
  if (!canLinkOidc.value || user.oidcLinked || user.status !== 'active') return
  oidcLinkTarget.value = user
  oidcSubject.value = ''
  oidcLinkReason.value = ''
  isOidcLinkModalOpen.value = true
}

async function submitOidcLink(): Promise<void> {
  const target = oidcLinkTarget.value
  const subject = oidcSubject.value
  const reason = oidcLinkReason.value.trim()
  if (
    !target ||
    !subject.trim() ||
    subject !== subject.trim() ||
    reason.length < 10
  ) {
    toast.add({
      title: t('users.missingInformation'),
      description: t('users.enterTheSubjectExactlyAsIssued'),
      color: 'warning'
    })
    return
  }

  const fingerprint = JSON.stringify([target.id, subject, reason])
  if (pendingOidcLink?.fingerprint !== fingerprint) {
    pendingOidcLink = { fingerprint, key: crypto.randomUUID() }
  }

  oidcLinkSubmitting.value = true
  try {
    await api(`/users/${target.id}/oidc-link`, {
      method: 'POST',
      headers: { 'Idempotency-Key': pendingOidcLink.key },
      body: { subject, reason }
    })
    pendingOidcLink = undefined
    isOidcLinkModalOpen.value = false
    toast.add({
      title: t('users.accountLinked'),
      description: t('users.linkedTheSsoIdentityToP0', {
        p0: target.displayName
      }),
      color: 'success'
    })
    await loadUsers()
  } catch {
    toast.add({
      title: t('users.couldNotLinkTheAccount'),
      description: t('users.tryAgainWithTheSameDetails'),
      color: 'error'
    })
  } finally {
    oidcLinkSubmitting.value = false
  }
}

async function submitForm(): Promise<void> {
  if (!form.value.displayName.trim() || !form.value.email.trim()) {
    toast.add({
      title: t('users.pleaseFillInAllFields'),
      description: t('users.fullNameAndEmailAreRequired'),
      color: 'warning'
    })
    return
  }

  if (form.value.role === 'student' && !form.value.studentId.trim()) {
    toast.add({
      title: t('users.pleaseEnterTheStudentId'),
      description: t('users.aStudentIdIsRequiredFor'),
      color: 'warning'
    })
    return
  }

  submitting.value = true
  try {
    const payload: Record<string, unknown> = {
      displayName: form.value.displayName.trim(),
      email: form.value.email.trim(),
      role: form.value.role,
      status: form.value.status,
      studentId:
        form.value.role === 'student' ? form.value.studentId.trim() : undefined,
      schoolIds: form.value.schoolId ? [form.value.schoolId] : [],
      programIds: form.value.programId ? [form.value.programId] : []
    }

    if (modalMode.value === 'create') {
      await api('/users', {
        method: 'POST',
        body: payload
      })
      toast.add({
        title: t('users.userCreated'),
        description: t('users.addedP0', { p0: form.value.displayName }),
        color: 'success'
      })
    } else if (editingUserId.value) {
      await api(`/users/${editingUserId.value}`, {
        method: 'PATCH',
        body: payload
      })
      toast.add({
        title: t('users.saved'),
        description: t('users.updatedP0', { p0: form.value.displayName }),
        color: 'success'
      })
    }

    isModalOpen.value = false
    await Promise.all([loadUsers(), loadSummary()])
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : t('users.couldNotSaveTheData')
    toast.add({
      title: t('users.couldNotSave'),
      description: msg,
      color: 'error'
    })
  } finally {
    submitting.value = false
  }
}

const statusChangeUser = ref<UserItem | null>(null)

async function confirmUserStatusChange(): Promise<void> {
  const user = statusChangeUser.value
  statusChangeUser.value = null
  if (user) await toggleUserStatus(user, true)
}

const userToDelete = ref<UserItem | null>(null)
const isDeletingUser = ref(false)

function openDeleteUserModal(user: UserItem): void {
  userToDelete.value = user
}

async function confirmDeleteUser(): Promise<void> {
  if (!userToDelete.value) return
  isDeletingUser.value = true
  const targetUser = userToDelete.value
  try {
    await api(`/users/${targetUser.id}`, {
      method: 'DELETE'
    })
    toast.add({
      title: t('users.userDeleted'),
      description: t('users.p0WasRemoved', { p0: targetUser.displayName }),
      color: 'success'
    })
    userToDelete.value = null
    await Promise.all([loadUsers(), loadSummary()])
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : t('users.couldNotDeleteTheUser')
    toast.add({
      title: t('users.couldNotDeleteTheUser'),
      description: msg,
      color: 'error'
    })
  } finally {
    isDeletingUser.value = false
  }
}

async function toggleUserStatus(
  user: UserItem,
  confirmed = false
): Promise<void> {
  const nextStatus = user.status === 'active' ? 'suspended' : 'active'
  const activating = nextStatus === 'active'
  if (!confirmed) {
    statusChangeUser.value = user
    return
  }

  try {
    await api(`/users/${user.id}`, {
      method: 'PATCH',
      body: { status: nextStatus }
    })
    toast.add({
      title: activating
        ? t('users.accountActivated')
        : t('users.accountSuspended'),
      description: activating
        ? t('users.p0IsNowActive', { p0: user.displayName })
        : t('users.p0IsNowSuspended', { p0: user.displayName }),
      color: 'success'
    })
    await Promise.all([loadUsers(), loadSummary()])
  } catch {
    toast.add({
      title: t('users.error'),
      description: activating
        ? t('users.couldNotActivateTheAccount')
        : t('users.couldNotSuspendTheAccount'),
      color: 'error'
    })
  }
}

// Dev switch persona shortcut
async function switchPersona(user: UserItem): Promise<void> {
  const role = getPrimaryRole(user)
  try {
    await auth.devLogin(role, {
      displayName: user.displayName,
      email: user.email,
      studentId: user.studentId,
      schoolIds: user.roleAssignments?.[0]?.schoolIds as string[],
      programIds: user.roleAssignments?.[0]?.programIds as string[]
    })
    toast.add({
      title: t('users.switchedRole'),
      description: t('users.signedInAsP0P1', {
        p0: user.displayName,
        p1: roleBadgeMap[role]?.label || role
      }),
      color: 'success'
    })
    await navigateTo('/app')
  } catch (err) {
    console.error('Failed to switch persona:', err)
    toast.add({
      title: t('users.couldNotSwitchRole'),
      description: t('users.roleSwitchingWorksOnlyInThe'),
      color: 'error'
    })
  }
}

function getUserActions(user: UserItem) {
  const actions: Array<
    Array<{
      label: string
      icon: string
      color?: 'error' | 'primary' | 'warning' | 'neutral'
      onSelect: () => void
    }>
  > = []

  const primaryGroup: Array<{
    label: string
    icon: string
    color?: 'error' | 'primary' | 'warning' | 'neutral'
    onSelect: () => void
  }> = []

  if (isDev.value) {
    primaryGroup.push({
      label: t('users.signInAsThisUserDev'),
      icon: 'i-lucide-log-in',
      onSelect: () => {
        void switchPersona(user)
      }
    })
  }

  primaryGroup.push({
    label: t('users.editUser'),
    icon: 'i-lucide-pencil',
    onSelect: () => openEditModal(user)
  })

  if (canLinkOidc.value && !user.oidcLinked && user.status === 'active') {
    primaryGroup.push({
      label: t('users.linkMfuSsoAccount'),
      icon: 'i-lucide-link',
      onSelect: () => openOidcLinkModal(user)
    })
  }

  actions.push(primaryGroup)

  actions.push([
    {
      label:
        user.status === 'active'
          ? t('users.suspendAccount')
          : t('users.activateAccount'),
      icon:
        user.status === 'active' ? 'i-lucide-user-x' : 'i-lucide-user-check',
      color: user.status === 'active' ? 'error' : 'neutral',
      onSelect: () => {
        void toggleUserStatus(user)
      }
    },
    {
      label: t('users.deleteUser'),
      icon: 'i-lucide-trash-2',
      color: 'error',
      onSelect: () => {
        openDeleteUserModal(user)
      }
    }
  ])

  return actions
}

onMounted(() => {
  void loadSummary()
  void loadAcademic()
  void loadUsers()
})
</script>

<template>
  <div class="space-y-6">
    <!-- Header with Action -->
    <div
      class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <div class="flex items-center gap-2">
          <UIcon class="size-6 text-primary" name="i-lucide-users" />
          <h1
            class="font-heading text-2xl font-bold tracking-tight text-highlighted sm:text-3xl"
          >
            {{ $t('users.userManagement') }}
          </h1>
        </div>
        <p class="mt-1 text-sm text-muted">
          {{ $t('users.setAccessForStaffAdvisorAnd') }}
        </p>
      </div>

      <div class="flex items-center gap-2.5">
        <UButton
          color="neutral"
          icon="i-lucide-refresh-cw"
          size="sm"
          variant="outline"
          :loading="loading"
          @click="
            () => {
              loadUsers()
              loadSummary()
            }
          "
        >
          {{ $t('users.refresh') }}
        </UButton>
        <UButton
          color="primary"
          icon="i-lucide-user-plus"
          size="sm"
          @click="openCreateModal"
        >
          {{ $t('users.addUser') }}
        </UButton>
      </div>
    </div>

    <!-- Metric Stat Cards -->
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div
        class="mfu-surface flex cursor-pointer items-center justify-between rounded-xl border p-4 transition-all hover:border-primary"
        :class="{ 'ring-2 ring-primary': selectedRole === 'all' }"
        @click="selectTab('all')"
      >
        <div>
          <p class="text-xs font-medium text-muted">
            {{ $t('users.allUsers') }}
          </p>
          <p class="font-heading mt-1 text-2xl font-bold text-highlighted">
            {{ summary.total }}
          </p>
        </div>
        <div
          class="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary"
        >
          <UIcon class="size-5" name="i-lucide-users" />
        </div>
      </div>

      <div
        class="mfu-surface flex cursor-pointer items-center justify-between rounded-xl border p-4 transition-all hover:border-warning"
        :class="{ 'ring-2 ring-warning': selectedRole === 'internshipStaff' }"
        @click="selectTab('internshipStaff')"
      >
        <div>
          <p class="text-xs font-medium text-muted">
            {{ $t('users.internshipStaff') }}
          </p>
          <p
            class="font-heading mt-1 text-2xl font-bold text-warning-600 dark:text-warning-400"
          >
            {{ summary.internshipStaff }}
          </p>
        </div>
        <div
          class="flex size-10 items-center justify-center rounded-lg bg-warning/10 text-warning-600 dark:text-warning-400"
        >
          <UIcon class="size-5" name="i-lucide-briefcase" />
        </div>
      </div>

      <div
        class="mfu-surface flex cursor-pointer items-center justify-between rounded-xl border p-4 transition-all hover:border-info"
        :class="{ 'ring-2 ring-info': selectedRole === 'coordinator' }"
        @click="selectTab('coordinator')"
      >
        <div>
          <p class="text-xs font-medium text-muted">
            {{ $t('users.advisors') }}
          </p>
          <p
            class="font-heading mt-1 text-2xl font-bold text-info-600 dark:text-info-400"
          >
            {{ summary.coordinator }}
          </p>
        </div>
        <div
          class="flex size-10 items-center justify-center rounded-lg bg-info/10 text-info-600 dark:text-info-400"
        >
          <UIcon class="size-5" name="i-lucide-user-check" />
        </div>
      </div>

      <div
        class="mfu-surface flex cursor-pointer items-center justify-between rounded-xl border p-4 transition-all hover:border-success"
        :class="{ 'ring-2 ring-success': selectedRole === 'student' }"
        @click="selectTab('student')"
      >
        <div>
          <p class="text-xs font-medium text-muted">
            {{ $t('users.students') }}
          </p>
          <p
            class="font-heading mt-1 text-2xl font-bold text-success-600 dark:text-success-400"
          >
            {{ summary.student }}
          </p>
        </div>
        <div
          class="flex size-10 items-center justify-center rounded-lg bg-success/10 text-success-600 dark:text-success-400"
        >
          <UIcon class="size-5" name="i-lucide-graduation-cap" />
        </div>
      </div>
    </div>

    <!-- 2. แถบตัวกรอง (Multi-dimensional Filter Bar) -->
    <div
      class="rounded-xl border border-default bg-default p-4 shadow-sm space-y-3"
    >
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <!-- 2.1 ค้นหาผู้ใช้งาน -->
        <div class="space-y-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-search" class="size-3.5 text-primary" />
            {{ $t('users.searchUsers') }}
          </label>
          <div class="relative">
            <input
              v-model="search"
              type="text"
              :placeholder="$t('users.nameEmailStudentId')"
              class="w-full rounded-lg border border-default bg-default pl-8 pr-8 py-2 text-xs text-highlighted focus:outline-none focus:ring-1 focus:ring-primary placeholder:text-muted/70"
              @input="onSearchInput"
            />
            <UIcon
              name="i-lucide-search"
              class="absolute left-2.5 top-2.5 size-3.5 text-muted pointer-events-none"
            />
            <button
              v-if="search"
              type="button"
              class="absolute right-2 top-2 text-muted hover:text-highlighted cursor-pointer"
              @click="
                () => {
                  search = ''
                  loadUsers()
                }
              "
            >
              <UIcon name="i-lucide-x" class="size-3.5" />
            </button>
          </div>
        </div>

        <!-- 2.2 บทบาทผู้ใช้งาน -->
        <div class="space-y-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-shield" class="size-3.5 text-primary" />
            {{ $t('users.role') }}
          </label>
          <SearchableSelect
            v-model="selectedRole"
            :options="roleFilterOptions"
            :search-placeholder="$t('users.searchRoles')"
            :aria-label="$t('users.role')"
          />
        </div>

        <!-- 2.3 สำนักวิชา -->
        <div class="space-y-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-school" class="size-3.5 text-primary" />
            {{ $t('users.school') }}
          </label>
          <SearchableSelect
            v-model="selectedSchool"
            :options="schoolFilterOptions"
            :search-placeholder="$t('users.searchSchools')"
            :aria-label="$t('users.school')"
          />
        </div>

        <!-- 2.4 สถานะบัญชี -->
        <div class="space-y-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-activity" class="size-3.5 text-primary" />
            {{ $t('users.accountStatus') }}
          </label>
          <SearchableSelect
            v-model="selectedStatus"
            :options="statusFilterOptions"
            :search-placeholder="$t('users.searchStatuses')"
            :aria-label="$t('users.accountStatus')"
          />
        </div>
      </div>

      <!-- สรุปตัวกรองและปุ่มล้างตัวกรอง -->
      <div
        v-if="
          search ||
          selectedRole !== 'all' ||
          selectedSchool !== 'all' ||
          selectedStatus !== 'all'
        "
        class="flex flex-wrap items-center justify-between border-t border-default/60 pt-2.5 text-xs gap-2"
      >
        <div class="flex items-center gap-2 text-muted">
          <UIcon name="i-lucide-filter" class="size-3.5 text-primary" />
          <span
            >{{ $t('users.resultsFound') }}
            <strong class="text-highlighted">{{ totalUsers }}</strong>
            {{ $t('users.people') }}</span
          >
        </div>
        <button
          type="button"
          class="flex items-center gap-1 text-xs text-primary hover:underline font-medium cursor-pointer"
          @click="resetFilters"
        >
          <UIcon name="i-lucide-rotate-ccw" class="size-3" />
          {{ $t('users.clearAllFilters') }}
        </button>
      </div>
    </div>

    <!-- 3. Main Content Panel (Table) -->
    <div
      class="rounded-xl border border-default bg-default overflow-hidden shadow-sm"
    >
      <!-- Role Filter Tabs Header -->
      <div
        class="flex flex-wrap items-center justify-between gap-2 border-b border-default px-4 py-2.5 sm:px-6 bg-muted/20"
      >
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="tab in roleTabs"
            :key="tab.key"
            type="button"
            class="flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer"
            :class="[
              selectedRole === tab.key
                ? 'bg-primary text-inverted shadow-xs font-semibold'
                : 'text-muted hover:bg-muted/60 hover:text-highlighted'
            ]"
            @click="selectTab(tab.key)"
          >
            <UIcon class="size-3.5" :name="tab.icon" />
            <span>{{ tab.label }}</span>
            <span
              v-if="tab.key !== 'all'"
              class="rounded-full px-1.5 py-0.2 text-[11px] font-mono"
              :class="
                selectedRole === tab.key
                  ? 'bg-inverted/20 text-inverted'
                  : 'bg-muted text-muted-foreground'
              "
            >
              {{ summary[tab.key as keyof UserSummary] || 0 }}
            </span>
          </button>
        </div>

        <span class="text-xs text-muted hidden sm:inline">
          {{ $t('users.showing') }}
          <strong class="text-highlighted font-semibold">{{
            users.length
          }}</strong>
          {{ $t('users.of') }} {{ totalUsers }} {{ $t('users.people') }}
        </span>
      </div>

      <!-- Data Table -->
      <div class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead
            class="border-b border-default bg-muted/40 font-semibold text-highlighted"
          >
            <tr>
              <th scope="col" class="py-3 px-4 w-12 text-center">#</th>
              <th scope="col" class="py-3 px-4 min-w-[220px]">
                {{ $t('users.user') }}
              </th>
              <th scope="col" class="py-3 px-4 min-w-[160px]">
                {{ $t('users.role2') }}
              </th>
              <th scope="col" class="py-3 px-4 min-w-[200px]">
                {{ $t('users.affiliationSchool') }}
              </th>
              <th scope="col" class="py-3 px-4 min-w-[120px] text-center">
                {{ $t('users.status') }}
              </th>
              <th
                scope="col"
                class="py-3 px-4 w-20 text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-muted"
              >
                {{ $t('users.actions') }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr v-if="loading" class="animate-pulse">
              <td class="py-12 text-center text-muted" colspan="6">
                <UIcon
                  class="size-6 animate-spin text-primary mx-auto"
                  name="i-lucide-loader-2"
                />
                <p class="mt-2 text-xs">{{ $t('users.loadingUsers') }}</p>
              </td>
            </tr>

            <tr v-else-if="usersError">
              <td colspan="6" class="p-6">
                <UAlert
                  color="error"
                  :title="$t('users.couldNotLoadUsers2')"
                  :description="$t('users.reload')"
                >
                  <template #actions
                    ><UButton
                      :label="$t('users.reloadUsers')"
                      @click="loadUsers"
                  /></template>
                </UAlert>
              </td>
            </tr>
            <tr
              v-else-if="users.length === 0"
              class="text-center py-12 text-muted"
            >
              <td colspan="6" class="py-12">
                <div class="flex flex-col items-center justify-center gap-2">
                  <UIcon name="i-lucide-search-x" class="size-8 text-muted" />
                  <p class="text-sm font-semibold text-highlighted">
                    {{ $t('users.noUsersMatchTheFilters') }}
                  </p>
                  <p class="text-xs text-muted">
                    {{ $t('users.tryAnotherSearchOrRoleFilter') }}
                  </p>
                  <div class="flex items-center gap-2 mt-2">
                    <UButton
                      color="neutral"
                      :label="$t('users.clearAllFilters')"
                      size="xs"
                      variant="subtle"
                      @click="resetFilters"
                    />
                    <UButton
                      color="primary"
                      :label="$t('users.addUser')"
                      size="xs"
                      variant="solid"
                      icon="i-lucide-plus"
                      @click="openCreateModal"
                    />
                  </div>
                </div>
              </td>
            </tr>

            <tr
              v-for="(user, index) in users"
              v-else
              :key="user.id"
              class="hover:bg-muted/30 transition-colors group"
            >
              <!-- 1. ลำดับ -->
              <td class="py-3 px-4 text-center font-mono text-xs text-muted">
                {{ (page - 1) * pageSize + index + 1 }}
              </td>

              <!-- 2. ข้อมูลผู้ใช้งาน -->
              <td class="py-3 px-4">
                <div class="flex items-center gap-3">
                  <div
                    class="flex size-9 shrink-0 items-center justify-center rounded-full font-bold text-white shadow-2xs text-xs ring-1 ring-default/20"
                    :class="[
                      getPrimaryRole(user) === 'systemAdmin'
                        ? 'bg-rose-600 dark:bg-rose-500'
                        : getPrimaryRole(user) === 'internshipStaff'
                          ? 'bg-amber-600 dark:bg-amber-500'
                          : getPrimaryRole(user) === 'coordinator'
                            ? 'bg-sky-600 dark:bg-sky-500'
                            : 'bg-emerald-600 dark:bg-emerald-500'
                    ]"
                  >
                    {{
                      (user.displayName || user.email || 'U')
                        .slice(0, 1)
                        .toUpperCase()
                    }}
                  </div>
                  <div class="space-y-0.5 min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="font-semibold text-highlighted text-xs">{{
                        user.displayName || user.email || $t('users.user')
                      }}</span>
                      <UBadge
                        v-if="user.studentId"
                        class="font-mono text-[11px]"
                        color="neutral"
                        size="xs"
                        variant="subtle"
                      >
                        {{ user.studentId }}
                      </UBadge>
                    </div>
                    <p
                      class="text-[11px] text-muted font-mono truncate max-w-[240px]"
                    >
                      {{ user.email }}
                    </p>
                    <UBadge
                      :color="user.oidcLinked ? 'success' : 'neutral'"
                      size="xs"
                      variant="subtle"
                    >
                      {{
                        user.oidcLinked
                          ? $t('users.ssoLinked')
                          : $t('users.ssoNotLinked')
                      }}
                    </UBadge>
                  </div>
                </div>
              </td>

              <!-- 3. บทบาท -->
              <td class="py-3 px-4">
                <UBadge
                  class="gap-1.5 px-2.5 py-1 text-xs font-medium inline-flex items-center"
                  :color="
                    roleBadgeMap[getPrimaryRole(user)]?.color || 'neutral'
                  "
                  size="xs"
                  variant="subtle"
                >
                  <UIcon
                    class="size-3.5"
                    :name="
                      roleBadgeMap[getPrimaryRole(user)]?.icon ||
                      'i-lucide-user'
                    "
                  />
                  <span>{{
                    roleBadgeMap[getPrimaryRole(user)]?.label ||
                    getPrimaryRole(user)
                  }}</span>
                </UBadge>
              </td>

              <!-- 4. สังกัด / สำนักวิชา -->
              <td class="py-3 px-4">
                <div v-if="user.roleAssignments?.[0]?.tenant" class="text-xs">
                  <UBadge
                    color="neutral"
                    size="xs"
                    variant="subtle"
                    class="inline-flex items-center gap-1 text-[11px]"
                  >
                    <UIcon
                      class="size-3 text-secondary"
                      name="i-lucide-globe"
                    />
                    {{ $t('users.wholeUniversity') }}
                  </UBadge>
                </div>
                <div
                  v-else-if="user.roleAssignments?.[0]?.schoolIds?.[0]"
                  class="space-y-0.5"
                >
                  <p class="text-xs font-medium text-highlighted leading-snug">
                    {{
                      getSchoolName(user.roleAssignments?.[0]?.schoolIds?.[0])
                    }}
                  </p>
                  <p
                    v-if="user.roleAssignments?.[0]?.programIds?.[0]"
                    class="text-[11px] text-muted leading-snug"
                  >
                    {{
                      getProgramName(user.roleAssignments?.[0]?.programIds?.[0])
                    }}
                  </p>
                </div>
                <span v-else class="text-xs text-muted">-</span>
              </td>

              <!-- 5. สถานะ -->
              <td class="py-3 px-4 text-center">
                <UBadge
                  class="cursor-pointer text-[11px] font-medium inline-flex items-center gap-1.5 hover:opacity-80 transition-opacity"
                  :color="user.status === 'active' ? 'success' : 'error'"
                  size="xs"
                  variant="subtle"
                  :title="$t('users.clickToChangeTheAccountStatus')"
                  @click="toggleUserStatus(user)"
                >
                  <span
                    class="size-1.5 rounded-full"
                    :class="
                      user.status === 'active' ? 'bg-success' : 'bg-error'
                    "
                  />
                  <span>{{
                    user.status === 'active'
                      ? $t('users.active2')
                      : $t('users.suspended')
                  }}</span>
                </UBadge>
              </td>

              <!-- 6. จัดการ -->
              <td
                class="py-3 px-4 text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-default"
                @click.stop
              >
                <div class="flex items-center justify-end gap-1">
                  <!-- Quick Switch Persona for Dev mode -->
                  <UButton
                    v-if="isDev"
                    color="neutral"
                    icon="i-lucide-log-in"
                    size="xs"
                    :title="$t('users.signInAsThisUserDev')"
                    variant="ghost"
                    class="hidden sm:inline-flex cursor-pointer"
                    @click="switchPersona(user)"
                  />

                  <!-- Quick Edit -->
                  <UButton
                    color="neutral"
                    icon="i-lucide-pencil"
                    size="xs"
                    :title="$t('users.edit')"
                    variant="ghost"
                    class="hidden sm:inline-flex cursor-pointer"
                    @click="openEditModal(user)"
                  />

                  <!-- Quick Delete -->
                  <UButton
                    color="error"
                    icon="i-lucide-trash-2"
                    size="xs"
                    :title="$t('users.deleteUser2')"
                    variant="ghost"
                    class="hidden sm:inline-flex cursor-pointer hover:bg-red-500/10 text-red-600 dark:text-red-400"
                    @click="openDeleteUserModal(user)"
                  />

                  <!-- 3 dots dropdown menu -->
                  <UDropdownMenu
                    :items="getUserActions(user)"
                    :content="{ align: 'end' }"
                  >
                    <UButton
                      :aria-label="$t('users.userActions')"
                      color="neutral"
                      icon="i-lucide-ellipsis-vertical"
                      size="sm"
                      variant="ghost"
                      class="!rounded-full size-8 p-0 flex items-center justify-center cursor-pointer hover:bg-muted/60"
                    />
                  </UDropdownMenu>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      <AppPagination
        v-if="totalUsers > 0"
        v-model:page="page"
        v-model:page-size="pageSize"
        :items-name="$t('users.people')"
        :page-size-options="[5, 10, 20, 50]"
        :total="totalUsers"
      />
    </div>

    <!-- Create / Edit User Modal -->
    <UModal
      v-model:open="isModalOpen"
      :title="
        modalMode === 'create' ? $t('users.addANewUser') : $t('users.editUser')
      "
      :ui="{ content: 'sm:max-w-xl md:max-w-2xl w-full' }"
    >
      <template #body>
        <form class="space-y-4" @submit.prevent="submitForm">
          <!-- Role Selector -->
          <div>
            <label
              class="mb-1.5 block text-xs font-semibold text-highlighted"
              >{{ $t('users.role3') }}</label
            >
            <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                v-for="r in [
                  'internshipStaff',
                  'coordinator',
                  'student',
                  'systemAdmin'
                ] as const"
                :key="r"
                type="button"
                class="flex flex-col items-center gap-1.5 rounded-lg border p-2.5 text-center text-xs transition-all"
                :class="[
                  form.role === r
                    ? 'border-primary bg-primary/5 font-semibold text-primary ring-1 ring-primary'
                    : 'border-neutral-200 text-muted hover:border-neutral-300 dark:border-neutral-700'
                ]"
                @click="form.role = r"
              >
                <UIcon class="size-5" :name="roleBadgeMap[r].icon" />
                <span class="text-[11px]">{{
                  roleBadgeMap[r].label.split(' ')[0]
                }}</span>
              </button>
            </div>
          </div>

          <!-- Display Name -->
          <div>
            <label class="mb-1 block text-xs font-semibold text-highlighted">{{
              $t('users.fullName')
            }}</label>
            <UInput
              v-model="form.displayName"
              class="w-full"
              :placeholder="$t('users.eGInternshipStaffOrDr')"
              size="md"
            />
          </div>

          <!-- Email -->
          <div>
            <label class="mb-1 block text-xs font-semibold text-highlighted">{{
              $t('users.universityEmail')
            }}</label>
            <UInput
              v-model="form.email"
              class="w-full"
              :placeholder="$t('users.eGStaffMfuAcTh')"
              size="md"
              type="email"
            />
          </div>

          <!-- Student ID (shown only for student role) -->
          <div v-if="form.role === 'student'">
            <label class="mb-1 block text-xs font-semibold text-highlighted">{{
              $t('users.studentId')
            }}</label>
            <UInput
              v-model="form.studentId"
              class="w-full"
              maxlength="15"
              :placeholder="$t('users.eG6531501009')"
              size="md"
            />
          </div>

          <!-- School Selection -->
          <div v-if="form.role !== 'systemAdmin'">
            <label
              class="mb-1.5 block text-xs font-semibold text-highlighted"
              >{{ $t('users.school') }}</label
            >
            <SearchableSelect
              v-model="form.schoolId"
              :aria-label="$t('users.userSSchool')"
              :options="formSchoolOptions"
              :search-placeholder="$t('users.searchSchools')"
              :placeholder="$t('users.noneWholeSystem')"
              @update:model-value="form.programId = ''"
            />
          </div>

          <!-- Program Selection -->
          <div v-if="form.role !== 'systemAdmin' && form.schoolId">
            <label
              class="mb-1.5 block text-xs font-semibold text-highlighted"
              >{{ $t('users.program') }}</label
            >
            <SearchableSelect
              v-model="form.programId"
              :aria-label="$t('users.userSProgram')"
              :options="formProgramOptions"
              :search-placeholder="$t('users.searchPrograms')"
              :placeholder="$t('users.allProgramsInTheSchool')"
            />
          </div>

          <!-- Status Selection -->
          <div>
            <label class="mb-1 block text-xs font-semibold text-highlighted">{{
              $t('users.accountStatus')
            }}</label>
            <div class="flex gap-4">
              <label class="flex cursor-pointer items-center gap-2 text-xs">
                <input v-model="form.status" type="radio" value="active" />
                <span class="text-success-600 dark:text-success-400">{{
                  $t('users.active2')
                }}</span>
              </label>
              <label class="flex cursor-pointer items-center gap-2 text-xs">
                <input v-model="form.status" type="radio" value="suspended" />
                <span class="text-error-600 dark:text-error-400">{{
                  $t('users.suspended2')
                }}</span>
              </label>
            </div>
          </div>
        </form>
      </template>

      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton
            color="neutral"
            size="sm"
            variant="outline"
            @click="isModalOpen = false"
          >
            {{ $t('users.cancel') }}
          </UButton>
          <UButton
            color="primary"
            :loading="submitting"
            size="sm"
            @click="submitForm"
          >
            {{
              modalMode === 'create'
                ? $t('users.addUser2')
                : $t('users.saveChanges')
            }}
          </UButton>
        </div>
      </template>
    </UModal>

    <UModal
      v-model:open="isOidcLinkModalOpen"
      :title="$t('users.linkMfuSsoAccount')"
      :ui="{ content: 'sm:max-w-lg w-full' }"
    >
      <template #body>
        <form class="space-y-4" @submit.prevent="submitOidcLink">
          <p class="text-sm text-muted">
            {{ $t('users.account') }}
            <strong>{{ oidcLinkTarget?.displayName }}</strong> ({{
              oidcLinkTarget?.email
            }}{{ $t('users.theConfiguredSsoIssuerIsUsed') }}
          </p>
          <div>
            <label class="mb-1 block text-xs font-semibold text-highlighted">{{
              $t('users.ssoSubject')
            }}</label>
            <UInput
              v-model="oidcSubject"
              class="w-full"
              autocomplete="off"
              maxlength="255"
              :placeholder="$t('users.theSubValueFromTheMfu')"
            />
          </div>
          <div>
            <label class="mb-1 block text-xs font-semibold text-highlighted">{{
              $t('users.reasonAndEvidence')
            }}</label>
            <UTextarea
              v-model="oidcLinkReason"
              class="w-full"
              :rows="3"
              maxlength="1000"
              :placeholder="$t('users.recordHowIdentityWasVerifiedAnd')"
            />
          </div>
        </form>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton
            color="neutral"
            size="sm"
            variant="outline"
            @click="isOidcLinkModalOpen = false"
          >
            {{ $t('users.cancel') }}
          </UButton>
          <UButton
            color="primary"
            icon="i-lucide-link"
            :loading="oidcLinkSubmitting"
            size="sm"
            @click="submitOidcLink"
          >
            {{ $t('users.linkAccount') }}
          </UButton>
        </div>
      </template>
    </UModal>
    <AppModal
      v-if="statusChangeUser"
      :open="true"
      :title="$t('users.confirmAccountStatusChange')"
      @update:open="
        (open) => {
          if (!open) statusChangeUser = null
        }
      "
    >
      <div class="space-y-4 p-6">
        <h2 class="text-lg font-semibold">
          {{ $t('users.confirmAccountStatusChange') }}
        </h2>
        <p>
          {{
            statusChangeUser.status === 'active'
              ? $t('users.suspend')
              : $t('users.activate')
          }}{{ $t('users.theAccount') }} {{ statusChangeUser.displayName }} ({{
            statusChangeUser.email
          }})?
        </p>
        <div class="flex justify-end gap-2">
          <UButton
            :label="$t('users.cancel')"
            color="neutral"
            variant="outline"
            @click="statusChangeUser = null"
          />
          <UButton
            :label="$t('users.confirm')"
            @click="confirmUserStatusChange"
          />
        </div>
      </div>
    </AppModal>
    <AppModal
      v-if="userToDelete"
      :open="true"
      :title="$t('users.confirmUserDeletion')"
      @update:open="
        (open) => {
          if (!open) userToDelete = null
        }
      "
    >
      <div class="space-y-4 p-6">
        <div class="flex items-center gap-3">
          <div
            class="p-2.5 rounded-full bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400"
          >
            <UIcon
              name="i-lucide-trash-2"
              class="size-6 text-red-600 dark:text-red-400"
            />
          </div>
          <div>
            <h2 class="text-lg font-semibold text-foreground">
              {{ $t('users.confirmUserDeletion') }}
            </h2>
            <p class="text-xs text-muted">
              {{ $t('users.thisArchivesTheAccountAndRemoves') }}
            </p>
          </div>
        </div>
        <p class="text-sm text-foreground">
          {{ $t('users.deleteTheUser') }}
          <strong class="font-medium text-red-600 dark:text-red-400">{{
            userToDelete.displayName
          }}</strong>
          ({{ userToDelete.email }}{{ $t('users.text') }}
        </p>
        <div class="flex justify-end gap-2 pt-2">
          <UButton
            :label="$t('users.cancel')"
            color="neutral"
            variant="outline"
            :disabled="isDeletingUser"
            @click="userToDelete = null"
          />
          <UButton
            :label="$t('users.deleteUser2')"
            color="error"
            icon="i-lucide-trash-2"
            :loading="isDeletingUser"
            @click="confirmDeleteUser"
          />
        </div>
      </div>
    </AppModal>
  </div>
</template>
