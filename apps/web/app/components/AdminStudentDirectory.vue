<script setup lang="ts">
import type { components } from '@internship/api-client'
import type { PaginatedItems } from '~/utils/load-all-pages'
import {
  buildStudentEvaluationResult,
  formatCategoryAverage,
  type EvaluationCategoryScore,
  type StudentEvaluationRecord
} from '~/utils/student-evaluation-result'
import type { CohortBenchmark } from '~/components/StudentEvaluationResult.vue'
import { resolveAssignmentForCycle } from '~/utils/cycle-assignment'
import { resolveSafeDownloadUrl } from '~/utils/safe-download-url'

const { t, locale } = useI18n()
const { localized } = useLocalizedText()

// Status and semester text is kept in Thai for the Thai Excel export;
// English mode only changes how it reads on screen.
const STATUS_EN: Readonly<Record<string, string>> = {
  รอระบุผู้ประเมิน: 'No evaluator yet',
  'พบ assignment ซ้ำ': 'Duplicate assignment',
  โหลดสถานะประเมินไม่สำเร็จ: 'Could not load the evaluation status',
  จบการฝึกงานแล้ว: 'Internship completed',
  ส่งอีเมลผิดพลาด: 'Email failed',
  ส่งคำขอประเมินแล้ว: 'Request sent',
  หมดอายุ: 'Expired',
  ระบุผู้ประเมินแล้ว: 'Evaluator set'
}
function statusLabel(text: string): string {
  return locale.value === 'en' ? (STATUS_EN[text] ?? text) : text
}
function semesterLabel(text: string): string {
  if (locale.value !== 'en') return text
  return text
    .replace('ภาคการศึกษาต้น', 'First semester')
    .replace('ภาคการศึกษาปลาย', 'Second semester')
    .replace('ภาคการศึกษาฤดูร้อน', 'Summer term')
    .replace('ภาคการศึกษา', 'Term')
}

interface LocalizedText {
  readonly th: string
  readonly en: string
}

export interface StudentItem extends Pick<
  components['schemas']['Student'],
  | 'advisorName'
  | 'advisorEmail'
  | 'siteVisitAdvisorName'
  | 'siteVisitAdvisorEmail'
> {
  readonly id: string
  readonly studentId: string
  readonly name: string | LocalizedText
  readonly email: string
  readonly schoolId: string
  readonly programId: string
  readonly courseId?: string
  readonly course?: string
  readonly academicTermId?: string
  readonly academicYear?: number
  readonly company?: string
  readonly companyAddress?: string
  readonly province?: string
  readonly semester?: string
  readonly admissionYear?: number
  readonly status: string
  readonly evaluationStatus?: string
  readonly evaluatorName?: string
  readonly evaluatorEmail?: string
  readonly advisor?: LocalizedText
  readonly directoryRelations?: {
    readonly school?: SchoolItem
    readonly program?: ProgramItem
    readonly course?: CourseItem
    readonly term?: {
      readonly id: string
      readonly semester: string
      readonly academicYear: number
    }
    readonly assignments: EvaluationAssignmentItem[]
    readonly placements: PlacementItem[]
  }
}

export interface CourseItem {
  readonly id: string
  readonly courseCode?: string
  readonly programIds?: string[]
  readonly name: LocalizedText
}

export interface OrganizationItem {
  readonly id: string
  readonly organizationCode?: string
  readonly name?: LocalizedText
  readonly address?: Readonly<Record<string, string>>
}

export interface SchoolItem {
  readonly id: string
  readonly schoolCode: string
  readonly name: LocalizedText
}

export interface ProgramItem {
  readonly id: string
  readonly schoolId: string
  readonly programCode: string
  readonly name: LocalizedText
}

export interface EvaluatorItem {
  readonly id: string
  readonly organizationId?: string
  readonly name: LocalizedText
  readonly email: string
  readonly position?: LocalizedText
}

export interface EvaluationAssignmentItem {
  readonly id: string
  readonly studentId: string
  readonly cycleId?: string
  readonly placementId?: string
  readonly evaluatorId: string
  readonly deadlineAt: string
  readonly status:
    | 'pending'
    | 'inProgress'
    | 'submitted'
    | 'expired'
    | 'reopened'
    | 'email_error'
  readonly categoryScores?: {
    readonly hardSkill: EvaluationCategoryScore
    readonly softSkill: EvaluationCategoryScore
    readonly scoringPolicyVersion: string
  }
  readonly evaluator?: EvaluatorItem
}

export interface PlacementItem {
  readonly id: string
  readonly studentId: string
  readonly organizationId: string
  readonly academicTermId?: string
  readonly academicTerm?: {
    readonly id: string
    readonly semester: string
    readonly academicYear: number
  }
  readonly positionTitle?: LocalizedText
  readonly startsAt?: string
  readonly endsAt?: string
  readonly status: string
  readonly organization?: OrganizationItem
}

interface StudentDirectoryData {
  readonly summary: {
    readonly all: number
    readonly submitted: number
    readonly inProgress: number
    readonly emailError: number
    readonly pending: number
    readonly expired: number
    readonly assignmentAmbiguous: number
  }
  readonly facets: {
    readonly academicYears: number[]
    readonly semesters: string[]
    readonly schoolIds: string[]
    readonly schools: SchoolItem[]
    readonly statuses: string[]
  }
}

interface StudentDirectoryResponse extends PaginatedItems<StudentItem> {
  readonly directory?: StudentDirectoryData
}

const props = withDefaults(
  defineProps<{
    refreshVersion?: number
  }>(),
  {
    refreshVersion: 0
  }
)

const emit = defineEmits<{
  (e: 'refresh'): void
  (
    e: 'openDocument',
    payload: { type: 'certification' | 'referral'; row: EnrichedStudentRow }
  ): void
}>()

const toast = useToast()
const api = useApi()
const directoryStudents = ref<StudentItem[]>([])
const directoryTotal = ref(0)
const directoryData = ref<StudentDirectoryData | null>(null)
const directoryLoading = ref(false)
const directoryError = ref('')
const exportLoading = ref(false)
const studentDirectoryExportKeys = new Map<string, string>()
let directoryRequestVersion = 0

// Filter states
const selectedYear = ref<string>('all')
const selectedSemester = ref<string>('all')
const selectedSchool = ref<string>('all')
const selectedStatus = ref<string>('all')
const searchQuery = ref<string>('')
const exportMenuOpen = ref<boolean>(false)

// Detail modal state
const detailModalOpen = ref<boolean>(false)
const activeStudentRow = ref<EnrichedStudentRow | null>(null)
const evaluationResult = ref<ReturnType<
  typeof buildStudentEvaluationResult
> | null>(null)
const adminCohortMean = ref<CohortBenchmark | null>(null)
const evaluationResultLoading = ref(false)
const evaluationResultError = ref('')
let evaluationRequestVersion = 0

interface EvaluationReadResponse {
  readonly evaluations?: readonly (StudentEvaluationRecord & {
    readonly id: string
    readonly supersededAt?: string
  })[]
}

function hasCategoryAverage(
  score: EvaluationCategoryScore | undefined
): boolean {
  return typeof score?.average === 'number' && Number.isFinite(score.average)
}

export interface EnrichedStudentRow {
  student: StudentItem
  assignment?: EvaluationAssignmentItem
  evaluator?: EvaluatorItem
  school?: SchoolItem
  program?: ProgramItem
  placement?: PlacementItem
  studentId: string
  name: string
  nameTh: string
  nameEn: string
  email: string
  schoolTh: string
  schoolEn: string
  schoolCode: string
  programTh: string
  programEn: string
  programCode: string
  courseId?: string
  courseTh: string
  courseEn: string
  courseDisplay: string
  academicYear: number | string
  academicYearEn: number | string
  semester: string
  semesterEn: string
  company: string
  companyAddress: string
  province: string
  advisorTh: string
  advisorEn: string
  evaluatorTh: string
  evaluatorEn: string
  evaluatorPositionTh: string
  evaluatorPositionEn: string
  evaluatorEmail: string
  status:
    | 'pending'
    | 'inProgress'
    | 'submitted'
    | 'expired'
    | 'reopened'
    | 'email_error'
    | 'assignment_ambiguous'
    | 'assignment_load_error'
  statusTh: string
  statusEn: string
  hardSkillScore?: EvaluationCategoryScore
  softSkillScore?: EvaluationCategoryScore
  commentsTh: string
  commentsEn: string
}

// Enrich current server page. Excel export reloads all matching pages on demand.
function enrichStudents(
  studentsList: readonly StudentItem[]
): EnrichedStudentRow[] {
  return studentsList.map((student) => {
    const school = student.directoryRelations?.school
    const program = student.directoryRelations?.program
    const course = student.directoryRelations?.course

    const studentAssignments = student.directoryRelations?.assignments ?? []
    const studentPlacements = student.directoryRelations?.placements ?? []
    const termPlacement = student.academicTermId
      ? studentPlacements.find(
          (p) => p.academicTermId === student.academicTermId
        )
      : undefined
    const assignmentResolution = resolveAssignmentForCycle(studentAssignments)
    const assignment = assignmentResolution.assignment

    // Match evaluator
    const evaluator = assignment ? assignment.evaluator : undefined

    const placement = assignment?.placementId
      ? studentPlacements.find((p) => p.id === assignment.placementId)
      : termPlacement ||
        (studentPlacements.length === 1 ? studentPlacements[0] : undefined)
    const directoryTerm = student.directoryRelations?.term
    const studentTerm =
      directoryTerm?.id === student.academicTermId
        ? directoryTerm
        : placement?.academicTerm

    // ข้อมูลจริง: ถ้าไม่มี ให้แสดง '-' ตามที่ผู้ใช้กำหนด (ห้ามสร้างขึ้นมาเอง)
    const advisorTh =
      student.advisorName ||
      student.siteVisitAdvisorName ||
      student.advisor?.th ||
      '-'
    const advisorEn =
      student.advisorName ||
      student.siteVisitAdvisorName ||
      student.advisor?.en ||
      '-'

    const evaluatorTh = evaluator?.name?.th || '-'
    const evaluatorEn = evaluator?.name?.en || '-'
    const evaluatorPositionTh = evaluator?.position?.th || '-'
    const evaluatorPositionEn = evaluator?.position?.en || '-'
    const evaluatorEmail = evaluator?.email || '-'

    const org = placement ? placement.organization : undefined

    const company = student.company || org?.name?.th || org?.name?.en || '-'
    const orgAddress =
      org?.address?.street ||
      org?.address?.location ||
      org?.address?.fullAddress ||
      ''
    const companyAddress = student.companyAddress || orgAddress || '-'
    const province = student.province || org?.address?.province || '-'

    let yearTh: number | string = '-'
    let yearEn: number | string = '-'
    const academicYear = studentTerm?.academicYear ?? student.academicYear
    if (typeof academicYear === 'number' && Number.isFinite(academicYear)) {
      yearTh = academicYear > 2400 ? academicYear : academicYear + 543
      yearEn = academicYear > 2400 ? academicYear - 543 : academicYear
    }

    const rawSem = (studentTerm?.semester ?? student.semester)?.trim() || ''
    let semester = '-'
    if (rawSem) {
      const semLower = rawSem.toLowerCase()
      if (
        semLower === 'first' ||
        semLower === '1' ||
        semLower === 'ภาคการศึกษาต้น'
      ) {
        semester = 'ภาคการศึกษาต้น'
      } else if (
        semLower === 'second' ||
        semLower === '2' ||
        semLower === 'ภาคการศึกษาปลาย'
      ) {
        semester = 'ภาคการศึกษาปลาย'
      } else if (
        semLower === 'third' ||
        semLower === '3' ||
        semLower === 'summer' ||
        semLower.includes('ฤดูร้อน')
      ) {
        semester = 'ภาคการศึกษาฤดูร้อน'
      } else {
        semester = rawSem
      }
    }
    const normalizedSemester = rawSem.toLowerCase()
    const semesterEn =
      normalizedSemester === 'first' ||
      normalizedSemester === '1' ||
      normalizedSemester === 'ภาคการศึกษาต้น'
        ? 'Semester 1'
        : normalizedSemester === 'second' ||
            normalizedSemester === '2' ||
            normalizedSemester === 'ภาคการศึกษาปลาย'
          ? 'Semester 2'
          : normalizedSemester === 'third' ||
              normalizedSemester === '3' ||
              normalizedSemester === 'summer' ||
              normalizedSemester.includes('ฤดูร้อน')
            ? 'Summer Session'
            : rawSem || '-'

    // Status translations
    const rawEvalStatus = assignmentResolution.unavailable
      ? 'assignment_load_error'
      : assignmentResolution.ambiguous
        ? 'assignment_ambiguous'
        : assignment?.status ||
          (student as unknown as { evaluationStatus?: string })
            .evaluationStatus ||
          'pending'
    let status:
      | 'pending'
      | 'inProgress'
      | 'submitted'
      | 'expired'
      | 'reopened'
      | 'email_error'
      | 'assignment_ambiguous'
      | 'assignment_load_error' = 'pending'
    let statusTh = 'รอระบุผู้ประเมิน'
    let statusEn = 'Awaiting Evaluator'
    const commentsTh = '-'
    const commentsEn = '-'

    if (rawEvalStatus === 'assignment_ambiguous') {
      status = 'assignment_ambiguous'
      statusTh = 'พบ assignment ซ้ำ'
      statusEn = 'Duplicate assignments'
    } else if (rawEvalStatus === 'assignment_load_error') {
      status = 'assignment_load_error'
      statusTh = 'โหลดสถานะประเมินไม่สำเร็จ'
      statusEn = 'Could not load evaluation status'
    } else if (rawEvalStatus === 'submitted') {
      status = 'submitted'
      statusTh = 'จบการฝึกงานแล้ว'
      statusEn = 'Submitted'
    } else if (rawEvalStatus === 'email_error') {
      status = 'email_error'
      statusTh = 'ส่งอีเมลผิดพลาด'
      statusEn = 'Email Error'
    } else if (
      rawEvalStatus === 'inProgress' ||
      rawEvalStatus === 'awaiting_response' ||
      rawEvalStatus === 'pending' ||
      rawEvalStatus === 'reopened'
    ) {
      status = 'inProgress'
      statusTh = 'ส่งคำขอประเมินแล้ว'
      statusEn = 'Awaiting Response'
    } else if (rawEvalStatus === 'expired') {
      status = 'expired'
      statusTh = 'หมดอายุ'
      statusEn = 'Expired'
    } else if (
      rawEvalStatus === 'evaluator_assigned' ||
      Boolean(student.evaluatorName?.trim() || student.evaluatorEmail?.trim())
    ) {
      status = 'pending'
      statusTh = 'ระบุผู้ประเมินแล้ว'
      statusEn = 'Evaluator Assigned'
    } else {
      status = 'pending'
      statusTh = 'รอระบุผู้ประเมิน'
      statusEn = 'Awaiting Evaluator'
    }

    let courseDisplay = '-'
    let courseTh = '-'
    let courseEn = '-'
    const rawCourse = student.course?.trim() || ''
    const courseThName = course?.name?.th?.trim() || ''
    const courseEnName = course?.name?.en?.trim() || ''
    if (rawCourse) {
      if (
        rawCourse.toLowerCase().includes('coop') ||
        rawCourse.includes('สหกิจ')
      ) {
        courseDisplay = 'Cooperative Education'
        courseTh = 'สหกิจศึกษา'
        courseEn = 'Cooperative Education'
      } else if (
        rawCourse.toLowerCase().includes('intern') ||
        rawCourse.includes('ฝึกงาน')
      ) {
        courseDisplay = 'Internship'
        courseTh = 'การฝึกงาน'
        courseEn = 'Internship'
      } else {
        courseDisplay = rawCourse
        courseTh = rawCourse
        courseEn = rawCourse
      }
    } else if (courseThName || courseEnName) {
      if (
        courseEnName.toLowerCase().includes('coop') ||
        courseThName.includes('สหกิจ')
      ) {
        courseDisplay = 'Cooperative Education'
        courseTh = 'สหกิจศึกษา'
        courseEn = 'Cooperative Education'
      } else if (
        courseEnName.toLowerCase().includes('intern') ||
        courseThName.includes('ฝึกงาน')
      ) {
        courseDisplay = 'Internship'
        courseTh = courseThName || 'การฝึกงาน'
        courseEn = courseEnName || 'Internship'
      } else {
        courseDisplay = courseEnName || courseThName
        courseTh = courseThName || courseEnName
        courseEn = courseEnName || courseThName
      }
    }

    const resolvedStudentName =
      typeof student.name === 'string'
        ? student.name
        : student.name?.th || student.name?.en || student.studentId

    return {
      student,
      assignment,
      evaluator,
      school,
      program,
      placement,
      studentId: student.studentId,
      name: resolvedStudentName,
      nameTh:
        typeof student.name === 'object' && student.name !== null
          ? student.name.th || student.name.en || student.studentId
          : resolvedStudentName,
      nameEn:
        typeof student.name === 'object' && student.name !== null
          ? student.name.en || student.name.th || student.studentId
          : resolvedStudentName,
      email: student.email,
      schoolTh: school?.name?.th || '-',
      schoolEn: school?.name?.en || '-',
      schoolCode: school?.schoolCode || '-',
      programTh: program?.name?.th || '-',
      programEn: program?.name?.en || '-',
      programCode: program?.programCode || '-',
      courseId: student.courseId,
      courseTh,
      courseEn,
      courseDisplay,
      academicYear: yearTh,
      academicYearEn: yearEn,
      semester,
      semesterEn,
      company,
      companyAddress,
      province,
      advisorTh,
      advisorEn,
      evaluatorTh,
      evaluatorEn,
      evaluatorPositionTh,
      evaluatorPositionEn,
      evaluatorEmail,
      status,
      statusTh,
      statusEn,
      hardSkillScore: assignment?.categoryScores?.hardSkill,
      softSkillScore: assignment?.categoryScores?.softSkill,
      commentsTh,
      commentsEn
    }
  })
}

const enrichedRows = computed<EnrichedStudentRow[]>(() =>
  enrichStudents(directoryStudents.value)
)

// Facets come from the API's actor-scoped candidate set, not the current page.
const availableYears = computed<string[]>(() =>
  [
    ...new Set(
      (directoryData.value?.facets.academicYears ?? []).map((year) =>
        String(year > 2400 ? year : year + 543)
      )
    )
  ].sort((a, b) => Number(b) - Number(a))
)

function displaySemester(value: string): string {
  const normalized = value.trim().toLowerCase()
  if (['1', 'first', 'ภาคการศึกษาต้น'].includes(normalized)) {
    return 'ภาคการศึกษาต้น'
  }
  if (['2', 'second', 'ภาคการศึกษาปลาย'].includes(normalized)) {
    return 'ภาคการศึกษาปลาย'
  }
  if (
    ['3', 'third', 'summer'].includes(normalized) ||
    normalized.includes('ฤดูร้อน')
  ) {
    return 'ภาคการศึกษาฤดูร้อน'
  }
  return value
}

const availableSemesters = computed<string[]>(() =>
  [
    ...new Set(
      (directoryData.value?.facets.semesters ?? []).map(displaySemester)
    )
  ].sort()
)

const availableSchools = computed<
  { id: string; nameTh: string; schoolCode: string }[]
>(() => {
  return (directoryData.value?.facets.schools ?? [])
    .map((school) => ({
      id: school.id,
      nameTh: school.name.th || school.id,
      schoolCode: school.schoolCode
    }))
    .sort((a, b) => a.nameTh.localeCompare(b.nameTh, 'th'))
})

const statusLabels: Record<string, { labelTh: string; icon: string }> = {
  pending: { labelTh: t('studentDirectory.noEvaluatorYet'), icon: '⚪' },
  inProgress: { labelTh: t('studentDirectory.requestSent'), icon: '🟡' },
  submitted: { labelTh: t('studentDirectory.internshipCompleted'), icon: '🟢' },
  expired: { labelTh: t('studentDirectory.expired'), icon: '🔴' },
  email_error: { labelTh: t('studentDirectory.emailFailed'), icon: '❌' },
  assignment_ambiguous: {
    labelTh: t('studentDirectory.duplicateAssignment'),
    icon: '⚠️'
  }
}

const defaultStatusesList = [
  {
    value: 'pending',
    labelTh: t('studentDirectory.noEvaluatorYet'),
    icon: '⚪'
  },
  {
    value: 'inProgress',
    labelTh: t('studentDirectory.requestSent'),
    icon: '🟡'
  },
  {
    value: 'submitted',
    labelTh: t('studentDirectory.internshipCompleted'),
    icon: '🟢'
  },
  {
    value: 'email_error',
    labelTh: t('studentDirectory.emailFailed'),
    icon: '❌'
  },
  { value: 'expired', labelTh: t('studentDirectory.expired'), icon: '🔴' }
]

const availableStatuses = computed(() =>
  (directoryData.value?.facets.statuses ?? []).flatMap((value) => {
    if (value === 'cycle_unselected') return []
    const label = statusLabels[value]
    return label ? [{ value, ...label }] : []
  })
)

const yearSelectOptions = computed(() => [
  { value: 'all', label: t('studentDirectory.allYears') },
  ...availableYears.value.map((yr) => ({
    value: yr,
    label: t('studentDirectory.academicYearP1P0', {
      p0: yr,
      p1: Number(yr) - 543
    })
  }))
])

const semesterSelectOptions = computed(() => [
  { value: 'all', label: t('studentDirectory.allTerms') },
  ...availableSemesters.value.map((sem) => ({
    value: sem,
    label: sem
  }))
])

const schoolSelectOptions = computed(() => [
  { value: 'all', label: t('studentDirectory.allSchools') },
  ...availableSchools.value.map((sch) => ({
    value: sch.id,
    label: `${sch.nameTh} ${sch.schoolCode ? `(${sch.schoolCode})` : ''}`.trim()
  }))
])

const statusSelectOptions = computed(() => {
  const dynamic = availableStatuses.value
  const list = dynamic.length > 0 ? dynamic : defaultStatusesList
  return [
    { value: 'all', label: t('studentDirectory.allStatuses') },
    ...list.map((st) => ({
      value: st.value,
      label: `${st.icon} ${st.labelTh}`
    }))
  ]
})

// Auto-reset filters if current value is invalid or not in available options
watch(
  availableYears,
  (years) => {
    if (selectedYear.value !== 'all' && !years.includes(selectedYear.value)) {
      selectedYear.value = 'all'
    }
  },
  { immediate: true }
)

watch(
  availableSemesters,
  (sems) => {
    if (
      selectedSemester.value !== 'all' &&
      !sems.includes(selectedSemester.value) &&
      selectedSemester.value !== '1'
    ) {
      selectedSemester.value = 'all'
    }
  },
  { immediate: true }
)

watch(
  availableSchools,
  (schs) => {
    if (
      selectedSchool.value !== 'all' &&
      !schs.some((s) => s.id === selectedSchool.value)
    ) {
      selectedSchool.value = 'all'
    }
  },
  { immediate: true }
)

watch(
  availableStatuses,
  (statuses) => {
    if (
      selectedStatus.value !== 'all' &&
      !statuses.some((s) => s.value === selectedStatus.value)
    ) {
      selectedStatus.value = 'all'
    }
  },
  { immediate: true }
)

// API returns filtered current page and whole-filter summary.
const filteredRows = computed(() => enrichedRows.value)

// Stats counters
const stats = computed(() => {
  return (
    directoryData.value?.summary ?? {
      all: directoryTotal.value,
      submitted: 0,
      inProgress: 0,
      emailError: 0,
      pending: 0,
      expired: 0,
      assignmentAmbiguous: 0
    }
  )
})

// Pagination (Configurable: 5, 10, 15, 20 items per page)
const page = ref(1)
const pageSize = ref(5)
const paginatedRows = computed(() => filteredRows.value)

function directoryQuery(
  requestedPage: number,
  requestedPageSize: number,
  includeDirectoryData = false
): Record<string, string | number | boolean> {
  const query: Record<string, string | number | boolean> = {
    page: requestedPage,
    pageSize: requestedPageSize,
    includeDirectoryData
  }
  const search = searchQuery.value.trim().slice(0, 100)
  if (search) query.search = search
  if (selectedSchool.value !== 'all') query.schoolId = selectedSchool.value
  if (
    selectedYear.value !== 'all' &&
    Number.isInteger(Number(selectedYear.value))
  ) {
    query.academicYear = Number(selectedYear.value)
  }
  if (selectedSemester.value !== 'all') {
    query.semester = selectedSemester.value
  }
  if (selectedStatus.value !== 'all') {
    query.evaluationStatus = selectedStatus.value
  }
  return query
}

async function loadDirectoryPage(includeData: boolean): Promise<void> {
  if (!import.meta.client) return
  const requestVersion = ++directoryRequestVersion
  const withDirectoryData = includeData || !directoryData.value
  directoryLoading.value = true
  directoryError.value = ''
  try {
    const result = await api<StudentDirectoryResponse>('/students', {
      query: directoryQuery(page.value, pageSize.value, withDirectoryData)
    })
    if (requestVersion !== directoryRequestVersion) return
    directoryStudents.value = result.items
    directoryTotal.value = result.meta.total
    if (result.directory) {
      directoryData.value = result.directory
    }
  } catch (error) {
    if (requestVersion !== directoryRequestVersion) return
    directoryStudents.value = []
    directoryTotal.value = 0
    directoryError.value = t('studentDirectory.couldNotLoadTheStudentRegister')
    console.error('Failed to load Student directory page:', error)
  } finally {
    if (requestVersion === directoryRequestVersion) {
      directoryLoading.value = false
    }
  }
}

let directorySearchTimer: ReturnType<typeof setTimeout> | undefined
watch(
  [selectedYear, selectedSemester, selectedSchool, selectedStatus, searchQuery],
  () => {
    page.value = 1
    clearTimeout(directorySearchTimer)
    directorySearchTimer = setTimeout(() => void loadDirectoryPage(false), 250)
  }
)
watch([page, pageSize], () => void loadDirectoryPage(false))
watch(
  () => props.refreshVersion,
  (version) => {
    if (version > 0) void loadDirectoryPage(true)
  }
)
onMounted(() => void loadDirectoryPage(true))
// Reset filters
function resetFilters(): void {
  selectedYear.value = 'all'
  selectedSemester.value = 'all'
  selectedSchool.value = 'all'
  selectedStatus.value = 'all'
  searchQuery.value = ''
  page.value = 1
}

// Copy the Student's business identifier to the clipboard.
async function copyStudentId(studentId: string): Promise<void> {
  if (!import.meta.client) return

  try {
    await navigator.clipboard.writeText(studentId)
    toast.add({
      title: t('studentDirectory.studentIdCopied'),
      description: t('studentDirectory.copiedStudentIdP0', { p0: studentId }),
      color: 'success',
      icon: 'i-lucide-check'
    })
  } catch {
    toast.add({
      title: t('studentDirectory.couldNotCopyTheStudentId'),
      description: t('studentDirectory.pleaseCopyTheStudentIdManually'),
      color: 'error'
    })
  }
}

// Open the record first, then load the persisted final result for this assignment.
function openDetail(row: EnrichedStudentRow): void {
  evaluationRequestVersion += 1
  evaluationResult.value = null
  adminCohortMean.value = null
  evaluationResultLoading.value = false
  evaluationResultError.value = ''
  activeStudentRow.value = row
  detailModalOpen.value = true
  if (row.status === 'submitted') void loadEvaluationResult(row)
}

async function loadEvaluationResult(row: EnrichedStudentRow): Promise<void> {
  const requestVersion = ++evaluationRequestVersion
  evaluationResult.value = null
  adminCohortMean.value = null
  evaluationResultError.value = ''
  if (!row.assignment?.id) {
    evaluationResultError.value = t(
      'studentDirectory.noAssignmentFoundForThisEvaluation'
    )
    return
  }

  evaluationResultLoading.value = true
  try {
    const [response, benchmark] = await Promise.all([
      api<EvaluationReadResponse>(
        `/evaluations/${encodeURIComponent(row.assignment.id)}`
      ),
      api<CohortBenchmark>(
        `/evaluations/cohort-mean?studentId=${encodeURIComponent(row.studentId)}`
      ).catch((): CohortBenchmark => ({
        available: false,
        cohortSize: 0,
        unavailableReason: 'error'
      }))
    ])
    if (requestVersion !== evaluationRequestVersion) return
    adminCohortMean.value = benchmark
    const final = response.evaluations?.find((item) => !item.supersededAt)
    if (!final) {
      evaluationResultError.value = t(
        'studentDirectory.theStatusSaysSubmittedButNo'
      )
      return
    }
    evaluationResult.value = buildStudentEvaluationResult(final)
  } catch {
    if (requestVersion === evaluationRequestVersion) {
      evaluationResultError.value = t(
        'studentDirectory.couldNotLoadTheEvaluationPlease'
      )
    }
  } finally {
    if (requestVersion === evaluationRequestVersion) {
      evaluationResultLoading.value = false
    }
  }
}

function openDoc(
  type: 'certification' | 'referral',
  row: EnrichedStudentRow
): void {
  emit('openDocument', { type, row })
}

// =============================================================================
// EDIT & DELETE STUDENT ACTIONS
// =============================================================================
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

const editSemesterSelectOptions = computed(() => {
  const opts = [
    { value: '', label: t('studentDirectory.chooseATerm') },
    {
      value: 'ภาคการศึกษาต้น',
      label: t('studentDirectory.term1FirstSemester')
    },
    {
      value: 'ภาคการศึกษาปลาย',
      label: t('studentDirectory.term2SecondSemester')
    },
    {
      value: 'ภาคการศึกษาฤดูร้อน',
      label: t('studentDirectory.term3Summer')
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
      label: editForm.value.semester
    })
  }
  return opts
})

function openEditModal(row: EnrichedStudentRow): void {
  const s = row.student
  editingStudentId.value = s.id
  editForm.value = {
    studentId: s.studentId,
    name: row.name,
    email: s.email || '',
    schoolId: s.schoolId || '',
    programId: s.programId || '',
    courseId: s.courseId || '',
    semester: s.semester || '',
    company: s.company || '',
    companyAddress:
      (s as unknown as { companyAddress?: string }).companyAddress ||
      row.companyAddress ||
      '',
    province: s.province || '',
    academicYear: s.academicYear ?? '',
    admissionYear: s.admissionYear ?? ''
  }
  isEditModalOpen.value = true
}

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
        academicYear: optionalYear(editForm.value.academicYear),
        admissionYear: optionalYear(editForm.value.admissionYear)
      }
    })

    toast.add({
      title: t('studentDirectory.studentUpdated'),
      description: t('studentDirectory.updatedP0P1', {
        p0: editForm.value.name,
        p1: editForm.value.studentId
      }),
      color: 'success'
    })

    isEditModalOpen.value = false
    void loadDirectoryPage(true)
    emit('refresh')
  } catch (err: unknown) {
    const msg =
      err instanceof Error
        ? err.message
        : t('studentDirectory.couldNotUpdateTheData')
    toast.add({
      title: t('studentDirectory.updateFailed'),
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

async function handleDeleteStudent(row: EnrichedStudentRow) {
  if (
    !confirm(
      t('studentDirectory.deleteTheStudentP0P1', {
        p0: row.name,
        p1: row.studentId
      })
    )
  ) {
    return
  }
  const studentIdentifier =
    row.student?.id || (row as unknown as { id?: string }).id || row.studentId
  try {
    await api(`/students/${studentIdentifier}`, {
      method: 'DELETE'
    })
    toast.add({
      title: t('studentDirectory.deleted'),
      description: t('studentDirectory.deletedP0', { p0: row.name }),
      color: 'success'
    })
    void loadDirectoryPage(true)
    emit('refresh')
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
    let description = t('studentDirectory.couldNotDeleteTheStudent')
    if (errorCode === 'STUDENT_HAS_OPEN_PLACEMENT') {
      description = t('studentDirectory.cannotDeleteTheStudentHasAn')
    } else if (errorCode === 'STUDENT_STATUS_CHANGED') {
      description = t('studentDirectory.theStudentSStatusChangedPlease')
    }
    toast.add({
      title: t('studentDirectory.actionFailed'),
      description,
      color: 'error'
    })
  }
}

// Dropdown Action Menu for each student row (3 dots icon)
function getRowActions(row: EnrichedStudentRow) {
  return [
    [
      {
        label: t('studentDirectory.viewResultsAndCompetencies'),
        icon: 'i-lucide-eye',
        onSelect: () => openDetail(row)
      }
    ],
    [
      {
        label: t('studentDirectory.edit'),
        icon: 'i-lucide-pencil',
        onSelect: () => openEditModal(row)
      }
    ],
    [
      {
        label:
          row.status === 'submitted'
            ? 'Certificate'
            : t('studentDirectory.certificateNotReady'),
        icon: 'i-lucide-award',
        disabled: row.status !== 'submitted',
        onSelect: () => openDoc('certification', row)
      },
      {
        label:
          row.status === 'submitted'
            ? 'Transcript'
            : t('studentDirectory.transcriptNotReady'),
        icon: 'i-lucide-file-text',
        disabled: row.status !== 'submitted',
        onSelect: () => openDoc('referral', row)
      }
    ],
    [
      {
        label: t('studentDirectory.delete'),
        icon: 'i-lucide-trash-2',
        color: 'error' as const,
        onSelect: () => handleDeleteStudent(row)
      }
    ]
  ]
}

// =============================================================================
// BILINGUAL EXCEL EXPORT (ภาษาไทย & ภาษาอังกฤษ) อิงตามข้อมูลจริงในฐานข้อมูล
// =============================================================================
const exportModalOpen = ref(false)
const exportForm = ref({
  academicYear: '',
  schoolId: 'all',
  programId: 'all',
  semester: 'all',
  locale: 'th' as 'th' | 'en'
})

const exportYearOptions = computed(() =>
  availableYears.value.map((yr) => ({
    value: yr,
    label: t('studentDirectory.academicYearP1P0', {
      p0: yr,
      p1: Number(yr) - 543
    })
  }))
)

function openExportModal(locale: 'th' | 'en' = 'th'): void {
  exportForm.value.locale = locale
  if (selectedYear.value && selectedYear.value !== 'all') {
    exportForm.value.academicYear = selectedYear.value
  } else if (availableYears.value.length > 0) {
    exportForm.value.academicYear = availableYears.value[0] || ''
  } else {
    exportForm.value.academicYear = ''
  }
  exportForm.value.schoolId = selectedSchool.value || 'all'
  exportForm.value.programId = 'all'
  exportForm.value.semester = selectedSemester.value || 'all'
  exportModalOpen.value = true
}

function setExportSchool(value: string): void {
  exportForm.value.schoolId = value
  exportForm.value.programId = 'all'
}

async function confirmExport(): Promise<void> {
  if (!exportForm.value.academicYear) {
    toast.add({
      title: t('studentDirectory.pleaseChooseTheAcademicYear'),
      description: t('studentDirectory.anAcademicYearIsNeededFor'),
      color: 'warning',
      icon: 'i-lucide-alert-triangle'
    })
    return
  }

  const rawYear = Number(exportForm.value.academicYear)
  const academicYear = !Number.isNaN(rawYear)
    ? rawYear > 2400
      ? rawYear - 543
      : rawYear
    : undefined

  const filters: Record<string, unknown> = {}
  if (academicYear) filters.academicYear = academicYear
  if (exportForm.value.schoolId && exportForm.value.schoolId !== 'all') {
    filters.schoolId = exportForm.value.schoolId
  }
  if (exportForm.value.programId && exportForm.value.programId !== 'all') {
    filters.programId = exportForm.value.programId
  }
  if (exportForm.value.semester && exportForm.value.semester !== 'all') {
    filters.semester = exportForm.value.semester
  }

  await runExport(exportForm.value.locale, filters)
}

async function runExport(
  locale: 'th' | 'en',
  filters: Record<string, unknown>
): Promise<void> {
  if (!import.meta.client) return

  exportLoading.value = true
  const keyScope = JSON.stringify({ locale, filters })
  const idempotencyKey =
    studentDirectoryExportKeys.get(keyScope) ?? crypto.randomUUID()
  studentDirectoryExportKeys.set(keyScope, idempotencyKey)
  try {
    let report = await api<{
      id: string
      status: 'queued' | 'processing' | 'ready' | 'failed' | 'expired'
      rowCount: number
    }>('/reports/exports', {
      method: 'POST',
      headers: { 'idempotency-key': idempotencyKey },
      body: {
        reportType: 'studentDirectory',
        filters,
        locale,
        format: 'xlsx'
      }
    })
    if (report.rowCount === 0) {
      studentDirectoryExportKeys.delete(keyScope)
      toast.add({
        title: t('studentDirectory.nothingToExport'),
        description: t('studentDirectory.noStudentsMatchTheSelectedFilters'),
        color: 'warning',
        icon: 'i-lucide-alert-triangle'
      })
      return
    }
    const pollUntil = Date.now() + 120_000
    while (
      (report.status === 'queued' || report.status === 'processing') &&
      Date.now() < pollUntil
    ) {
      await new Promise((resolve) => setTimeout(resolve, 1200))
      report = await api<typeof report>(
        `/reports/exports/${encodeURIComponent(report.id)}`
      )
    }

    if (report.status === 'queued' || report.status === 'processing') {
      toast.add({
        title: t('studentDirectory.preparingReport'),
        description: t('studentDirectory.theRequestIsStillQueuedExport'),
        color: 'warning',
        icon: 'i-lucide-clock'
      })
      return
    }
    if (report.status !== 'ready') {
      studentDirectoryExportKeys.delete(keyScope)
      toast.add({
        title: t('studentDirectory.couldNotCreateTheReport'),
        description: t('studentDirectory.theExportExpiredOrFailedPlease'),
        color: 'error',
        icon: 'i-lucide-circle-alert'
      })
      return
    }

    const download = await api<{ url: string }>(
      `/reports/exports/${encodeURIComponent(report.id)}/download-url`
    )
    const safeDownloadUrl = resolveSafeDownloadUrl(
      download.url,
      window.location.protocol
    )
    if (!safeDownloadUrl) {
      throw new Error('Received an invalid download URL')
    }
    studentDirectoryExportKeys.delete(keyScope)
    const dateStamp = new Date().toISOString().slice(0, 10).replaceAll('-', '')
    const filename = `MFU_Internship_Report_${locale === 'th' ? 'TH' : 'EN'}_${dateStamp}.xlsx`
    const sameOrigin =
      new URL(safeDownloadUrl, window.location.href).origin ===
      window.location.origin
    let href = safeDownloadUrl
    let objectUrl: string | undefined
    if (sameOrigin) {
      // Same-origin API downloads need the session cookie, so read the file ourselves.
      const fileRes = await fetch(safeDownloadUrl, {
        credentials: 'same-origin'
      })
      if (!fileRes.ok) {
        throw new Error(
          `Failed to download report file (HTTP ${fileRes.status})`
        )
      }
      objectUrl = window.URL.createObjectURL(await fileRes.blob())
      href = objectUrl
    }
    // A cross-origin presigned storage URL is outside connect-src and CORS, so let the browser
    // navigate to it; the storage response carries Content-Disposition: attachment.
    const a = document.createElement('a')
    a.href = href
    a.download = filename
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    if (objectUrl) window.URL.revokeObjectURL(objectUrl)
    toast.add({
      title:
        locale === 'th'
          ? t('studentDirectory.excelReportThaiExported')
          : 'Excel Report Exported (English)',
      description: t('studentDirectory.preparedP0Rows', {
        p0: report.rowCount
      }),
      color: 'success',
      icon: 'i-lucide-file-spreadsheet'
    })

    exportModalOpen.value = false
    exportMenuOpen.value = false
  } catch (error) {
    console.error('Failed to export Student directory:', error)
    toast.add({
      title: t('studentDirectory.exportFailed'),
      description: t('studentDirectory.couldNotRequestOrDownloadThe'),
      color: 'error',
      icon: 'i-lucide-circle-alert'
    })
  } finally {
    exportLoading.value = false
  }
}
</script>

<template>
  <div class="space-y-5">
    <!-- ========================================================================= -->
    <!-- 1. ส่วนหัวทะเบียนนักศึกษาและปุ่มส่งออก Excel                              -->
    <!-- ========================================================================= -->
    <div
      class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-default rounded-2xl border border-default p-5 shadow-sm"
    >
      <div class="space-y-1">
        <div class="flex items-center gap-2">
          <span
            class="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/20"
          >
            <UIcon name="i-lucide-users" class="size-5" />
          </span>
          <h2 class="text-xl font-bold text-highlighted">
            {{ $t('studentDirectory.internRegisterAndEvaluationStatus') }}
          </h2>
          <UBadge color="primary" size="xs" variant="subtle">
            {{ $t('studentDirectory.allStudents') }}
          </UBadge>
        </div>
        <p class="text-xs text-muted">
          {{ $t('studentDirectory.reviewEveryStudentByAcademicYear') }}
        </p>
      </div>

      <!-- ปุ่มส่งออกข้อมูล (Export Buttons) -->
      <div class="flex flex-wrap items-center gap-2.5 shrink-0">
        <!-- ส่งออกภาษาไทย -->
        <UButton
          color="success"
          icon="i-lucide-file-spreadsheet"
          :label="$t('studentDirectory.exportExcelThai')"
          :loading="exportLoading"
          size="sm"
          variant="solid"
          class="font-medium shadow-sm hover:shadow"
          @click="openExportModal('th')"
        />

        <!-- Export English -->
        <UButton
          color="primary"
          icon="i-lucide-download"
          :label="$t('studentDirectory.exportExcelEnglish')"
          :loading="exportLoading"
          size="sm"
          variant="outline"
          class="font-medium"
          @click="openExportModal('en')"
        />
      </div>
    </div>

    <!-- ========================================================================= -->
    <!-- 2. แถบสรุปตัวเลข (Quick Statistics Counter Badges)                       -->
    <!-- ========================================================================= -->
    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      <div
        class="rounded-xl border border-default bg-default p-3.5 flex items-center gap-3 cursor-pointer transition-all hover:border-primary/40"
        :class="{ 'ring-2 ring-primary/50': selectedStatus === 'all' }"
        @click="selectedStatus = 'all'"
      >
        <span
          class="grid size-10 place-items-center rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300"
        >
          <UIcon name="i-lucide-graduation-cap" class="size-5" />
        </span>
        <div>
          <p class="text-xs text-muted">
            {{ $t('studentDirectory.allStudents2') }}
          </p>
          <p class="text-xl font-bold text-highlighted">
            {{ stats.all }} {{ $t('studentDirectory.students') }}
          </p>
        </div>
      </div>

      <div
        class="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 flex items-center gap-3 cursor-pointer transition-all hover:border-emerald-500/40"
        :class="{
          'ring-2 ring-emerald-500/50': selectedStatus === 'submitted'
        }"
        @click="
          selectedStatus = selectedStatus === 'submitted' ? 'all' : 'submitted'
        "
      >
        <span
          class="grid size-10 place-items-center rounded-lg bg-emerald-500/15 text-emerald-600"
        >
          <UIcon name="i-lucide-check-circle-2" class="size-5" />
        </span>
        <div>
          <p class="text-xs text-emerald-700 dark:text-emerald-400">
            {{ $t('studentDirectory.internshipCompleted') }}
          </p>
          <p class="text-xl font-bold text-emerald-700 dark:text-emerald-300">
            {{ stats.submitted }} {{ $t('studentDirectory.students') }}
          </p>
        </div>
      </div>

      <div
        class="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3.5 flex items-center gap-3 cursor-pointer transition-all hover:border-amber-500/40"
        :class="{ 'ring-2 ring-amber-500/50': selectedStatus === 'inProgress' }"
        @click="
          selectedStatus =
            selectedStatus === 'inProgress' ? 'all' : 'inProgress'
        "
      >
        <span
          class="grid size-10 place-items-center rounded-lg bg-amber-500/15 text-amber-600"
        >
          <UIcon name="i-lucide-mail-check" class="size-5" />
        </span>
        <div>
          <p class="text-xs text-amber-700 dark:text-amber-400">
            {{ $t('studentDirectory.requestSent') }}
          </p>
          <p class="text-xl font-bold text-amber-700 dark:text-amber-300">
            {{ stats.inProgress }} {{ $t('studentDirectory.students') }}
          </p>
        </div>
      </div>

      <div
        class="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3.5 flex items-center gap-3 cursor-pointer transition-all hover:border-rose-500/40"
        :class="{ 'ring-2 ring-rose-500/50': selectedStatus === 'email_error' }"
        @click="
          selectedStatus =
            selectedStatus === 'email_error' ? 'all' : 'email_error'
        "
      >
        <span
          class="grid size-10 place-items-center rounded-lg bg-rose-500/15 text-rose-600"
        >
          <UIcon name="i-lucide-alert-triangle" class="size-5" />
        </span>
        <div>
          <p class="text-xs text-rose-700 dark:text-rose-400">
            {{ $t('studentDirectory.emailFailed') }}
          </p>
          <p class="text-xl font-bold text-rose-700 dark:text-rose-300">
            {{ stats.emailError }} {{ $t('studentDirectory.students') }}
          </p>
        </div>
      </div>

      <div
        class="rounded-xl border border-neutral-500/20 bg-neutral-500/5 p-3.5 flex items-center gap-3 cursor-pointer transition-all hover:border-neutral-500/40"
        :class="{ 'ring-2 ring-neutral-500/50': selectedStatus === 'pending' }"
        @click="
          selectedStatus = selectedStatus === 'pending' ? 'all' : 'pending'
        "
      >
        <span
          class="grid size-10 place-items-center rounded-lg bg-neutral-500/15 text-neutral-600 dark:text-neutral-300"
        >
          <UIcon name="i-lucide-user-x" class="size-5" />
        </span>
        <div>
          <p class="text-xs text-neutral-600 dark:text-neutral-400">
            {{ $t('studentDirectory.noEvaluatorYet') }}
          </p>
          <p class="text-xl font-bold text-neutral-700 dark:text-neutral-200">
            {{ stats.pending }} {{ $t('studentDirectory.students') }}
          </p>
        </div>
      </div>
    </div>

    <!-- ========================================================================= -->
    <div
      class="rounded-xl border border-default bg-default p-4 shadow-sm space-y-3"
    >
      <div
        class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3"
      >
        <!-- 3.1 ตัวกรองปีการศึกษา -->
        <div class="space-y-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-calendar" class="size-3.5 text-primary" />
            {{ $t('studentDirectory.academicYear') }}
          </label>
          <SearchableSelect
            v-model="selectedYear"
            :options="yearSelectOptions"
            :search-placeholder="$t('studentDirectory.searchAcademicYears')"
            :aria-label="$t('studentDirectory.academicYear')"
          />
        </div>

        <!-- 3.2 ตัวกรองภาคเรียน -->
        <div class="space-y-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-layers" class="size-3.5 text-primary" />
            {{ $t('studentDirectory.term') }}
          </label>
          <SearchableSelect
            v-model="selectedSemester"
            :options="semesterSelectOptions"
            :search-placeholder="$t('studentDirectory.searchTerms')"
            :aria-label="$t('studentDirectory.term')"
          />
        </div>

        <!-- 3.3 ตัวกรองสำนักวิชา -->
        <div class="space-y-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-school" class="size-3.5 text-primary" />
            {{ $t('studentDirectory.school') }}
          </label>
          <SearchableSelect
            v-model="selectedSchool"
            :options="schoolSelectOptions"
            :search-placeholder="$t('studentDirectory.searchSchools')"
            :aria-label="$t('studentDirectory.school')"
          />
        </div>

        <!-- 3.4 ตัวกรองสถานะแบบประเมิน -->
        <div class="space-y-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-activity" class="size-3.5 text-primary" />
            {{ $t('studentDirectory.evaluationStatus') }}
          </label>
          <SearchableSelect
            v-model="selectedStatus"
            :options="statusSelectOptions"
            :search-placeholder="$t('studentDirectory.searchStatuses')"
            :aria-label="$t('studentDirectory.evaluationStatus')"
          />
        </div>

        <!-- 3.5 ช่องค้นหา -->
        <div class="space-y-1 sm:col-span-2 md:col-span-4 lg:col-span-1">
          <label
            class="text-xs font-semibold text-muted flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-search" class="size-3.5 text-primary" />
            {{ $t('studentDirectory.quickSearch') }}
          </label>
          <div class="relative">
            <input
              v-model="searchQuery"
              maxlength="100"
              type="text"
              :placeholder="$t('studentDirectory.studentIdNameOrganization')"
              class="w-full rounded-lg border border-default bg-default pl-8 pr-8 py-2 text-xs text-highlighted focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <UIcon
              name="i-lucide-search"
              class="size-4 text-muted absolute left-2.5 top-2.5 pointer-events-none"
            />
            <button
              v-if="searchQuery"
              type="button"
              class="absolute right-2.5 top-2.5 text-muted hover:text-highlighted"
              @click="searchQuery = ''"
            >
              <UIcon name="i-lucide-x" class="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      <!-- ปุ่มล้างตัวกรองเมื่อมีการกรองข้อมูล -->
      <div
        v-if="
          selectedYear !== 'all' ||
          selectedSemester !== 'all' ||
          selectedSchool !== 'all' ||
          selectedStatus !== 'all' ||
          searchQuery
        "
        class="flex items-center justify-end pt-2 border-t border-default/70 text-xs text-muted"
      >
        <button
          type="button"
          class="text-primary hover:underline flex items-center gap-1 font-medium cursor-pointer"
          @click="resetFilters"
        >
          <UIcon name="i-lucide-rotate-ccw" class="size-3" />
          {{ $t('studentDirectory.clearAllFilters') }}
        </button>
      </div>
    </div>

    <!-- ========================================================================= -->
    <!-- 4. ตารางทะเบียนนักศึกษา (Comprehensive Interactive Table)                 -->
    <!-- ========================================================================= -->
    <div
      class="rounded-xl border border-default bg-default overflow-hidden shadow-sm"
    >
      <div class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead
            class="border-b border-default bg-muted/40 font-semibold text-highlighted"
          >
            <tr>
              <th scope="col" class="py-3 px-4 w-12 text-center">#</th>
              <th scope="col" class="py-3 px-4 min-w-[200px]">
                {{ $t('studentDirectory.student') }}
              </th>
              <th scope="col" class="py-3 px-4 min-w-[200px]">
                {{ $t('studentDirectory.schoolProgramCourse') }}
              </th>
              <th scope="col" class="py-3 px-4 min-w-[120px]">
                {{ $t('studentDirectory.yearTerm') }}
              </th>
              <th scope="col" class="py-3 px-4 min-w-[210px]">
                {{ $t('studentDirectory.organizationLocation') }}
              </th>
              <th scope="col" class="py-3 px-4 min-w-[140px]">
                {{ $t('studentDirectory.evaluation') }}
              </th>
              <th
                scope="col"
                class="py-3 px-4 w-16 text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-muted"
              >
                {{ $t('studentDirectory.actions') }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-if="directoryLoading && filteredRows.length === 0"
              class="text-center py-12 text-muted"
            >
              <td colspan="7" class="py-12">
                <div class="flex items-center justify-center gap-2">
                  <UIcon
                    name="i-lucide-loader-circle"
                    class="size-4 animate-spin"
                  />
                  {{ $t('studentDirectory.loadingStudents') }}
                </div>
              </td>
            </tr>
            <tr
              v-else-if="directoryError"
              class="text-center py-12 text-error"
              role="alert"
            >
              <td colspan="7" class="py-12">
                {{ directoryError }}
                <UButton
                  class="ml-2"
                  color="neutral"
                  :label="$t('studentDirectory.tryAgain')"
                  size="xs"
                  variant="outline"
                  @click="loadDirectoryPage(true)"
                />
              </td>
            </tr>
            <tr
              v-else-if="filteredRows.length === 0"
              class="text-center py-12 text-muted"
            >
              <td colspan="7" class="py-12">
                <div class="flex flex-col items-center justify-center gap-2">
                  <UIcon name="i-lucide-search-x" class="size-8 text-muted" />
                  <p class="text-sm font-semibold text-highlighted">
                    {{ $t('studentDirectory.noStudentsMatchTheFilters') }}
                  </p>
                  <p class="text-xs text-muted">
                    {{ $t('studentDirectory.tryAnotherAcademicYearTermOr') }}
                  </p>
                  <UButton
                    color="neutral"
                    :label="$t('studentDirectory.clearAllFilters')"
                    size="xs"
                    variant="subtle"
                    class="mt-2"
                    @click="resetFilters"
                  />
                </div>
              </td>
            </tr>

            <tr
              v-for="(row, idx) in paginatedRows"
              :key="row.studentId"
              class="hover:bg-muted/30 transition-colors group"
            >
              <!-- 1. ลำดับ -->
              <td class="py-3 px-4 text-center font-mono text-muted">
                {{ (page - 1) * pageSize + idx + 1 }}
              </td>

              <!-- 2. ข้อมูลนักศึกษา -->
              <td class="py-3 px-4">
                <div class="space-y-0.5">
                  <div class="flex items-center gap-1.5">
                    <span class="font-mono font-bold text-primary text-xs">
                      {{ row.studentId }}
                    </span>
                    <button
                      type="button"
                      :title="$t('studentDirectory.copyStudentId')"
                      class="text-muted hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity"
                      @click="copyStudentId(row.studentId)"
                    >
                      <UIcon name="i-lucide-copy" class="size-3" />
                    </button>
                  </div>
                  <p class="font-semibold text-highlighted text-xs">
                    {{ row.name }}
                  </p>
                  <p class="text-[11px] text-muted/80 font-mono">
                    {{ row.email }}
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
                      {{ localized({ th: row.schoolTh, en: row.schoolEn }) }}
                    </p>
                    <p class="text-[11px] text-muted leading-snug">
                      {{ localized({ th: row.programTh, en: row.programEn }) }}
                    </p>
                  </div>
                  <div
                    class="pt-0.5 flex items-center gap-1 text-[11px] text-muted"
                  >
                    <UIcon
                      :name="
                        row.courseDisplay === 'Cooperative Education'
                          ? 'i-lucide-briefcase'
                          : 'i-lucide-graduation-cap'
                      "
                      class="size-3 text-muted shrink-0"
                    />
                    <span>{{ row.courseDisplay }}</span>
                  </div>
                </div>
              </td>

              <!-- 4. ปี / ภาคเรียน -->
              <td class="py-3 px-4">
                <div class="space-y-1">
                  <span
                    class="font-mono text-xs font-medium text-highlighted block"
                  >
                    {{ $t('studentDirectory.year') }} {{ row.academicYear }}
                  </span>
                  <p class="text-[11px] text-muted">
                    {{
                      row.semester.includes('ภาค')
                        ? semesterLabel(row.semester)
                        : $t('studentDirectory.termP0', { p0: row.semester })
                    }}
                  </p>
                </div>
              </td>

              <!-- 5. สถานประกอบการ / ที่ตั้งบริษัท -->
              <td class="py-3 px-4">
                <div class="space-y-0.5">
                  <p class="font-medium text-highlighted text-xs leading-snug">
                    {{ row.company }}
                  </p>
                  <p class="text-[11px] text-muted font-normal">
                    {{ row.companyAddress || '-' }}
                  </p>
                </div>
              </td>

              <!-- 6. สถานะและคะแนน -->
              <td class="py-3 px-4">
                <div class="space-y-1">
                  <UBadge
                    v-if="row.status === 'submitted'"
                    color="success"
                    size="xs"
                    variant="subtle"
                    class="font-semibold flex items-center gap-1 w-fit"
                  >
                    <UIcon name="i-lucide-check-circle-2" class="size-3" />
                    {{ $t('studentDirectory.internshipCompleted') }}
                  </UBadge>
                  <UBadge
                    v-else-if="row.status === 'email_error'"
                    color="error"
                    size="xs"
                    variant="subtle"
                    class="font-semibold flex items-center gap-1 w-fit"
                  >
                    <UIcon name="i-lucide-alert-triangle" class="size-3" />
                    {{ $t('studentDirectory.emailFailed') }}
                  </UBadge>
                  <UBadge
                    v-else-if="row.status === 'inProgress'"
                    color="warning"
                    size="xs"
                    variant="subtle"
                    class="font-semibold flex items-center gap-1 w-fit"
                  >
                    <UIcon name="i-lucide-mail-check" class="size-3" />
                    {{ $t('studentDirectory.requestSent') }}
                  </UBadge>
                  <UBadge
                    v-else-if="row.status === 'assignment_ambiguous'"
                    color="error"
                    size="xs"
                    variant="subtle"
                    class="font-semibold flex items-center gap-1 w-fit"
                  >
                    <UIcon name="i-lucide-triangle-alert" class="size-3" />
                    {{ $t('studentDirectory.duplicateAssignment') }}
                  </UBadge>
                  <UBadge
                    v-else-if="row.status === 'assignment_load_error'"
                    color="error"
                    size="xs"
                    variant="subtle"
                    class="font-semibold flex items-center gap-1 w-fit"
                  >
                    <UIcon name="i-lucide-circle-alert" class="size-3" />
                    {{ $t('studentDirectory.couldNotLoadTheStatus') }}
                  </UBadge>
                  <UBadge
                    v-else
                    color="neutral"
                    size="xs"
                    variant="subtle"
                    class="font-semibold flex items-center gap-1 w-fit"
                  >
                    <UIcon name="i-lucide-user-x" class="size-3" />
                    {{ $t('studentDirectory.noEvaluatorYet') }}
                  </UBadge>

                  <!-- แสดงคะแนนแยกหมวดเมื่อมีผลประเมินจริง -->
                  <div
                    v-if="
                      row.status === 'submitted' &&
                      (hasCategoryAverage(row.hardSkillScore) ||
                        hasCategoryAverage(row.softSkillScore))
                    "
                    class="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold"
                  >
                    <span v-if="hasCategoryAverage(row.hardSkillScore)">
                      {{ $t('studentDirectory.hardSkill') }}
                      {{ formatCategoryAverage(row.hardSkillScore) }}
                      <template
                        v-if="typeof row.hardSkillScore?.scaleMax === 'number'"
                      >
                        / {{ row.hardSkillScore?.scaleMax }}
                      </template>
                    </span>
                    <span
                      v-if="
                        hasCategoryAverage(row.hardSkillScore) &&
                        hasCategoryAverage(row.softSkillScore)
                      "
                    >
                      ·
                    </span>
                    <span v-if="hasCategoryAverage(row.softSkillScore)">
                      {{ $t('studentDirectory.softSkill') }}
                      {{ formatCategoryAverage(row.softSkillScore) }}
                      <template
                        v-if="typeof row.softSkillScore?.scaleMax === 'number'"
                      >
                        / {{ row.softSkillScore?.scaleMax }}
                      </template>
                    </span>
                  </div>
                </div>
              </td>

              <!-- 9. จัดการ (3 dots dropdown menu, sticky on narrow screens) -->
              <td
                class="py-3 px-4 text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-default"
                @click.stop
              >
                <div class="flex items-center justify-end">
                  <UDropdownMenu
                    :items="getRowActions(row)"
                    :content="{ align: 'end' }"
                  >
                    <UButton
                      :aria-label="$t('studentDirectory.studentActions')"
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

      <AppPagination
        v-model:page="page"
        v-model:page-size="pageSize"
        :total="directoryTotal"
        :items-name="$t('studentDirectory.students')"
      />
    </div>

    <!-- ========================================================================= -->
    <!-- 5. MODAL ดูรายละเอียดนักศึกษา ผลคะแนน และข้อมูลฟอร์มเชิงลึก                -->
    <!-- ========================================================================= -->
    <UModal
      v-model:open="detailModalOpen"
      :ui="{
        content:
          'sm:max-w-5xl lg:max-w-6xl xl:max-w-7xl w-[96vw] max-h-[92vh] flex flex-col p-0 overflow-hidden'
      }"
    >
      <template #content>
        <div v-if="activeStudentRow" class="flex flex-col h-full max-h-[92vh]">
          <!-- ส่วนหัว Modal (Fixed Header) -->
          <div
            class="flex items-center justify-between gap-4 border-b border-default bg-muted/20 px-6 py-4 shrink-0"
          >
            <div class="flex items-center gap-3">
              <span
                class="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20"
              >
                <UIcon name="i-lucide-user" class="size-6" />
              </span>
              <div>
                <div class="flex items-center gap-2">
                  <h3 class="text-lg font-bold text-highlighted">
                    {{ activeStudentRow.name }}
                  </h3>
                  <UBadge
                    color="primary"
                    size="xs"
                    variant="soft"
                    class="font-mono"
                  >
                    {{ activeStudentRow.studentId }}
                  </UBadge>
                </div>
                <p class="text-xs text-muted">
                  {{ activeStudentRow.email }}
                </p>
              </div>
            </div>

            <UButton
              :aria-label="$t('studentDirectory.close')"
              color="neutral"
              icon="i-lucide-x"
              size="sm"
              variant="ghost"
              @click="detailModalOpen = false"
            />
          </div>

          <!-- เนื้อหาแบ่งเป็น 2 ฝั่ง (Scrollable 2-Column Body) -->
          <div class="flex-1 overflow-y-auto p-6">
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <!-- ============================================================= -->
              <!-- ฝั่งซ้าย: ข้อมูลนักศึกษา, สถานที่ฝึกงาน และสรุปผลประเมิน (5 cols) -->
              <!-- ============================================================= -->
              <div class="lg:col-span-5 space-y-4 text-xs">
                <!-- 1. ข้อมูลการศึกษาและหลักสูตร -->
                <div
                  class="space-y-2.5 rounded-xl border border-default bg-muted/20 p-4"
                >
                  <h4
                    class="font-bold text-highlighted flex items-center gap-1.5 text-xs"
                  >
                    <UIcon
                      name="i-lucide-graduation-cap"
                      class="size-4 text-primary"
                    />
                    {{ $t('studentDirectory.studyAndProgram') }}
                  </h4>
                  <div class="space-y-2 pt-1 text-muted">
                    <div>
                      <span class="text-muted/80">{{
                        $t('studentDirectory.school2')
                      }}</span>
                      <p class="font-semibold text-highlighted text-xs">
                        {{
                          localized({
                            th: activeStudentRow.schoolTh,
                            en: activeStudentRow.schoolEn
                          })
                        }}
                      </p>
                    </div>
                    <div>
                      <span class="text-muted/80">{{
                        $t('studentDirectory.program2')
                      }}</span>
                      <p class="font-semibold text-highlighted text-xs">
                        {{
                          localized({
                            th: activeStudentRow.programTh,
                            en: activeStudentRow.programEn
                          })
                        }}
                      </p>
                    </div>
                    <div>
                      <span class="text-muted/80">{{
                        $t('studentDirectory.course')
                      }}</span>
                      <div class="pt-0.5 flex items-center gap-1.5">
                        <UBadge
                          :color="
                            activeStudentRow.courseDisplay ===
                            'Cooperative Education'
                              ? 'primary'
                              : 'neutral'
                          "
                          size="xs"
                          variant="subtle"
                          class="text-xs font-medium inline-flex items-center gap-1"
                        >
                          <UIcon
                            :name="
                              activeStudentRow.courseDisplay ===
                              'Cooperative Education'
                                ? 'i-lucide-briefcase'
                                : 'i-lucide-graduation-cap'
                            "
                            class="size-3.5"
                          />
                          <span>{{ activeStudentRow.courseDisplay }}</span>
                        </UBadge>
                        <span class="text-muted text-[11px]"
                          >({{ activeStudentRow.courseTh }})</span
                        >
                      </div>
                    </div>
                    <div
                      class="flex justify-between items-center pt-1 border-t border-default/70"
                    >
                      <span
                        >{{ $t('studentDirectory.academicYear2') }}
                        <strong class="text-highlighted"
                          >{{ activeStudentRow.academicYear }} ({{
                            activeStudentRow.academicYearEn
                          }})</strong
                        >
                      </span>
                      <span
                        >{{ $t('studentDirectory.term2') }}
                        <strong class="text-highlighted">{{
                          activeStudentRow.semester?.startsWith('ภาคการศึกษา')
                            ? semesterLabel(activeStudentRow.semester)
                            : $t('studentDirectory.termP0', {
                                p0: activeStudentRow.semester
                              })
                        }}</strong>
                      </span>
                    </div>
                    <div class="border-t border-default/70 pt-1.5">
                      <StudentContactsSummary
                        :student="activeStudentRow.student"
                      />
                      <span class="text-muted/80">{{
                        $t('studentDirectory.advisor')
                      }}</span>
                      <p class="font-semibold text-highlighted text-xs">
                        {{
                          activeStudentRow.advisorTh !== '-'
                            ? activeStudentRow.advisorTh
                            : $t('studentDirectory.noAdvisorYet')
                        }}
                      </p>
                      <p
                        v-if="activeStudentRow.advisorEn !== '-'"
                        class="text-[11px] text-muted"
                      >
                        {{ activeStudentRow.advisorEn }}
                      </p>
                    </div>
                  </div>
                </div>

                <!-- 2. สถานที่ตั้งบริษัทและคนทำแบบฟอร์ม -->
                <div
                  class="space-y-2.5 rounded-xl border border-default bg-muted/20 p-4"
                >
                  <h4
                    class="font-bold text-highlighted flex items-center gap-1.5 text-xs"
                  >
                    <UIcon
                      name="i-lucide-building-2"
                      class="size-4 text-primary"
                    />
                    {{ $t('studentDirectory.organizationAndEvaluator') }}
                  </h4>
                  <div class="space-y-2 pt-1 text-muted">
                    <div>
                      <span class="text-muted/80">{{
                        $t('studentDirectory.organization')
                      }}</span>
                      <p class="font-semibold text-highlighted text-xs">
                        {{ activeStudentRow.company }}
                      </p>
                    </div>
                    <div>
                      <span class="text-muted/80">{{
                        $t('studentDirectory.location')
                      }}</span>
                      <p class="font-semibold text-highlighted text-xs">
                        {{ activeStudentRow.companyAddress || '-' }}
                      </p>
                    </div>
                    <div class="border-t border-default/70 pt-1.5">
                      <span class="text-muted/80">{{
                        $t('studentDirectory.evaluator')
                      }}</span>
                      <p class="font-semibold text-highlighted text-xs">
                        {{
                          activeStudentRow.evaluatorTh !== '-'
                            ? activeStudentRow.evaluatorTh
                            : $t('studentDirectory.noEvaluatorYet2')
                        }}
                      </p>
                      <p
                        v-if="
                          activeStudentRow.evaluatorPositionTh !== '-' ||
                          activeStudentRow.evaluatorEmail !== '-'
                        "
                        class="text-[11px] text-muted"
                      >
                        {{
                          activeStudentRow.evaluatorPositionTh !== '-'
                            ? activeStudentRow.evaluatorPositionTh
                            : ''
                        }}
                        {{
                          activeStudentRow.evaluatorEmail !== '-'
                            ? `(${activeStudentRow.evaluatorEmail})`
                            : ''
                        }}
                      </p>
                    </div>

                    <div
                      class="mt-2 rounded-lg border border-default bg-muted/30 p-2.5 text-[11px] text-muted"
                    >
                      {{ $t('studentDirectory.evaluationAccessIsSentByEmail') }}
                    </div>
                  </div>
                </div>

                <!-- 3. สรุปผลการประเมินสมรรถนะเบื้องต้น -->
                <div
                  class="rounded-xl border border-default bg-default p-4 space-y-3"
                >
                  <div class="flex items-center justify-between">
                    <h4
                      class="font-bold text-highlighted text-xs flex items-center gap-1.5"
                    >
                      <UIcon name="i-lucide-star" class="size-4 text-warning" />
                      {{ $t('studentDirectory.scoreSummary') }}
                    </h4>
                    <UBadge
                      :color="
                        activeStudentRow.status === 'submitted'
                          ? 'success'
                          : activeStudentRow.status === 'email_error'
                            ? 'error'
                            : activeStudentRow.status === 'inProgress'
                              ? 'warning'
                              : 'neutral'
                      "
                      size="xs"
                      variant="soft"
                    >
                      {{ statusLabel(activeStudentRow.statusTh) }}
                    </UBadge>
                  </div>

                  <div
                    v-if="
                      activeStudentRow.status === 'submitted' &&
                      evaluationResult
                    "
                    class="grid grid-cols-2 gap-2 text-center"
                  >
                    <div
                      class="rounded-lg border border-blue-500/20 bg-blue-500/5 p-2"
                    >
                      <p class="text-[11px] text-blue-700 dark:text-blue-300">
                        {{ $t('studentDirectory.hardSkills') }}
                      </p>
                      <p class="mt-0.5 font-bold text-sm text-highlighted">
                        {{
                          formatCategoryAverage(evaluationResult.hardSkillScore)
                        }}
                        <span v-if="evaluationResult.hardSkillScore?.scaleMax">
                          / {{ evaluationResult.hardSkillScore.scaleMax }}
                        </span>
                      </p>
                    </div>
                    <div
                      class="rounded-lg border border-purple-500/20 bg-purple-500/5 p-2"
                    >
                      <p
                        class="text-[11px] text-purple-700 dark:text-purple-300"
                      >
                        {{ $t('studentDirectory.softSkills') }}
                      </p>
                      <p class="mt-0.5 font-bold text-sm text-highlighted">
                        {{
                          formatCategoryAverage(evaluationResult.softSkillScore)
                        }}
                        <span v-if="evaluationResult.softSkillScore?.scaleMax">
                          / {{ evaluationResult.softSkillScore.scaleMax }}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div
                    v-else-if="
                      activeStudentRow.status === 'submitted' &&
                      evaluationResultLoading
                    "
                    class="flex items-center justify-center gap-2 py-4 text-xs text-muted"
                  >
                    <UIcon
                      name="i-lucide-loader-circle"
                      class="size-4 animate-spin"
                    />
                    {{ $t('studentDirectory.loadingTheFinalEvaluation') }}
                  </div>

                  <div
                    v-else-if="activeStudentRow.status === 'email_error'"
                    class="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-700 dark:text-red-400 text-xs space-y-1"
                  >
                    <p class="font-bold flex items-center gap-1.5">
                      <UIcon
                        name="i-lucide-alert-triangle"
                        class="size-4 text-error"
                      />
                      {{ $t('studentDirectory.evaluationEmailFailed') }}
                    </p>
                    <p class="text-muted leading-relaxed">
                      {{
                        $t('studentDirectory.theEmailFailedBecauseTheAddress')
                      }}
                    </p>
                  </div>

                  <div
                    v-else-if="activeStudentRow.status !== 'submitted'"
                    class="text-center py-4 text-muted text-xs"
                  >
                    <p>
                      {{
                        $t('studentDirectory.theEvaluatorHasNotSubmittedThe')
                      }}
                    </p>
                    <p class="text-[11px] text-muted/70 mt-0.5">
                      {{
                        $t(
                          'studentDirectory.checkTheInvitationAndDeliveryStatus'
                        )
                      }}
                    </p>
                  </div>
                </div>
              </div>

              <!-- ============================================================= -->
              <!-- ฝั่งขวา: การวิเคราะห์สมรรถนะ & Benchmark (7 cols)               -->
              <!-- ============================================================= -->
              <div class="lg:col-span-7">
                <div
                  v-if="
                    activeStudentRow.status === 'submitted' && evaluationResult
                  "
                >
                  <StudentEvaluationResult
                    :hard-skill-score="evaluationResult.hardSkillScore"
                    :soft-skill-score="evaluationResult.softSkillScore"
                    :hard-skill-questions="evaluationResult.hardSkillQuestions"
                    :soft-skill-questions="evaluationResult.softSkillQuestions"
                    :suggestions="evaluationResult.suggestions"
                    :cohort-mean="adminCohortMean"
                  />
                </div>
                <div
                  v-else-if="
                    activeStudentRow.status === 'submitted' &&
                    evaluationResultLoading
                  "
                  class="min-h-[360px] rounded-xl border border-default bg-muted/10 p-8 flex items-center justify-center gap-2 text-sm text-muted"
                >
                  <UIcon
                    name="i-lucide-loader-circle"
                    class="size-5 animate-spin"
                  />
                  {{ $t('studentDirectory.loadingTheEvaluation') }}
                </div>
                <div
                  v-else-if="activeStudentRow.status === 'submitted'"
                  class="min-h-[360px] rounded-xl border border-error/30 bg-error/5 p-8 flex flex-col items-center justify-center gap-3 text-center"
                >
                  <UIcon
                    name="i-lucide-triangle-alert"
                    class="size-7 text-error"
                  />
                  <p class="text-sm font-semibold text-highlighted">
                    {{
                      evaluationResultError ||
                      $t('studentDirectory.couldNotLoadTheEvaluationYet')
                    }}
                  </p>
                  <UButton
                    color="primary"
                    icon="i-lucide-refresh-cw"
                    :label="$t('studentDirectory.reload')"
                    size="sm"
                    variant="soft"
                    @click="loadEvaluationResult(activeStudentRow)"
                  />
                </div>
                <div
                  v-else
                  class="rounded-xl border border-default bg-muted/10 p-8 text-center space-y-3 flex flex-col items-center justify-center min-h-[360px]"
                >
                  <div
                    class="size-14 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center ring-1 ring-amber-500/20"
                  >
                    <UIcon name="i-lucide-clock-3" class="size-7" />
                  </div>
                  <div>
                    <h4 class="font-bold text-sm text-highlighted">
                      {{ $t('studentDirectory.noCompetencyEvaluationYet') }}
                    </h4>
                    <p class="text-xs text-muted mt-1 max-w-md">
                      {{
                        $t('studentDirectory.onceTheEvaluatorSubmitsTheFinal')
                      }}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- ท้าย Modal (Fixed Footer) -->
          <div
            class="flex flex-wrap items-center justify-between gap-3 border-t border-default bg-muted/20 px-6 py-3.5 shrink-0"
          >
            <div class="flex items-center gap-2">
              <UButton
                color="warning"
                icon="i-lucide-award"
                :label="$t('studentDirectory.certificateNotReady2')"
                size="sm"
                variant="subtle"
                disabled
                @click="openDoc('certification', activeStudentRow)"
              />
              <UButton
                color="info"
                icon="i-lucide-file-text"
                :label="$t('studentDirectory.transcriptNotReady2')"
                size="sm"
                variant="subtle"
                disabled
                @click="openDoc('referral', activeStudentRow)"
              />
            </div>
            <div class="flex items-center gap-2">
              <UButton
                color="neutral"
                :label="$t('studentDirectory.close2')"
                size="sm"
                variant="outline"
                @click="detailModalOpen = false"
              />
            </div>
          </div>
        </div>
      </template>
    </UModal>

    <!-- ========================================================================= -->
    <!-- 6. MODAL EDIT STUDENT (แก้ไขข้อมูลนักศึกษา)                                 -->
    <!-- ========================================================================= -->
    <AppModal
      v-if="isEditModalOpen"
      :open="true"
      :title="$t('studentDirectory.manage')"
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
                {{ $t('studentDirectory.editStudent') }}
                <span class="font-mono text-primary font-bold ml-1"
                  >({{ editForm.studentId }})</span
                >
              </h2>
              <p class="text-xs sm:text-sm text-muted mt-0.5">
                {{ $t('studentDirectory.editTheStudentSPersonalSchool') }}
              </p>
            </div>
          </div>
          <UButton
            :aria-label="$t('studentDirectory.close')"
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
                <span>{{
                  $t('studentDirectory.organizationAndWorkplace')
                }}</span>
              </div>

              <!-- 1. สถานประกอบการ -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('studentDirectory.organization2') }}
                </label>
                <UInput
                  v-model="editForm.company"
                  :placeholder="$t('studentDirectory.eGDigitalSolutionsCoLtd')"
                  size="lg"
                  class="w-full"
                  icon="i-lucide-building-2"
                />
              </div>

              <!-- 2. สาขา / ที่ตั้งสถานประกอบการ -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('studentDirectory.branchLocation') }}
                </label>
                <UInput
                  v-model="editForm.companyAddress"
                  :placeholder="$t('studentDirectory.eGHeadOfficeOr99')"
                  size="lg"
                  class="w-full"
                  icon="i-lucide-map-pin"
                />
              </div>

              <!-- 3. จังหวัดที่ฝึกงาน -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('studentDirectory.province') }}
                </label>
                <input
                  v-model="editForm.province"
                  :placeholder="$t('studentDirectory.eGChiangRaiBangkok')"
                  class="w-full h-11 rounded-xl border border-default bg-default px-3 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 transition-colors"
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
                <span>{{
                  $t('studentDirectory.personalAndAcademicDetails')
                }}</span>
              </div>

              <!-- 1. รหัสนักศึกษา (Readonly) -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('studentDirectory.studentId') }}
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
                    {{ $t('studentDirectory.academicYear') }}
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
                    {{ $t('studentDirectory.admissionYear') }}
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
                  {{ $t('studentDirectory.fullName') }}
                  <span class="text-rose-500">*</span>
                </label>
                <UInput
                  v-model="editForm.name"
                  :placeholder="$t('studentDirectory.eGNitipongSitthiwong')"
                  size="lg"
                  class="w-full"
                  required
                />
              </div>

              <!-- 4. Email: เมลนักศึกษา -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('studentDirectory.studentEmailLamduanMail') }}
                  <span class="text-rose-500">*</span>
                </label>
                <UInput
                  v-model="editForm.email"
                  type="email"
                  :placeholder="$t('studentDirectory.eGStudentLamduanMfuAc')"
                  size="lg"
                  class="w-full font-mono"
                  icon="i-lucide-graduation-cap"
                  required
                />
                <p class="text-[11px] text-muted mt-1">
                  {{ $t('studentDirectory.officialMfuEmailLamduanMfuAc') }}
                </p>
              </div>

              <!-- 5. สำนักวิชา -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('studentDirectory.school') }}
                  <span class="text-rose-500">*</span>
                </label>
                <PaginatedLookupSelect
                  :model-value="editForm.schoolId"
                  api-path="/academic/schools"
                  id-query-param="schoolIds"
                  :label="$t('studentDirectory.school')"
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
                  {{ $t('studentDirectory.program') }}
                  <span class="text-rose-500">*</span>
                </label>
                <PaginatedLookupSelect
                  v-model="editForm.programId"
                  api-path="/academic/programs"
                  id-query-param="programIds"
                  :label="$t('studentDirectory.program')"
                  :query="
                    editForm.schoolId ? { schoolId: editForm.schoolId } : {}
                  "
                  required
                  control-class="h-11 rounded-xl text-sm focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <!-- 7. รายวิชาที่ฝึกงาน -->
              <div>
                <label
                  class="block text-xs font-semibold text-highlighted mb-1.5"
                >
                  {{ $t('studentDirectory.internshipCourse') }}
                </label>
                <PaginatedLookupSelect
                  v-model="editForm.courseId"
                  api-path="/academic/courses"
                  id-query-param="courseIds"
                  :label="$t('studentDirectory.internshipCourse')"
                  :empty-label="$t('studentDirectory.noCourse')"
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
                  {{ $t('studentDirectory.term') }}
                </label>
                <SearchableSelect
                  v-model="editForm.semester"
                  :options="editSemesterSelectOptions"
                  control-class="h-11 rounded-xl text-sm"
                  :search-placeholder="$t('studentDirectory.searchTerms')"
                  :placeholder="$t('studentDirectory.chooseATerm')"
                />
              </div>
            </div>
          </div>

          <!-- Bottom Actions -->
          <div
            class="flex items-center justify-end gap-3 pt-4 border-t border-default"
          >
            <UButton
              color="neutral"
              :label="$t('studentDirectory.cancel')"
              variant="outline"
              size="lg"
              @click="isEditModalOpen = false"
            />
            <UButton
              color="primary"
              icon="i-lucide-check"
              :label="$t('studentDirectory.saveChanges')"
              type="submit"
              size="lg"
              :loading="isEditSubmitting"
            />
          </div>
        </form>
      </div>
    </AppModal>

    <!-- ========================================================================= -->
    <!-- MODAL: กำหนดตัวกรองสำหรับส่งออกข้อมูล Excel (Cer PDF + Send Email Format)  -->
    <!-- ========================================================================= -->
    <AppModal
      v-if="exportModalOpen"
      :open="true"
      :title="$t('studentDirectory.exportExcelReport')"
      @update:open="
        (value) => {
          if (!value && !exportLoading) {
            exportModalOpen = false
          }
        }
      "
    >
      <div
        class="w-full max-w-xl rounded-2xl sm:rounded-3xl border border-default bg-default p-6 shadow-2xl space-y-5"
        @click.stop
      >
        <!-- Header -->
        <div
          class="flex items-center justify-between border-b border-default pb-4"
        >
          <div class="flex items-center gap-3">
            <span
              class="grid size-11 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20"
            >
              <UIcon name="i-lucide-file-spreadsheet" class="size-6" />
            </span>
            <div>
              <div class="flex items-center gap-2">
                <h2 class="text-lg font-bold text-highlighted tracking-tight">
                  {{
                    exportForm.locale === 'th'
                      ? $t('studentDirectory.exportExcelReportThai')
                      : 'Export Excel Report (English)'
                  }}
                </h2>
                <UBadge
                  :color="exportForm.locale === 'th' ? 'success' : 'primary'"
                  size="xs"
                  variant="soft"
                  class="font-mono font-semibold"
                >
                  {{ exportForm.locale === 'th' ? 'TH' : 'EN' }}
                </UBadge>
              </div>
              <p class="text-xs text-muted mt-0.5">
                {{ $t('studentDirectory.chooseTheAcademicYearSchoolAnd') }}
              </p>
            </div>
          </div>
          <UButton
            :aria-label="$t('studentDirectory.close')"
            color="neutral"
            icon="i-lucide-x"
            size="sm"
            variant="ghost"
            :disabled="exportLoading"
            @click="exportModalOpen = false"
          />
        </div>

        <!-- Body -->
        <div class="space-y-4">
          <!-- 1. ปีการศึกษา (Academic Year - Required) -->
          <div>
            <label class="block text-xs font-semibold text-highlighted mb-1.5">
              {{ $t('studentDirectory.academicYear') }}
              <span class="text-rose-500 font-bold">{{
                $t('studentDirectory.required')
              }}</span>
            </label>
            <USelect
              v-model="exportForm.academicYear"
              :items="exportYearOptions"
              value-key="value"
              label-key="label"
              :placeholder="$t('studentDirectory.chooseAnAcademicYearRequired')"
              class="w-full"
              :ui="{ base: 'h-11 rounded-xl text-sm font-medium' }"
            />
            <p
              v-if="!exportForm.academicYear"
              class="text-xs text-amber-600 dark:text-amber-400 mt-1 flex items-center gap-1"
            >
              <UIcon name="i-lucide-alert-triangle" class="size-3.5" />
              {{ $t('studentDirectory.anAcademicYearIsNeededTo') }}
            </p>
          </div>

          <!-- 2. สำนักวิชา (School) -->
          <div>
            <label class="block text-xs font-semibold text-highlighted mb-1.5">
              {{ $t('studentDirectory.school') }}
            </label>
            <USelect
              :model-value="exportForm.schoolId"
              :items="schoolSelectOptions"
              value-key="value"
              label-key="label"
              class="w-full"
              :ui="{ base: 'h-11 rounded-xl text-sm' }"
              @update:model-value="setExportSchool"
            />
          </div>

          <!-- 3. สาขาวิชา / หลักสูตร (Program) -->
          <div>
            <label class="block text-xs font-semibold text-highlighted mb-1.5">
              {{ $t('studentDirectory.program') }}
            </label>
            <PaginatedLookupSelect
              v-model="exportForm.programId"
              api-path="/academic/programs"
              id-query-param="programIds"
              :label="$t('studentDirectory.program')"
              :empty-label="$t('studentDirectory.allProgramsInTheSchool')"
              empty-value="all"
              :query="
                exportForm.schoolId && exportForm.schoolId !== 'all'
                  ? { schoolId: exportForm.schoolId }
                  : {}
              "
              control-class="h-11 rounded-xl text-sm focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <!-- 4. ภาคการศึกษา (Semester) -->
          <div>
            <label class="block text-xs font-semibold text-highlighted mb-1.5">
              {{ $t('studentDirectory.term') }}
            </label>
            <USelect
              v-model="exportForm.semester"
              :items="semesterSelectOptions"
              value-key="value"
              label-key="label"
              class="w-full"
              :ui="{ base: 'h-11 rounded-xl text-sm' }"
            />
          </div>

          <!-- 5. ภาษาที่ต้องการส่งออก (Language) -->
          <div>
            <label class="block text-xs font-semibold text-highlighted mb-1.5">
              {{ $t('studentDirectory.reportLanguage') }}
            </label>
            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                class="flex items-center justify-center gap-2 p-2.5 rounded-xl border text-xs font-semibold transition-all"
                :class="
                  exportForm.locale === 'th'
                    ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30'
                    : 'border-default text-muted hover:border-primary/40'
                "
                @click="exportForm.locale = 'th'"
              >
                <span class="size-2 rounded-full bg-emerald-500" />
                {{ $t('studentDirectory.thai') }}
              </button>
              <button
                type="button"
                class="flex items-center justify-center gap-2 p-2.5 rounded-xl border text-xs font-semibold transition-all"
                :class="
                  exportForm.locale === 'en'
                    ? 'border-primary bg-primary/5 text-primary ring-1 ring-primary/30'
                    : 'border-default text-muted hover:border-primary/40'
                "
                @click="exportForm.locale = 'en'"
              >
                <span class="size-2 rounded-full bg-primary" />
                {{ $t('studentDirectory.english') }}
              </button>
            </div>
          </div>

          <!-- Notice Box -->
          <div
            class="rounded-xl border border-default bg-muted/30 p-3.5 text-xs text-muted space-y-1"
          >
            <div
              class="flex items-center gap-1.5 font-semibold text-highlighted"
            >
              <UIcon
                name="i-lucide-file-check"
                class="size-4 text-emerald-600 dark:text-emerald-400"
              />
              <span>{{
                $t('studentDirectory.fileLayoutOfTheStandardCertificate')
              }}</span>
            </div>
            <ul
              class="list-disc list-inside space-y-0.5 text-[11px] text-muted pl-1"
            >
              <li>
                {{ $t('studentDirectory.oneSheetPerProgram62Columns') }}
              </li>
              <li>
                {{ $t('studentDirectory.includesASummarySheet') }}
                <code>{{ $t('studentDirectory.sendEmail') }}</code>
                {{ $t('studentDirectory.toTrackEmailsAndPdfLinks') }}
              </li>
            </ul>
          </div>
        </div>

        <!-- Footer -->
        <div
          class="flex items-center justify-end gap-3 pt-4 border-t border-default"
        >
          <UButton
            color="neutral"
            :label="$t('studentDirectory.cancel')"
            variant="ghost"
            size="sm"
            :disabled="exportLoading"
            @click="exportModalOpen = false"
          />
          <UButton
            :color="exportForm.locale === 'th' ? 'success' : 'primary'"
            icon="i-lucide-file-spreadsheet"
            :label="
              exportForm.locale === 'th'
                ? $t('studentDirectory.exportToExcel')
                : 'Confirm Export Excel'
            "
            :loading="exportLoading"
            :disabled="!exportForm.academicYear"
            size="sm"
            class="font-medium shadow-sm hover:shadow"
            @click="confirmExport"
          />
        </div>
      </div>
    </AppModal>
  </div>
</template>
