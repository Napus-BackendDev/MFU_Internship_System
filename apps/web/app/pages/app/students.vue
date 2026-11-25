<script setup lang="ts">
import * as XLSX from 'xlsx'
import type { components } from '@internship/api-client'
import {
  formatAcademicTerm,
  formatInternshipPeriod
} from '@internship/shared-types'
import { friendlyApiMessage } from '~/utils/api-error'
import { createSandboxedEmailPreviewDocument } from '~/utils/email-preview'
import { toSafeInvitationPath } from '~/utils/safe-invitation-path'
import {
  formatBangkokDateTimeInput,
  bangkokDateTimeInputToIso
} from '~/utils/cycle-datetime'

const { t, locale } = useI18n()
const { localized, dateLocale, messageLocale } = useLocalizedText()

definePageMeta({ layout: 'app', middleware: 'auth' })

interface Student extends Pick<
  components['schemas']['Student'],
  | 'advisorName'
  | 'advisorEmail'
  | 'siteVisitAdvisorName'
  | 'siteVisitAdvisorEmail'
> {
  readonly id: string
  readonly studentId: string
  readonly name: string | { readonly th: string; readonly en: string }
  readonly email: string
  readonly schoolId: string
  readonly programId: string
  readonly courseId?: string
  readonly course?: string
  readonly academicTermId?: string
  readonly semester?: string
  readonly academicYear?: number
  readonly internshipStartsAt?: string
  readonly internshipEndsAt?: string
  readonly company?: string
  readonly companyAddress?: string
  readonly province?: string
  readonly evaluatorName?: string
  readonly evaluatorEmail?: string
  readonly status: string
  readonly evaluationStatus?:
    | 'awaiting_evaluator'
    | 'evaluator_assigned'
    | 'awaiting_response'
    | 'submitted'
    | 'email_error'
    | 'pending'
    | 'inProgress'
    | 'expired'
    | string
  readonly admissionYear?: number
  readonly createdAt?: string
  readonly updatedAt?: string
  readonly directoryRelations?: {
    readonly school?: SchoolItem
    readonly program?: ProgramItem
    readonly course?: CourseItem
    readonly term?: Pick<TermItem, 'id' | 'semester' | 'academicYear'>
    readonly placements?: readonly PlacementItem[]
  }
}

interface PaginatedItems<T> {
  readonly items: readonly T[]
  readonly meta: {
    readonly page: number
    readonly pageSize: number
    readonly total: number
    readonly totalPages: number
  }
}

interface StudentPage {
  readonly items: readonly Student[]
  readonly meta: { readonly total: number }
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

interface CourseItem {
  readonly id: string
  readonly courseCode: string
  readonly name: { readonly th: string; readonly en: string }
  readonly credits?: number
}

interface TermItem {
  readonly id: string
  readonly code: string
  readonly semester: string
  readonly academicYear: number
}

interface EvaluationCycleItem {
  readonly id: string
  readonly code: string
  readonly name: { readonly th: string; readonly en: string }
  readonly academicTermId: string
  readonly status: 'draft' | 'active' | 'closed'
  readonly academicTerm?: {
    readonly id: string
    readonly semester: string
    readonly academicYear: number
  }
}

interface OrganizationItem {
  readonly id: string
  readonly organizationCode: string
  readonly name: { readonly th: string; readonly en: string }
  readonly address?: Readonly<Record<string, string>>
}

interface ParsedStudentRow {
  readonly id: string
  readonly sheet: string
  readonly rowNumber: number
  readonly student?: {
    readonly studentId: string
    readonly name: { readonly th: string; readonly en: string }
    readonly email: string
    readonly schoolId: string
    readonly programId: string
    readonly schoolReference?: string
    readonly programReference?: string
    readonly course?: string
    readonly semester?: string
    readonly company?: string
    readonly province?: string
    readonly admissionYear?: number
    readonly evaluatorName?: string
    readonly evaluatorEmail?: string
  }
  readonly action: 'create' | 'update' | 'unchanged' | 'invalid'
  readonly status: 'pending' | 'committed' | 'skipped'
  readonly outcome?: 'created' | 'updated' | 'unchanged' | 'skipped'
  readonly issues: readonly {
    readonly code: string
    readonly message: string
  }[]
  readonly warnings: readonly {
    readonly code: string
    readonly message: string
  }[]
  readonly changes: readonly {
    readonly field: string
    readonly before: unknown
    readonly after: unknown
  }[]
  selected: boolean
}

interface StudentImportBatchResponse extends Pick<
  components['schemas']['StudentImportPreview'],
  'mode' | 'academicTermId'
> {
  readonly batchId: string
  readonly sourceName: string
  readonly status: 'preview' | 'committed'
  readonly questionFieldsDetected: readonly string[]
  readonly skippedSheets?: readonly {
    readonly name: string
    readonly rows: number
  }[]
  readonly summary: {
    readonly total: number
    readonly creates: number
    readonly updates: number
    readonly unchanged: number
    readonly invalid: number
    readonly warnings: number
    readonly committed: number
  }
  readonly items: readonly Omit<ParsedStudentRow, 'selected'>[]
}

const api = useApi()
const toast = useToast()

const search = ref('')
const selectedSchool = ref('all')
const selectedProgram = ref('all')
const selectedAcademicYear = ref('all')
const selectedCycleId = ref('all')
const selectedCycleItem = ref<EvaluationCycleItem | null>(null)
const selectedEvaluationStatus = ref('all')
const page = ref(1)
const pageSize = ref(5)

// Fetch students list with school, program, academicYear, evaluationStatus, and search filters
const { data, error, pending, refresh } = useAsyncData(
  'students',
  () =>
    api<StudentPage>('/students', {
      query: {
        page: page.value,
        pageSize: pageSize.value,
        search: search.value || undefined,
        schoolId:
          selectedSchool.value !== 'all' ? selectedSchool.value : undefined,
        programId:
          selectedProgram.value !== 'all' ? selectedProgram.value : undefined,
        academicYear:
          selectedAcademicYear.value !== 'all'
            ? Number(selectedAcademicYear.value)
            : undefined,
        evaluationStatus:
          selectedEvaluationStatus.value !== 'all'
            ? selectedEvaluationStatus.value
            : undefined
      }
    }),
  {
    lazy: true,
    watch: [
      page,
      search,
      pageSize,
      selectedSchool,
      selectedProgram,
      selectedAcademicYear,
      selectedEvaluationStatus
    ]
  }
)

watch(selectedSchool, () => {
  selectedProgram.value = 'all'
  page.value = 1
  clearSelection()
})

watch(
  [
    search,
    pageSize,
    selectedProgram,
    selectedAcademicYear,
    selectedEvaluationStatus
  ],
  () => {
    page.value = 1
    clearSelection()
  }
)

function resetFilters(): void {
  search.value = ''
  selectedSchool.value = 'all'
  selectedProgram.value = 'all'
  selectedAcademicYear.value = 'all'
  selectedEvaluationStatus.value = 'all'
  page.value = 1
  clearSelection()
}

interface ProvinceMasterItem {
  id: string
  code?: string
  nameTh: string
  nameEn: string
  region?: string
  status?: string
}

const {
  data: provincesMasterData,
  error: provincesError,
  pending: provincesPending,
  refresh: refreshProvinces
} = useAsyncData(
  'students-master-provinces',
  () =>
    api<{ items: ProvinceMasterItem[] }>('/system-settings/provinces', {
      query: { status: 'active' }
    }),
  { lazy: true }
)

const REGIONS_ORDER = [
  'ภาคเหนือ',
  'ภาคกลาง',
  'ภาคตะวันออกเฉียงเหนือ',
  'ภาคใต้',
  'ภาคตะวันออก',
  'ภาคตะวันตก'
] as const

const provinceRegions = computed(() => {
  const presentRegions = new Set<string>()
  for (const p of provincesMasterData.value?.items || []) {
    if (p.region) presentRegions.add(p.region)
  }
  const ordered: string[] = []
  for (const r of REGIONS_ORDER) {
    if (presentRegions.has(r)) ordered.push(r)
  }
  for (const r of presentRegions) {
    if (!ordered.includes(r)) ordered.push(r)
  }
  return ordered
})

function getProvincesByRegion(region: string) {
  return (provincesMasterData.value?.items || [])
    .filter((p) => p.region === region && (p.status === 'active' || !p.status))
    .sort((a, b) => a.nameTh.localeCompare(b.nameTh, 'th'))
}

function getProvincesWithoutRegion() {
  return (provincesMasterData.value?.items || [])
    .filter((p) => !p.region && (p.status === 'active' || !p.status))
    .sort((a, b) => a.nameTh.localeCompare(b.nameTh, 'th'))
}

function isProvinceInMaster(name: string) {
  return (provincesMasterData.value?.items || []).some(
    (p) => p.nameTh === name || p.nameEn === name
  )
}

const provinceSelectOptions = computed(() => {
  const opts: Array<{ value: string; label: string; group?: string }> = [
    { value: '', label: t('students.noneChooseAProvince') }
  ]
  for (const reg of provinceRegions.value) {
    for (const prov of getProvincesByRegion(reg)) {
      opts.push({
        value: prov.nameTh,
        label: `${prov.nameTh} (${prov.nameEn})`,
        group: reg
      })
    }
  }
  for (const prov of getProvincesWithoutRegion()) {
    opts.push({
      value: prov.nameTh,
      label: `${prov.nameTh} (${prov.nameEn})`
    })
  }
  return opts
})

const evaluationStatusFilterOptions = [
  { value: 'all', label: t('students.allStatuses') },
  { value: 'ready_to_send', label: t('students.readyToSend') },
  { value: 'missing_advisor', label: t('students.noAdvisor') },
  { value: 'missing_evaluator_email', label: t('students.noEvaluatorEmail') },
  { value: 'missing_workplace', label: t('students.noOrganization') },
  { value: 'missing_student_id', label: t('students.noStudentId') },
  { value: 'awaiting_response', label: t('students.requestSent') },
  { value: 'in_progress', label: t('students.evaluationInProgress') },
  { value: 'submitted', label: t('students.internshipCompleted') },
  { value: 'email_error', label: t('students.emailFailed') },
  { value: 'expired', label: t('students.expired') }
]

const { data: termsMasterData } = useAsyncData(
  'students-master-terms',
  () =>
    api<{ items: { id: string; academicYear: number; semester: string }[] }>(
      '/academic/terms',
      { query: { pageSize: 25 } }
    ),
  { lazy: true }
)

const academicYearFilterOptions = computed(() => {
  const yearsSet = new Set<number>()

  for (const t of termsMasterData.value?.items || []) {
    if (t.academicYear) yearsSet.add(t.academicYear)
  }

  for (const s of data.value?.items || []) {
    if (s.academicYear) yearsSet.add(s.academicYear)
    if (s.directoryRelations?.term?.academicYear) {
      yearsSet.add(s.directoryRelations.term.academicYear)
    }
  }

  if (yearsSet.size === 0) {
    yearsSet.add(2025)
  }

  const sorted = Array.from(yearsSet).sort((a, b) => b - a)

  return [
    { value: 'all', label: t('students.allYears') },
    ...sorted.map((y) => {
      const beYear = y > 2400 ? y : y + 543
      const ceYear = y > 2400 ? y - 543 : y
      return {
        value: String(ceYear),
        label: t('students.academicYearP1P0', { p0: beYear, p1: ceYear })
      }
    })
  ]
})

interface PlacementItem {
  readonly id: string
  readonly status?: 'planned' | 'active' | 'completed' | 'cancelled'
  readonly studentId: string
  readonly organizationId?: string
  readonly academicTermId: string
  readonly courseId?: string
  readonly academicTerm?: Pick<TermItem, 'id' | 'semester' | 'academicYear'>
  readonly organization?: OrganizationItem
}

interface CompetencySetItem {
  readonly id: string
  readonly code: string
  readonly name: { readonly th: string; readonly en: string }
  readonly status: string
  readonly createdAt?: string
}

interface QuestionPreview {
  readonly id: string
  readonly label: { readonly th: string; readonly en: string }
  readonly type: string
  readonly required?: boolean
}

interface SectionPreview {
  readonly id: string
  readonly title: { readonly th: string; readonly en: string }
  readonly category?: 'general' | 'special' | 'suggestion'
  readonly schoolId?: string
  readonly programId?: string
  readonly questions: readonly QuestionPreview[]
}

interface CompetencyVersionItem {
  readonly id: string
  readonly competencySetId: string
  readonly versionNumber: number
  readonly status: string
  readonly sections: readonly SectionPreview[]
}

const competencyFormSearch = ref('')
const competencyFormPage = ref(1)
watch(competencyFormSearch, () => {
  competencyFormPage.value = 1
})
const {
  data: evaluationFormsData,
  error: evaluationFormsError,
  pending: evaluationFormsPending,
  refresh: refreshEvaluationForms
} = useAsyncData(
  'students-eval-forms',
  () =>
    api<PaginatedItems<CompetencySetItem>>('/competency-sets', {
      query: {
        page: competencyFormPage.value,
        pageSize: 25,
        search: competencyFormSearch.value.trim() || undefined,
        archived: false
      }
    }),
  { lazy: true, watch: [competencyFormSearch, competencyFormPage] }
)

const referenceDataError = computed(() =>
  Boolean(provincesError.value || evaluationFormsError.value)
)
const referenceDataPending = computed(
  () => provincesPending.value || evaluationFormsPending.value
)

async function retryReferenceData(): Promise<void> {
  await Promise.allSettled([refreshProvinces(), refreshEvaluationForms()])
}

const activeCompetencyForms = computed(() =>
  (evaluationFormsData.value?.items ?? []).filter(
    (form) => form.status === 'active'
  )
)

// Helper lookup for names
function getSchoolDisplay(schoolId: string, student?: Student): string {
  const s = student?.directoryRelations?.school
  if (s && (s.id === schoolId || s.schoolCode === schoolId))
    return localized(s.name)
  return (schoolId || '-').replace(/^[A-Za-z0-9_]+\s*[-—]\s*/, '')
}

function getProgramDisplay(programId: string, student?: Student): string {
  const p = student?.directoryRelations?.program
  if (p && (p.id === programId || p.programCode === programId))
    return localized(p.name)
  return (programId || '-').replace(/^[A-Za-z0-9_]+\s*[-—]\s*/, '')
}

function getStudentPlacement(student: Student): PlacementItem | undefined {
  const matches = student.directoryRelations?.placements ?? []
  const selectedCycle = selectedCycleItem.value
  const termId =
    selectedCycle?.academicTermId ??
    (selectedCycleId.value === 'all' ? student.academicTermId : undefined)
  if (termId) {
    return matches.find((placement) => placement.academicTermId === termId)
  }
  return selectedCycleId.value === 'all' && matches.length === 1
    ? matches[0]
    : undefined
}

function getCourseDisplay(student: Student): string {
  // 1. Direct course on student
  const directId =
    selectedCycleId.value === 'all' ? student.courseId : undefined
  if (directId) {
    const c = student.directoryRelations?.course
    if (c && (c.id === directId || c.courseCode === directId))
      return localized(c.name)
    return directId
  }

  // 2. From student's placement
  const placement = getStudentPlacement(student)
  if (placement?.courseId) {
    const c = student.directoryRelations?.course
    if (
      c &&
      (c.id === placement.courseId || c.courseCode === placement.courseId)
    )
      return localized(c.name)
    return placement.courseId
  }

  return selectedCycleId.value === 'all' ? student.course?.trim() || '-' : '-'
}

function getStudentCourseTrack(student: Student): {
  display: string
  color: 'primary' | 'neutral'
  icon: string
} {
  const directId =
    selectedCycleId.value === 'all' ? student.courseId : undefined
  const directCourse = student.directoryRelations?.course
  const c =
    directId &&
    directCourse &&
    (directCourse.id === directId || directCourse.courseCode === directId)
      ? directCourse
      : null
  const placement = getStudentPlacement(student)
  const placementCourse =
    placement?.courseId &&
    directCourse &&
    (directCourse.id === placement.courseId ||
      directCourse.courseCode === placement.courseId)
      ? directCourse
      : null

  const resolvedCourse = c || placementCourse
  const rawCourse =
    selectedCycleId.value === 'all' ? student.course?.trim() || '' : ''

  if (rawCourse) {
    if (
      rawCourse.toLowerCase().includes('coop') ||
      rawCourse.includes('สหกิจ')
    ) {
      return {
        display: 'Cooperative Education',
        color: 'primary',
        icon: 'i-lucide-briefcase'
      }
    } else if (
      rawCourse.toLowerCase().includes('intern') ||
      rawCourse.includes('ฝึกงาน')
    ) {
      return {
        display: 'Internship',
        color: 'neutral',
        icon: 'i-lucide-graduation-cap'
      }
    } else {
      return {
        display: rawCourse,
        color: 'neutral',
        icon: 'i-lucide-graduation-cap'
      }
    }
  } else if (resolvedCourse) {
    const en = resolvedCourse.name?.en || ''
    const th = resolvedCourse.name?.th || ''
    if (en.toLowerCase().includes('coop') || th.includes('สหกิจ')) {
      return {
        display: 'Cooperative Education',
        color: 'primary',
        icon: 'i-lucide-briefcase'
      }
    } else if (en.toLowerCase().includes('intern') || th.includes('ฝึกงาน')) {
      return {
        display: 'Internship',
        color: 'neutral',
        icon: 'i-lucide-graduation-cap'
      }
    } else {
      return {
        display: en || th || '-',
        color: 'neutral',
        icon: 'i-lucide-graduation-cap'
      }
    }
  }

  return {
    display: '-',
    color: 'neutral',
    icon: 'i-lucide-graduation-cap'
  }
}

function getSemesterDisplay(student: Student): string {
  // 1. Direct semester string from student
  if (student.semester) return student.semester

  // 2. From student academicTermId or placement
  const selectedCycle = selectedCycleItem.value
  const termId =
    selectedCycle?.academicTermId ||
    (selectedCycleId.value === 'all'
      ? student.academicTermId || getStudentPlacement(student)?.academicTermId
      : undefined)

  if (termId) {
    if (selectedCycle?.academicTermId === termId) {
      return selectedCycle.academicTerm?.semester ?? '-'
    }
    if (selectedCycleId.value === 'all') {
      const term =
        student.directoryRelations?.term?.id === termId
          ? student.directoryRelations.term
          : getStudentPlacement(student)?.academicTerm
      return term?.semester ?? student.semester ?? '-'
    }
  }

  return '-'
}

function getAcademicYearDisplay(student: Student): string {
  // 1. From academicTermId linked term
  const selectedCycle = selectedCycleItem.value
  const termId =
    selectedCycle?.academicTermId ||
    (selectedCycleId.value === 'all'
      ? student.academicTermId || getStudentPlacement(student)?.academicTermId
      : undefined)

  if (termId) {
    const termYear =
      selectedCycle?.academicTermId === termId
        ? selectedCycle.academicTerm?.academicYear
        : selectedCycleId.value === 'all'
          ? student.directoryRelations?.term?.id === termId
            ? student.directoryRelations.term.academicYear
            : (getStudentPlacement(student)?.academicTerm?.academicYear ??
              student.academicYear)
          : undefined
    if (termYear) {
      const y = Number(termYear)
      return String(y > 2400 ? y : y + 543)
    }
  }

  const explicitYear =
    selectedCycleId.value === 'all' ? Number(student.academicYear) : Number.NaN
  if (Number.isFinite(explicitYear) && explicitYear > 0) {
    return String(explicitYear > 2400 ? explicitYear : explicitYear + 543)
  }

  return '-'
}

// Semester values are stored in Thai; English mode only changes the label.
function semesterLabel(text: string): string {
  if (locale.value !== 'en') return text
  return text
    .replace('ภาคการศึกษาต้น', 'First semester')
    .replace('ภาคการศึกษาปลาย', 'Second semester')
    .replace('ภาคการศึกษาฤดูร้อน', 'Summer term')
    .replace('ภาคการศึกษา', 'Term')
}

function formatSemesterText(rawSemester?: string): string {
  if (!rawSemester || rawSemester === '-') return '-'
  const trimmed = rawSemester.trim()
  const lower = trimmed.toLowerCase()

  if (
    lower === 'first' ||
    lower === '1' ||
    lower === 'ต้น' ||
    trimmed === 'ภาคการศึกษาต้น' ||
    trimmed === 'ภาคการศึกษาที่ 1'
  ) {
    return 'ภาคการศึกษาต้น'
  }

  if (
    lower === 'second' ||
    lower === '2' ||
    lower === 'ปลาย' ||
    trimmed === 'ภาคการศึกษาปลาย' ||
    trimmed === 'ภาคการศึกษาที่ 2'
  ) {
    return 'ภาคการศึกษาปลาย'
  }

  if (
    lower === 'third' ||
    lower === '3' ||
    lower === 'summer' ||
    trimmed.includes('ฤดูร้อน') ||
    trimmed === 'ภาคการศึกษาที่ 3'
  ) {
    return 'ภาคการศึกษาฤดูร้อน'
  }

  if (trimmed.startsWith('1/')) {
    return `ภาคการศึกษาต้น/${trimmed.slice(2)}`
  }
  if (trimmed.startsWith('2/')) {
    return `ภาคการศึกษาปลาย/${trimmed.slice(2)}`
  }
  if (trimmed.startsWith('3/')) {
    return `ภาคการศึกษาฤดูร้อน/${trimmed.slice(2)}`
  }

  if (trimmed.includes('ภาคการศึกษา')) return trimmed
  return `ภาคการศึกษา ${trimmed}`
}

function getStudentName(student?: Student | null): string {
  if (!student) return '-'
  if (typeof student.name === 'string') return student.name || '-'
  return student.name?.th || student.name?.en || '-'
}

function getCompanyDisplay(student: Student): string {
  if (selectedCycleId.value === 'all' && student.company) return student.company
  const placement = getStudentPlacement(student)
  if (placement?.organizationId) {
    const org = placement.organization
    if (org) return localized(org.name)
    return placement.organizationId
  }
  return selectedCycleId.value === 'all' ? student.company || '-' : '-'
}

function getProvinceDisplay(student: Student): string {
  if (selectedCycleId.value === 'all' && student.province)
    return student.province
  const placement = getStudentPlacement(student)
  if (placement?.organizationId) {
    const org = placement.organization
    if (org?.address?.province) return org.address.province
  }
  return selectedCycleId.value === 'all' ? student.province || '-' : '-'
}

function getCompanyAddressDisplay(student: Student): string {
  const directAddress = (student as unknown as { companyAddress?: string })
    .companyAddress
  if (directAddress && !['-', '—'].includes(directAddress.trim())) {
    return directAddress
  }
  const placement = getStudentPlacement(student)
  if (placement?.organizationId) {
    const org = placement.organization
    if (org?.address) {
      const addr =
        org.address.street ||
        org.address.location ||
        (org.address as unknown as { fullAddress?: string }).fullAddress ||
        org.address.province ||
        ''
      if (addr) return addr
    }
  }
  if (student.province && !['-', '—'].includes(student.province.trim())) {
    return student.province
  }
  return '-'
}

// Date time formatter for createdAt and updatedAt
function formatDateTime(isoStr?: string): string {
  if (!isoStr) return '-'
  try {
    const d = new Date(isoStr)
    if (isNaN(d.getTime())) return '-'
    const dateStr = d.toLocaleDateString(dateLocale.value, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
    const timeStr = d.toLocaleTimeString(dateLocale.value, {
      hour: '2-digit',
      minute: '2-digit'
    })
    return t('students.p0P1', { p0: dateStr, p1: timeStr })
  } catch {
    return '-'
  }
}

// Helper: Check student data completeness before sending evaluation email
function checkStudentCompleteness(student?: Student | null): {
  isComplete: boolean
  missingItems: Array<{
    key: 'studentId' | 'company' | 'evaluatorEmail' | 'advisor'
    label: string
  }>
  firstMissing?: {
    key: 'studentId' | 'company' | 'evaluatorEmail' | 'advisor'
    label: string
  }
} {
  if (!student) {
    return { isComplete: false, missingItems: [] }
  }
  const missingItems: Array<{
    key: 'studentId' | 'company' | 'evaluatorEmail' | 'advisor'
    label: string
  }> = []

  // 1. ตรวจรหัสนักศึกษา
  if (!student.studentId?.trim()) {
    missingItems.push({ key: 'studentId', label: t('students.studentId') })
  }

  // 2. ตรวจสถานประกอบการ
  const comp = getCompanyDisplay(student)
  if (!comp || comp === '-' || comp === '—') {
    missingItems.push({ key: 'company', label: t('students.organization') })
  }

  // 3. ตรวจอีเมลผู้ประเมิน
  const email = student.evaluatorEmail?.trim()
  const isValidEmail = Boolean(
    email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  )
  if (!isValidEmail) {
    missingItems.push({
      key: 'evaluatorEmail',
      label: t('students.evaluatorEmail')
    })
  }

  // 4. ตรวจอาจารย์ที่ปรึกษา / ผู้ประสานงาน
  const hasAdvisor = Boolean(
    student.advisorName?.trim() ||
    student.advisorEmail?.trim() ||
    student.siteVisitAdvisorName?.trim() ||
    student.siteVisitAdvisorEmail?.trim()
  )
  if (!hasAdvisor) {
    missingItems.push({ key: 'advisor', label: t('students.advisor') })
  }

  return {
    isComplete: missingItems.length === 0,
    missingItems,
    firstMissing: missingItems[0]
  }
}

// Helper: Student Evaluation Statuses with Granular Data-Check Lifecycle
function getStudentEvaluationStatus(student: Student) {
  const status = student.evaluationStatus

  const placement = getStudentPlacement(student)
  if (status === 'submitted' || placement?.status === 'completed') {
    return {
      code: 'submitted',
      label: t('students.internshipCompleted2'),
      color: 'success' as const,
      icon: 'i-lucide-check-circle-2',
      description: t('students.theEvaluationIsDoneAndThe')
    }
  }
  if (status === 'email_error') {
    return {
      code: 'email_error',
      label: t('students.emailFailed2'),
      color: 'error' as const,
      icon: 'i-lucide-alert-triangle',
      description: t('students.theEvaluationEmailFailedBecauseThe')
    }
  }
  if (status === 'expired') {
    return {
      code: 'expired',
      label: t('students.expired2'),
      color: 'error' as const,
      icon: 'i-lucide-clock-alert',
      description: t('students.theEvaluationRequestHasExpired')
    }
  }
  if (status === 'assignment_ambiguous') {
    return {
      code: 'assignment_ambiguous',
      label: t('students.duplicateAssignment'),
      color: 'warning' as const,
      icon: 'i-lucide-alert-circle',
      description: t('students.duplicateEvaluationAssignmentsWereFound')
    }
  }
  if (status === 'inProgress' || status === 'in_progress') {
    return {
      code: 'in_progress',
      label: t('students.evaluationInProgress2'),
      color: 'warning' as const,
      icon: 'i-lucide-hourglass',
      description: t('students.theEvaluatorIsFillingInThe')
    }
  }
  if (
    status === 'awaiting_response' ||
    status === 'pending' ||
    status === 'reopened'
  ) {
    return {
      code: 'awaiting_response',
      label: t('students.requestSent2'),
      color: 'warning' as const,
      icon: 'i-lucide-mail-check',
      description: t('students.requestEmailSentWaitingForThe')
    }
  }

  // ตรวจสอบความครบถ้วนของข้อมูลก่อนส่งเมล
  const completeness = checkStudentCompleteness(student)
  if (!completeness.isComplete) {
    const missingDesc = completeness.missingItems.map((m) => m.label).join(', ')
    if (completeness.firstMissing?.key === 'studentId') {
      return {
        code: 'missing_student_id',
        label: t('students.noStudentId2'),
        color: 'neutral' as const,
        icon: 'i-lucide-id-card',
        description: t('students.cannotSendTheEvaluationYetMissing', {
          p0: missingDesc
        })
      }
    }
    if (completeness.firstMissing?.key === 'company') {
      return {
        code: 'missing_workplace',
        label: t('students.noOrganization2'),
        color: 'neutral' as const,
        icon: 'i-lucide-building-2',
        description: t('students.cannotSendTheEvaluationYetMissing', {
          p0: missingDesc
        })
      }
    }
    if (completeness.firstMissing?.key === 'evaluatorEmail') {
      return {
        code: 'missing_evaluator_email',
        label: t('students.noEvaluatorEmail2'),
        color: 'neutral' as const,
        icon: 'i-lucide-mail-warning',
        description: t('students.cannotSendTheEvaluationYetMissing', {
          p0: missingDesc
        })
      }
    }
    return {
      code: 'missing_advisor',
      label: t('students.noAdvisor2'),
      color: 'neutral' as const,
      icon: 'i-lucide-user-x',
      description: t('students.cannotSendTheEvaluationYetMissing', {
        p0: missingDesc
      })
    }
  }

  return {
    code: 'ready_to_send',
    label: t('students.readyToSend2'),
    color: 'info' as const,
    icon: 'i-lucide-check-circle',
    description: t('students.allDetailsAreCompleteReadyTo')
  }
}

// Incomplete data warning modal state
const isIncompleteAlertModalOpen = ref(false)
const incompleteWarningStudent = ref<Student | null>(null)
const incompleteMissingItems = ref<Array<{ key: string; label: string }>>([])

function triggerEditFromIncompleteModal() {
  if (!incompleteWarningStudent.value) return
  const st = incompleteWarningStudent.value
  isIncompleteAlertModalOpen.value = false
  openEditStudentModal(st)
}

// Edit Student Modal state
const isEditModalOpen = ref(false)
const isEditSubmitting = ref(false)
const editingStudentId = ref<string>('')

const editForm = ref({
  studentId: '',
  name: '',
  email: '',
  schoolId: '',
  programId: '',
  courseId: '',
  semester: '',
  company: '',
  companyAddress: '',
  province: '',
  evaluatorName: '',
  evaluatorEmail: '',
  advisorName: '',
  advisorEmail: '',
  siteVisitAdvisorName: '',
  siteVisitAdvisorEmail: '',
  academicYear: '' as number | string,
  admissionYear: '' as number | string
})

function setEditSchool(value: string): void {
  if (editForm.value.schoolId !== value) {
    editForm.value.programId = ''
    editForm.value.courseId = ''
  }
  editForm.value.schoolId = value
}

function openEditStudentModal(student: Student) {
  editingStudentId.value = student.id
  editForm.value = {
    studentId: student.studentId,
    name: getStudentName(student),
    email: student.email,
    schoolId: student.schoolId,
    programId: student.programId,
    courseId: student.courseId || '',
    semester: student.semester || '',
    company: student.company || '',
    companyAddress:
      (student as unknown as { companyAddress?: string }).companyAddress || '',
    province: student.province || '',
    evaluatorName: student.evaluatorName || '',
    evaluatorEmail: student.evaluatorEmail || '',
    advisorName: student.advisorName || '',
    advisorEmail: student.advisorEmail || '',
    siteVisitAdvisorName: student.siteVisitAdvisorName || '',
    siteVisitAdvisorEmail: student.siteVisitAdvisorEmail || '',
    academicYear: student.academicYear ?? '',
    admissionYear: student.admissionYear ?? ''
  }
  isEditModalOpen.value = true
}

const editProvinceSelectOptions = computed(() => {
  const base = [...provinceSelectOptions.value]
  if (editForm.value.province && !isProvinceInMaster(editForm.value.province)) {
    base.splice(1, 0, {
      value: editForm.value.province,
      label: t('students.p0Current', { p0: editForm.value.province })
    })
  }
  return base
})

const editSemesterSelectOptions = computed(() => {
  const opts = [
    { value: '', label: t('students.chooseATerm') },
    { value: 'ภาคการศึกษาต้น', label: t('students.term1FirstSemester') },
    { value: 'ภาคการศึกษาปลาย', label: t('students.term2SecondSemester') },
    {
      value: 'ภาคการศึกษาฤดูร้อน',
      label: t('students.term3Summer')
    }
  ]
  if (
    editForm.value.semester &&
    !['ภาคการศึกษาต้น', 'ภาคการศึกษาปลาย', 'ภาคการศึกษาฤดูร้อน'].includes(
      editForm.value.semester
    )
  ) {
    opts.splice(1, 0, {
      value: editForm.value.semester,
      label: semesterLabel(formatSemesterText(editForm.value.semester))
    })
  }
  return opts
})

async function handleEditSubmit() {
  if (!editingStudentId.value) return
  isEditSubmitting.value = true
  try {
    await api(`/students/${editingStudentId.value}`, {
      method: 'PATCH',
      body: {
        name: editForm.value.name.trim(),
        email: editForm.value.email.trim().toLowerCase(),
        schoolId: editForm.value.schoolId,
        programId: editForm.value.programId,
        courseId: editForm.value.courseId || undefined,
        semester: editForm.value.semester || undefined,
        company: editForm.value.company.trim() || undefined,
        companyAddress: editForm.value.companyAddress.trim() || undefined,
        province: editForm.value.province.trim() || undefined,
        evaluatorName: editForm.value.evaluatorName?.trim() || undefined,
        advisorName: editForm.value.advisorName.trim(),
        advisorEmail: editForm.value.advisorEmail.trim().toLowerCase(),
        siteVisitAdvisorName: editForm.value.siteVisitAdvisorName.trim(),
        siteVisitAdvisorEmail: editForm.value.siteVisitAdvisorEmail
          .trim()
          .toLowerCase(),
        evaluatorEmail:
          editForm.value.evaluatorEmail?.trim()?.toLowerCase() || undefined,
        academicYear: optionalYear(editForm.value.academicYear),
        admissionYear: optionalYear(editForm.value.admissionYear)
      }
    })

    toast.add({
      title: t('students.studentUpdated'),
      description: t('students.updatedP0P1', {
        p0: editForm.value.name,
        p1: editForm.value.studentId
      }),
      color: 'success'
    })

    isEditModalOpen.value = false
    await refresh()
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : t('students.couldNotUpdateTheData')
    toast.add({
      title: t('students.updateFailed'),
      description: msg,
      color: 'error'
    })
  } finally {
    isEditSubmitting.value = false
  }
}

function optionalYear(value: number | string): number | undefined {
  if (value === '' || (typeof value === 'string' && value.trim() === '')) {
    return undefined
  }
  const year = Number(value)
  return Number.isInteger(year) ? year : undefined
}

// =========================================================================
// MODAL 1: MANUAL ADD STUDENT (เพิ่มข้อมูลด้วยตัวเอง)
// =========================================================================
const isManualModalOpen = ref(false)
const isManualSubmitting = ref(false)

interface ManualStudentForm {
  studentId: string
  name: string
  email: string
  evaluatorName: string
  evaluatorEmail: string
  advisorName: string
  advisorEmail: string
  schoolId: string
  programId: string
  courseId: string
  academicTermId: string
  company: string
  province: string
  admissionYear?: number
  status: 'active'
}

const manualForm = ref<ManualStudentForm>({
  studentId: '',
  name: '',
  email: '',
  evaluatorName: '',
  evaluatorEmail: '',
  advisorName: '',
  advisorEmail: '',
  schoolId: '',
  programId: '',
  courseId: '',
  academicTermId: '',
  company: '',
  province: '',
  admissionYear: undefined,
  status: 'active'
})

function setManualSchool(value: string): void {
  if (manualForm.value.schoolId !== value) {
    manualForm.value.programId = ''
    manualForm.value.courseId = ''
  }
  manualForm.value.schoolId = value
}

function openManualAddModal() {
  manualForm.value = {
    studentId: '',
    name: '',
    email: '',
    evaluatorName: '',
    evaluatorEmail: '',
    advisorName: '',
    advisorEmail: '',
    schoolId: '',
    programId: '',
    courseId: '',
    academicTermId: '',
    company: '',
    province: '',
    admissionYear: undefined,
    status: 'active'
  }
  isManualModalOpen.value = true
}

async function handleManualAddSubmit() {
  if (
    !manualForm.value.studentId.trim() ||
    !manualForm.value.name.trim() ||
    !manualForm.value.email.trim() ||
    !manualForm.value.schoolId ||
    !manualForm.value.programId
  ) {
    toast.add({
      title: t('students.pleaseFillInAllFields'),
      description: t('students.pleaseEnterTheStudentIdFull'),
      color: 'error'
    })
    return
  }

  isManualSubmitting.value = true
  try {
    await api('/students', {
      method: 'POST',
      body: {
        studentId: manualForm.value.studentId.trim(),
        name: manualForm.value.name.trim(),
        email: manualForm.value.email.trim().toLowerCase(),
        evaluatorName: manualForm.value.evaluatorName.trim() || undefined,
        evaluatorEmail:
          manualForm.value.evaluatorEmail.trim().toLowerCase() || undefined,
        // Invitations require an advisor, so it can be given when the record is created.
        advisorName: manualForm.value.advisorName.trim() || undefined,
        advisorEmail:
          manualForm.value.advisorEmail.trim().toLowerCase() || undefined,
        schoolId: manualForm.value.schoolId,
        programId: manualForm.value.programId,
        courseId: manualForm.value.courseId || undefined,
        academicTermId: manualForm.value.academicTermId || undefined,
        company: manualForm.value.company.trim() || undefined,
        province: manualForm.value.province.trim() || undefined,
        admissionYear: manualForm.value.admissionYear
          ? Number(manualForm.value.admissionYear)
          : undefined,
        status: manualForm.value.status
      }
    })

    toast.add({
      title: t('students.studentAdded'),
      description: t('students.addedP0P1', {
        p0: manualForm.value.name,
        p1: manualForm.value.studentId
      }),
      color: 'success'
    })

    isManualModalOpen.value = false
    await refresh()
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : t('students.couldNotSaveTheStudent')
    toast.add({
      title: t('students.couldNotAddTheStudent'),
      description: msg,
      color: 'error'
    })
  } finally {
    isManualSubmitting.value = false
  }
}

// =========================================================================
// MODAL 2: EXCEL IMPORT (นำเข้าข้อมูลผ่านไฟล์ Excel)
// =========================================================================
const isExcelModalOpen = ref(false)
const importMode = ref<'students' | 'contacts'>('students')
const contactImportTermId = ref('')
const isExcelImporting = ref(false)
const importPreviewError = ref('')
const parsedRows = ref<ParsedStudentRow[]>([])
const selectedFileName = ref<string>('')
const studentImportBatchId = ref<string | null>(null)
const importQuestionFields = ref<string[]>([])
const importSkippedSheets = ref<{ name: string; rows: number }[]>([])
const IMPORT_ISSUE_TEXT: Record<string, string> = {
  DUPLICATE_SOURCE_EMAIL: t('students.thisStudentEmailAppearsMoreThan'),
  DUPLICATE_SOURCE_ID: t('students.thisStudentIdAppearsMoreThan'),
  INVALID_EMAIL: t('students.theStudentEmailIsInvalidOr'),
  INVALID_EVALUATOR_EMAIL: t('students.theEvaluatorEmailIsInvalid'),
  INVALID_CONTACT_EMAIL: t('students.theContactEmailIsInvalid'),
  INVALID_STUDENT_ID: t('students.theStudentIdIsInvalid'),
  INVALID_ACADEMIC_YEAR: t('students.theAcademicYearIsInvalid'),
  INVALID_ADMISSION_YEAR: t('students.theAdmissionYearIsInvalid'),
  NAME_REQUIRED: t('students.noStudentName'),
  SCHOOL_REQUIRED: t('students.noSchoolInTheFile'),
  SCHOOL_NOT_FOUND: t('students.thisSchoolIsNotInThe'),
  PROGRAM_REQUIRED: t('students.noProgramInTheFile'),
  PROGRAM_NOT_FOUND: t('students.thisProgramIsNotInThe'),
  ACADEMIC_TERM_YEAR_REQUIRED: t('students.anAcademicYearIsNeededTo'),
  CONTACT_VALUE_TOO_LONG: t('students.theContactDetailsAreTooLong'),
  STUDENT_NOT_FOUND_IN_SCOPE: t('students.thisStudentIdIsNotIn'),
  CONTACT_TERM_MISMATCH: t('students.theTermInTheFileDoes')
}
function importIssueText(
  issue: { code: string; message: string },
  student?: ParsedStudentRow['student']
): string {
  if (issue.code === 'SCHOOL_NOT_FOUND' && student?.schoolReference) {
    return t('students.schoolP0WasNotFoundCheck', {
      p0: student.schoolReference
    })
  }
  if (issue.code === 'PROGRAM_NOT_FOUND' && student?.programReference) {
    return t('students.programP0WasNotFoundIn', {
      p0: student.programReference
    })
  }
  return IMPORT_ISSUE_TEXT[issue.code] ?? issue.message
}
const importCommitKeys = ref<Record<string, string>>({})
const excelPreviewPage = ref(1)
const excelPreviewPageSize = ref<number>(5)
const importProgress = ref({
  current: 0,
  total: 0,
  status: 'idle' as
    'idle' | 'previewing' | 'committing' | 'completed' | 'error',
  summary: {
    total: 0,
    creates: 0,
    updates: 0,
    unchanged: 0,
    invalid: 0
  }
})
const sortedParsedRows = computed(() =>
  [...parsedRows.value].sort(
    (a, b) => Number(a.issues.length === 0) - Number(b.issues.length === 0)
  )
)

const selectedImportCount = computed(
  () =>
    parsedRows.value.filter(
      (row) =>
        row.selected &&
        row.issues.length === 0 &&
        row.status === 'pending' &&
        (row.action === 'create' || row.action === 'update')
    ).length
)

function cleanFileNameDisplay(name: string): string {
  if (!name) return ''
  if (/[\u00C0-\u00FFðò¸£¥âàµ\ufffd]/.test(name)) {
    try {
      const fixed = decodeURIComponent(escape(name))
      if (fixed && !/[\u00C0-\u00FFðò¸£¥âàµ\ufffd]/.test(fixed)) return fixed
    } catch {
      // ignore
    }
    return ''
  }
  return name
}

function clearExcelImportState() {
  importPreviewError.value = ''
  parsedRows.value = []
  selectedFileName.value = ''
  studentImportBatchId.value = null
  importQuestionFields.value = []
  importSkippedSheets.value = []
  importCommitKeys.value = {}
  excelPreviewPage.value = 1
  excelPreviewPageSize.value = 5
  importProgress.value = {
    current: 0,
    total: 0,
    status: 'idle',
    summary: { total: 0, creates: 0, updates: 0, unchanged: 0, invalid: 0 }
  }
  if (import.meta.client) {
    sessionStorage.removeItem('student-import-batch-id')
  }
}

function openExcelImportModal() {
  if (studentImportBatchId.value) {
    isExcelModalOpen.value = true
    return
  }
  clearExcelImportState()
  isExcelModalOpen.value = true
}

// Download Excel Template for Students
function downloadStudentExcelTemplate() {
  const ws = XLSX.utils.aoa_to_sheet([
    [
      'รหัสนักศึกษา (studentId)',
      'ชื่อ-นามสกุล (name)',
      'อีเมลนักศึกษา (email)',
      'รหัสสำนักวิชา (schoolCode)',
      'รหัสหลักสูตร (programCode)',
      'รหัสวิชา (courseCode)',
      'ภาคการศึกษา (semester)',
      'ปีการศึกษา (academicYear)',
      'สถานประกอบการ (company)',
      'ที่อยู่สถานประกอบการ (companyAddress)',
      'จังหวัด (province)',
      'ปีที่เข้าศึกษา (admissionYear)',
      'ชื่อผู้ประเมิน (evaluatorName)',
      'อีเมลผู้ประเมิน (evaluatorEmail)',
      'ชื่ออาจารย์ผู้ประสานงาน (advisorName)',
      'อีเมลอาจารย์ผู้ประสานงาน (advisorEmail)',
      'ชื่ออาจารย์นิเทศ (siteVisitAdvisorName)',
      'อีเมลอาจารย์นิเทศ (siteVisitAdvisorEmail)'
    ]
  ])
  // Set column widths
  ws['!cols'] = [
    { wch: 22 }, // studentId
    { wch: 28 }, // name
    { wch: 32 }, // email
    { wch: 18 }, // schoolCode
    { wch: 18 }, // programCode
    { wch: 18 }, // courseCode
    { wch: 18 }, // semester
    { wch: 20 }, // academicYear
    { wch: 30 }, // company
    { wch: 35 }, // companyAddress
    { wch: 20 }, // province
    { wch: 18 }, // admissionYear
    { wch: 28 }, // evaluatorName
    { wch: 32 }, // evaluatorEmail
    { wch: 28 }, // advisorName
    { wch: 32 }, // advisorEmail
    { wch: 28 }, // siteVisitAdvisorName
    { wch: 32 } // siteVisitAdvisorEmail
  ]

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Student_Template')
  XLSX.writeFile(wb, 'MFU_Internship_Student_Template.xlsx')

  toast.add({
    title: t('students.templateDownloaded'),
    description: t('students.mfuInternshipStudentTemplateXlsxHas'),
    color: 'success'
  })
}

// The backend owns workbook parsing, reference resolution, diffing, and commit.
function applyStudentImportBatch(batch: StudentImportBatchResponse) {
  importMode.value = batch.mode ?? 'students'
  contactImportTermId.value = batch.academicTermId ?? ''
  studentImportBatchId.value = batch.batchId
  importQuestionFields.value = [...batch.questionFieldsDetected]
  importSkippedSheets.value = (batch.skippedSheets ?? []).map((sheet) => ({
    ...sheet
  }))
  if (import.meta.client) {
    if (batch.status === 'committed') {
      sessionStorage.removeItem('student-import-batch-id')
    } else {
      sessionStorage.setItem('student-import-batch-id', batch.batchId)
    }
  }
  parsedRows.value = batch.items.map((row) => ({
    ...row,
    selected:
      row.status === 'pending' &&
      (row.action === 'create' || row.action === 'update')
  }))
  importProgress.value = {
    current: batch.summary?.committed ?? 0,
    total: batch.summary?.total ?? batch.items.length,
    status: batch.status === 'committed' ? 'completed' : 'previewing',
    summary: {
      total: batch.summary?.total ?? batch.items.length,
      creates: batch.summary?.creates ?? 0,
      updates: batch.summary?.updates ?? 0,
      unchanged: batch.summary?.unchanged ?? 0,
      invalid: batch.summary?.invalid ?? 0
    }
  }
  excelPreviewPage.value = 1
}

async function resumeStudentImport() {
  const batchId = sessionStorage.getItem('student-import-batch-id')
  if (!batchId) return
  try {
    const batch = await api<StudentImportBatchResponse>(
      `/students/imports/${batchId}`
    )
    applyStudentImportBatch(batch)
    if (batch.status === 'preview') {
      selectedFileName.value = cleanFileNameDisplay(batch.sourceName)
      isExcelModalOpen.value = true
    }
  } catch {
    sessionStorage.removeItem('student-import-batch-id')
  }
}

onMounted(() => {
  void resumeStudentImport()
})

function importFieldLabel(field: string): string {
  const labels: Readonly<Record<string, string>> = {
    name: t('students.fullName'),
    'name.th': t('students.thaiName'),
    'name.en': t('students.englishName'),
    email: t('students.email'),
    personalEmail: t('students.personalEmail'),
    schoolId: t('students.school'),
    programId: t('students.program'),
    schoolReference: t('students.schoolNameCodeFromTheFile'),
    programReference: t('students.programNameCodeFromTheFile'),
    course: t('students.course'),
    courseId: t('students.courseCode'),
    academicTermId: t('students.term'),
    semester: t('students.term'),
    academicYear: t('students.academicYear'),
    admissionYear: t('students.admissionYear'),
    company: t('students.organization'),
    evaluatorName: t('students.organizationEvaluatorName'),
    evaluatorEmail: t('students.organizationEvaluatorEmail'),
    advisorName: t('students.coordinatingAdvisor'),
    advisorEmail: t('students.coordinatingAdvisorEmail'),
    siteVisitAdvisorName: t('students.supervisingAdvisor'),
    siteVisitAdvisorEmail: t('students.supervisingAdvisorEmail'),
    province: t('students.province')
  }
  return labels[field] ?? field
}

function importDiffValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).join(' / ')
  }
  return String(value)
}

function importErrorMessage(error: unknown): string {
  if (
    error &&
    typeof error === 'object' &&
    'data' in error &&
    error.data &&
    typeof error.data === 'object' &&
    'error' in error.data &&
    error.data.error &&
    typeof error.data.error === 'object'
  ) {
    const detail = error.data.error
    const messages: Record<string, string> = {
      WORKBOOK_NO_STUDENT_ROWS: t('students.noStudentRowsFoundFillIn'),
      WORKBOOK_INVALID: t('students.couldNotReadTheFileChoose'),
      WORKBOOK_ROW_LIMIT_EXCEEDED: t('students.theFileHasMoreThan1'),
      WORKBOOK_SHEET_LIMIT_EXCEEDED: t('students.theFileHasMoreThan20'),
      WORKBOOK_COLUMN_LIMIT_EXCEEDED: t('students.theFileHasMoreThan200')
    }
    if (
      'code' in detail &&
      typeof detail.code === 'string' &&
      messages[detail.code]
    ) {
      return messages[detail.code]!
    }
    if ('message' in detail && typeof detail.message === 'string')
      return detail.message
  }
  if (error instanceof Error) {
    if (
      error.message.includes('Failed to fetch') ||
      error.message.includes('AUTHENTICATION_REQUIRED')
    ) {
      return t('students.yourSessionExpiredOrTheConnection')
    }
    return error.message
  }
  return t('students.importError')
}

async function processExcelFile(file: File) {
  importPreviewError.value = ''
  selectedFileName.value = file.name
  parsedRows.value = []
  studentImportBatchId.value = null
  importQuestionFields.value = []
  importSkippedSheets.value = []
  importCommitKeys.value = {}
  isExcelImporting.value = true

  try {
    const form = new FormData()
    form.append('file', file)
    const query = contactImportTermId.value
      ? `?academicTermId=${encodeURIComponent(contactImportTermId.value)}`
      : ''
    const batch = await api<StudentImportBatchResponse>(
      `/students/import-preview${query}`,
      { method: 'POST', body: form }
    )
    applyStudentImportBatch(batch)
  } catch (error: unknown) {
    importPreviewError.value = importErrorMessage(error)
  } finally {
    isExcelImporting.value = false
  }
}

async function handleExcelFileUpload(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    await processExcelFile(file)
  } finally {
    input.value = ''
  }
}

async function handleExcelFileDrop(event: DragEvent) {
  if (isExcelImporting.value) return
  const file = event.dataTransfer?.files?.[0]
  if (file) await processExcelFile(file)
}

async function handleExecuteExcelImport() {
  const batchId = studentImportBatchId.value
  const decisions = parsedRows.value
    .filter(
      (row) =>
        row.selected &&
        row.issues.length === 0 &&
        row.status === 'pending' &&
        (row.action === 'create' || row.action === 'update')
    )
    .map((row) => ({
      rowId: row.id,
      action: row.action as 'create' | 'update'
    }))

  if (!batchId || decisions.length === 0) {
    toast.add({
      title: t('students.nothingToImport'),
      description: t('students.thisFileHasNoNewOr'),
      color: 'warning'
    })
    return
  }

  isExcelImporting.value = true
  importProgress.value.status = 'committing'
  importProgress.value.total = decisions.length
  importProgress.value.current = 0
  let committedCount = 0
  let commitError: string | null = null

  try {
    for (let offset = 0; offset < decisions.length; offset += 100) {
      const chunk = decisions.slice(offset, offset + 100)
      const keySlot = `${batchId}:${chunk.map((item) => `${item.rowId}:${item.action}`).join(',')}`
      const idempotencyKey =
        importCommitKeys.value[keySlot] ?? crypto.randomUUID()
      importCommitKeys.value[keySlot] = idempotencyKey

      try {
        await api(`/students/imports/${batchId}/commit`, {
          method: 'POST',
          headers: { 'idempotency-key': idempotencyKey },
          body: { decisions: chunk }
        })
        committedCount += chunk.length
        importProgress.value.current = Math.min(
          committedCount,
          decisions.length
        )
      } catch (error: unknown) {
        commitError = importErrorMessage(error)
        break
      }
    }

    const updatedBatch = await api<StudentImportBatchResponse>(
      `/students/imports/${batchId}`
    )
    applyStudentImportBatch(updatedBatch)
    importProgress.value.total = decisions.length
    if (committedCount > 0) await refresh()

    if (commitError) {
      importProgress.value.status = 'error'
      toast.add({
        title:
          committedCount > 0
            ? t('students.partlyImported')
            : t('students.importFailed'),
        description: t('students.p0ImportedP1', {
          p0: committedCount,
          p1: commitError
        }),
        color: committedCount > 0 ? 'warning' : 'error'
      })
      return
    }

    importProgress.value.status = 'completed'
    importProgress.value.current = committedCount
    await refresh()
  } catch (error: unknown) {
    importProgress.value.status = 'error'
    toast.add({
      title: t('students.couldNotCheckTheImportStatus'),
      description: importErrorMessage(error),
      color: 'error'
    })
  } finally {
    isExcelImporting.value = false
  }
}

// =========================================================================

// MULTI-SELECT & BULK ACTIONS
// =========================================================================
const selectedStudentIds = ref<string[]>([])
const isBulkUpdating = ref(false)
const isSelectingAll = ref(false)
const selectedStudentsCache = ref<Map<string, Student>>(new Map())

const isAllSelected = computed(() => {
  const items = data.value?.items ?? []
  if (items.length === 0) return false
  return items.every((s) => selectedStudentIds.value.includes(s.id))
})

const isSomeSelected = computed(() => {
  const items = data.value?.items ?? []
  if (items.length === 0) return false
  const count = items.filter((s) =>
    selectedStudentIds.value.includes(s.id)
  ).length
  return count > 0 && count < items.length
})

const isAllMatchingSelected = computed(() => {
  const total = data.value?.meta?.total ?? 0
  return total > 0 && selectedStudentIds.value.length === total
})

function toggleSelectAll() {
  const items = data.value?.items ?? []
  if (isAllSelected.value) {
    selectedStudentIds.value = selectedStudentIds.value.filter(
      (id) => !items.some((s) => s.id === id)
    )
  } else {
    const newIds = new Set(selectedStudentIds.value)
    items.forEach((s) => {
      newIds.add(s.id)
      selectedStudentsCache.value.set(s.id, s)
    })
    selectedStudentIds.value = Array.from(newIds)
  }
}

function toggleSelectStudent(id: string) {
  const idx = selectedStudentIds.value.indexOf(id)
  if (idx > -1) {
    selectedStudentIds.value.splice(idx, 1)
  } else {
    selectedStudentIds.value.push(id)
    const st = data.value?.items?.find((s) => s.id === id)
    if (st) selectedStudentsCache.value.set(id, st)
  }
}

function clearSelection() {
  selectedStudentIds.value = []
  selectedStudentsCache.value.clear()
}

async function selectAllMatchingStudents() {
  if (isSelectingAll.value) return
  isSelectingAll.value = true
  try {
    const total = data.value?.meta?.total ?? 0
    if (total === 0) return

    const allItems: Student[] = []
    let currentPage = 1
    const fetchPageSize = 500

    while (allItems.length < total) {
      const res = await api<StudentPage>('/students', {
        query: {
          page: currentPage,
          pageSize: fetchPageSize,
          search: search.value || undefined,
          schoolId:
            selectedSchool.value !== 'all' ? selectedSchool.value : undefined,
          programId:
            selectedProgram.value !== 'all' ? selectedProgram.value : undefined,
          academicYear:
            selectedAcademicYear.value !== 'all'
              ? Number(selectedAcademicYear.value)
              : undefined,
          evaluationStatus:
            selectedEvaluationStatus.value !== 'all'
              ? selectedEvaluationStatus.value
              : undefined
        }
      })
      const items = res?.items ?? []
      allItems.push(...items)
      if (
        items.length < fetchPageSize ||
        allItems.length >= (res?.meta?.total ?? total)
      ) {
        break
      }
      currentPage++
    }

    for (const s of allItems) {
      selectedStudentsCache.value.set(s.id, s)
    }

    selectedStudentIds.value = allItems.map((s) => s.id)
    toast.add({
      title: t('students.allSelected'),
      description: t('students.selectedAllP0Students', {
        p0: selectedStudentIds.value.length
      }),
      color: 'success'
    })
  } catch (err: unknown) {
    toast.add({
      title: t('students.couldNotSelectAll'),
      description:
        err instanceof Error
          ? err.message
          : t('students.couldNotFetchAllRecords'),
      color: 'error'
    })
  } finally {
    isSelectingAll.value = false
  }
}

async function getSelectedStudents(): Promise<Student[]> {
  const map = new Map<string, Student>()
  for (const s of data.value?.items ?? []) {
    map.set(s.id, s)
  }
  for (const [id, s] of selectedStudentsCache.value.entries()) {
    map.set(id, s)
  }

  const missingIds = selectedStudentIds.value.filter((id) => !map.has(id))
  if (missingIds.length > 0) {
    try {
      let pageNum = 1
      while (true) {
        const res = await api<StudentPage>('/students', {
          query: {
            page: pageNum,
            pageSize: 500,
            search: search.value || undefined,
            schoolId:
              selectedSchool.value !== 'all' ? selectedSchool.value : undefined,
            programId:
              selectedProgram.value !== 'all'
                ? selectedProgram.value
                : undefined,
            academicYear:
              selectedAcademicYear.value !== 'all'
                ? Number(selectedAcademicYear.value)
                : undefined,
            evaluationStatus:
              selectedEvaluationStatus.value !== 'all'
                ? selectedEvaluationStatus.value
                : undefined
          }
        })
        const items = res?.items ?? []
        for (const s of items) {
          map.set(s.id, s)
          selectedStudentsCache.value.set(s.id, s)
        }
        if (items.length < 500 || pageNum * 500 >= (res?.meta?.total ?? 0)) {
          break
        }
        pageNum++
      }
    } catch (e) {
      console.error('Failed to fetch full student details for bulk action', e)
    }
  }

  return selectedStudentIds.value
    .map((id) => map.get(id))
    .filter((s): s is Student => Boolean(s))
}

async function handleBulkDelete() {
  if (selectedStudentIds.value.length === 0) return
  if (
    !confirm(
      t('students.deleteTheP0SelectedStudents', {
        p0: selectedStudentIds.value.length
      })
    )
  )
    return
  isBulkUpdating.value = true
  try {
    const results = await Promise.allSettled(
      selectedStudentIds.value.map((id) =>
        api(`/students/${id}`, {
          method: 'DELETE'
        })
      )
    )
    const rejected = results.filter((r) => r.status === 'rejected')
    if (rejected.length === 0) {
      toast.add({
        title: t('students.deleted'),
        description: t('students.theSelectedStudentsWereDeleted'),
        color: 'success'
      })
    } else if (rejected.length < results.length) {
      toast.add({
        title: t('students.partlyDeleted'),
        description: t('students.deletedP0P1CouldNotBe', {
          p0: results.length - rejected.length,
          p1: rejected.length
        }),
        color: 'warning'
      })
    } else {
      toast.add({
        title: t('students.somethingWentWrong'),
        description: t('students.couldNotDeleteTheStudentsThey'),
        color: 'error'
      })
    }
    clearSelection()
    await refresh()
  } catch {
    toast.add({
      title: t('students.somethingWentWrong'),
      description: t('students.someStudentsCouldNotBeDeleted'),
      color: 'error'
    })
  } finally {
    isBulkUpdating.value = false
  }
}

async function handleBulkExport() {
  const selectedList = await getSelectedStudents()
  if (selectedList.length === 0) return

  const exportData = selectedList.map((s) => ({
    รหัสนักศึกษา: s.studentId,
    'ชื่อ-นามสกุล': getStudentName(s),
    'อีเมลนักศึกษา (Student Email)': s.email,
    สำนักวิชา: getSchoolDisplay(s.schoolId, s),
    หลักสูตร: getProgramDisplay(s.programId, s),
    ปีการศึกษา: getAcademicYearDisplay(s),
    ภาคการศึกษา: getSemesterDisplay(s),
    รายวิชา: getCourseDisplay(s),
    สถานประกอบการ: getCompanyDisplay(s),
    ผู้ประเมิน: s.evaluatorName || '-',
    อีเมลผู้ประเมิน: s.evaluatorEmail || '-',
    จังหวัด: getProvinceDisplay(s),
    สถานะการประเมิน: getStudentEvaluationStatus(s).label,
    สถานะบัญชี: s.status
  }))

  const ws = XLSX.utils.json_to_sheet(exportData)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Selected_Students')
  XLSX.writeFile(wb, `MFU_Students_Selected_${Date.now()}.xlsx`)

  toast.add({
    title: t('students.exported'),
    description: t('students.exportedP0SelectedStudentsToExcel', {
      p0: selectedList.length
    }),
    color: 'success'
  })
}

// Actions Menu for Each Student Row
const completionStudent = ref<Student | null>(null)
const completionPlacement = ref<{
  id: string
  revision: number
  startsAt: string
  endsAt: string
} | null>(null)
const completionEndsAt = ref('')
const completionReason = ref('')
const completingPlacement = ref(false)
const completionError = ref('')

async function _openPlacementCompletion(student: Student): Promise<void> {
  completionStudent.value = student
  completionPlacement.value = null
  completionError.value = ''
  completionReason.value = ''
  completionEndsAt.value = formatBangkokDateTimeInput(new Date())
  try {
    const response = await api<
      PaginatedItems<{
        id: string
        revision: number
        startsAt: string
        endsAt: string
        academicTermId: string
      }>
    >('/placements', {
      query: { studentId: student.id, status: 'active', page: 1, pageSize: 100 }
    })
    const candidates = response.items.filter(
      (item) =>
        item.academicTermId === getStudentPlacement(student)?.academicTermId
    )
    if (
      candidates.length !== 1 ||
      !candidates[0] ||
      response.meta.total > 100
    ) {
      completionError.value = t('students.thereIsNotExactlyOneActive')
      return
    }
    completionPlacement.value = candidates[0]
  } catch {
    completionError.value = t('students.couldNotLoadTheInternshipClose')
  }
}

async function completePlacement(): Promise<void> {
  const placement = completionPlacement.value
  const actualEndsAt = bangkokDateTimeInputToIso(completionEndsAt.value)
  if (
    !placement ||
    !actualEndsAt ||
    !completionReason.value.trim() ||
    completingPlacement.value
  )
    return
  completingPlacement.value = true
  completionError.value = ''
  try {
    await api(`/placements/${placement.id}/complete`, {
      method: 'POST',
      body: {
        expectedRevision: placement.revision,
        actualEndsAt,
        reason: completionReason.value.trim()
      }
    })
    completionStudent.value = null
    toast.add({
      title: t('students.internshipCompleted2'),
      description: t('students.theActualEndDateAndAudit'),
      color: 'success'
    })
    await refresh()
  } catch (error: unknown) {
    const data = (
      error as { data?: { code?: string; error?: { code?: string } } } | null
    )?.data
    const code = data?.error?.code ?? data?.code
    completionError.value =
      code === 'PLACEMENT_COMPLETION_DATE_INVALID'
        ? t('students.theEndDateMustBeAfter')
        : code === 'PLACEMENT_CHANGED'
          ? t('students.theInternshipDataChangedCloseThe')
          : code === 'PLACEMENT_EVALUATIONS_INCOMPLETE'
            ? t('students.notEveryFinalEvaluationIsSubmitted')
            : t('students.couldNotCompleteTheInternshipCheck')
  } finally {
    completingPlacement.value = false
  }
}

function getStudentMenuItems(student: Student) {
  return [
    [
      {
        label: t('students.sendEvaluationEmail'),
        icon: 'i-lucide-mail',
        onSelect: () => openSendEmailModal(student)
      }
    ],
    [
      {
        label: t('students.edit'),
        icon: 'i-lucide-pencil',
        onSelect: () => openEditStudentModal(student)
      }
    ],
    [
      {
        label: t('students.delete'),
        icon: 'i-lucide-trash-2',
        color: 'error' as const,
        onSelect: () => handleDeleteStudent(student)
      }
    ]
  ]
}

async function copyStudentId(id: string): Promise<void> {
  if (!import.meta.client) return

  try {
    await navigator.clipboard.writeText(id)
    toast.add({
      title: t('students.studentIdCopied'),
      description: t('students.copiedP0', { p0: id }),
      color: 'success',
      icon: 'i-lucide-check'
    })
  } catch {
    toast.add({
      title: t('students.couldNotCopyTheStudentId'),
      description: t('students.pleaseCopyTheStudentIdManually'),
      color: 'error'
    })
  }
}

async function handleDeleteStudent(student: Student) {
  if (
    !confirm(
      t('students.deleteTheStudentP0P1', {
        p0: getStudentName(student),
        p1: student.studentId
      })
    )
  )
    return
  const studentIdentifier = student.id || student.studentId
  try {
    await api(`/students/${studentIdentifier}`, {
      method: 'DELETE'
    })
    toast.add({
      title: t('students.deleted'),
      description: t('students.deletedP0', { p0: getStudentName(student) }),
      color: 'success'
    })
    selectedStudentIds.value = selectedStudentIds.value.filter(
      (id) => id !== student.id && id !== studentIdentifier
    )
    await refresh()
  } catch (error: unknown) {
    const failure = error as {
      data?: { code?: string; message?: { code?: string } }
      response?: { _data?: { code?: string } }
      message?: string
    }
    const errorCode =
      failure?.data?.code ||
      failure?.response?._data?.code ||
      failure?.data?.message?.code ||
      failure?.message
    let description = t('students.couldNotDeleteTheStudent')
    if (errorCode === 'STUDENT_HAS_OPEN_PLACEMENT') {
      description = t('students.cannotDeleteTheStudentHasAn')
    } else if (errorCode === 'STUDENT_STATUS_CHANGED') {
      description = t('students.theStudentSStatusChangedPlease')
    }
    toast.add({
      title: t('students.actionFailed'),
      description,
      color: 'error'
    })
  }
}

// =========================================================================
// MODAL 4: SEND EVALUATION EMAIL (ส่งอีเมลแบบประเมินให้นักศึกษา)
// =========================================================================
const isSendEmailModalOpen = ref(false)
const sendModalStudent = ref<Student | null>(null)
const selectedCompetencySet = ref<CompetencySetItem | null>(null)
const selectedCompetencyVersion = ref<CompetencyVersionItem | null>(null)
const isLoadingFormVersion = ref(false)
const isSendingEvaluationEmail = ref(false)
const sendInvitationIdempotencyKey = ref('')

const sendEmailForm = ref({
  recipientEmail: '',
  evaluatorName: '',
  deadlineDays: 30,
  notes: ''
})

const sendEmailSuccessData = ref<{
  success: boolean
  status:
    | 'queued'
    | 'processing'
    | 'completed'
    | 'partial'
    | 'sent'
    | 'failed'
    | 'uncertain'
  assignmentId: string
  invitationId: string
  campaignId: string
  deliveryId: string
  invitationUrl: string
  recipientEmail: string
  studentName: string
  deadlineAt: string
  pin?: string
  error?: string
} | null>(null)

// Modal Mode: 'single' | 'bulk'
const sendEmailModalMode = ref<'single' | 'bulk'>('single')
const bulkModalStudents = ref<Student[]>([])
const bulkStudentEvaluators = ref<
  Record<string, { email: string; name: string }>
>({})
const bulkCommonEmail = ref('')
const bulkCommonEvaluator = ref('')
const bulkSendProgress = ref<{
  current: number
  total: number
  successCount: number
  failedCount: number
  currentStudentName: string
}>({
  current: 0,
  total: 0,
  successCount: 0,
  failedCount: 0,
  currentStudentName: ''
})

interface BulkSendResultItem {
  studentId: string
  studentCode: string
  studentName: string
  email: string
  evaluatorName: string
  company: string
  success: boolean
  invitationUrl?: string
  error?: string
  pin?: string
}

const bulkSendSuccessData = ref<{
  totalSent: number
  failedCount: number
  items: BulkSendResultItem[]
} | null>(null)

interface SystemEmailTemplateItem {
  id: string
  code: string
  name: string
  description: string
  subject: string
  html: string
  text: string
  placeholders: string[]
  versionId: string
  versionNumber: number
  updatedAt: string
}

const systemEmailTemplate = ref<SystemEmailTemplateItem | null>(null)
const isLoadingEmailTemplate = ref(false)
const emailPreviewTab = ref<'design' | 'text'>('design')

async function fetchEvaluationEmailTemplate() {
  isLoadingEmailTemplate.value = true
  try {
    const res = await api<SystemEmailTemplateItem[]>('/email-templates/system')
    if (Array.isArray(res)) {
      const match = res.find((t) => t.code === 'evaluation_request')
      systemEmailTemplate.value = match || res[0] || null
    }
  } catch (err) {
    console.error('Failed to load system email template:', err)
  } finally {
    isLoadingEmailTemplate.value = false
  }
}

function renderPlaceholders(str: string): string {
  if (!str) return ''
  const student = sendModalStudent.value
  const studentName =
    (student ? getStudentName(student) : '') || t('students.noStudentName2')
  const studentId = student?.studentId || t('students.noStudentId3')
  const companyName = student?.company || t('students.noOrganization3')
  const evaluatorName =
    (sendEmailModalMode.value === 'bulk' && student
      ? bulkStudentEvaluators.value[student.id]?.name?.trim()
      : sendEmailForm.value.evaluatorName?.trim()) || 'ท่านที่นับถือ'

  const termInfo = student?.directoryRelations?.term
  const deadlineDaysNum = Number(sendEmailForm.value.deadlineDays)
  const deadlineText =
    Number.isFinite(deadlineDaysNum) && deadlineDaysNum > 0
      ? new Date(Date.now() + deadlineDaysNum * 86_400_000).toLocaleDateString(
          'th-TH',
          {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            timeZone: 'Asia/Bangkok'
          }
        )
      : '-'

  const values: Record<string, string> = {
    student_name: studentName,
    student_id: studentId,
    company_name: companyName,
    evaluator_name: evaluatorName,
    academic_term: formatAcademicTerm(
      student?.semester ?? termInfo?.semester,
      student?.academicYear ?? termInfo?.academicYear
    ),
    internship_period: formatInternshipPeriod(
      student?.internshipStartsAt,
      student?.internshipEndsAt
    ),
    deadline: deadlineText,
    pin: t('students.thePinIsCreatedWhenThe'),
    invitation_url: t('students.theLinkIsCreatedWhenThe')
  }

  return str.replace(/{{\s*([a-z_]+)\s*}}/g, (_, key: string) => {
    return values[key] ?? `{{${key}}}`
  })
}

const previewSubject = computed(() => {
  if (!systemEmailTemplate.value?.subject) {
    return t('students.noInvitationTemplateCouldBeLoaded')
  }
  return renderPlaceholders(systemEmailTemplate.value.subject)
})

const previewHtml = computed(() => {
  if (!systemEmailTemplate.value?.html) {
    return ''
  }
  return renderPlaceholders(systemEmailTemplate.value.html)
})

const previewEmailDocument = computed(() =>
  createSandboxedEmailPreviewDocument(previewHtml.value)
)

const previewText = computed(() => {
  if (!systemEmailTemplate.value?.text) {
    return ''
  }
  return renderPlaceholders(systemEmailTemplate.value.text)
})

function applyBulkEmailToAll() {
  if (!bulkCommonEmail.value.trim()) return
  bulkModalStudents.value.forEach((st) => {
    const entry = bulkStudentEvaluators.value[st.id]
    if (entry) {
      entry.email = bulkCommonEmail.value.trim()
    }
  })
  toast.add({
    title: t('students.emailAppliedToEveryone'),
    description: t('students.setTheEmailToP0For', {
      p0: bulkCommonEmail.value,
      p1: bulkModalStudents.value.length
    }),
    color: 'success'
  })
}

function applyBulkEvaluatorToAll() {
  if (!bulkCommonEvaluator.value.trim()) return
  bulkModalStudents.value.forEach((st) => {
    const entry = bulkStudentEvaluators.value[st.id]
    if (entry) {
      entry.name = bulkCommonEvaluator.value.trim()
    }
  })
  toast.add({
    title: t('students.evaluatorNameAppliedToEveryone'),
    description: t('students.setTheEvaluatorNameToP0', {
      p0: bulkCommonEvaluator.value
    }),
    color: 'success'
  })
}

async function openSendEmailModal(student: Student) {
  const completeness = checkStudentCompleteness(student)
  if (!completeness.isComplete) {
    incompleteWarningStudent.value = student
    incompleteMissingItems.value = completeness.missingItems
    isIncompleteAlertModalOpen.value = true
    return
  }

  sendEmailModalMode.value = 'single'
  sendModalStudent.value = student
  bulkModalStudents.value = [student]
  sendEmailSuccessData.value = null
  bulkSendSuccessData.value = null
  isSendingEvaluationEmail.value = false
  sendInvitationIdempotencyKey.value = crypto.randomUUID()

  sendEmailForm.value = {
    recipientEmail: student.evaluatorEmail || '',
    evaluatorName: student.evaluatorName || '',
    deadlineDays: 30,
    notes: ''
  }

  await fetchEvaluationEmailTemplate()

  const firstForm = activeCompetencyForms.value[0]
  if (firstForm) {
    await selectCompetencyForm(firstForm)
  } else {
    selectedCompetencySet.value = null
    selectedCompetencyVersion.value = null
  }

  isSendEmailModalOpen.value = true
}

async function openBulkSendEmailModal() {
  const selectedList = await getSelectedStudents()
  if (selectedList.length === 0) return

  const readyStudents = selectedList.filter(
    (s) => checkStudentCompleteness(s).isComplete
  )
  const incompleteStudents = selectedList.filter(
    (s) => !checkStudentCompleteness(s).isComplete
  )

  if (readyStudents.length === 0) {
    toast.add({
      title: t('students.cannotSendTheEvaluation'),
      description: t('students.allP0SelectedStudentsHaveIncomplete', {
        p0: selectedList.length
      }),
      color: 'warning'
    })
    return
  }

  if (incompleteStudents.length > 0) {
    toast.add({
      title: t('students.onlyCompleteRecordsKept'),
      description: t('students.p0StudentsHaveIncompleteDetailsOnly', {
        p0: incompleteStudents.length,
        p1: readyStudents.length
      }),
      color: 'info'
    })
  }

  const first = readyStudents[0]
  if (!first) return

  if (readyStudents.length === 1) {
    await openSendEmailModal(first)
    return
  }

  sendEmailModalMode.value = 'bulk'
  bulkModalStudents.value = [...readyStudents]
  sendModalStudent.value = first
  sendEmailSuccessData.value = null
  bulkSendSuccessData.value = null
  isSendingEvaluationEmail.value = false

  const evaluators: Record<string, { email: string; name: string }> = {}
  readyStudents.forEach((st) => {
    evaluators[st.id] = {
      email: st.evaluatorEmail || '',
      name: st.evaluatorName || ''
    }
  })
  bulkStudentEvaluators.value = evaluators
  bulkCommonEmail.value = ''
  bulkCommonEvaluator.value = ''

  sendEmailForm.value = {
    recipientEmail: '',
    evaluatorName: '',
    deadlineDays: 30,
    notes: ''
  }

  await fetchEvaluationEmailTemplate()

  const firstForm = activeCompetencyForms.value[0]
  if (firstForm) {
    await selectCompetencyForm(firstForm)
  } else {
    selectedCompetencySet.value = null
    selectedCompetencyVersion.value = null
  }

  isSendEmailModalOpen.value = true
}

async function selectCompetencyForm(form: CompetencySetItem) {
  selectedCompetencySet.value = form
  isLoadingFormVersion.value = true
  try {
    const res = await api<
      CompetencyVersionItem[] | { items: CompetencyVersionItem[] }
    >(`/competency-sets/${form.id}/versions`)
    const list = Array.isArray(res) ? res : res?.items || []
    const published = list.find((v) => v.status === 'published')
    selectedCompetencyVersion.value = published || null
  } catch {
    selectedCompetencyVersion.value = null
  } finally {
    isLoadingFormVersion.value = false
  }
}

async function handleSendEvaluationEmailSubmit() {
  if (!sendModalStudent.value || !selectedCompetencySet.value) return
  if (!sendEmailForm.value.recipientEmail.trim()) {
    toast.add({
      title: t('students.pleaseEnterTheEvaluatorEmail'),
      description: t('students.enterTheEmailOfTheEvaluator'),
      color: 'warning'
    })
    return
  }

  isSendingEvaluationEmail.value = true
  const startTime = Date.now()
  try {
    const result = await api<{
      success: boolean
      status:
        | 'queued'
        | 'processing'
        | 'completed'
        | 'partial'
        | 'sent'
        | 'failed'
        | 'uncertain'
      assignmentId: string
      invitationId: string
      campaignId: string
      deliveryId: string
      invitationUrl: string
      recipientEmail: string
      studentName: string
      deadlineAt: string
      pin?: string
      error?: string
    }>('/campaigns/send-student-invitation', {
      method: 'POST',
      headers: { 'idempotency-key': sendInvitationIdempotencyKey.value },
      body: {
        studentId: sendModalStudent.value.id,
        competencySetId: selectedCompetencySet.value.id,
        recipientEmail: sendEmailForm.value.recipientEmail.trim(),
        ...(sendEmailForm.value.evaluatorName?.trim()
          ? { evaluatorName: sendEmailForm.value.evaluatorName.trim() }
          : {}),
        deadlineDays: Number(sendEmailForm.value.deadlineDays),
        ...(sendEmailForm.value.notes?.trim()
          ? { notes: sendEmailForm.value.notes.trim() }
          : {})
      }
    })

    const safeInvitationPath = toSafeInvitationPath(result.invitationUrl)
    const fullInvitationUrl = safeInvitationPath
      ? import.meta.client
        ? `${window.location.origin}${safeInvitationPath}`
        : safeInvitationPath
      : result.invitationUrl || ''

    result.invitationUrl = fullInvitationUrl

    // Ensure loading animation is visible for at least 800ms before showing success state
    const elapsed = Date.now() - startTime
    if (elapsed < 800) {
      await new Promise((resolve) => setTimeout(resolve, 800 - elapsed))
    }

    sendEmailSuccessData.value = result
    const isSent = result.status === 'sent' || result.status === 'completed'
    const isFailed =
      result.status === 'failed' ||
      (!result.success && result.status !== 'queued')

    if (isSent) {
      toast.add({
        title: t('students.invitationSent'),
        description: t('students.sentToP0CheckTheDelivery', {
          p0: result.recipientEmail
        }),
        color: 'success',
        icon: 'i-lucide-check-circle-2'
      })
    } else if (isFailed) {
      const errDetail = result.error || t('students.theSmtpServerDidNotRespond')
      toast.add({
        title: t('students.invitationCreatedEmailNotSent'),
        description: t('students.couldNotEmailP0P1Check', {
          p0: result.recipientEmail,
          p1: errDetail
        }),
        color: 'warning',
        icon: 'i-lucide-alert-triangle'
      })
    } else {
      toast.add({
        title: t('students.invitationQueued'),
        description: t('students.queuedForP0FollowTheDelivery', {
          p0: result.recipientEmail
        }),
        color: 'info',
        icon: 'i-lucide-clock'
      })
    }
    if (!safeInvitationPath) {
      toast.add({
        title: t('students.invitationLinkHidden'),
        description: t('students.theQueueEntryWasCreatedBut'),
        color: 'warning'
      })
    }
    await refresh()
  } catch (err: unknown) {
    const msg =
      friendlyApiMessage(err, messageLocale.value) ??
      (err instanceof Error
        ? err.message
        : t('students.couldNotSendTheEvaluationEmail'))
    toast.add({
      title: t('students.emailFailed3'),
      description: t('students.p0CheckTheDeliveryStatusBefore', { p0: msg }),
      color: 'error'
    })
  } finally {
    isSendingEvaluationEmail.value = false
  }
}

async function handleBulkSendEvaluationEmailSubmit() {
  if (bulkModalStudents.value.length === 0 || !selectedCompetencySet.value)
    return

  const invalid = bulkModalStudents.value.filter((st) => {
    const ev = bulkStudentEvaluators.value[st.id]
    return !ev?.email?.trim()
  })
  if (invalid.length > 0) {
    toast.add({
      title: t('students.pleaseEnterEveryEvaluatorEmail'),
      description: t('students.p0StudentsStillHaveNoEvaluator', {
        p0: invalid.length
      }),
      color: 'warning'
    })
    return
  }

  isSendingEvaluationEmail.value = true
  const total = bulkModalStudents.value.length
  bulkSendProgress.value = {
    current: 0,
    total,
    successCount: 0,
    failedCount: 0,
    currentStudentName: ''
  }

  const itemsResults: BulkSendResultItem[] = []

  for (let i = 0; i < bulkModalStudents.value.length; i++) {
    const st = bulkModalStudents.value[i]
    if (!st) continue
    const ev = bulkStudentEvaluators.value[st.id] ?? { email: '', name: '' }
    bulkSendProgress.value.current = i + 1
    bulkSendProgress.value.currentStudentName = `${getStudentName(st)} (${st.studentId})`

    try {
      const idempotencyKey = crypto.randomUUID()
      const res = await api<{
        success: boolean
        status:
          | 'queued'
          | 'processing'
          | 'completed'
          | 'partial'
          | 'sent'
          | 'failed'
          | 'uncertain'
        assignmentId: string
        invitationId: string
        invitationUrl: string
        recipientEmail: string
        studentName: string
        deadlineAt: string
        pin?: string
        error?: string
      }>('/campaigns/send-student-invitation', {
        method: 'POST',
        headers: { 'idempotency-key': idempotencyKey },
        body: {
          studentId: st.id,
          competencySetId: selectedCompetencySet.value.id,
          recipientEmail: ev.email.trim(),
          ...(ev.name?.trim() ? { evaluatorName: ev.name.trim() } : {}),
          deadlineDays: Number(sendEmailForm.value.deadlineDays),
          ...(sendEmailForm.value.notes?.trim()
            ? { notes: sendEmailForm.value.notes.trim() }
            : {})
        }
      })

      const finalUrl = toSafeInvitationPath(res.invitationUrl) ?? ''
      const fullUrl =
        finalUrl && import.meta.client
          ? `${window.location.origin}${finalUrl}`
          : finalUrl

      const isDelivered =
        res.status !== 'failed' && (res.success || res.status === 'queued')
      if (isDelivered) {
        bulkSendProgress.value.successCount++
      } else {
        bulkSendProgress.value.failedCount++
      }
      itemsResults.push({
        studentId: st.id,
        studentCode: st.studentId,
        studentName: getStudentName(st),
        email: ev.email.trim(),
        evaluatorName: ev.name.trim(),
        company: st.company || '-',
        success: isDelivered,
        invitationUrl: fullUrl,
        pin: res.pin,
        ...(!isDelivered
          ? { error: res.error || t('students.emailFailed3') }
          : {})
      })
    } catch (err: unknown) {
      bulkSendProgress.value.failedCount++
      const msg =
        friendlyApiMessage(err, messageLocale.value) ??
        (err instanceof Error ? err.message : t('students.failed'))
      itemsResults.push({
        studentId: st.id,
        studentCode: st.studentId,
        studentName: getStudentName(st),
        email: ev.email.trim(),
        evaluatorName: ev.name.trim(),
        company: st.company || '-',
        success: false,
        error: msg
      })
    }
  }

  bulkSendSuccessData.value = {
    totalSent: bulkSendProgress.value.successCount,
    failedCount: bulkSendProgress.value.failedCount,
    items: itemsResults
  }

  isSendingEvaluationEmail.value = false
  await refresh()
  clearSelection()

  if (bulkSendProgress.value.successCount > 0) {
    toast.add({
      title: t('students.evaluationEmailsSent'),
      description:
        bulkSendProgress.value.failedCount > 0
          ? t('students.p0SentP1Failed', {
              p0: bulkSendProgress.value.successCount,
              p1: bulkSendProgress.value.failedCount
            })
          : t('students.p0Sent', { p0: bulkSendProgress.value.successCount }),
      color: bulkSendProgress.value.failedCount > 0 ? 'warning' : 'success'
    })
  } else {
    toast.add({
      title: t('students.emailError'),
      description: t('students.couldNotSendEmailPleaseTry'),
      color: 'error'
    })
  }
}

function copyInvitationLink(url?: string) {
  const targetUrl = url || sendEmailSuccessData.value?.invitationUrl
  if (!targetUrl) return
  if (import.meta.client) {
    const safePath = toSafeInvitationPath(targetUrl)
    if (!safePath) {
      toast.add({
        title: t('students.couldNotCopyTheLink'),
        description: t('students.theInvitationLinkFailedTheSafety'),
        color: 'error'
      })
      return
    }
    void navigator.clipboard.writeText(
      new URL(safePath, window.location.origin).href
    )
    toast.add({
      title: t('students.linkCopied'),
      description: t('students.theEvaluationLinkWasCopied'),
      color: 'success'
    })
  }
}

function copyPin(pin?: string) {
  if (!pin || !import.meta.client) return
  void navigator.clipboard.writeText(pin)
  toast.add({
    title: t('students.pinCopied'),
    description: t('students.the16DigitPinWasCopied'),
    color: 'success'
  })
}

function finishAndCloseSendModal() {
  isSendEmailModalOpen.value = false
  sendEmailSuccessData.value = null
  bulkSendSuccessData.value = null
  isSendingEvaluationEmail.value = false
}

function handleModalBackdropClick() {
  if (isSendingEvaluationEmail.value) return
  finishAndCloseSendModal()
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header Section with Action Buttons -->
    <header
      class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <p class="mfu-eyebrow">{{ $t('students.membersAndProgramScope') }}</p>
        <h1 class="mt-2 text-3xl font-bold text-highlighted">
          {{ $t('students.students2') }}
        </h1>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <UBadge
          :label="$t('students.p0Items', { p0: data?.meta.total ?? 0 })"
          size="lg"
          variant="soft"
          class="font-mono text-sm"
        />

        <!-- Action 1: Excel Import Button -->
        <UButton
          color="neutral"
          icon="i-lucide-file-spreadsheet"
          :label="$t('students.importFromExcel')"
          size="md"
          variant="outline"
          @click="openExcelImportModal"
        />

        <!-- Action 2: Manual Add Button -->
        <UButton
          color="primary"
          icon="i-lucide-user-plus"
          :label="$t('students.addManually')"
          size="md"
          @click="openManualAddModal"
        />
      </div>
    </header>

    <!-- Search and Filter Card (Functional Multi-Filter) -->
    <div
      class="rounded-xl border border-default bg-default p-4 shadow-sm space-y-3"
    >
      <div
        class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3"
      >
        <!-- 1. ตัวกรองสำนักวิชา -->
        <div class="space-y-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-school" class="size-3.5 text-primary" />
            {{ $t('students.school') }}
          </label>
          <PaginatedLookupSelect
            v-model="selectedSchool"
            api-path="/academic/schools"
            id-query-param="schoolIds"
            :label="$t('students.school')"
            :empty-label="$t('students.allSchools')"
            empty-value="all"
          />
        </div>

        <!-- 2. ตัวกรองสาขาวิชา/หลักสูตร -->
        <div class="space-y-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-book-open" class="size-3.5 text-primary" />
            {{ $t('students.program2') }}
          </label>
          <PaginatedLookupSelect
            v-model="selectedProgram"
            api-path="/academic/programs"
            id-query-param="programIds"
            :label="$t('students.program2')"
            :empty-label="$t('students.allPrograms')"
            empty-value="all"
            :query="
              selectedSchool !== 'all' ? { schoolId: selectedSchool } : {}
            "
          />
        </div>

        <!-- 3. ตัวกรองปีการศึกษา -->
        <div class="space-y-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-calendar" class="size-3.5 text-primary" />
            {{ $t('students.academicYear') }}
          </label>
          <SearchableSelect
            v-model="selectedAcademicYear"
            :options="academicYearFilterOptions"
            :search-placeholder="$t('students.searchAcademicYears')"
            :aria-label="$t('students.academicYear')"
          />
        </div>

        <!-- 4. ตัวกรองสถานะการประเมิน -->
        <div class="space-y-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-activity" class="size-3.5 text-primary" />
            {{ $t('students.evaluationStatus') }}
          </label>
          <SearchableSelect
            v-model="selectedEvaluationStatus"
            :options="evaluationStatusFilterOptions"
            :search-placeholder="$t('students.searchStatuses')"
            :aria-label="$t('students.evaluationStatus')"
          />
        </div>

        <!-- 5. ช่องค้นหาด่วน -->
        <div class="space-y-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-search" class="size-3.5 text-primary" />
            {{ $t('students.searchStudents') }}
          </label>
          <div class="relative">
            <input
              v-model="search"
              type="text"
              :placeholder="$t('students.studentIdNameEmailCompany')"
              class="w-full rounded-lg border border-default bg-default pl-8 pr-8 py-2 text-xs text-highlighted focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <UIcon
              name="i-lucide-search"
              class="size-4 text-muted absolute left-2.5 top-2.5 pointer-events-none"
            />
            <button
              v-if="search"
              type="button"
              class="absolute right-2.5 top-2.5 text-muted hover:text-highlighted cursor-pointer"
              @click="search = ''"
            >
              <UIcon name="i-lucide-x" class="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      <!-- แถบสรุปจำนวนที่พบ และปุ่มล้างตัวกรอง -->
      <div
        class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-default/70 text-xs text-muted"
      >
        <div class="flex items-center gap-3">
          <span
            >{{ $t('students.showing') }}
            <strong>{{ data?.items?.length ?? 0 }}</strong>
            {{ $t('students.of') }} {{ data?.meta?.total ?? 0 }}
            {{ $t('students.inTotal') }}</span
          >
          <UButton
            v-if="(data?.meta?.total ?? 0) > 0"
            size="xs"
            color="primary"
            variant="ghost"
            icon="i-lucide-check-square"
            :loading="isSelectingAll"
            :label="
              isAllMatchingSelected
                ? $t('students.clearSelection')
                : $t('students.selectAllP0', { p0: data?.meta?.total ?? 0 })
            "
            class="cursor-pointer"
            @click="
              isAllMatchingSelected
                ? clearSelection()
                : selectAllMatchingStudents()
            "
          />
        </div>

        <button
          v-if="
            selectedSchool !== 'all' ||
            selectedProgram !== 'all' ||
            selectedAcademicYear !== 'all' ||
            selectedEvaluationStatus !== 'all' ||
            search
          "
          type="button"
          class="text-primary hover:underline flex items-center gap-1 font-medium cursor-pointer"
          @click="resetFilters"
        >
          <UIcon name="i-lucide-rotate-ccw" class="size-3" />
          {{ $t('students.clearAllFilters') }}
        </button>
      </div>
    </div>

    <div
      v-if="referenceDataError"
      class="flex flex-col gap-2 sm:flex-row sm:items-center"
      role="alert"
    >
      <UAlert
        class="flex-1"
        color="warning"
        icon="i-lucide-circle-alert"
        :title="$t('students.someReferenceDataDidNotLoad')"
        :description="$t('students.filtersAndStudentDetailsMayBe')"
        variant="soft"
      />
      <UButton
        color="neutral"
        icon="i-lucide-refresh-cw"
        :label="$t('students.reloadReferenceData')"
        :loading="referenceDataPending"
        :disabled="referenceDataPending"
        @click="retryReferenceData"
      />
    </div>

    <UAlert
      v-if="error"
      color="error"
      icon="i-lucide-circle-alert"
      :title="$t('students.couldNotLoadStudents')"
      variant="soft"
    />

    <!-- Bulk Action Toolbar (appears when items are selected) -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 -translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-2"
    >
      <div
        v-if="selectedStudentIds.length > 0"
        class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 shadow-md"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span
            class="grid size-7 place-items-center rounded-lg bg-primary text-inverted text-xs font-bold"
          >
            {{ selectedStudentIds.length }}
          </span>
          <span class="text-xs font-semibold text-highlighted">
            <template v-if="isAllMatchingSelected">
              {{ $t('students.selectAll') }} {{ selectedStudentIds.length }}
              {{ $t('students.selected') }}
            </template>
            <template v-else>
              {{ $t('students.selected2') }} {{ selectedStudentIds.length }}
              {{ $t('students.items') }}
              <span
                v-if="selectedStudentIds.length < (data?.meta?.total ?? 0)"
                class="text-muted font-normal"
              >
                {{ $t('students.onThisPage') }}
              </span>
            </template>
          </span>

          <!-- ปุ่มเลือกทั้งหมดตามภาพ -->
          <UButton
            v-if="
              !isAllMatchingSelected &&
              (data?.meta?.total ?? 0) > selectedStudentIds.length
            "
            size="xs"
            color="primary"
            variant="solid"
            icon="i-lucide-check-check"
            :loading="isSelectingAll"
            :label="$t('students.selectAllP02', { p0: data?.meta?.total ?? 0 })"
            class="ml-1 cursor-pointer font-medium"
            @click="selectAllMatchingStudents"
          />

          <button
            type="button"
            class="text-xs text-muted hover:text-highlighted underline ml-2 cursor-pointer"
            @click="clearSelection"
          >
            {{ $t('students.clearSelection2') }}
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <UButton
            color="primary"
            icon="i-lucide-mail"
            :label="$t('students.sendEvaluationEmail')"
            size="xs"
            variant="subtle"
            @click="openBulkSendEmailModal"
          />
          <UButton
            color="primary"
            icon="i-lucide-download"
            :label="$t('students.exportToExcel')"
            size="xs"
            variant="outline"
            @click="handleBulkExport"
          />
          <UButton
            color="error"
            icon="i-lucide-trash-2"
            :label="$t('students.deleteSelected')"
            size="xs"
            variant="ghost"
            :loading="isBulkUpdating"
            @click="handleBulkDelete"
          />
        </div>
      </div>
    </Transition>

    <!-- Students Data Table -->
    <div
      class="rounded-xl border border-default bg-default overflow-hidden shadow-sm"
    >
      <div class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead
            class="border-b border-default bg-muted/40 font-semibold text-highlighted"
          >
            <tr>
              <th scope="col" class="py-3 px-4 w-10 text-center">
                <input
                  type="checkbox"
                  :checked="isAllSelected || isAllMatchingSelected"
                  :indeterminate="
                    isSomeSelected && !isAllSelected && !isAllMatchingSelected
                  "
                  class="size-4 rounded border-default text-primary focus:ring-primary/20 cursor-pointer"
                  @change="toggleSelectAll"
                />
              </th>
              <th scope="col" class="py-3 px-4 min-w-[200px]">
                {{ $t('students.student') }}
              </th>
              <th scope="col" class="py-3 px-4 min-w-[200px]">
                {{ $t('students.schoolProgramCourse') }}
              </th>
              <th scope="col" class="py-3 px-4 min-w-[120px]">
                {{ $t('students.yearTerm') }}
              </th>
              <th scope="col" class="py-3 px-4 min-w-[210px]">
                {{ $t('students.organizationEvaluator') }}
              </th>
              <th scope="col" class="py-3 px-4 min-w-[220px]">
                {{ $t('students.advisorCoordinator') }}
              </th>
              <th scope="col" class="py-3 px-4 min-w-[140px]">
                {{ $t('students.evaluation') }}
              </th>
              <th scope="col" class="py-3 px-4 min-w-[150px] whitespace-nowrap">
                {{ $t('students.updatedCreated') }}
              </th>
              <th
                scope="col"
                class="py-3 px-4 w-16 text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-muted"
              >
                {{ $t('students.actions') }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="student in data?.items"
              :key="student.id"
              class="hover:bg-muted/30 transition-colors group"
              :class="{
                'bg-primary/[0.04] dark:bg-primary/[0.08]':
                  selectedStudentIds.includes(student.id)
              }"
            >
              <!-- 1. Multi-select checkbox -->
              <td class="py-3 px-4 text-center" @click.stop>
                <input
                  type="checkbox"
                  :checked="selectedStudentIds.includes(student.id)"
                  class="size-4 rounded border-default text-primary focus:ring-primary/20 cursor-pointer"
                  @change="toggleSelectStudent(student.id)"
                />
              </td>

              <!-- 2. ข้อมูลนักศึกษา -->
              <td class="py-3 px-4">
                <div class="space-y-0.5">
                  <div class="flex items-center gap-1.5">
                    <span class="font-mono font-bold text-primary text-xs">
                      {{ student.studentId }}
                    </span>
                    <button
                      type="button"
                      :title="$t('students.copyStudentId')"
                      class="text-muted hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      @click.stop="copyStudentId(student.studentId)"
                    >
                      <UIcon name="i-lucide-copy" class="size-3" />
                    </button>
                  </div>
                  <p class="font-semibold text-highlighted text-xs">
                    {{ getStudentName(student) }}
                  </p>
                  <p class="text-[11px] text-muted/80 font-mono">
                    {{ student.email }}
                  </p>
                </div>
              </td>

              <!-- 3. สำนักวิชา / สาขาวิชา / รายวิชา -->
              <td class="py-3 px-4">
                <div class="space-y-1">
                  <div>
                    <p
                      class="font-medium text-highlighted text-xs leading-snug"
                    >
                      {{ getSchoolDisplay(student.schoolId, student) }}
                    </p>
                    <p class="text-[11px] text-muted leading-snug">
                      {{ getProgramDisplay(student.programId, student) }}
                    </p>
                  </div>
                  <p class="pt-0.5 text-[11px] text-muted leading-snug">
                    {{ getStudentCourseTrack(student).display }}
                  </p>
                </div>
              </td>

              <!-- 4. ปี / ภาคเรียน -->
              <td class="py-3 px-4">
                <div class="space-y-1">
                  <span
                    class="font-mono text-xs font-medium text-highlighted block"
                  >
                    {{ $t('students.year') }}
                    {{ getAcademicYearDisplay(student) }}
                  </span>
                  <p class="text-[11px] text-muted">
                    {{
                      semesterLabel(
                        formatSemesterText(getSemesterDisplay(student))
                      )
                    }}
                  </p>
                </div>
              </td>

              <!-- 5. สถานประกอบการ / ผู้ประเมิน -->
              <td class="py-3 px-4">
                <div class="space-y-1">
                  <p class="font-medium text-highlighted text-xs leading-snug">
                    {{ getCompanyDisplay(student) }}
                  </p>

                  <!-- ผู้ประเมินสถานประกอบการ & อีเมล -->
                  <StudentContactsSummary :student="student" mode="evaluator" />

                  <!-- ที่ตั้งบริษัท / สาขา / จังหวัด -->
                  <p
                    v-if="getCompanyAddressDisplay(student) !== '-'"
                    class="text-[11px] text-muted font-normal leading-tight break-words"
                  >
                    {{ getCompanyAddressDisplay(student) }}
                  </p>
                </div>
              </td>

              <!-- 6. อาจารย์ที่ปรึกษา / ผู้ประสานงาน -->
              <td class="py-3 px-4">
                <StudentContactsSummary :student="student" mode="advisors" />
              </td>

              <!-- 7. สถานะประเมิน -->
              <td class="py-3 px-4">
                <div class="space-y-1">
                  <UBadge
                    :color="getStudentEvaluationStatus(student).color"
                    size="xs"
                    variant="subtle"
                    class="font-semibold flex items-center gap-1 w-fit"
                    :title="getStudentEvaluationStatus(student).description"
                  >
                    <UIcon
                      :name="getStudentEvaluationStatus(student).icon"
                      class="size-3 shrink-0"
                    />
                    <span>{{ getStudentEvaluationStatus(student).label }}</span>
                  </UBadge>
                </div>
              </td>

              <!-- 8. อัปเดตล่าสุด / วันที่สร้าง -->
              <td class="py-3 px-4 text-xs whitespace-nowrap">
                <span
                  class="block font-medium text-highlighted"
                  :title="$t('students.lastUpdated')"
                >
                  {{ formatDateTime(student.updatedAt) }}
                </span>
                <span
                  class="block text-[11px] text-muted mt-0.5"
                  :title="$t('students.created')"
                >
                  {{ $t('students.created2') }}
                  {{ formatDateTime(student.createdAt) }}
                </span>
              </td>

              <!-- 9. จัดการ (stays reachable while the wide table scrolls on narrow screens) -->
              <td
                class="py-3 px-4 text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-default"
                @click.stop
              >
                <div class="flex items-center justify-end">
                  <UDropdownMenu
                    :items="getStudentMenuItems(student)"
                    :content="{ align: 'end' }"
                  >
                    <UButton
                      :aria-label="$t('students.studentActions')"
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

            <tr v-if="!pending && !data?.items.length">
              <td class="py-12 text-center text-muted" colspan="9">
                <div class="flex flex-col items-center justify-center gap-2">
                  <UIcon name="i-lucide-users" class="size-8 text-muted" />
                  <p class="text-sm font-semibold text-highlighted">
                    {{ $t('students.noStudentsMatchTheFilters') }}
                  </p>
                  <p class="text-xs text-muted">
                    {{ $t('students.clickImportFromExcelOrAdd') }}
                  </p>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <AppPagination
        v-model:page="page"
        v-model:page-size="pageSize"
        :total="data?.meta?.total ?? 0"
        :items-name="$t('students.students')"
      />
    </div>

    <!-- ================================================================= -->
    <!-- MODAL 1: MANUAL ADD STUDENT (เพิ่มข้อมูลด้วยตัวเอง)                -->
    <!-- ================================================================= -->
    <AppModal
      v-if="isManualModalOpen"
      :open="true"
      :title="$t('students.addAStudentManually')"
      :ui="{
        content:
          'w-[calc(100%-2rem)] max-w-5xl lg:max-w-6xl xl:max-w-7xl max-h-[calc(100dvh-2rem)] overflow-y-auto'
      }"
      @update:open="
        ($event) => {
          if (!$event) {
            isManualModalOpen = false
          }
        }
      "
    >
      <div
        class="w-full max-w-5xl lg:max-w-6xl xl:max-w-7xl rounded-2xl sm:rounded-3xl border border-default bg-default p-6 sm:p-8 shadow-2xl space-y-6 max-h-[92vh] overflow-y-auto"
        @click.stop
      >
        <div
          class="flex items-center justify-between border-b border-default pb-4"
        >
          <div class="flex items-center gap-3">
            <span
              class="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20"
            >
              <UIcon name="i-lucide-user-plus" class="size-6" />
            </span>
            <div>
              <h2 class="text-xl font-bold text-highlighted tracking-tight">
                {{ $t('students.addAStudentManually') }}
              </h2>
              <p class="text-xs sm:text-sm text-muted mt-0.5">
                {{ $t('students.enterTheStudentSchoolProgramAnd') }}
              </p>
            </div>
          </div>
          <UButton
            :aria-label="$t('students.close')"
            color="neutral"
            icon="i-lucide-x"
            size="sm"
            variant="ghost"
            @click="isManualModalOpen = false"
          />
        </div>

        <form class="space-y-6" @submit.prevent="handleManualAddSubmit">
          <!-- 2 Columns Grid -->
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <!-- คอลัมน์ที่ 1: ข้อมูลหลักสูตรและการฝึกงาน -->
            <div
              class="rounded-2xl border border-default/70 bg-muted/15 dark:bg-muted/10 p-5 sm:p-6 space-y-4 shadow-sm"
            >
              <div
                class="flex items-center gap-2.5 pb-3 border-b border-default text-xs font-bold uppercase tracking-wider text-primary"
              >
                <UIcon
                  name="i-lucide-briefcase"
                  class="size-4.5 text-primary"
                />
                <span>{{ $t('students.programAndInternship') }}</span>
              </div>

              <!-- School Selection -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.school') }}
                  <span class="text-rose-500">*</span>
                </label>
                <PaginatedLookupSelect
                  :model-value="manualForm.schoolId"
                  api-path="/academic/schools"
                  id-query-param="schoolIds"
                  :label="$t('students.school')"
                  :empty-label="$t('students.chooseASchool')"
                  required
                  control-class="h-11 rounded-xl text-sm focus:border-primary focus:ring-2 focus:ring-primary/20"
                  @update:model-value="setManualSchool"
                />
              </div>

              <!-- Program Selection -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.program2') }}
                  <span class="text-rose-500">*</span>
                </label>
                <PaginatedLookupSelect
                  v-model="manualForm.programId"
                  api-path="/academic/programs"
                  id-query-param="programIds"
                  :label="$t('students.program2')"
                  :empty-label="$t('students.chooseAProgram')"
                  :query="
                    manualForm.schoolId ? { schoolId: manualForm.schoolId } : {}
                  "
                  required
                  control-class="h-11 rounded-xl text-sm focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <!-- Course Selection (Full Width) -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.internshipCourse') }}
                </label>
                <PaginatedLookupSelect
                  v-model="manualForm.courseId"
                  api-path="/academic/courses"
                  id-query-param="courseIds"
                  :label="$t('students.internshipCourse')"
                  :empty-label="$t('students.noCourse')"
                  :query="
                    manualForm.programId
                      ? { programId: manualForm.programId }
                      : {}
                  "
                  control-class="h-11 rounded-xl text-sm focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <!-- Academic Term & Province Selection (2-Column Subgrid) -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    class="block text-xs font-semibold text-highlighted mb-1.5"
                  >
                    {{ $t('students.internshipTerm') }}
                  </label>
                  <PaginatedLookupSelect
                    v-model="manualForm.academicTermId"
                    api-path="/academic/terms"
                    id-query-param="termIds"
                    :label="$t('students.internshipTerm')"
                    :empty-label="$t('students.noInternshipTerm')"
                    control-class="h-11 rounded-xl text-sm focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div>
                  <label
                    class="block text-xs font-semibold text-highlighted mb-1.5"
                  >
                    {{ $t('students.province2') }}
                  </label>
                  <SearchableSelect
                    v-model="manualForm.province"
                    :options="provinceSelectOptions"
                    control-class="h-11 rounded-xl text-sm"
                    :search-placeholder="$t('students.searchProvinces')"
                    :placeholder="$t('students.noneChooseAProvince')"
                  />
                </div>
              </div>

              <!-- Company Selection (Full Width) -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.organization2') }}
                </label>
                <UInput
                  v-model="manualForm.company"
                  :placeholder="$t('students.eGDigitalSolutionsCoLtd')"
                  size="lg"
                  class="w-full"
                  icon="i-lucide-building-2"
                />
              </div>
            </div>

            <!-- คอลัมน์ที่ 2: ข้อมูลส่วนตัวและสถานะ -->
            <div
              class="rounded-2xl border border-default/70 bg-muted/15 dark:bg-muted/10 p-5 sm:p-6 space-y-4 shadow-sm"
            >
              <div
                class="flex items-center gap-2.5 pb-3 border-b border-default text-xs font-bold uppercase tracking-wider text-primary"
              >
                <UIcon name="i-lucide-user" class="size-4.5 text-primary" />
                <span>{{ $t('students.personalDetailsAndStatus') }}</span>
              </div>

              <!-- Student ID -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.studentId') }}
                  <span class="text-rose-500">*</span>
                </label>
                <UInput
                  v-model="manualForm.studentId"
                  :placeholder="$t('students.eG6631503016')"
                  size="lg"
                  class="w-full font-mono"
                  icon="i-lucide-id-card"
                  required
                />
              </div>

              <!-- Student Name -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.fullName') }}
                  <span class="text-rose-500">*</span>
                </label>
                <UInput
                  v-model="manualForm.name"
                  :placeholder="$t('students.eGKittisakPhatthana')"
                  size="lg"
                  class="w-full"
                  required
                />
              </div>

              <!-- Email: เมลนักศึกษาอยู่ข้างบน -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.studentEmailLamduanMail') }}
                  <span class="text-rose-500">*</span>
                </label>
                <UInput
                  v-model="manualForm.email"
                  type="email"
                  :placeholder="$t('students.eG6631503016LamduanMfuAc')"
                  size="lg"
                  class="w-full font-mono"
                  icon="i-lucide-graduation-cap"
                  required
                />
                <p class="text-[11px] text-muted mt-1">
                  {{ $t('students.officialMfuEmailLamduanMfuAc') }}
                </p>
              </div>

              <div>
                <label
                  for="manual-evaluator-name"
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                  >{{ $t('students.organizationEvaluatorName') }}</label
                >
                <UInput
                  id="manual-evaluator-name"
                  v-model="manualForm.evaluatorName"
                  class="w-full"
                  size="lg"
                  :placeholder="$t('students.evaluatorFullName')"
                />
              </div>
              <div>
                <label
                  for="manual-evaluator-email"
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                  >{{ $t('students.organizationEvaluatorEmail') }}</label
                >
                <UInput
                  id="manual-evaluator-email"
                  v-model="manualForm.evaluatorEmail"
                  type="email"
                  class="w-full"
                  size="lg"
                  placeholder="evaluator@example.com"
                />
              </div>
              <div>
                <label
                  for="manual-advisor-name"
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                  >{{ $t('students.advisorCoordinatorName') }}</label
                >
                <UInput
                  id="manual-advisor-name"
                  v-model="manualForm.advisorName"
                  class="w-full"
                  size="lg"
                  :placeholder="
                    $t('students.requiredBeforeSendingTheEvaluation')
                  "
                />
              </div>
              <div>
                <label
                  for="manual-advisor-email"
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                  >{{ $t('students.advisorEmail') }}</label
                >
                <UInput
                  id="manual-advisor-email"
                  v-model="manualForm.advisorEmail"
                  type="email"
                  class="w-full"
                  size="lg"
                  :placeholder="$t('students.eGAdvisorMfuAcTh')"
                />
              </div>
              <!-- Admission Year & Status -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    class="block text-xs font-semibold text-highlighted mb-1.5"
                  >
                    {{ $t('students.admissionYear') }}
                  </label>
                  <UInput
                    v-model.number="manualForm.admissionYear"
                    type="number"
                    placeholder="2566"
                    size="lg"
                    class="w-full font-mono"
                  />
                </div>
                <div>
                  <label
                    class="block text-xs font-semibold text-highlighted mb-1.5"
                  >
                    {{ $t('students.status') }}
                  </label>
                  <select
                    v-model="manualForm.status"
                    class="w-full h-11 rounded-xl border border-default bg-default px-3 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 transition-colors"
                  >
                    <option value="active">
                      {{ $t('students.activeStudying') }}
                    </option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          <!-- Actions -->
          <div
            class="flex items-center justify-end gap-3 pt-4 border-t border-default"
          >
            <UButton
              color="neutral"
              :label="$t('students.cancel')"
              size="lg"
              variant="outline"
              @click="isManualModalOpen = false"
            />
            <UButton
              color="primary"
              icon="i-lucide-save"
              :label="$t('students.saveStudent')"
              size="lg"
              :loading="isManualSubmitting"
              type="submit"
            />
          </div>
        </form>
      </div>
    </AppModal>

    <!-- ================================================================= -->
    <!-- MODAL 2: EXCEL IMPORT (นำเข้าข้อมูลผ่านไฟล์ Excel)                 -->
    <!-- ================================================================= -->
    <AppModal
      v-if="isExcelModalOpen"
      :open="true"
      :title="$t('students.importStudentsFromExcelXlsxCsv')"
      :ui="{
        content:
          'w-[calc(100%-2rem)] max-w-5xl lg:max-w-6xl xl:max-w-7xl max-h-[calc(100dvh-2rem)] overflow-y-auto'
      }"
      @update:open="
        ($event) => {
          if (!$event) {
            !isExcelImporting && (isExcelModalOpen = false)
          }
        }
      "
    >
      <div
        class="w-full max-w-5xl lg:max-w-6xl xl:max-w-7xl rounded-2xl sm:rounded-3xl border border-default bg-default p-6 sm:p-8 shadow-2xl space-y-6 max-h-[92vh] overflow-y-auto"
        @click.stop
      >
        <!-- Modal Header -->
        <div
          class="flex items-center justify-between border-b border-default pb-4"
        >
          <div class="flex items-center gap-2.5">
            <span
              class="grid size-9 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            >
              <UIcon name="i-lucide-file-spreadsheet" class="size-5" />
            </span>
            <div>
              <h2
                class="text-lg font-bold text-highlighted flex items-center gap-2"
              >
                <span>{{ $t('students.importStudentsFromExcelXlsxCsv') }}</span>
                <UBadge
                  v-if="parsedRows.length > 0"
                  :color="importMode === 'contacts' ? 'info' : 'primary'"
                  :label="
                    importMode === 'contacts'
                      ? $t('students.contactEvaluatorUpdateModeChecklist')
                      : $t('students.studentImportMode')
                  "
                  size="xs"
                  variant="subtle"
                />
              </h2>
              <p class="text-xs text-muted">
                {{ $t('students.useOneFileWithStudentsAnd') }}
              </p>
            </div>
          </div>
          <UButton
            :aria-label="$t('students.close')"
            color="neutral"
            icon="i-lucide-x"
            size="sm"
            variant="ghost"
            @click="isExcelModalOpen = false"
          />
        </div>

        <!-- Step 1: Download Template & Upload -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <!-- Download Template Card -->
          <div
            class="rounded-xl border border-default bg-muted/20 p-4 flex flex-col justify-between"
          >
            <div>
              <div
                class="flex items-center gap-2 text-highlighted font-bold text-sm"
              >
                <UIcon name="i-lucide-download" class="size-4 text-primary" />
                <span>{{ $t('students.n1DownloadTheStandardTemplate') }}</span>
              </div>
              <p class="mt-1 text-xs text-muted">
                {{ $t('students.downloadAFileWithEveryHeader') }}
              </p>
            </div>
            <div class="mt-3">
              <UButton
                color="neutral"
                icon="i-lucide-download"
                :label="$t('students.downloadExcelTemplateXlsx')"
                size="sm"
                variant="outline"
                @click="downloadStudentExcelTemplate"
              />
            </div>
          </div>

          <!-- File Upload Dropzone -->
          <div
            class="rounded-xl border-2 border-dashed border-default hover:border-primary p-4 flex flex-col items-center justify-center text-center transition-colors cursor-pointer bg-muted/10 hover:bg-primary/5"
            @dragover.prevent
            @drop.prevent="handleExcelFileDrop"
            @click="
              !isExcelImporting &&
              ($refs.excelFileInput as HTMLInputElement)?.click()
            "
          >
            <input
              ref="excelFileInput"
              type="file"
              accept=".xlsx,.csv"
              :disabled="isExcelImporting"
              class="hidden"
              @change="handleExcelFileUpload"
            />
            <template v-if="isExcelImporting">
              <UIcon
                name="i-lucide-loader-2"
                class="size-8 text-primary mb-1.5 animate-spin"
              />
              <p class="text-xs font-bold text-primary">
                {{ $t('students.checkingTheExcelFile') }}
              </p>
              <p class="text-[11px] text-muted mt-0.5">
                {{ $t('students.readingAndCheckingStudentData') }}
              </p>
            </template>
            <template v-else-if="parsedRows.length > 0">
              <UIcon
                name="i-lucide-file-check"
                class="size-8 text-emerald-500 mb-1.5"
              />
              <p
                class="text-xs font-bold text-emerald-600 dark:text-emerald-400"
              >
                {{ $t('students.readyToImport') }}{{ parsedRows.length }}
                {{ $t('students.items2') }}
              </p>
              <p class="text-[11px] text-muted mt-0.5">
                {{ $t('students.clickToChooseAnotherFileOr') }}
              </p>
            </template>
            <template v-else>
              <UIcon
                name="i-lucide-file-up"
                class="size-8 text-primary mb-1.5"
              />
              <p class="text-xs font-bold text-highlighted">
                {{ $t('students.clickToChooseAnExcelFile') }}
              </p>
              <p class="text-[11px] text-muted mt-0.5">
                {{ $t('students.xlsxAndCsvFilesUpTo') }}
              </p>
            </template>
          </div>
        </div>

        <div v-if="importPreviewError" role="alert">
          <UAlert
            color="error"
            :title="$t('students.fileCheckFailed')"
            :description="importPreviewError"
          />
        </div>

        <div
          v-if="importQuestionFields.length > 0"
          class="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-xs text-muted"
        >
          {{ $t('students.questionScoreColumnsFound')
          }}{{ importQuestionFields.length }} {{ $t('students.columns') }}
          {{ importQuestionFields.join(', ') }}
          {{ $t('students.theseWillNotCreateEvaluationResults') }}
        </div>

        <!-- Import Summary & Progress Card (Clean Streamlined View) -->
        <div v-if="parsedRows.length > 0" class="space-y-4">
          <!-- Main Status & Metrics Card -->
          <div
            class="rounded-2xl border border-default bg-muted/15 p-5 space-y-4 shadow-xs"
          >
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <div
                  class="size-11 rounded-xl flex items-center justify-center font-bold"
                  :class="
                    importProgress.status === 'completed'
                      ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400'
                      : isExcelImporting
                        ? 'bg-primary/10 text-primary animate-pulse'
                        : 'bg-primary/10 text-primary'
                  "
                >
                  <UIcon
                    :name="
                      importProgress.status === 'completed'
                        ? 'i-lucide-check-circle-2'
                        : isExcelImporting
                          ? 'i-lucide-loader-2'
                          : 'i-lucide-file-spreadsheet'
                    "
                    class="size-6"
                    :class="{ 'animate-spin': isExcelImporting }"
                  />
                </div>
                <div>
                  <h4 class="text-sm font-bold text-highlighted">
                    {{ selectedFileName || $t('students.importFile') }}
                  </h4>
                  <p class="text-xs text-muted">
                    <span
                      v-if="importProgress.status === 'completed'"
                      class="text-emerald-600 dark:text-emerald-400 font-medium"
                    >
                      {{ $t('students.importComplete') }}
                    </span>
                    <span
                      v-else-if="isExcelImporting"
                      class="text-primary font-medium"
                    >
                      {{ $t('students.importing')
                      }}{{ importProgress.current }} /
                      {{ importProgress.total }} {{ $t('students.items2') }}
                    </span>
                    <span v-else>
                      {{ $t('students.checkCompleteReadyToImport') }}
                    </span>
                  </p>
                </div>
              </div>

              <!-- Reset / Change File -->
              <UButton
                v-if="
                  !isExcelImporting && importProgress.status !== 'completed'
                "
                color="neutral"
                icon="i-lucide-rotate-ccw"
                :label="$t('students.chooseAnotherFile')"
                size="xs"
                variant="ghost"
                @click="clearExcelImportState"
              />
            </div>

            <!-- Progress Bar (Visible during import or upon completion) -->
            <div
              v-if="isExcelImporting || importProgress.status === 'completed'"
              class="space-y-1.5 pt-1"
            >
              <div class="flex justify-between text-xs font-semibold">
                <span class="text-muted">{{
                  $t('students.importProgress')
                }}</span>
                <span class="text-highlighted">
                  {{
                    importProgress.total > 0
                      ? Math.round(
                          (importProgress.current / importProgress.total) * 100
                        )
                      : 0
                  }}% ({{ importProgress.current }} / {{ importProgress.total }}
                  {{ $t('students.items2') }}
                </span>
              </div>
              <div
                class="w-full bg-muted/40 rounded-full h-2.5 overflow-hidden"
              >
                <div
                  class="h-2.5 rounded-full transition-all duration-300"
                  :class="
                    importProgress.status === 'completed'
                      ? 'bg-emerald-500'
                      : 'bg-primary'
                  "
                  :style="{
                    width: `${
                      importProgress.total > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (importProgress.current / importProgress.total) *
                                100
                            )
                          )
                        : 0
                    }%`
                  }"
                />
              </div>
            </div>

            <!-- Metrics Summary Grid -->
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div
                class="rounded-xl border border-default/70 bg-card p-3 text-center"
              >
                <span class="text-[11px] text-muted block">{{
                  $t('students.allStudents')
                }}</span>
                <span class="text-xl font-bold text-highlighted mt-0.5 block">
                  {{ importProgress.summary.total }}
                </span>
                <span class="text-[11px] text-muted">{{
                  $t('students.rowsInTheFile')
                }}</span>
              </div>

              <div
                class="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-center"
              >
                <span
                  class="text-[11px] text-amber-700 dark:text-amber-400 block font-medium"
                  >{{ $t('students.readyToUpdate') }}</span
                >
                <span
                  class="text-xl font-bold text-amber-600 dark:text-amber-400 mt-0.5 block"
                >
                  {{ importProgress.summary.updates }}
                </span>
                <span class="text-[11px] text-muted">{{
                  $t('students.changesFound')
                }}</span>
              </div>

              <div
                class="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-center"
              >
                <span
                  class="text-[11px] text-emerald-700 dark:text-emerald-400 block font-medium"
                  >{{ $t('students.new') }}</span
                >
                <span
                  class="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 block"
                >
                  {{ importProgress.summary.creates }}
                </span>
                <span class="text-[11px] text-muted">{{
                  $t('students.notInTheSystemYet')
                }}</span>
              </div>

              <div
                class="rounded-xl border border-default/70 bg-card p-3 text-center"
              >
                <span class="text-[11px] text-muted block">{{
                  $t('students.unchanged')
                }}</span>
                <span class="text-xl font-bold text-muted mt-0.5 block">
                  {{ importProgress.summary.unchanged }}
                </span>
                <span class="text-[11px] text-muted">{{
                  $t('students.noChangeNeeded')
                }}</span>
              </div>
            </div>

            <!-- Sheets that were not imported because they have no student header -->
            <div
              v-if="importSkippedSheets.length"
              class="rounded-xl border border-amber-500/30 bg-amber-500/5 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300"
            >
              <p class="flex items-center gap-2 font-semibold">
                <UIcon name="i-lucide-info" class="size-4 shrink-0" />
                {{ $t('students.thereAre') }} {{ importSkippedSheets.length }}
                {{ $t('students.sheetsNotImportedBecauseNoStudent') }}
              </p>
              <ul class="mt-1 list-disc pl-6">
                <li v-for="sheet in importSkippedSheets" :key="sheet.name">
                  {{ sheet.name }} ({{ sheet.rows }} {{ $t('students.rows') }}
                </li>
              </ul>
            </div>

            <!-- Notice when there are invalid items -->
            <div
              v-if="importProgress.summary.invalid > 0"
              class="rounded-xl border border-rose-500/20 bg-rose-500/5 px-3.5 py-2.5 flex items-center justify-between text-xs text-rose-700 dark:text-rose-400"
            >
              <div class="flex items-center gap-2">
                <UIcon
                  name="i-lucide-alert-triangle"
                  class="size-4 shrink-0 text-rose-500"
                />
                <span>
                  {{ $t('students.someRowsAreInvalidOrNot') }}
                  <strong>{{ importProgress.summary.invalid }}</strong>
                  {{ $t('students.rowsTheyWillBeSkipped') }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div
          v-if="parsedRows.length"
          class="max-h-[40dvh] w-full overflow-auto rounded-xl border border-default"
          :aria-label="$t('students.rowCheckBeforeImport')"
        >
          <table class="w-full min-w-[680px] text-left text-xs">
            <thead class="bg-muted text-highlighted">
              <tr>
                <th class="p-3">{{ $t('students.confirm') }}</th>
                <th class="p-3">{{ $t('students.studentRow') }}</th>
                <th class="p-3">{{ $t('students.dataAndChanges') }}</th>
                <th class="p-3">{{ $t('students.statusIssue') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr
                v-for="row in sortedParsedRows"
                :key="row.id"
                :class="row.issues.length > 0 ? 'bg-rose-500/5' : ''"
              >
                <td class="p-3 align-top">
                  <input
                    v-model="row.selected"
                    type="checkbox"
                    :aria-label="
                      $t('students.confirmRowP0P1', {
                        p0: row.sheet,
                        p1: row.rowNumber
                      })
                    "
                    :disabled="
                      isExcelImporting ||
                      row.status !== 'pending' ||
                      row.issues.length > 0 ||
                      (row.action !== 'create' && row.action !== 'update')
                    "
                  />
                </td>
                <td class="p-3 align-top">
                  <strong>{{ row.student?.studentId ?? '—' }}</strong>
                  <p>{{ importDiffValue(row.student?.name) }}</p>
                  <p>{{ row.sheet }} / {{ row.rowNumber }}</p>
                </td>
                <td class="p-3 align-top space-y-1">
                  <p
                    v-if="
                      row.student?.evaluatorName || row.student?.evaluatorEmail
                    "
                  >
                    {{ $t('students.evaluator') }}
                    {{ row.student?.evaluatorName }}
                    {{ row.student?.evaluatorEmail }}
                  </p>
                  <p v-for="change in row.changes" :key="change.field">
                    {{ importFieldLabel(change.field) }}:
                    {{ importDiffValue(change.before) }} →
                    {{ importDiffValue(change.after) }}
                  </p>
                  <details>
                    <summary class="cursor-pointer">
                      {{ $t('students.viewTheDataToImport') }}
                    </summary>
                    <p v-for="(value, field) in row.student ?? {}" :key="field">
                      {{ importFieldLabel(field) }}:
                      {{ importDiffValue(value) }}
                    </p>
                  </details>
                </td>
                <td class="p-3 align-top space-y-1">
                  <span>{{
                    row.status === 'committed'
                      ? $t('students.saved')
                      : row.action === 'create'
                        ? $t('students.new')
                        : row.action === 'update'
                          ? $t('students.update')
                          : row.action === 'unchanged'
                            ? $t('students.unchanged')
                            : $t('students.invalid')
                  }}</span>
                  <p
                    v-for="issue in row.issues"
                    :key="issue.code"
                    class="text-error"
                  >
                    {{ importIssueText(issue, row.student) }}
                  </p>
                  <p
                    v-for="warning in row.warnings"
                    :key="warning.code"
                    class="text-warning"
                  >
                    {{ warning.message }}
                  </p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <!-- Actions -->
        <div
          class="flex items-center justify-end gap-2.5 pt-4 border-t border-default"
        >
          <UButton
            v-if="importProgress.status === 'completed'"
            color="primary"
            icon="i-lucide-check"
            :label="$t('students.finishAndClose')"
            @click="
              () => {
                isExcelModalOpen = false
                clearExcelImportState()
              }
            "
          />
          <template v-else>
            <UButton
              color="neutral"
              :disabled="isExcelImporting"
              :label="$t('students.cancel')"
              variant="outline"
              @click="isExcelModalOpen = false"
            />
            <UButton
              v-if="parsedRows.length > 0"
              color="primary"
              icon="i-lucide-upload"
              :label="$t('students.importP0', { p0: selectedImportCount })"
              :loading="isExcelImporting"
              :disabled="selectedImportCount === 0 || isExcelImporting"
              @click="handleExecuteExcelImport"
            />
          </template>
        </div>
      </div>
    </AppModal>

    <!-- ================================================================= -->
    <!-- MODAL: INCOMPLETE DATA WARNING (แจ้งเตือนข้อมูลไม่ครบก่อนส่งเมล) -->
    <!-- ================================================================= -->
    <AppModal
      v-if="isIncompleteAlertModalOpen"
      :open="true"
      :title="$t('students.cannotSendTheEvaluation')"
      :ui="{
        content: 'w-[calc(100%-2rem)] max-w-lg overflow-y-auto'
      }"
      @update:open="
        ($event) => {
          if (!$event) {
            isIncompleteAlertModalOpen = false
          }
        }
      "
    >
      <div
        class="w-full max-w-lg rounded-2xl border border-default bg-default p-6 shadow-2xl space-y-5"
        @click.stop
      >
        <div class="flex items-start gap-4">
          <div
            class="grid size-12 place-items-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20 shrink-0"
          >
            <UIcon name="i-lucide-alert-triangle" class="size-6" />
          </div>
          <div class="space-y-1">
            <h3 class="text-base font-semibold text-highlighted">
              {{ $t('students.cannotSendTheEvaluation') }}
            </h3>
            <p class="text-xs text-muted">
              {{ $t('students.theDetailsOf') }}
              <span class="font-semibold text-highlighted">
                {{ incompleteWarningStudent?.studentId }}
                {{ getStudentName(incompleteWarningStudent) }}
              </span>
              {{ $t('students.areIncomplete') }}
            </p>
          </div>
        </div>

        <div
          class="rounded-xl border border-default bg-muted/20 p-4 space-y-2.5"
        >
          <p class="text-xs font-semibold text-highlighted">
            {{ $t('students.missingDetails') }}
          </p>
          <ul class="space-y-1.5 text-xs">
            <li
              v-for="item in incompleteMissingItems"
              :key="item.key"
              class="flex items-center gap-2 text-warning font-medium"
            >
              <UIcon
                name="i-lucide-x-circle"
                class="size-4 shrink-0 text-red-500"
              />
              <span>{{ $t('students.missing') }}{{ item.label }}</span>
            </li>
          </ul>
          <p class="text-[11px] text-muted pt-2 border-t border-default/50">
            {{ $t('students.theStudentIdOrganizationNameEvaluator') }}
          </p>
        </div>

        <div class="flex items-center justify-end gap-3 pt-2">
          <UButton
            color="neutral"
            variant="subtle"
            @click="isIncompleteAlertModalOpen = false"
          >
            {{ $t('students.close2') }}
          </UButton>
          <UButton
            color="primary"
            icon="i-lucide-pencil"
            @click="triggerEditFromIncompleteModal"
          >
            {{ $t('students.editDetails') }}
          </UButton>
        </div>
      </div>
    </AppModal>

    <!-- ================================================================= -->
    <!-- MODAL 3: EDIT STUDENT (แก้ไขข้อมูลนักศึกษา)                        -->
    <!-- ================================================================= -->
    <AppModal
      v-if="isEditModalOpen"
      :open="true"
      :title="$t('students.manage')"
      :ui="{
        content:
          'w-[calc(100%-2rem)] max-w-5xl lg:max-w-6xl xl:max-w-7xl max-h-[calc(100dvh-2rem)] overflow-y-auto'
      }"
      @update:open="
        ($event) => {
          if (!$event) {
            isEditModalOpen = false
          }
        }
      "
    >
      <div
        class="w-full max-w-5xl lg:max-w-6xl xl:max-w-7xl rounded-2xl sm:rounded-3xl border border-default bg-default p-6 sm:p-8 shadow-2xl space-y-6 max-h-[92vh] overflow-y-auto"
        @click.stop
      >
        <div
          class="flex items-center justify-between border-b border-default pb-4"
        >
          <div class="flex items-center gap-3">
            <span
              class="grid size-11 place-items-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20"
            >
              <UIcon name="i-lucide-pencil-line" class="size-6" />
            </span>
            <div>
              <h2 class="text-xl font-bold text-highlighted tracking-tight">
                {{ $t('students.editStudent') }}
                <span class="font-mono text-primary font-bold ml-1"
                  >({{ editForm.studentId }})</span
                >
              </h2>
              <p class="text-xs sm:text-sm text-muted mt-0.5">
                {{ $t('students.editTheStudentSPersonalSchool') }}
              </p>
            </div>
          </div>
          <UButton
            :aria-label="$t('students.close')"
            color="neutral"
            icon="i-lucide-x"
            size="sm"
            variant="ghost"
            @click="isEditModalOpen = false"
          />
        </div>

        <form class="space-y-6" @submit.prevent="handleEditSubmit">
          <!-- 2 Columns Grid -->
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <!-- คอลัมน์ที่ 1: ข้อมูลสถานประกอบการ -->
            <div
              class="rounded-2xl border border-default/70 bg-muted/15 dark:bg-muted/10 p-5 sm:p-6 space-y-4 shadow-sm"
            >
              <div
                class="flex items-center gap-2.5 pb-3 border-b border-default text-xs font-bold uppercase tracking-wider text-primary"
              >
                <UIcon
                  name="i-lucide-building-2"
                  class="size-4.5 text-primary"
                />
                <span>{{ $t('students.organizationAndWorkplace') }}</span>
              </div>

              <!-- 1. สถานประกอบการ -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.organization2') }}
                </label>
                <UInput
                  v-model="editForm.company"
                  :placeholder="$t('students.eGDigitalSolutionsCoLtd')"
                  size="lg"
                  class="w-full"
                  icon="i-lucide-building-2"
                />
              </div>

              <!-- 2. ชื่อผู้ประเมิน -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.evaluatorName') }}
                </label>
                <UInput
                  v-model="editForm.evaluatorName"
                  :placeholder="$t('students.eGSomboonSupervisor')"
                  size="lg"
                  class="w-full"
                  icon="i-lucide-user-check"
                />
              </div>

              <!-- 3. อีเมลผู้ประเมิน / HR -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.evaluatorHrEmail') }}
                </label>
                <UInput
                  v-model="editForm.evaluatorEmail"
                  type="email"
                  :placeholder="$t('students.eGEvaluatorWorkplaceCoTh')"
                  size="lg"
                  class="w-full font-mono"
                  icon="i-lucide-mail"
                />
                <p class="text-[11px] text-muted mt-1">
                  {{ $t('students.theSupervisorOrHrEmailThat') }}
                </p>
              </div>

              <!-- 4. สาขา / ที่ตั้งสถานประกอบการ -->
              <div class="space-y-3 rounded-lg border border-default p-3">
                <h3 class="font-semibold text-highlighted">
                  {{
                    $t('students.universityAdvisorsSeparateFromTheOrganization')
                  }}
                </h3>
                <div class="space-y-2">
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <UFormField :label="$t('students.coordinatingAdvisorName')">
                      <UInput
                        v-model="editForm.advisorName"
                        class="w-full"
                        :aria-label="$t('students.coordinatingAdvisorName')"
                        :placeholder="$t('students.eGDrWaralak')"
                      />
                    </UFormField>
                    <UFormField
                      :label="$t('students.coordinatingAdvisorEmail')"
                    >
                      <UInput
                        v-model="editForm.advisorEmail"
                        type="email"
                        class="w-full"
                        :aria-label="$t('students.coordinatingAdvisorEmail')"
                        :placeholder="$t('students.eGWaralakMfuAcTh')"
                      />
                    </UFormField>
                  </div>
                  <div
                    class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-default/50"
                  >
                    <UFormField :label="$t('students.supervisingAdvisorName')">
                      <UInput
                        v-model="editForm.siteVisitAdvisorName"
                        class="w-full"
                        :aria-label="$t('students.supervisingAdvisorName')"
                        :placeholder="$t('students.eGDrWaralak')"
                      />
                    </UFormField>
                    <UFormField
                      :label="$t('students.supervisingAdvisorEmail2')"
                    >
                      <UInput
                        v-model="editForm.siteVisitAdvisorEmail"
                        type="email"
                        class="w-full"
                        :aria-label="$t('students.supervisingAdvisorEmail2')"
                        :placeholder="$t('students.eGWaralakMfuAcTh')"
                      />
                    </UFormField>
                  </div>
                </div>
              </div>
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.branchLocation') }}
                </label>
                <UInput
                  v-model="editForm.companyAddress"
                  :placeholder="$t('students.eGHeadOfficeOr99')"
                  size="lg"
                  class="w-full"
                  icon="i-lucide-map-pin"
                />
              </div>

              <!-- 5. จังหวัดที่ฝึกงาน -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.province2') }}
                </label>
                <SearchableSelect
                  v-model="editForm.province"
                  :options="editProvinceSelectOptions"
                  control-class="h-11 rounded-xl text-sm"
                  :search-placeholder="$t('students.searchProvinces')"
                  :placeholder="$t('students.noneChooseAProvince')"
                />
              </div>
            </div>

            <!-- คอลัมน์ที่ 2: ข้อมูลส่วนตัวและการศึกษา -->
            <div
              class="rounded-2xl border border-default/70 bg-muted/15 dark:bg-muted/10 p-5 sm:p-6 space-y-4 shadow-sm"
            >
              <div
                class="flex items-center gap-2.5 pb-3 border-b border-default text-xs font-bold uppercase tracking-wider text-primary"
              >
                <UIcon name="i-lucide-user" class="size-4.5 text-primary" />
                <span>{{ $t('students.personalAndAcademicDetails') }}</span>
              </div>

              <!-- 1. รหัสนักศึกษา (Readonly) -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.studentId') }}
                </label>
                <UInput
                  v-model="editForm.studentId"
                  disabled
                  size="lg"
                  class="w-full font-mono font-bold opacity-80"
                  icon="i-lucide-id-card"
                />
              </div>

              <!-- 2. ปีการศึกษา และ ปีที่เข้าศึกษา (2-Column Subgrid) -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    class="block text-xs font-semibold text-highlighted mb-1.5"
                  >
                    {{ $t('students.academicYear') }}
                  </label>
                  <UInput
                    v-model.number="editForm.academicYear"
                    type="number"
                    placeholder="2569"
                    size="lg"
                    class="w-full font-mono"
                    icon="i-lucide-calendar"
                  />
                </div>
                <div>
                  <label
                    class="block text-xs font-semibold text-highlighted mb-1.5"
                  >
                    {{ $t('students.admissionYear') }}
                  </label>
                  <UInput
                    v-model.number="editForm.admissionYear"
                    type="number"
                    placeholder="2565"
                    size="lg"
                    class="w-full font-mono"
                    icon="i-lucide-calendar-days"
                  />
                </div>
              </div>

              <!-- 3. ชื่อ-นามสกุล (Full Name) -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.fullName') }}
                  <span class="text-rose-500">*</span>
                </label>
                <UInput
                  v-model="editForm.name"
                  :placeholder="$t('students.eGKittisakPhatthana')"
                  size="lg"
                  class="w-full"
                  required
                />
              </div>

              <!-- 4. อีเมลนักศึกษา (Student Email) -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.studentEmailLamduanMail') }}
                  <span class="text-rose-500">*</span>
                </label>
                <UInput
                  v-model="editForm.email"
                  type="email"
                  :placeholder="$t('students.eGStudentLamduanMfuAc')"
                  size="lg"
                  class="w-full font-mono"
                  icon="i-lucide-graduation-cap"
                  required
                />
                <p class="text-[11px] text-muted mt-1">
                  {{ $t('students.officialMfuEmailLamduanMfuAc') }}
                </p>
              </div>

              <!-- 5. สำนักวิชา -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.school') }}
                  <span class="text-rose-500">*</span>
                </label>
                <PaginatedLookupSelect
                  :model-value="editForm.schoolId"
                  api-path="/academic/schools"
                  id-query-param="schoolIds"
                  :label="$t('students.school')"
                  required
                  control-class="h-11 rounded-xl text-sm focus:border-primary focus:ring-2 focus:ring-primary/20"
                  @update:model-value="setEditSchool"
                />
              </div>

              <!-- 6. สาขาวิชา / หลักสูตร -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.program2') }}
                  <span class="text-rose-500">*</span>
                </label>
                <PaginatedLookupSelect
                  v-model="editForm.programId"
                  api-path="/academic/programs"
                  id-query-param="programIds"
                  :label="$t('students.program2')"
                  required
                  :query="
                    editForm.schoolId ? { schoolId: editForm.schoolId } : {}
                  "
                  control-class="h-11 rounded-xl text-sm focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <!-- 7. รายวิชาที่ฝึกงาน -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.internshipCourse') }}
                </label>
                <PaginatedLookupSelect
                  v-model="editForm.courseId"
                  api-path="/academic/courses"
                  id-query-param="courseIds"
                  :label="$t('students.internshipCourse')"
                  :empty-label="$t('students.noCourse')"
                  :query="
                    editForm.programId ? { programId: editForm.programId } : {}
                  "
                  control-class="h-11 rounded-xl text-sm focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <!-- 8. ภาคการศึกษา -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('students.semester') }}
                </label>
                <SearchableSelect
                  v-model="editForm.semester"
                  :options="editSemesterSelectOptions"
                  control-class="h-11 rounded-xl text-sm"
                  :search-placeholder="$t('students.searchTerms')"
                  :placeholder="$t('students.chooseATerm')"
                />
              </div>
            </div>
          </div>

          <!-- Actions -->
          <div
            class="flex items-center justify-end gap-3 pt-4 border-t border-default"
          >
            <UButton
              color="neutral"
              :label="$t('students.cancel')"
              size="lg"
              variant="outline"
              @click="isEditModalOpen = false"
            />
            <UButton
              color="primary"
              icon="i-lucide-save"
              :label="$t('students.saveChanges')"
              size="lg"
              :loading="isEditSubmitting"
              type="submit"
            />
          </div>
        </form>
      </div>
    </AppModal>

    <!-- ================================================================= -->
    <!-- MODAL 4: SEND EVALUATION EMAIL (ส่งอีเมลแบบประเมินให้นักศึกษา)     -->
    <!-- ================================================================= -->
    <AppModal
      v-if="isSendEmailModalOpen"
      :open="true"
      :title="$t('students.manage')"
      :ui="{
        content: [
          'w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] overflow-y-auto',
          (isSendingEvaluationEmail && sendEmailModalMode === 'single') ||
          sendEmailSuccessData
            ? 'max-w-md sm:max-w-lg'
            : bulkSendSuccessData
              ? 'max-w-4xl'
              : 'max-w-[1440px]'
        ].join(' ')
      }"
      @update:open="
        ($event) => {
          if (!$event) {
            handleModalBackdropClick()
          }
        }
      "
    >
      <div
        class="w-full rounded-2xl border border-default bg-elevated shadow-2xl overflow-hidden flex flex-col max-h-[94vh] transition-all duration-300"
        :class="[
          (isSendingEvaluationEmail && sendEmailModalMode === 'single') ||
          sendEmailSuccessData
            ? 'max-w-md sm:max-w-lg'
            : bulkSendSuccessData
              ? 'max-w-4xl'
              : 'max-w-[1440px]'
        ]"
        @click.stop
      >
        <!-- Modal Header (only visible during configuration form or bulk success) -->
        <div
          v-if="
            !sendEmailSuccessData &&
            !(isSendingEvaluationEmail && sendEmailModalMode === 'single')
          "
          class="flex items-center justify-between border-b border-default px-6 py-4 bg-muted/20 shrink-0"
        >
          <div class="flex items-center gap-3">
            <span
              class="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"
            >
              <UIcon name="i-lucide-mail" class="size-5" />
            </span>
            <div>
              <div class="flex items-center gap-2">
                <h2 class="text-base sm:text-lg font-bold text-highlighted">
                  {{
                    sendEmailModalMode === 'bulk'
                      ? $t('students.sendEvaluationsToSeveralStudents')
                      : $t('students.sendTheInternshipEvaluationByEmail')
                  }}
                </h2>
                <UBadge
                  color="primary"
                  variant="subtle"
                  size="xs"
                  :label="
                    sendEmailModalMode === 'bulk'
                      ? $t('students.p0Selected', {
                          p0: bulkModalStudents.length
                        })
                      : 'Evaluation Dispatch'
                  "
                />
                <UBadge
                  color="warning"
                  variant="subtle"
                  size="xs"
                  :label="$t('students.invitationQueue')"
                />
              </div>
              <p class="text-xs text-muted">
                <template v-if="sendEmailModalMode === 'bulk'">
                  {{ $t('students.sendTheEvaluationLinkToThe') }}
                  <strong class="text-highlighted"
                    >{{ bulkModalStudents.length }}
                    {{ $t('students.students') }}</strong
                  >
                  {{ $t('students.atOnce') }}
                </template>
                <template v-else>
                  {{ $t('students.sendTheEvaluationLinkToThe2') }}
                  <strong class="text-highlighted">
                    {{ getStudentName(sendModalStudent) }} ({{
                      sendModalStudent?.studentId
                    }})
                  </strong>
                </template>
              </p>
            </div>
          </div>
          <UButton
            :aria-label="$t('students.close')"
            color="neutral"
            icon="i-lucide-x"
            size="sm"
            variant="ghost"
            :disabled="isSendingEvaluationEmail"
            @click="finishAndCloseSendModal"
          />
        </div>

        <!-- Developer Sandbox Notice -->
        <div
          v-if="
            !sendEmailSuccessData &&
            !bulkSendSuccessData &&
            !(isSendingEvaluationEmail && sendEmailModalMode === 'single')
          "
          class="mx-6 mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center gap-2.5 text-xs text-amber-700 dark:text-amber-300 shrink-0"
        >
          <UIcon
            name="i-lucide-shield-alert"
            class="size-4 shrink-0 text-amber-500"
          />
          <span
            ><strong>{{ $t('students.invitations') }}</strong>
            {{ $t('students.requestsAreQueuedBeforeSendingFollow') }}</span
          >
        </div>

        <!-- State 1: Sending Loading Animation Screen (Single Mode) -->
        <div
          v-if="isSendingEvaluationEmail && sendEmailModalMode === 'single'"
          class="p-8 sm:p-10 flex flex-col items-center justify-center text-center space-y-6"
        >
          <!-- Animated Spinner with Send Icon -->
          <div class="relative size-24 flex items-center justify-center">
            <div
              class="absolute inset-0 rounded-full border-4 border-primary/20"
            ></div>
            <div
              class="absolute inset-0 rounded-full border-4 border-primary border-t-transparent animate-spin"
            ></div>
            <UIcon
              name="i-lucide-send"
              class="size-10 text-primary animate-pulse"
            />
          </div>

          <div class="space-y-2">
            <h3 class="text-xl font-bold text-highlighted">
              {{ $t('students.sendingEvaluations') }}
            </h3>
            <p class="text-sm text-muted max-w-sm mx-auto leading-relaxed">
              {{ $t('students.creatingTheFormsAndSendingThe') }}
              <span class="font-mono font-semibold text-highlighted block mt-1">
                {{ sendEmailForm.recipientEmail }}
              </span>
            </p>
          </div>

          <div
            class="inline-flex items-center gap-2 text-xs text-muted bg-muted/40 px-3.5 py-1.5 rounded-full border border-default/50"
          >
            <UIcon
              name="i-lucide-loader-2"
              class="size-3.5 animate-spin text-primary"
            />
            <span>{{ $t('students.pleaseWait') }}</span>
          </div>
        </div>

        <!-- State 2: Compact Animated Success Screen (Single Mode) -->
        <div
          v-else-if="sendEmailSuccessData"
          class="p-6 sm:p-8 space-y-5 text-center relative"
        >
          <!-- Top 'X' Close Button -->
          <div class="flex justify-end -mt-2 -mr-2">
            <UButton
              :aria-label="$t('students.close')"
              color="neutral"
              icon="i-lucide-x"
              size="sm"
              variant="ghost"
              @click="finishAndCloseSendModal"
            />
          </div>

          <!-- Header Badge Icon: Green Check if sent, Amber Triangle if email failed but link ready, Blue Clock if queued -->
          <div
            v-if="
              sendEmailSuccessData.status === 'sent' ||
              sendEmailSuccessData.status === 'completed'
            "
            class="relative size-20 mx-auto flex items-center justify-center"
          >
            <div
              class="absolute inset-0 rounded-full bg-emerald-500/15 animate-ping opacity-60"
            ></div>
            <div
              class="relative grid size-20 place-items-center rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 shadow-lg shadow-emerald-500/10"
            >
              <UIcon name="i-lucide-check-circle-2" class="size-10" />
            </div>
          </div>
          <div
            v-else-if="
              sendEmailSuccessData.status === 'failed' ||
              (!sendEmailSuccessData.success &&
                sendEmailSuccessData.status !== 'queued')
            "
            class="relative size-20 mx-auto flex items-center justify-center"
          >
            <div
              class="relative grid size-20 place-items-center rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 shadow-lg shadow-amber-500/10"
            >
              <UIcon name="i-lucide-alert-triangle" class="size-10" />
            </div>
          </div>
          <div
            v-else
            class="relative size-20 mx-auto flex items-center justify-center"
          >
            <div
              class="relative grid size-20 place-items-center rounded-full bg-blue-500/20 text-blue-600 dark:text-blue-400 shadow-lg shadow-blue-500/10"
            >
              <UIcon name="i-lucide-clock" class="size-10" />
            </div>
          </div>

          <!-- Title and Description -->
          <div class="space-y-1.5">
            <h3 class="text-xl font-bold text-highlighted">
              {{
                sendEmailSuccessData.status === 'sent' ||
                sendEmailSuccessData.status === 'completed'
                  ? $t('students.invitationSent')
                  : sendEmailSuccessData.status === 'failed' ||
                      (!sendEmailSuccessData.success &&
                        sendEmailSuccessData.status !== 'queued')
                    ? $t('students.invitationCreatedEmailNotSent')
                    : $t('students.invitationQueued')
              }}
            </h3>
            <p
              v-if="
                sendEmailSuccessData.status === 'failed' ||
                (!sendEmailSuccessData.success &&
                  sendEmailSuccessData.status !== 'queued')
              "
              class="text-xs text-amber-600 dark:text-amber-400 max-w-md mx-auto leading-relaxed"
            >
              {{ $t('students.theEmailCouldNotBeSent') }}
              <strong class="font-mono">{{
                sendEmailSuccessData.recipientEmail
              }}</strong>
              {{ $t('students.becauseTheSmtpServerDidNot')
              }}<strong>{{ $t('students.copyTheLinkAndPinBelow') }}</strong
              >{{ $t('students.toSendThemToTheEvaluator') }}
            </p>
            <p
              v-else
              class="text-xs text-muted max-w-md mx-auto leading-relaxed"
            >
              {{
                sendEmailSuccessData.status === 'sent' ||
                sendEmailSuccessData.status === 'completed'
                  ? $t('students.theEvaluationLinkAndPinFor')
                  : $t('students.theEvaluationLinkForTheStudent')
              }}
              <strong class="text-highlighted font-semibold">{{
                sendEmailSuccessData.studentName
              }}</strong>
              {{ $t('students.to') }}
              <strong class="text-highlighted font-mono">{{
                sendEmailSuccessData.recipientEmail
              }}</strong>
              {{ $t('students.successfully') }}
            </p>
          </div>

          <!-- Compact Direct Link Box -->
          <div
            class="rounded-xl border border-default bg-muted/20 p-3.5 text-left space-y-2 max-w-md mx-auto shadow-2xs"
          >
            <div class="flex items-center justify-between text-xs">
              <span class="font-semibold text-highlighted">{{
                $t('students.evaluationLink')
              }}</span>
              <span class="text-[11px] text-muted">{{
                $t('students.clickToCopy')
              }}</span>
            </div>
            <div class="flex items-center gap-2">
              <input
                readonly
                :value="sendEmailSuccessData.invitationUrl"
                class="flex-1 h-8 rounded-lg border border-default bg-default px-3 text-xs font-mono text-highlighted focus:outline-none select-all"
              />
              <UButton
                color="primary"
                variant="subtle"
                icon="i-lucide-copy"
                :label="$t('students.copy')"
                size="xs"
                @click="copyInvitationLink(sendEmailSuccessData.invitationUrl)"
              />
            </div>
          </div>

          <!-- PIN Display Box -->
          <div
            v-if="sendEmailSuccessData.pin"
            class="rounded-xl border border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-950/20 p-3.5 text-left space-y-2 max-w-md mx-auto shadow-2xs"
          >
            <div class="flex items-center justify-between text-xs">
              <span
                class="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5"
              >
                <UIcon
                  name="i-lucide-key-round"
                  class="size-3.5 text-emerald-600 dark:text-emerald-400"
                />
                {{ $t('students.evaluationPin16Digits') }}
              </span>
              <span class="text-[11px] text-muted">{{
                $t('students.clickToCopyThePin')
              }}</span>
            </div>
            <div class="flex items-center gap-2">
              <input
                readonly
                :value="sendEmailSuccessData.pin"
                class="flex-1 h-8 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-default px-3 text-sm font-mono font-bold text-emerald-700 dark:text-emerald-300 tracking-widest focus:outline-none select-all"
              />
              <UButton
                color="primary"
                variant="subtle"
                icon="i-lucide-copy"
                :label="$t('students.copyPin')"
                size="xs"
                @click="copyPin(sendEmailSuccessData.pin)"
              />
            </div>
          </div>

          <!-- Actions: Prominent 'ตกลง' (Finished) button & secondary actions -->
          <div class="space-y-2 pt-2 max-w-md mx-auto">
            <UButton
              color="primary"
              size="lg"
              block
              :label="$t('students.okDone')"
              icon="i-lucide-check"
              @click="finishAndCloseSendModal"
            />
            <div class="flex items-center justify-center gap-3 pt-1">
              <UButton
                color="neutral"
                variant="ghost"
                size="xs"
                icon="i-lucide-external-link"
                :label="$t('students.openTheEvaluation')"
                target="_blank"
                rel="noopener noreferrer"
                :to="sendEmailSuccessData.invitationUrl"
              />
              <span class="text-muted/40">•</span>
              <UButton
                color="neutral"
                variant="ghost"
                size="xs"
                icon="i-lucide-clipboard-check"
                :label="$t('students.viewInEvaluations')"
                :to="$localePath('/app/evaluations')"
                @click="finishAndCloseSendModal"
              />
            </div>
          </div>
        </div>

        <!-- If Bulk Success State: Show Sent Success Screen for Bulk -->
        <div
          v-else-if="bulkSendSuccessData"
          class="p-6 overflow-y-auto flex-1 space-y-5 max-w-4xl mx-auto w-full"
        >
          <div
            class="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-6 text-center space-y-3 shadow-sm"
          >
            <div
              class="grid size-14 place-items-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 mx-auto"
            >
              <UIcon name="i-lucide-check-circle-2" class="size-8" />
            </div>
            <div class="space-y-1">
              <h3 class="text-xl font-bold text-highlighted">
                {{ $t('students.groupEvaluationEmailsSent') }}
              </h3>
              <p class="text-xs text-muted">
                {{ $t('students.sent2') }}
                <strong
                  class="text-emerald-600 dark:text-emerald-400 font-bold"
                >
                  {{ bulkSendSuccessData.totalSent }}
                </strong>
                {{ $t('students.of2') }} {{ bulkSendSuccessData.items.length }}
                {{ $t('students.items') }}
                <span
                  v-if="bulkSendSuccessData.failedCount > 0"
                  class="text-rose-500 font-semibold ml-1"
                >
                  {{ $t('students.failed2') }}
                  {{ bulkSendSuccessData.failedCount }}
                  {{ $t('students.items2') }}
                </span>
              </p>
            </div>
          </div>

          <!-- Bulk Results Table -->
          <div
            class="rounded-xl border border-default bg-default overflow-hidden shadow-xs"
          >
            <div class="overflow-x-auto max-h-[360px]">
              <table class="w-full text-left text-xs">
                <thead
                  class="border-b border-default bg-muted/40 font-semibold text-highlighted sticky top-0 bg-default z-10"
                >
                  <tr>
                    <th class="py-2.5 px-3">{{ $t('students.students2') }}</th>
                    <th class="py-2.5 px-3">
                      {{ $t('students.organization') }}
                    </th>
                    <th class="py-2.5 px-3">
                      {{ $t('students.recipientEmail') }}
                    </th>
                    <th class="py-2.5 px-3">{{ $t('students.pin') }}</th>
                    <th class="py-2.5 px-3 text-center">
                      {{ $t('students.status') }}
                    </th>
                    <th class="py-2.5 px-3 text-right">
                      {{ $t('students.actions2') }}
                    </th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-default">
                  <tr
                    v-for="item in bulkSendSuccessData.items"
                    :key="item.studentId"
                    class="hover:bg-muted/10 transition-colors"
                  >
                    <td class="py-2.5 px-3">
                      <div class="font-semibold text-highlighted">
                        {{ item.studentName }}
                      </div>
                      <div class="text-[11px] font-mono text-muted">
                        {{ item.studentCode }}
                      </div>
                    </td>
                    <td class="py-2.5 px-3 text-muted">
                      {{ item.company }}
                    </td>
                    <td class="py-2.5 px-3">
                      <div class="text-highlighted font-medium">
                        {{ item.evaluatorName }}
                      </div>
                      <div class="text-[11px] font-mono text-muted">
                        {{ item.email }}
                      </div>
                    </td>
                    <td class="py-2.5 px-3">
                      <div
                        v-if="item.pin"
                        class="flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400"
                      >
                        <span>{{ item.pin }}</span>
                        <UButton
                          color="neutral"
                          variant="ghost"
                          size="xs"
                          icon="i-lucide-copy"
                          :title="$t('students.copyPin')"
                          @click="copyPin(item.pin)"
                        />
                      </div>
                      <span v-else class="text-muted text-[11px]">-</span>
                    </td>
                    <td class="py-2.5 px-3 text-center">
                      <UBadge
                        v-if="item.success"
                        color="success"
                        variant="subtle"
                        size="xs"
                        :label="$t('students.sent')"
                        icon="i-lucide-check"
                      />
                      <UBadge
                        v-else
                        color="error"
                        variant="subtle"
                        size="xs"
                        :label="$t('students.failed')"
                        icon="i-lucide-alert-circle"
                        :title="item.error"
                      />
                    </td>
                    <td class="py-2.5 px-3 text-right">
                      <div
                        v-if="item.invitationUrl"
                        class="inline-flex items-center gap-1.5 justify-end"
                      >
                        <UButton
                          color="neutral"
                          variant="ghost"
                          size="xs"
                          icon="i-lucide-copy"
                          :title="$t('students.copyEvaluationLink')"
                          @click="copyInvitationLink(item.invitationUrl)"
                        />
                        <UButton
                          color="primary"
                          variant="subtle"
                          size="xs"
                          icon="i-lucide-external-link"
                          :label="$t('students.openLink')"
                          target="_blank"
                          rel="noopener noreferrer"
                          :to="item.invitationUrl"
                        />
                      </div>
                      <span v-else class="text-[11px] text-rose-500 font-mono">
                        {{ item.error || $t('students.failed3') }}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
            <UButton
              color="neutral"
              icon="i-lucide-clipboard-check"
              :label="$t('students.viewInEvaluations')"
              size="md"
              variant="outline"
              :to="$localePath('/app/evaluations')"
              @click="finishAndCloseSendModal"
            />
            <UButton
              color="primary"
              icon="i-lucide-check"
              :label="$t('students.okDone')"
              size="md"
              @click="finishAndCloseSendModal"
            />
          </div>
        </div>

        <!-- Normal State: 3 Columns Grid -->
        <div
          v-else
          class="grid grid-cols-1 lg:grid-cols-12 gap-5 p-6 overflow-y-auto flex-1 items-stretch"
        >
          <!-- ============================================================ -->
          <!-- คอลัมน์ที่ 1 (3 ส่วน): 1. เลือกแบบประเมิน (FORM SELECTION)         -->
          <!-- ============================================================ -->
          <div class="lg:col-span-3 flex flex-col space-y-3">
            <div
              class="flex items-center justify-between border-b border-default pb-2 shrink-0"
            >
              <div
                class="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary"
              >
                <UIcon name="i-lucide-clipboard-list" class="size-4" />
                <span>{{ $t('students.n1Form') }}</span>
              </div>
              <span class="text-[11px] text-muted font-medium"
                >{{ evaluationFormsData?.meta.total ?? 0 }}
                {{ $t('students.forms') }}</span
              >
            </div>

            <UInput
              v-model="competencyFormSearch"
              icon="i-lucide-search"
              :placeholder="$t('students.searchForms')"
              size="sm"
              :aria-label="$t('students.searchForms2')"
            />

            <!-- List of Forms -->
            <div class="space-y-2.5 overflow-y-auto pr-1 flex-1 max-h-[560px]">
              <div
                v-for="form in activeCompetencyForms"
                :key="form.id"
                class="rounded-xl border p-3.5 cursor-pointer transition-all hover:border-primary/50 shadow-2xs"
                :class="
                  selectedCompetencySet?.id === form.id
                    ? 'border-primary bg-primary/[0.06] ring-2 ring-primary/25'
                    : 'border-default bg-default hover:bg-muted/15'
                "
                @click="selectCompetencyForm(form)"
              >
                <div class="flex items-start justify-between gap-2">
                  <div class="space-y-1.5 min-w-0">
                    <div class="flex items-center gap-1.5">
                      <span class="font-mono text-xs font-bold text-primary">{{
                        form.code
                      }}</span>
                      <UBadge
                        :color="
                          form.status === 'active' ? 'success' : 'neutral'
                        "
                        :label="
                          form.status === 'active'
                            ? $t('students.ready')
                            : $t('students.draft')
                        "
                        size="xs"
                        variant="subtle"
                      />
                    </div>
                    <h4
                      class="text-xs sm:text-sm font-semibold text-highlighted leading-snug break-words"
                    >
                      {{ form.name.th }}
                    </h4>
                    <p class="text-[11px] text-muted line-clamp-1">
                      {{ form.name.en }}
                    </p>
                  </div>
                  <input
                    type="radio"
                    :checked="selectedCompetencySet?.id === form.id"
                    class="mt-1 size-4 text-primary focus:ring-primary/20 cursor-pointer shrink-0"
                  />
                </div>
              </div>

              <div
                v-if="!activeCompetencyForms.length"
                class="rounded-xl border border-dashed border-default p-6 text-center text-muted text-xs space-y-2"
              >
                <UIcon
                  name="i-lucide-file-question"
                  class="size-8 mx-auto text-muted"
                />
                <p>{{ $t('students.thereAreNoFormsYet') }}</p>
                <NuxtLink
                  :to="$localePath('/app/evaluations/forms')"
                  class="text-primary hover:underline block"
                >
                  {{ $t('students.clickToCreateAForm') }}
                </NuxtLink>
              </div>
            </div>
            <div class="flex items-center justify-between gap-2 text-xs">
              <UButton
                color="neutral"
                icon="i-lucide-chevron-left"
                :label="$t('students.previous')"
                size="xs"
                variant="outline"
                :disabled="competencyFormPage <= 1 || evaluationFormsPending"
                @click="competencyFormPage -= 1"
              />
              <span class="text-muted">
                {{
                  evaluationFormsData?.meta.totalPages ? competencyFormPage : 0
                }}/{{ evaluationFormsData?.meta.totalPages ?? 0 }}
              </span>
              <UButton
                color="neutral"
                trailing-icon="i-lucide-chevron-right"
                :label="$t('students.next')"
                size="xs"
                variant="outline"
                :disabled="
                  competencyFormPage >=
                    (evaluationFormsData?.meta.totalPages ?? 0) ||
                  evaluationFormsPending
                "
                @click="competencyFormPage += 1"
              />
            </div>
          </div>

          <!-- ============================================================ -->
          <!-- คอลัมน์ที่ 2 (5 ส่วน): 2. ข้อมูลผู้รับและเกณฑ์ (RECIPIENT & CRITERIA) -->
          <!-- ============================================================ -->
          <div class="lg:col-span-5 flex flex-col space-y-3.5">
            <div
              class="flex items-center justify-between border-b border-default pb-2 shrink-0"
            >
              <div
                class="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary"
              >
                <UIcon name="i-lucide-user-check" class="size-4" />
                <span>
                  {{
                    sendEmailModalMode === 'bulk'
                      ? $t('students.n2RecipientsP0', {
                          p0: bulkModalStudents.length
                        })
                      : $t('students.n2RecipientAndCriteria')
                  }}
                </span>
              </div>
              <span
                v-if="selectedCompetencyVersion"
                class="text-[11px] text-muted font-medium"
              >
                {{ selectedCompetencyVersion.sections?.length || 0 }}
                {{ $t('students.criteriaSection') }}
              </span>
            </div>

            <!-- SINGLE MODE: Single Recipient Card -->
            <div
              v-if="sendEmailModalMode === 'single'"
              class="rounded-xl border border-default bg-muted/10 p-4 space-y-3.5 shadow-2xs shrink-0"
            >
              <div class="space-y-1.5">
                <label class="block text-xs font-semibold text-highlighted">
                  {{ $t('students.recipientEmailEvaluatorHr') }}
                  <span class="text-rose-500">*</span>
                </label>
                <UInput
                  v-model="sendEmailForm.recipientEmail"
                  :placeholder="$t('students.eGHrCompanyCom')"
                  icon="i-lucide-mail"
                  size="md"
                  class="w-full"
                  required
                />
              </div>

              <div class="space-y-1.5">
                <label class="block text-xs font-semibold text-highlighted">
                  {{ $t('students.evaluator2') }}
                </label>
                <UInput
                  v-model="sendEmailForm.evaluatorName"
                  :placeholder="$t('students.eGSomboonEvaluator')"
                  icon="i-lucide-user"
                  size="md"
                  class="w-full"
                />
              </div>

              <div class="grid grid-cols-2 gap-3 pt-1">
                <div class="space-y-1">
                  <label class="block text-xs font-medium text-muted">
                    {{ $t('students.dueWithin') }}
                  </label>
                  <select
                    v-model="sendEmailForm.deadlineDays"
                    class="w-full h-9 rounded-lg border border-default bg-default px-3 text-xs text-highlighted focus:border-primary focus:outline-none"
                  >
                    <option :value="7">{{ $t('students.n7Days') }}</option>
                    <option :value="14">{{ $t('students.n14Days') }}</option>
                    <option :value="30">
                      {{ $t('students.n30Days1Month') }}
                    </option>
                    <option :value="60">
                      {{ $t('students.n60Days2Months') }}
                    </option>
                  </select>
                </div>
                <div class="space-y-1">
                  <label class="block text-xs font-medium text-muted">
                    {{ $t('students.students2') }}
                  </label>
                  <div
                    class="h-9 rounded-lg border border-default bg-default/70 px-3 flex items-center text-xs text-highlighted font-medium truncate"
                    :title="`${sendModalStudent?.studentId} - ${getStudentName(sendModalStudent)}`"
                  >
                    {{ getStudentName(sendModalStudent) }}
                  </div>
                </div>
              </div>
            </div>

            <!-- BULK MODE: Global Settings + Student Batch List -->
            <div v-else class="flex flex-col space-y-3 shrink-0">
              <!-- Quick Fill Card -->
              <div
                class="rounded-xl border border-default bg-muted/10 p-3 space-y-2 shadow-2xs"
              >
                <!-- Quick Apply Tools -->
                <div class="space-y-1.5">
                  <span
                    class="text-[11px] font-semibold text-muted flex items-center gap-1"
                  >
                    <UIcon name="i-lucide-zap" class="size-3 text-amber-500" />
                    {{ $t('students.quickFillForEveryone') }}
                  </span>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div class="flex items-center gap-1.5">
                      <UInput
                        v-model="bulkCommonEmail"
                        :placeholder="$t('students.recipientEmailForEveryone')"
                        size="xs"
                        class="flex-1"
                      />
                      <UButton
                        color="primary"
                        variant="soft"
                        size="xs"
                        :label="$t('students.applyToAll')"
                        @click="applyBulkEmailToAll"
                      />
                    </div>
                    <div class="flex items-center gap-1.5">
                      <UInput
                        v-model="bulkCommonEvaluator"
                        :placeholder="$t('students.evaluatorNameForEveryone')"
                        size="xs"
                        class="flex-1"
                      />
                      <UButton
                        color="neutral"
                        variant="soft"
                        size="xs"
                        :label="$t('students.applyToAll')"
                        @click="applyBulkEvaluatorToAll"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <!-- Student Rows List -->
              <div class="space-y-1.5">
                <div
                  class="space-y-2.5 overflow-y-auto pr-1 max-h-[300px] rounded-xl"
                >
                  <div
                    v-for="(st, sIdx) in bulkModalStudents"
                    :key="st.id"
                    class="rounded-xl border p-3 transition-all text-xs space-y-2"
                    :class="
                      sendModalStudent?.id === st.id
                        ? 'border-primary bg-primary/[0.04] ring-1 ring-primary/30'
                        : 'border-default bg-default hover:bg-muted/10'
                    "
                  >
                    <!-- Student Row Header -->
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-2 min-w-0">
                        <span
                          class="grid size-5 place-items-center rounded-full bg-muted/30 text-[11px] font-bold text-muted shrink-0"
                        >
                          {{ sIdx + 1 }}
                        </span>
                        <div class="font-semibold text-highlighted truncate">
                          {{ getStudentName(st) }}
                          <span
                            class="font-mono font-normal text-muted text-[11px]"
                          >
                            ({{ st.studentId }})
                          </span>
                        </div>
                        <UBadge
                          v-if="st.company"
                          color="neutral"
                          variant="subtle"
                          size="xs"
                          :label="st.company"
                          class="truncate max-w-[140px]"
                        />
                      </div>

                      <div class="shrink-0">
                        <UBadge
                          v-if="sendModalStudent?.id === st.id"
                          color="primary"
                          variant="solid"
                          size="xs"
                          :label="$t('students.previewing')"
                        />
                        <button
                          v-else
                          type="button"
                          class="text-[11px] text-primary hover:underline flex items-center gap-1 font-medium cursor-pointer"
                          @click="sendModalStudent = st"
                        >
                          <UIcon name="i-lucide-eye" class="size-3" />
                          {{ $t('students.preview') }}
                        </button>
                      </div>
                    </div>

                    <!-- Student Inputs Row -->
                    <div
                      v-if="bulkStudentEvaluators[st.id]"
                      class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5"
                    >
                      <div class="space-y-0.5">
                        <label class="text-[11px] text-muted font-medium">
                          {{ $t('students.recipientEmail2') }}
                          <span class="text-rose-500">*</span>
                        </label>
                        <UInput
                          v-model="bulkStudentEvaluators[st.id]!.email"
                          :placeholder="$t('students.eGHrCompanyCom')"
                          size="xs"
                          icon="i-lucide-mail"
                          class="w-full"
                          required
                        />
                      </div>
                      <div class="space-y-0.5">
                        <label class="text-[11px] text-muted font-medium">
                          {{ $t('students.evaluator2') }}
                        </label>
                        <UInput
                          v-model="bulkStudentEvaluators[st.id]!.name"
                          :placeholder="$t('students.evaluatorName')"
                          size="xs"
                          icon="i-lucide-user"
                          class="w-full"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Live Form Questions Preview Card -->
            <div
              class="rounded-xl border border-default bg-default p-3.5 space-y-2.5 shadow-2xs flex-1 flex flex-col min-h-0"
            >
              <div class="flex items-center justify-between shrink-0">
                <span
                  class="text-xs font-bold text-highlighted flex items-center gap-1.5"
                >
                  <UIcon
                    name="i-lucide-list-checks"
                    class="size-3.5 text-primary"
                  />
                  {{ $t('students.criteriaInThisForm') }}
                </span>
                <span
                  v-if="isLoadingFormVersion"
                  class="text-[11px] text-primary animate-pulse"
                >
                  {{ $t('students.loading') }}
                </span>
              </div>

              <!-- Sections list in preview (Scrollable) -->
              <div
                v-if="selectedCompetencyVersion?.sections?.length"
                class="space-y-2 overflow-y-auto pr-1 flex-1 max-h-[160px]"
              >
                <div
                  v-for="(sec, sIdx) in selectedCompetencyVersion.sections"
                  :key="sec.id || sIdx"
                  class="rounded-lg border border-default/70 bg-muted/20 p-2 space-y-1 text-xs"
                >
                  <div class="flex items-center justify-between gap-1">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <UBadge
                        :color="
                          sec.category === 'general'
                            ? 'primary'
                            : sec.category === 'suggestion'
                              ? 'warning'
                              : 'secondary'
                        "
                        :label="
                          sec.category === 'general'
                            ? $t('students.general')
                            : sec.category === 'suggestion'
                              ? $t('students.suggestions')
                              : $t('students.specialized')
                        "
                        size="xs"
                        variant="subtle"
                        class="shrink-0"
                      />
                      <strong class="text-highlighted truncate">{{
                        sec.title.th
                      }}</strong>
                    </div>
                    <span class="text-[11px] text-muted shrink-0"
                      >{{ sec.questions?.length || 0 }}
                      {{ $t('students.questions') }}</span
                    >
                  </div>
                  <ul
                    class="list-disc list-inside text-[11px] text-muted space-y-0.5"
                  >
                    <li
                      v-for="q in sec.questions?.slice(0, 2)"
                      :key="q.id"
                      class="truncate"
                    >
                      {{ q.label.th }}
                    </li>
                    <li
                      v-if="(sec.questions?.length || 0) > 2"
                      class="text-primary italic"
                    >
                      {{ $t('students.and') }}
                      {{ (sec.questions?.length || 0) - 2 }}
                      {{ $t('students.more') }}
                    </li>
                  </ul>
                </div>
              </div>
              <div
                v-else
                class="text-xs text-muted text-center py-4 flex-1 flex items-center justify-center"
              >
                {{
                  isLoadingFormVersion
                    ? $t('students.loadingQuestions')
                    : $t('students.thisFormHasNoQuestions')
                }}
              </div>
            </div>
          </div>

          <!-- ============================================================ -->
          <!-- คอลัมน์ที่ 3 (4 ส่วน): 3. ตัวอย่างจดหมายที่จะส่ง (LIVE PREVIEW)      -->
          <!-- ============================================================ -->
          <div class="lg:col-span-4 flex flex-col space-y-3 min-w-0">
            <div
              class="flex items-center justify-between border-b border-default pb-2 shrink-0 flex-wrap gap-2"
            >
              <div
                class="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary"
              >
                <UIcon name="i-lucide-mail-check" class="size-4" />
                <span>{{ $t('students.n3EmailPreview') }}</span>
              </div>

              <div class="flex items-center gap-2">
                <!-- Bulk Preview Student Switcher -->
                <div
                  v-if="
                    sendEmailModalMode === 'bulk' &&
                    bulkModalStudents.length > 1
                  "
                  class="flex items-center gap-1"
                >
                  <span class="text-[11px] text-muted">{{
                    $t('students.preview2')
                  }}</span>
                  <select
                    :value="sendModalStudent?.id"
                    class="h-7 rounded-md border border-default bg-default px-2 text-[11px] text-highlighted focus:border-primary focus:outline-none max-w-[140px] truncate"
                    @change="
                      (e) => {
                        const targetId = (e.target as HTMLSelectElement).value
                        const found = bulkModalStudents.find(
                          (s) => s.id === targetId
                        )
                        if (found) sendModalStudent = found
                      }
                    "
                  >
                    <option
                      v-for="s in bulkModalStudents"
                      :key="s.id"
                      :value="s.id"
                    >
                      {{ getStudentName(s) }}
                    </option>
                  </select>
                </div>

                <!-- Mode Switcher -->
                <div
                  class="inline-flex rounded-lg border border-default bg-default p-0.5 text-xs shadow-2xs"
                >
                  <button
                    type="button"
                    class="px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                    :class="
                      emailPreviewTab === 'design'
                        ? 'bg-primary text-inverted shadow-2xs'
                        : 'text-muted hover:text-highlighted'
                    "
                    @click="emailPreviewTab = 'design'"
                  >
                    {{ $t('students.formatted') }}
                  </button>
                  <button
                    type="button"
                    class="px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                    :class="
                      emailPreviewTab === 'text'
                        ? 'bg-primary text-inverted shadow-2xs'
                        : 'text-muted hover:text-highlighted'
                    "
                    @click="emailPreviewTab = 'text'"
                  >
                    {{ $t('students.plainText') }}
                  </button>
                </div>

                <!-- Quick link to Settings -->
                <UButton
                  :to="$localePath('/app/settings/email')"
                  target="_blank"
                  color="neutral"
                  variant="outline"
                  size="xs"
                  icon="i-lucide-settings-2"
                  :title="$t('students.goToEmailTemplates')"
                >
                  {{ $t('students.settings') }}
                </UButton>
              </div>
            </div>

            <!-- Subject Header Box -->
            <div
              class="rounded-xl border border-default bg-muted/20 p-2.5 text-xs flex items-start gap-2 shadow-2xs shrink-0"
            >
              <span class="text-muted shrink-0 font-semibold">{{
                $t('students.subject')
              }}</span>
              <span
                class="text-highlighted font-bold line-clamp-2 break-words text-xs"
              >
                {{ previewSubject }}
              </span>
            </div>

            <!-- Email Container Frame (Generous full height) -->
            <div
              class="rounded-xl border border-default bg-default overflow-hidden flex flex-col flex-1 shadow-xs min-h-[380px] max-h-[520px]"
            >
              <div
                v-if="isLoadingEmailTemplate"
                class="text-center py-12 text-xs text-muted space-y-2 flex-1 flex flex-col items-center justify-center"
              >
                <UIcon
                  name="i-lucide-loader-2"
                  class="size-6 animate-spin text-primary"
                />
                <p>{{ $t('students.loadingTheEmailTemplate') }}</p>
              </div>

              <!-- Visual HTML Preview -->
              <div
                v-else-if="emailPreviewTab === 'design' && previewHtml"
                class="bg-white text-slate-800 p-4 shadow-inner flex-1 overflow-y-auto overflow-x-hidden text-[13px]"
              >
                <iframe
                  :srcdoc="previewEmailDocument"
                  :title="$t('students.invitationEmailPreview')"
                  sandbox=""
                  referrerpolicy="no-referrer"
                  class="block min-h-[380px] w-full border-0 bg-white"
                />
              </div>

              <!-- Plain Text Preview -->
              <div
                v-else-if="emailPreviewTab === 'text' && previewText"
                class="bg-muted/15 p-4 font-mono text-[11px] text-muted flex-1 overflow-y-auto whitespace-pre-wrap"
              >
                {{ previewText }}
              </div>

              <!-- Fallback Preview -->
              <div
                v-else
                class="p-4 text-xs space-y-2 flex-1 flex flex-col justify-center"
              >
                <p class="text-muted leading-relaxed text-[11px]">
                  เรียน
                  {{
                    (sendEmailModalMode === 'bulk' && sendModalStudent
                      ? bulkStudentEvaluators[sendModalStudent.id]?.name?.trim()
                      : sendEmailForm.evaluatorName?.trim()) || 'ท่านที่นับถือ'
                  }}<br />
                  มหาวิทยาลัยแม่ฟ้าหลวงขอความอนุเคราะห์ให้ท่านทำแบบประเมินผลการฝึกงานของ
                  <strong>{{ getStudentName(sendModalStudent) }}</strong> ({{
                    getProgramDisplay(
                      sendModalStudent?.programId || '',
                      sendModalStudent ?? undefined
                    )
                  }})
                </p>
              </div>
            </div>
          </div>
        </div>

        <!-- Modal Bottom Actions (Unified Footer) -->
        <div
          v-if="
            !sendEmailSuccessData &&
            !bulkSendSuccessData &&
            !(isSendingEvaluationEmail && sendEmailModalMode === 'single')
          "
          class="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-4 border-t border-default bg-muted/20 shrink-0"
        >
          <div class="text-xs text-muted flex items-center gap-2">
            <UIcon
              name="i-lucide-shield-check"
              class="size-4 text-emerald-600"
            />
            <span v-if="sendEmailModalMode === 'bulk'">
              {{ $t('students.evaluationEmailsWithPinsWillBe') }}
              {{ bulkModalStudents.length }}
              {{ $t('students.studentsOneByOne') }}
            </span>
            <span v-else>
              {{ $t('students.theLinkAndPinAreAdded') }}
            </span>
          </div>

          <div class="flex items-center gap-2.5 self-end sm:self-auto">
            <!-- Progress Indicator when bulk sending -->
            <div
              v-if="isSendingEvaluationEmail && sendEmailModalMode === 'bulk'"
              class="flex items-center gap-2 mr-2"
            >
              <UIcon
                name="i-lucide-loader-2"
                class="size-4 animate-spin text-primary"
              />
              <span class="text-xs font-medium text-highlighted">
                {{ $t('students.sending') }} {{ bulkSendProgress.current }}/{{
                  bulkSendProgress.total
                }}:
                <span
                  class="text-primary truncate max-w-[140px] inline-block align-bottom"
                >
                  {{ bulkSendProgress.currentStudentName }}
                </span>
              </span>
            </div>

            <UButton
              color="neutral"
              :label="$t('students.cancel')"
              variant="outline"
              size="md"
              :disabled="isSendingEvaluationEmail"
              @click="finishAndCloseSendModal"
            />

            <!-- Single Mode Submit Button -->
            <UButton
              v-if="sendEmailModalMode === 'single'"
              color="primary"
              icon="i-lucide-send"
              :label="$t('students.confirmAndSend')"
              size="md"
              :loading="isSendingEvaluationEmail"
              :disabled="
                !selectedCompetencySet ||
                !selectedCompetencyVersion ||
                !sendEmailForm.recipientEmail
              "
              @click="handleSendEvaluationEmailSubmit"
            />

            <!-- Bulk Mode Submit Button -->
            <UButton
              v-else
              color="primary"
              icon="i-lucide-send"
              :label="
                $t('students.confirmAndSendAllP0', {
                  p0: bulkModalStudents.length
                })
              "
              size="md"
              :loading="isSendingEvaluationEmail"
              :disabled="
                !selectedCompetencySet ||
                !selectedCompetencyVersion ||
                bulkModalStudents.length === 0
              "
              @click="handleBulkSendEvaluationEmailSubmit"
            />
          </div>
        </div>
      </div>
    </AppModal>

    <AppModal
      :open="Boolean(completionStudent)"
      :title="$t('students.completeInternship')"
      @update:open="
        (value) => {
          if (!value && !completingPlacement) completionStudent = null
        }
      "
    >
      <div class="space-y-4 p-6">
        <h2 class="text-lg font-semibold">
          {{ $t('students.completeInternship') }}
        </h2>
        <p>
          {{ completionStudent?.studentId }} —
          {{ getStudentName(completionStudent) }}
        </p>
        <p class="text-sm text-muted">
          {{ $t('students.confirmTheActualEndDateThailand') }}
        </p>
        <p v-if="completionPlacement" class="text-sm">
          {{ $t('students.started') }}
          {{
            new Date(completionPlacement.startsAt).toLocaleString(dateLocale, {
              timeZone: 'Asia/Bangkok'
            })
          }}
        </p>
        <label class="block" for="completion-ends-at">{{
          $t('students.actualEndDateAndTimeAsia')
        }}</label>
        <UInput
          id="completion-ends-at"
          v-model="completionEndsAt"
          type="datetime-local"
          class="w-full"
          :disabled="completingPlacement"
        />
        <label class="block" for="completion-reason">{{
          $t('students.reasonAndInternshipSignOff')
        }}</label>
        <UTextarea
          id="completion-reason"
          v-model="completionReason"
          :maxlength="1000"
          class="w-full"
          :disabled="completingPlacement"
        />
        <UAlert v-if="completionError" :title="completionError" color="error" />
        <div class="flex justify-end gap-3">
          <UButton
            :label="$t('students.cancel')"
            variant="ghost"
            :disabled="completingPlacement"
            @click="completionStudent = null"
          />
          <UButton
            :label="$t('students.confirmCompletion')"
            :loading="completingPlacement"
            :disabled="
              !completionPlacement ||
              !completionReason.trim() ||
              !bangkokDateTimeInputToIso(completionEndsAt)
            "
            @click="completePlacement"
          />
        </div>
      </div>
    </AppModal>

    <!-- Datalist for Province Auto-complete -->
    <datalist id="province-suggestions">
      <option
        v-for="prov in provincesMasterData?.items"
        :key="prov.id"
        :value="prov.nameTh"
      >
        {{ prov.nameTh }} ({{ prov.nameEn }})
      </option>
    </datalist>
  </div>
</template>
