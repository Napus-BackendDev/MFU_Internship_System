<script setup lang="ts">
import {
  formatAcademicTerm,
  formatInternshipPeriod
} from '@internship/shared-types'
import { createSandboxedEmailPreviewDocument } from '~/utils/email-preview'
import { describeInvitationActionFailure } from '~/utils/invitation-action-error'

const { t } = useI18n()
const { localized, dateLocale, messageLocale } = useLocalizedText()

definePageMeta({ layout: 'app', middleware: 'auth' })

interface LocalizedText {
  readonly th: string
  readonly en: string
}

interface AssignmentDelivery {
  readonly id: string
  readonly status: 'sent' | 'queued' | 'sending' | 'failed' | 'uncertain'
  readonly attempts: number
  readonly lastErrorCode?: string
  readonly recipientEmail?: string
  readonly sentAt?: string
  readonly createdAt?: string
}

interface Assignment {
  readonly id: string
  readonly studentId: string
  readonly evaluatorId: string
  readonly deadlineAt: string
  readonly status:
    | 'pending'
    | 'inProgress'
    | 'submitted'
    | 'expired'
    | 'reopened'
    | 'email_error'
  readonly accessPin?: string
  readonly delivery?: AssignmentDelivery | null
}

interface StudentItem {
  readonly id: string
  readonly studentId: string
  readonly name: string | LocalizedText
  readonly email: string
  readonly company?: string
  readonly companyAddress?: string
  readonly province?: string
  readonly schoolId?: string
  readonly programId?: string
  readonly courseId?: string
  readonly semester?: string
  readonly academicYear?: number
  readonly internshipStartsAt?: string
  readonly internshipEndsAt?: string
}

interface EvaluatorItem {
  readonly id: string
  readonly organizationId?: string
  readonly name: LocalizedText
  readonly email: string
  readonly position?: LocalizedText
}

interface OrganizationItem {
  readonly id: string
  readonly organizationCode?: string
  readonly name: LocalizedText
  readonly address?: Readonly<Record<string, string>>
}

interface AssignmentPage {
  readonly items: readonly Assignment[]
  readonly meta: { readonly total: number }
}

const api = useApi()
const toast = useToast()
const status = ref<string | undefined>()
const page = ref(1)
const pageSize = ref(5)
const searchQuery = ref('')
const debouncedSearchQuery = ref('')
const selectedOrg = ref('all')
let searchTimer: ReturnType<typeof setTimeout> | undefined

watch(searchQuery, (value) => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    debouncedSearchQuery.value = value.trim()
  }, 250)
})
watch([status, selectedOrg, debouncedSearchQuery], () => {
  page.value = 1
})
onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer)
})

const { data, error, pending, refresh } = useAsyncData(
  'assignments',
  () =>
    api<AssignmentPage>('/evaluation-assignments', {
      query: {
        page: page.value,
        pageSize: pageSize.value,
        status: status.value,
        organizationId:
          selectedOrg.value === 'all' ? undefined : selectedOrg.value,
        search: debouncedSearchQuery.value || undefined
      }
    }),
  {
    lazy: true,
    watch: [status, selectedOrg, debouncedSearchQuery, page, pageSize]
  }
)

watch(pageSize, () => {
  page.value = 1
})

const assignmentStudentIds = computed(() =>
  [...new Set((data.value?.items ?? []).map((item) => item.studentId))]
    .filter(Boolean)
    .sort()
    .join(',')
)
const {
  data: studentsData,
  error: studentsError,
  pending: studentsPending,
  refresh: refreshStudents
} = useAsyncData(
  'evaluations-students',
  () => {
    const studentIds = assignmentStudentIds.value.split(',').filter(Boolean)
    return studentIds.length
      ? api<{ items: StudentItem[] }>('/students', {
          query: {
            studentIds: studentIds.join(','),
            pageSize: studentIds.length
          }
        })
      : Promise.resolve({ items: [] })
  },
  {
    lazy: true,
    server: false,
    immediate: false,
    watch: [assignmentStudentIds]
  }
)

const assignmentEvaluatorIds = computed(() =>
  [...new Set((data.value?.items ?? []).map((item) => item.evaluatorId))]
    .filter((id) => /^[a-f\d]{24}$/i.test(id))
    .sort()
    .join(',')
)
const {
  data: evaluatorsData,
  error: evaluatorsError,
  pending: evaluatorsPending,
  refresh: refreshEvaluators
} = useAsyncData(
  'evaluations-evaluators',
  () => {
    const evaluatorIds = assignmentEvaluatorIds.value.split(',').filter(Boolean)
    return evaluatorIds.length
      ? api<{ items: EvaluatorItem[] }>('/evaluators', {
          query: {
            evaluatorIds: evaluatorIds.join(','),
            pageSize: evaluatorIds.length
          }
        })
      : Promise.resolve({ items: [] })
  },
  {
    lazy: true,
    server: false,
    immediate: false,
    watch: [assignmentEvaluatorIds]
  }
)

const assignmentOrganizationIds = computed(() =>
  [
    ...new Set(
      (evaluatorsData.value?.items ?? [])
        .map((item) => item.organizationId)
        .filter((id): id is string => Boolean(id && /^[a-f\d]{24}$/i.test(id)))
    )
  ]
    .sort()
    .join(',')
)
const {
  data: organizationsData,
  error: organizationsError,
  pending: organizationsPending,
  refresh: refreshOrganizations
} = useAsyncData(
  'evaluations-organizations',
  () => {
    const organizationIds = assignmentOrganizationIds.value
      .split(',')
      .filter(Boolean)
    return organizationIds.length
      ? api<{ items: OrganizationItem[] }>('/organizations', {
          query: {
            organizationIds: organizationIds.join(','),
            pageSize: organizationIds.length
          }
        })
      : Promise.resolve({ items: [] })
  },
  {
    lazy: true,
    server: false,
    immediate: false,
    watch: [assignmentOrganizationIds]
  }
)

const relationDataError = computed(
  () =>
    Boolean(studentsError.value) ||
    Boolean(evaluatorsError.value) ||
    Boolean(organizationsError.value)
)
const relationDataPending = computed(
  () =>
    studentsPending.value ||
    evaluatorsPending.value ||
    organizationsPending.value
)

// The relation lookups depend on the assignment page. When that page is already present at
// hydration (server-rendered), no watcher fires, so load the lookups once explicitly.
onMounted(() => {
  if (assignmentStudentIds.value && !studentsData.value?.items?.length) {
    void refreshStudents()
  }
  // Organizations follow automatically: they are keyed on the evaluators this call loads.
  if (assignmentEvaluatorIds.value && !evaluatorsData.value?.items?.length) {
    void refreshEvaluators()
  }
})

async function retryRelationData(): Promise<void> {
  await Promise.all([
    refreshStudents(),
    refreshEvaluators(),
    refreshOrganizations()
  ])
}

function getStudent(studentId: string): StudentItem | undefined {
  if (!studentId) return undefined
  return studentsData.value?.items.find(
    (s) =>
      s.id === studentId ||
      (s as unknown as { _id?: string })._id === studentId ||
      s.studentId === studentId
  )
}

function getStudentName(student?: StudentItem | null): string {
  if (!student) return '-'
  if (typeof student.name === 'string') return student.name || '-'
  return student.name.th || student.name.en || '-'
}

async function copyStudentId(id: string): Promise<void> {
  if (!import.meta.client || !id || id === '-') return

  try {
    await navigator.clipboard.writeText(id)
    toast.add({
      title: t('evaluations.studentIdCopied'),
      description: t('evaluations.idP0', { p0: id }),
      color: 'success',
      icon: 'i-lucide-check'
    })
  } catch {
    toast.add({
      title: t('evaluations.couldNotCopyTheStudentId'),
      description: t('evaluations.pleaseCopyTheStudentIdManually'),
      color: 'error'
    })
  }
}

async function copyPin(pin?: string): Promise<void> {
  if (!import.meta.client || !pin || pin === '-') return

  try {
    await navigator.clipboard.writeText(pin)
    toast.add({
      title: t('evaluations.pinCopied'),
      description: `Pin: ${pin}`,
      color: 'success',
      icon: 'i-lucide-check'
    })
  } catch {
    toast.add({
      title: t('evaluations.couldNotCopyThePin'),
      description: t('evaluations.pleaseCopyThePinManually'),
      color: 'error'
    })
  }
}

function getEvaluator(evaluatorId: string): EvaluatorItem | undefined {
  return evaluatorsData.value?.items.find((e) => e.id === evaluatorId)
}

function getOrganization(orgId?: string): OrganizationItem | undefined {
  if (!orgId) return undefined
  return organizationsData.value?.items.find((o) => o.id === orgId)
}

function getCompany(studentId: string, evaluatorId: string): string {
  const s = getStudent(studentId)
  if (s?.company) return s.company
  const e = getEvaluator(evaluatorId)
  if (e?.organizationId) {
    const org = getOrganization(e.organizationId)
    const orgName = localized(org?.name)
    if (orgName) return orgName
  }
  return t('evaluations.organizationNotFound')
}

function getCompanyAddress(studentId: string, evaluatorId: string): string {
  const s = getStudent(studentId)
  if (s?.companyAddress) return s.companyAddress
  const e = getEvaluator(evaluatorId)
  if (e?.organizationId) {
    const org = getOrganization(e.organizationId)
    if (org?.address?.fullAddress) return org.address.fullAddress
    if (org?.address?.street) return org.address.street
  }
  return s?.province || ''
}

function getProvince(studentId: string, evaluatorId: string): string {
  const s = getStudent(studentId)
  if (s?.province) return s.province
  const e = getEvaluator(evaluatorId)
  if (e?.organizationId) {
    const org = getOrganization(e.organizationId)
    if (org?.address?.province) return org.address.province
  }
  return ''
}

const statusColor = (value: Assignment['status']) =>
  (
    ({
      pending: 'warning',
      inProgress: 'info',
      submitted: 'success',
      expired: 'error',
      reopened: 'warning',
      email_error: 'error'
    }) as const
  )[value]

const deliveryFailureMessages: Readonly<Record<string, string>> = {
  RECIPIENT_DOMAIN_NOT_FOUND: t('evaluations.theRecipientSEmailDomainWas'),
  RECIPIENT_REJECTED: t('evaluations.theMailServerRejectedTheRecipient'),
  SMTP_SEND_FAILED: t('evaluations.theMailServerHadAProblem'),
  DELIVERY_SOURCE_INVALID: t('evaluations.theInvitationOrFormHasChanged'),
  DELIVERY_RECIPIENT_INVALID: t('evaluations.studentOrEvaluatorDetailsNotFound')
}

function getAssignmentStatusBadge(item: Assignment) {
  if (item.status === 'submitted') {
    return {
      color: 'success' as const,
      label: t('evaluations.submitted'),
      icon: 'i-lucide-check-circle-2',
      detail: t('evaluations.theEvaluatorHasSubmittedTheEvaluation'),
      canRetry: false
    }
  }
  if (item.status === 'inProgress') {
    return {
      color: 'info' as const,
      label: t('evaluations.inProgress'),
      icon: 'i-lucide-loader',
      detail: t('evaluations.theEvaluatorIsFillingInThe'),
      canRetry: false
    }
  }
  if (item.status === 'expired') {
    return {
      color: 'error' as const,
      label: t('evaluations.expired'),
      icon: 'i-lucide-alert-circle',
      detail: t('evaluations.theEvaluationIsPastItsDeadline'),
      canRetry: true
    }
  }
  const sendFailedText = t('evaluations.emailNotSent')
  if (item.status === 'email_error' || item.delivery?.status === 'failed') {
    const code = item.delivery?.lastErrorCode
    return {
      color: 'error' as const,
      label: t('evaluations.emailError'),
      icon: 'i-lucide-mail-warning',
      detail: t('evaluations.reasonP0', {
        p0: (code && deliveryFailureMessages[code]) || code || sendFailedText
      }),
      canRetry: true
    }
  }
  if (item.delivery?.status === 'uncertain') {
    return {
      color: 'warning' as const,
      label: t('evaluations.deliveryUncertain'),
      icon: 'i-lucide-mail-question',
      detail: t('evaluations.theMailServerConversationDidNot'),
      canRetry: true
    }
  }
  if (item.delivery?.status === 'sent') {
    const email =
      item.delivery?.recipientEmail || getEvaluator(item.evaluatorId)?.email
    return {
      color: 'success' as const,
      label: t('evaluations.sent'),
      icon: 'i-lucide-mail-check',
      detail: email
        ? t('evaluations.deliveredToP0', { p0: email })
        : t('evaluations.evaluationRequestDelivered'),
      canRetry: false
    }
  }
  if (
    item.delivery?.status === 'queued' ||
    item.delivery?.status === 'sending'
  ) {
    return {
      color: 'warning' as const,
      label: t('evaluations.queued'),
      icon: 'i-lucide-clock',
      detail: t('evaluations.theInvitationIsBeingQueuedFor'),
      canRetry: false
    }
  }
  return {
    color: 'warning' as const,
    label: t('evaluations.pending'),
    icon: 'i-lucide-clock',
    detail: '',
    canRetry: false
  }
}

const statusOptions = [
  {
    value: undefined,
    label: t('evaluations.all'),
    icon: 'i-lucide-list-filter'
  },
  {
    value: 'sent',
    label: t('evaluations.sent'),
    icon: 'i-lucide-mail-check',
    color: 'success'
  },
  {
    value: 'inProgress',
    label: t('evaluations.inProgress'),
    icon: 'i-lucide-loader',
    color: 'info'
  },
  {
    value: 'submitted',
    label: t('evaluations.submitted'),
    icon: 'i-lucide-check-circle',
    color: 'success'
  },
  {
    value: 'email_error',
    label: t('evaluations.emailError'),
    icon: 'i-lucide-mail-warning',
    color: 'error'
  },
  {
    value: 'expired',
    label: t('evaluations.expired'),
    icon: 'i-lucide-alert-circle',
    color: 'error'
  }
] as const

const setStatus = (value?: string) => {
  status.value = value
  page.value = 1
}

const filteredItems = computed(() => data.value?.items ?? [])

function resetFilters(): void {
  status.value = undefined
  searchQuery.value = ''
  debouncedSearchQuery.value = ''
  selectedOrg.value = 'all'
  page.value = 1
}

// ---------------------------------------------------------------------------
// SEND EMAIL MODAL (ดึงเทมเพลต 2 ประเภทตามสถานะนักศึกษา)
// ---------------------------------------------------------------------------
interface SystemEmailTemplateItem {
  id: string
  code: 'evaluation_request' | 'evaluation_reminder'
  name: string
  description: string
  subject: string
  html: string
  text: string
}

const systemEmailTemplates = ref<
  Record<
    'evaluation_request' | 'evaluation_reminder',
    SystemEmailTemplateItem | null
  >
>({
  evaluation_request: null,
  evaluation_reminder: null
})

async function fetchSystemEmailTemplates() {
  try {
    const res = await api<SystemEmailTemplateItem[]>('/email-templates/system')
    if (Array.isArray(res)) {
      for (const t of res) {
        if (
          t.code === 'evaluation_request' ||
          t.code === 'evaluation_reminder'
        ) {
          systemEmailTemplates.value[t.code] = t
        }
      }
    }
  } catch {
    console.error('Failed to load system email templates')
  }
}

const sendEmailModalOpen = ref(false)
const selectedAssignmentForEmail = ref<Assignment | null>(null)
const emailTargetStudent = ref<StudentItem | null>(null)
const emailTargetEvaluator = ref<EvaluatorItem | null>(null)
type EmailActionMode = 'request' | 'reminder' | 'reissue'
const emailActionMode = ref<EmailActionMode>('request')
const selectedEmailTemplateCode = ref<
  'evaluation_request' | 'evaluation_reminder'
>('evaluation_request')
const recipientEmailInput = ref('')
const evaluatorNameInput = ref('')
const invitationReissueReason = ref('')
const sendingEmail = ref(false)
const emailIdempotencyKey = ref('')

function openSendEmailModal(item: Assignment): void {
  emailIdempotencyKey.value = crypto.randomUUID()
  selectedAssignmentForEmail.value = item
  invitationReissueReason.value = ''
  const student = getStudent(item.studentId) || null
  const evaluator = getEvaluator(item.evaluatorId) || null
  emailTargetStudent.value = student
  emailTargetEvaluator.value = evaluator

  // Assignment state does not prove whether a pending invitation was already delivered.
  selectEmailAction(item.status === 'inProgress' ? 'reminder' : 'request')

  recipientEmailInput.value = evaluator?.email || ''
  evaluatorNameInput.value = evaluator?.name?.th || evaluator?.name?.en || ''

  void fetchSystemEmailTemplates()
  sendEmailModalOpen.value = true
}

function selectEmailAction(mode: EmailActionMode): void {
  emailActionMode.value = mode
  selectedEmailTemplateCode.value =
    mode === 'reminder' ? 'evaluation_reminder' : 'evaluation_request'
}

function closeSendEmailModal(): void {
  if (!sendingEmail.value) sendEmailModalOpen.value = false
}

const emailActionDisabled = computed(() => {
  if (sendingEmail.value) return true
  if (emailActionMode.value === 'reissue') {
    const reasonLength = invitationReissueReason.value.trim().length
    return (
      reasonLength < 5 ||
      reasonLength > 500 ||
      !recipientEmailInput.value.trim() ||
      !systemEmailTemplates.value.evaluation_request
    )
  }
  return (
    !recipientEmailInput.value.trim() ||
    !systemEmailTemplates.value[selectedEmailTemplateCode.value]
  )
})

const previewEmailSubject = computed(() => {
  const template = systemEmailTemplates.value[selectedEmailTemplateCode.value]
  const sub = template?.subject || t('evaluations.theEmailTemplateHasNotLoaded')

  const rawName = emailTargetStudent.value?.name
  const sName =
    (typeof rawName === 'string' ? rawName : rawName?.th || rawName?.en) ||
    'นักศึกษา'
  return sub.replaceAll('{{student_name}}', sName)
})

const previewEmailHtml = computed(() => {
  const template = systemEmailTemplates.value[selectedEmailTemplateCode.value]
  const body = template?.html || '<p>[เทมเพลตอีเมลยังโหลดไม่สำเร็จ]</p>'

  const rawName = emailTargetStudent.value?.name
  const sName =
    (typeof rawName === 'string' ? rawName : rawName?.th || rawName?.en) ||
    'นักศึกษา'
  const sId =
    emailTargetStudent.value?.studentId || t('evaluations.studentIdNotFound')
  const cName = getCompany(
    selectedAssignmentForEmail.value?.studentId || '',
    selectedAssignmentForEmail.value?.evaluatorId || ''
  )
  const eName = evaluatorNameInput.value.trim() || 'ท่านที่นับถือ'
  const pin = t('evaluations.thePinIsSentInThe')
  const academicTerm = formatAcademicTerm(
    emailTargetStudent.value?.semester,
    emailTargetStudent.value?.academicYear
  )
  const internshipPeriod = formatInternshipPeriod(
    emailTargetStudent.value?.internshipStartsAt,
    emailTargetStudent.value?.internshipEndsAt
  )
  const deadline = selectedAssignmentForEmail.value?.deadlineAt
    ? new Date(selectedAssignmentForEmail.value.deadlineAt).toLocaleDateString(
        'th-TH',
        {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          timeZone: 'Asia/Bangkok'
        }
      )
    : '-'
  const url = t('evaluations.theInvitationLinkIsCreatedWhen')

  return body
    .replaceAll('{{student_name}}', sName)
    .replaceAll('{{student_id}}', sId)
    .replaceAll('{{company_name}}', cName)
    .replaceAll('{{evaluator_name}}', eName)
    .replaceAll('{{academic_term}}', academicTerm)
    .replaceAll('{{internship_period}}', internshipPeriod)
    .replaceAll('{{pin}}', pin)
    .replaceAll('{{deadline}}', deadline)
    .replaceAll('{{invitation_url}}', url)
})

const previewEmailDocument = computed(() =>
  createSandboxedEmailPreviewDocument(previewEmailHtml.value)
)

async function confirmSendEmail(): Promise<void> {
  if (!selectedAssignmentForEmail.value) return
  const reissue = emailActionMode.value === 'reissue'
  const reason = invitationReissueReason.value.trim()
  if (reissue && (reason.length < 5 || reason.length > 500)) {
    toast.add({
      title: t('evaluations.giveAReasonBeforeIssuingA'),
      description: t('evaluations.theReasonMustBe5500'),
      color: 'warning'
    })
    return
  }
  if (
    !systemEmailTemplates.value[
      reissue ? 'evaluation_request' : selectedEmailTemplateCode.value
    ] ||
    !recipientEmailInput.value.trim()
  ) {
    toast.add({
      title: t('evaluations.cannotSendTheInvitationYet'),
      description: t('evaluations.anEvaluatorEmailAndALoaded'),
      color: 'warning'
    })
    return
  }
  sendingEmail.value = true
  try {
    if (reissue) {
      const result = await api<{ readonly recipientEmail: string }>(
        `/evaluation-assignments/${encodeURIComponent(selectedAssignmentForEmail.value.id)}/invitation/reissue`,
        {
          method: 'POST',
          headers: { 'idempotency-key': emailIdempotencyKey.value },
          body: {
            reason,
            recipientEmail: recipientEmailInput.value.trim() || undefined,
            evaluatorName: evaluatorNameInput.value.trim() || undefined
          }
        }
      )
      toast.add({
        title: t('evaluations.newInvitationIssued'),
        description: t('evaluations.createdANewPinAndEmailed', {
          p0: result.recipientEmail
        }),
        color: 'success',
        icon: 'i-lucide-check-circle'
      })
      sendEmailModalOpen.value = false
      if (!(await refreshAfterEmailAction())) {
        toast.add({
          title: t('evaluations.invitationSentButTheListCould'),
          description: t('evaluations.refreshToSeeTheLatestStatus'),
          color: 'warning'
        })
      }
      return
    }

    await api('/campaigns/send-targeted', {
      method: 'POST',
      headers: { 'idempotency-key': emailIdempotencyKey.value },
      body: {
        assignmentId: selectedAssignmentForEmail.value.id,
        studentId: selectedAssignmentForEmail.value.studentId,
        templateCode: selectedEmailTemplateCode.value,
        recipientEmail: recipientEmailInput.value,
        evaluatorName: evaluatorNameInput.value
      }
    })

    toast.add({
      title: t('evaluations.emailSent'),
      description:
        selectedEmailTemplateCode.value === 'evaluation_reminder'
          ? t('evaluations.sentTheReminderToP0', {
              p0: recipientEmailInput.value
            })
          : t('evaluations.sentTheEvaluationRequestToP0', {
              p0: recipientEmailInput.value
            }),
      color: 'success',
      icon: 'i-lucide-check-circle'
    })

    sendEmailModalOpen.value = false
    if (!(await refreshAfterEmailAction())) {
      toast.add({
        title: t('evaluations.queuedButTheListCouldNot'),
        description: t('evaluations.refreshToSeeTheLatestStatus'),
        color: 'warning'
      })
    }
  } catch (error: unknown) {
    console.error('Failed to queue evaluation email')
    const failure = describeInvitationActionFailure(error, messageLocale.value)
    toast.add({
      title: failure.title,
      description: failure.description,
      color: 'error'
    })
    await refreshAfterEmailAction()
  } finally {
    sendingEmail.value = false
  }
}

async function refreshAfterEmailAction(): Promise<boolean> {
  try {
    await refresh()
    return true
  } catch {
    return false
  }
}
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="mfu-eyebrow">
          {{ $t('evaluations.trackFormSnapshotsDraftsAndFinal') }}
        </p>
        <h1 class="mt-2 text-3xl font-bold text-highlighted">
          {{ $t('evaluations.evaluations') }}
        </h1>
      </div>
      <div class="flex items-center gap-2">
        <UButton
          color="neutral"
          icon="i-lucide-mails"
          :label="$t('evaluations.emailTemplates')"
          :to="$localePath('/app/settings/email')"
          variant="outline"
        />
        <UButton
          color="primary"
          icon="i-lucide-sliders"
          :label="$t('evaluations.manageEvaluationForms')"
          :to="$localePath('/app/evaluations/forms')"
        />
      </div>
    </header>

    <!-- Functional Filter Bar -->
    <div
      class="rounded-xl border border-default bg-default p-4 shadow-sm space-y-3"
    >
      <!-- 1. แถบตัวเลือกสถานะการประเมินแบบ Segmented Tabs -->
      <div
        class="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-muted/40 border border-default/60"
      >
        <button
          v-for="opt in statusOptions"
          :key="String(opt.value)"
          type="button"
          :class="[
            'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer',
            status === opt.value
              ? 'bg-primary text-inverted font-bold shadow-xs'
              : 'text-muted hover:text-highlighted hover:bg-default/80'
          ]"
          @click="setStatus(opt.value)"
        >
          <UIcon :name="opt.icon" class="size-3.5" />
          <span>{{ opt.label }}</span>
        </button>
      </div>

      <!-- 2. ตัวกรองสถานประกอบการ และ ช่องค้นหา -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <!-- ตัวกรองสถานประกอบการ -->
        <div class="space-y-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-building-2" class="size-3.5 text-primary" />
            {{ $t('evaluations.organization') }}
          </label>
          <PaginatedLookupSelect
            v-model="selectedOrg"
            api-path="/organizations"
            id-query-param="organizationIds"
            :label="$t('evaluations.organization')"
            :empty-label="$t('evaluations.allOrganizations')"
            empty-value="all"
          />
        </div>

        <!-- ช่องค้นหาด่วน -->
        <div class="space-y-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-search" class="size-3.5 text-primary" />
            {{ $t('evaluations.searchEvaluationsIdNameEvaluator') }}
          </label>
          <div class="relative">
            <input
              v-model="searchQuery"
              type="text"
              :placeholder="$t('evaluations.studentIdNameEvaluatorCompany')"
              class="w-full rounded-lg border border-default bg-default pl-8 pr-8 py-2 text-xs text-highlighted focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <UIcon
              name="i-lucide-search"
              class="size-4 text-muted absolute left-2.5 top-2.5 pointer-events-none"
            />
            <button
              v-if="searchQuery"
              type="button"
              class="absolute right-2.5 top-2.5 text-muted hover:text-highlighted cursor-pointer"
              @click="searchQuery = ''"
            >
              <UIcon name="i-lucide-x" class="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      <!-- 3. แถบแจ้งสรุปผลและปุ่มล้างตัวกรอง -->
      <div
        class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-default/70 text-xs text-muted"
      >
        <div>
          {{ $t('evaluations.showing') }}
          <strong>{{ filteredItems.length }}</strong>
          {{ $t('evaluations.onThisPageFound') }} {{ data?.meta?.total ?? 0 }}
          {{ $t('evaluations.matching') }}
        </div>

        <button
          v-if="status || selectedOrg !== 'all' || searchQuery"
          type="button"
          class="text-primary hover:underline flex items-center gap-1 font-medium cursor-pointer"
          @click="resetFilters"
        >
          <UIcon name="i-lucide-rotate-ccw" class="size-3" />
          {{ $t('evaluations.clearAllFilters') }}
        </button>
      </div>
    </div>

    <UAlert
      v-if="error"
      color="error"
      icon="i-lucide-circle-alert"
      :title="$t('evaluations.couldNotLoadAssignments')"
      variant="soft"
    />

    <div
      v-if="relationDataError"
      class="flex flex-col gap-2 sm:flex-row sm:items-center"
    >
      <UAlert
        class="flex-1"
        color="warning"
        icon="i-lucide-circle-alert"
        :title="$t('evaluations.someRelatedDataDidNotLoad')"
        :description="
          $t('evaluations.studentEvaluatorOrOrganizationDetailsMay')
        "
        variant="soft"
      />
      <UButton
        color="neutral"
        icon="i-lucide-refresh-cw"
        :label="$t('evaluations.reloadRelatedData')"
        :loading="relationDataPending"
        :disabled="relationDataPending"
        @click="retryRelationData"
      />
    </div>

    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <div class="overflow-x-auto">
        <table class="data-table">
          <thead>
            <tr>
              <th class="min-w-[200px] whitespace-nowrap">
                {{ $t('evaluations.student') }}
              </th>
              <th class="min-w-[280px]">
                {{ $t('evaluations.evaluatorOrganization') }}
              </th>
              <th class="min-w-[140px]">{{ $t('evaluations.pin') }}</th>
              <th class="min-w-[140px]">{{ $t('evaluations.deadline') }}</th>
              <th class="min-w-[110px]">{{ $t('evaluations.status') }}</th>
              <th
                class="w-24 text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-muted"
              >
                {{ $t('evaluations.actions') }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in filteredItems"
              :key="item.id"
              class="hover:bg-muted/30 transition-colors group"
            >
              <!-- 1. คอลัมน์ข้อมูลนักศึกษา (รูปแบบเดียวกับตาราง Dashboard) -->
              <td class="py-3 px-4">
                <div v-if="getStudent(item.studentId)" class="space-y-0.5">
                  <div class="flex items-center gap-1.5">
                    <span class="font-mono font-bold text-primary text-xs">
                      {{ getStudent(item.studentId)!.studentId }}
                    </span>
                    <button
                      type="button"
                      :title="$t('evaluations.copyStudentId')"
                      class="text-muted hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      @click.stop="
                        copyStudentId(getStudent(item.studentId)!.studentId)
                      "
                    >
                      <UIcon name="i-lucide-copy" class="size-3" />
                    </button>
                  </div>
                  <p class="font-semibold text-highlighted text-xs">
                    {{ getStudentName(getStudent(item.studentId)) }}
                  </p>
                  <p class="text-[11px] text-muted/80 font-mono">
                    {{ getStudent(item.studentId)!.email }}
                  </p>
                </div>
                <div v-else class="space-y-0.5">
                  <div class="flex items-center gap-1.5">
                    <span class="font-mono font-bold text-primary text-xs">
                      {{ item.studentId }}
                    </span>
                    <button
                      type="button"
                      :title="$t('evaluations.copyId')"
                      class="text-muted hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      @click.stop="copyStudentId(item.studentId)"
                    >
                      <UIcon name="i-lucide-copy" class="size-3" />
                    </button>
                  </div>
                  <p class="text-xs text-muted">-</p>
                </div>
              </td>

              <!-- 2. คอลัมน์ผู้ประเมิน & สถานประกอบการ: email อยู่ข้างบน, บริษัทไว้ตรงกลาง, ที่ตั้งอยู่ข้างล่าง -->
              <td class="py-3 px-4">
                <div class="space-y-1">
                  <!-- ส่วนบน: อีเมลผู้ประเมิน -->
                  <div class="text-xs">
                    <span class="font-mono font-semibold text-primary">
                      {{
                        getEvaluator(item.evaluatorId)?.email ||
                        $t('evaluations.noEvaluatorEmail')
                      }}
                    </span>
                  </div>

                  <!-- ส่วนกลาง: สถานประกอบการ -->
                  <div class="text-xs text-muted">
                    <span class="font-medium text-highlighted">
                      {{ getCompany(item.studentId, item.evaluatorId) }}
                    </span>
                  </div>

                  <!-- ส่วนล่าง: ที่ตั้ง (อยู่ข้างล่างสถานที่ประกอบการ) -->
                  <div
                    v-if="
                      getCompanyAddress(item.studentId, item.evaluatorId) ||
                      (getProvince(item.studentId, item.evaluatorId) &&
                        getProvince(item.studentId, item.evaluatorId) !== '-')
                    "
                    class="text-[11px] text-muted"
                  >
                    <span class="break-words leading-tight">
                      {{
                        getCompanyAddress(item.studentId, item.evaluatorId) ||
                        getProvince(item.studentId, item.evaluatorId)
                      }}
                    </span>
                  </div>
                </div>
              </td>

              <!-- 3. คอลัมน์ Pin -->
              <td class="py-3 px-4">
                <div v-if="item.accessPin" class="flex items-center gap-1.5">
                  <span
                    class="font-mono font-bold text-primary text-xs select-all"
                  >
                    {{ item.accessPin }}
                  </span>
                  <button
                    type="button"
                    :title="$t('evaluations.copyPin')"
                    class="text-muted hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    @click.stop="copyPin(item.accessPin)"
                  >
                    <UIcon name="i-lucide-copy" class="size-3" />
                  </button>
                </div>
                <span v-else class="text-xs text-muted font-mono">-</span>
              </td>

              <!-- 4. กำหนดส่ง -->
              <td class="py-3 px-4 text-xs">
                {{ new Date(item.deadlineAt).toLocaleString(dateLocale) }}
              </td>

              <!-- 5. สถานะ -->
              <td class="py-3 px-4">
                <div class="space-y-1">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <UBadge
                      :color="getAssignmentStatusBadge(item).color"
                      :label="getAssignmentStatusBadge(item).label"
                      size="xs"
                      variant="subtle"
                    >
                      <template #leading>
                        <UIcon
                          :name="getAssignmentStatusBadge(item).icon"
                          class="size-3 shrink-0"
                        />
                      </template>
                    </UBadge>
                  </div>
                  <p
                    v-if="getAssignmentStatusBadge(item).detail"
                    class="text-[11px] leading-tight max-w-[200px] break-words"
                    :class="
                      getAssignmentStatusBadge(item).color === 'error'
                        ? 'text-red-600 dark:text-red-400 font-medium'
                        : 'text-muted'
                    "
                  >
                    {{ getAssignmentStatusBadge(item).detail }}
                  </p>
                  <div
                    v-if="getAssignmentStatusBadge(item).canRetry"
                    class="pt-0.5"
                  >
                    <UButton
                      size="xs"
                      color="error"
                      variant="soft"
                      icon="i-lucide-rotate-cw"
                      :label="$t('evaluations.resend')"
                      @click="openSendEmailModal(item)"
                    />
                  </div>
                </div>
              </td>

              <!-- 6. การจัดการ -->
              <td
                class="py-3 px-4 text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-default"
              >
                <div class="flex items-center justify-end">
                  <UButton
                    :aria-label="$t('evaluations.sendEvaluationEmail')"
                    color="primary"
                    icon="i-lucide-mail"
                    size="xs"
                    variant="subtle"
                    class="!rounded-full size-8 p-0 flex items-center justify-center mr-1.5 cursor-pointer"
                    :title="
                      item.status === 'inProgress'
                        ? $t('evaluations.sendReminder')
                        : $t('evaluations.sendRequest')
                    "
                    @click="openSendEmailModal(item)"
                  />
                </div>
              </td>
            </tr>

            <tr v-if="!pending && !data?.items.length">
              <td class="py-12 text-center text-muted" colspan="6">
                {{ $t('evaluations.noAssignmentsYet') }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <AppPagination
        v-model:page="page"
        v-model:page-size="pageSize"
        :total="data?.meta?.total ?? 0"
        :items-name="$t('evaluations.items')"
      />
    </UCard>

    <!-- ================================================================= -->
    <!-- MODAL: SEND TARGETED EVALUATION EMAIL                              -->
    <!-- ================================================================= -->
    <AppModal
      v-if="sendEmailModalOpen"
      :open="true"
      :title="$t('evaluations.manage')"
      :ui="{
        content:
          'w-[calc(100%-2rem)] max-w-5xl xl:max-w-6xl max-h-[calc(100dvh-2rem)] overflow-y-auto'
      }"
      @update:open="
        ($event) => {
          if (!$event) {
            closeSendEmailModal()
          }
        }
      "
    >
      <div
        class="w-full max-w-5xl xl:max-w-6xl rounded-2xl border border-default bg-elevated shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        @click.stop
      >
        <!-- Modal Header -->
        <div
          class="flex items-center justify-between border-b border-default px-6 py-4 bg-muted/20 shrink-0"
        >
          <div class="flex items-center gap-3">
            <div class="p-2.5 rounded-xl bg-primary/10 text-primary">
              <UIcon name="i-lucide-mail" class="size-5" />
            </div>
            <div>
              <div class="flex items-center gap-2">
                <h3 class="font-bold text-highlighted text-base sm:text-lg">
                  {{ $t('evaluations.sendEvaluationEmail') }}
                </h3>
                <UBadge
                  color="primary"
                  variant="subtle"
                  size="xs"
                  :label="$t('evaluations.email')"
                />
              </div>
              <p class="text-xs text-muted">
                {{ $t('evaluations.theEmailTemplateIsChosenFrom') }}
              </p>
            </div>
          </div>
          <button
            type="button"
            class="rounded-lg p-1.5 text-muted hover:text-highlighted hover:bg-muted/40 transition-colors"
            :disabled="sendingEmail"
            @click="closeSendEmailModal"
          >
            <UIcon name="i-lucide-x" class="size-5" />
          </button>
        </div>

        <!-- Modal Body: 2 Columns Grid -->
        <div
          class="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 overflow-y-auto flex-1 items-stretch"
        >
          <!-- LEFT COLUMN: Information & Configuration (5 cols on lg) -->
          <div class="lg:col-span-5 flex flex-col space-y-4">
            <!-- Student Info Card -->
            <div
              class="rounded-xl border border-default bg-muted/20 p-4 space-y-2.5 text-xs shadow-xs"
            >
              <div
                class="flex items-center justify-between border-b border-default/60 pb-2"
              >
                <span
                  class="font-semibold text-highlighted flex items-center gap-1.5"
                >
                  <UIcon name="i-lucide-user" class="size-3.5 text-primary" />
                  {{ $t('evaluations.student') }}
                </span>
                <UBadge
                  :color="
                    statusColor(selectedAssignmentForEmail?.status || 'pending')
                  "
                  :label="selectedAssignmentForEmail?.status || 'pending'"
                  size="xs"
                  variant="subtle"
                />
              </div>

              <div class="space-y-2">
                <div>
                  <span class="text-muted text-[11px] block">{{
                    $t('evaluations.nameStudentId')
                  }}</span>
                  <span class="font-bold text-highlighted text-xs">
                    {{ getStudentName(emailTargetStudent) }}
                    <span class="text-muted font-normal"
                      >({{ emailTargetStudent?.studentId }})</span
                    >
                  </span>
                </div>
                <div>
                  <span class="text-muted text-[11px] block">{{
                    $t('evaluations.organization2')
                  }}</span>
                  <span class="font-medium text-highlighted text-xs">
                    {{
                      getCompany(
                        selectedAssignmentForEmail?.studentId || '',
                        selectedAssignmentForEmail?.evaluatorId || ''
                      )
                    }}
                  </span>
                </div>
                <div
                  class="pt-1.5 border-t border-default/40 text-[11px] text-muted"
                >
                  {{ $t('evaluations.thePinIsCreatedAndSent') }}
                </div>
              </div>
            </div>

            <!-- Email Type Selector -->
            <div class="space-y-2">
              <label
                class="text-xs font-semibold text-highlighted flex items-center justify-between"
              >
                <span>{{ $t('evaluations.chooseAnAction') }}</span>
                <span class="text-[11px] text-primary font-normal">
                  {{ $t('evaluations.chooseByInvitationAndDeliveryStatus') }}
                </span>
              </label>
              <div class="grid grid-cols-1 gap-2">
                <!-- Type 1 -->
                <button
                  type="button"
                  :disabled="sendingEmail"
                  :class="[
                    'p-3 rounded-xl border text-left transition-all cursor-pointer space-y-1',
                    emailActionMode === 'request'
                      ? 'border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/20 shadow-xs'
                      : 'border-default bg-default hover:border-default/80 hover:bg-muted/30'
                  ]"
                  @click="selectEmailAction('request')"
                >
                  <div class="flex items-center justify-between">
                    <span
                      class="font-bold text-xs text-highlighted flex items-center gap-1.5"
                    >
                      <UIcon
                        name="i-lucide-send"
                        class="size-4 text-emerald-600"
                      />
                      {{ $t('evaluations.n1EvaluationRequest') }}
                    </span>
                  </div>
                  <p class="text-[11px] text-muted leading-tight">
                    {{ $t('evaluations.firstInvitationWhenThereIsNone') }}
                  </p>
                </button>

                <!-- Type 2 -->
                <button
                  type="button"
                  :disabled="sendingEmail"
                  :class="[
                    'p-3 rounded-xl border text-left transition-all cursor-pointer space-y-1',
                    emailActionMode === 'reminder'
                      ? 'border-amber-500 bg-amber-500/10 ring-2 ring-amber-500/20 shadow-xs'
                      : 'border-default bg-default hover:border-default/80 hover:bg-muted/30'
                  ]"
                  @click="selectEmailAction('reminder')"
                >
                  <div class="flex items-center justify-between">
                    <span
                      class="font-bold text-xs text-highlighted flex items-center gap-1.5"
                    >
                      <UIcon
                        name="i-lucide-bell-ring"
                        class="size-4 text-amber-600"
                      />
                      {{ $t('evaluations.n2EvaluationReminder') }}
                    </span>
                    <span
                      v-if="selectedAssignmentForEmail?.status === 'inProgress'"
                      class="rounded-full bg-amber-500/20 text-amber-600 text-[11px] px-2 py-0.5 font-semibold"
                    >
                      {{ $t('evaluations.recommended') }}
                    </span>
                  </div>
                  <p class="text-[11px] text-muted leading-tight">
                    {{ $t('evaluations.reusesTheActiveInvitationThePin') }}
                  </p>
                </button>

                <button
                  v-if="
                    selectedAssignmentForEmail?.status === 'pending' ||
                    selectedAssignmentForEmail?.status === 'inProgress'
                  "
                  type="button"
                  :disabled="sendingEmail"
                  :class="[
                    'p-3 rounded-xl border text-left transition-all cursor-pointer space-y-1',
                    emailActionMode === 'reissue'
                      ? 'border-primary bg-primary/10 ring-2 ring-primary/20 shadow-xs'
                      : 'border-default bg-default hover:border-default/80 hover:bg-muted/30'
                  ]"
                  @click="selectEmailAction('reissue')"
                >
                  <span
                    class="font-bold text-xs text-highlighted flex items-center gap-1.5"
                  >
                    <UIcon
                      name="i-lucide-key-round"
                      class="size-4 text-primary"
                    />
                    {{ $t('evaluations.n3NewInvitationPin') }}
                  </span>
                  <p class="text-[11px] text-muted leading-tight">
                    {{ $t('evaluations.revokesTheOldLinkTheDeadline') }}
                  </p>
                </button>
              </div>
            </div>

            <!-- Recipient Fields Card -->
            <!-- Recipient Fields Card -->
            <div
              class="rounded-xl border border-default bg-muted/10 p-3.5 space-y-3 shadow-xs"
            >
              <span
                class="font-semibold text-highlighted text-xs flex items-center gap-1.5"
              >
                <UIcon name="i-lucide-at-sign" class="size-3.5 text-primary" />
                {{ $t('evaluations.recipient') }}
              </span>

              <div class="space-y-1">
                <label class="text-[11px] font-medium text-muted">{{
                  $t('evaluations.recipientEmail')
                }}</label>
                <input
                  v-model="recipientEmailInput"
                  :disabled="sendingEmail"
                  type="email"
                  class="w-full rounded-lg border border-default bg-default px-3 py-2 text-xs font-mono text-highlighted focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all"
                  placeholder="evaluator@company.co.th"
                  required
                />
              </div>

              <div class="space-y-1">
                <label class="text-[11px] font-medium text-muted">{{
                  $t('evaluations.recipientEvaluatorName')
                }}</label>
                <input
                  v-model="evaluatorNameInput"
                  :disabled="sendingEmail"
                  type="text"
                  class="w-full rounded-lg border border-default bg-default px-3 py-2 text-xs text-highlighted focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all"
                  :placeholder="$t('evaluations.eGSomchaiJaidee')"
                />
              </div>
            </div>

            <!-- Reissue Details Card (shown only in reissue mode) -->
            <div
              v-if="emailActionMode === 'reissue'"
              class="rounded-xl border border-primary/30 bg-primary/5 p-3.5 space-y-3 shadow-xs"
            >
              <div class="space-y-1">
                <label class="text-[11px] font-medium text-muted">
                  {{ $t('evaluations.reasonForTheNewInvitation5') }}
                </label>
                <textarea
                  v-model="invitationReissueReason"
                  :disabled="sendingEmail"
                  maxlength="500"
                  rows="3"
                  class="w-full rounded-lg border border-default bg-default px-3 py-2 text-xs text-highlighted focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all"
                  :placeholder="$t('evaluations.eGTheEvaluatorSaysThe')"
                ></textarea>
              </div>
              <p class="text-[11px] text-muted leading-relaxed">
                {{ $t('evaluations.theOldPinAndSessionStop') }}
              </p>
            </div>
          </div>

          <!-- RIGHT COLUMN: Live Email Preview (7 cols on lg) -->
          <div class="lg:col-span-7 flex flex-col h-full space-y-2 min-w-0">
            <div class="flex items-center justify-between">
              <label
                class="text-xs font-semibold text-highlighted flex items-center gap-1.5"
              >
                <UIcon name="i-lucide-eye" class="size-4 text-primary" />
                {{ $t('evaluations.emailTemplatePreview') }}
              </label>
              <UBadge
                color="neutral"
                variant="subtle"
                size="xs"
                :label="$t('evaluations.showSamplePlaceholders')"
                icon="i-lucide-layers"
              />
            </div>

            <!-- Email Container Frame -->
            <div
              class="rounded-xl border border-default bg-default overflow-hidden flex flex-col flex-1 shadow-sm min-h-[420px] max-h-[580px]"
            >
              <!-- Email Meta Header -->
              <div
                class="bg-muted/30 border-b border-default p-3.5 space-y-1.5 shrink-0 text-xs"
              >
                <div class="flex items-start gap-2">
                  <span class="text-muted font-medium shrink-0">{{
                    $t('evaluations.subject')
                  }}</span>
                  <span class="font-bold text-highlighted break-words">{{
                    previewEmailSubject
                  }}</span>
                </div>
                <div class="flex items-center gap-2 text-muted">
                  <span class="font-medium shrink-0">{{
                    $t('evaluations.to')
                  }}</span>
                  <span
                    class="font-mono text-highlighted bg-muted/40 px-2 py-0.5 rounded text-[11px]"
                  >
                    {{
                      emailActionMode === 'reissue'
                        ? emailTargetEvaluator?.email || '-'
                        : recipientEmailInput || '-'
                    }}
                  </span>
                </div>
              </div>

              <!-- Email HTML Body Canvas -->
              <div
                class="p-5 bg-white dark:bg-neutral-900 flex-1 overflow-y-auto"
              >
                <iframe
                  :srcdoc="previewEmailDocument"
                  :title="$t('evaluations.invitationEmailPreview')"
                  sandbox=""
                  referrerpolicy="no-referrer"
                  class="block min-h-[360px] w-full border-0 bg-white"
                />
              </div>
            </div>
          </div>
        </div>

        <!-- Modal Footer -->
        <div
          class="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-default px-6 py-4 bg-muted/20 shrink-0"
        >
          <div class="text-xs text-muted flex items-center gap-1.5">
            <UIcon
              name="i-lucide-shield-check"
              class="size-4 text-emerald-600"
            />
            <span v-if="emailActionMode === 'reissue'">
              {{ $t('evaluations.theOldPinAndSessionAre') }}
            </span>
            <span v-else-if="emailActionMode === 'reminder'">
              {{ $t('evaluations.theReminderUsesTheSameLink') }}
            </span>
            <span v-else>
              {{ $t('evaluations.theLinkAndPinAreAdded') }}
            </span>
          </div>

          <div class="flex items-center gap-2 self-end sm:self-auto">
            <UButton
              color="neutral"
              :label="$t('evaluations.cancel')"
              size="md"
              variant="ghost"
              :disabled="sendingEmail"
              @click="closeSendEmailModal"
            />
            <UButton
              color="primary"
              icon="i-lucide-send"
              :label="
                emailActionMode === 'reissue'
                  ? $t('evaluations.issueNewInvitation')
                  : emailActionMode === 'reminder'
                    ? $t('evaluations.sendReminder')
                    : $t('evaluations.sendRequest')
              "
              size="md"
              :loading="sendingEmail"
              :disabled="emailActionDisabled"
              @click="confirmSendEmail"
            />
          </div>
        </div>
      </div>
    </AppModal>
  </div>
</template>
