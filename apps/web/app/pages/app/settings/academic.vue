<script setup lang="ts">
import { z } from 'zod'
import { loadAllPages } from '~/utils/load-all-pages'

const { t } = useI18n()
const { dateLocale } = useLocalizedText()

definePageMeta({ layout: 'app', middleware: 'auth' })

interface LocalizedName {
  th: string
  en: string
}

interface School {
  id: string
  schoolCode: string
  name: LocalizedName
  status: 'active'
  createdAt?: string
  updatedAt?: string
}

interface Program {
  id: string
  schoolId: string
  programCode: string
  name: LocalizedName
  status: 'active'
  createdAt?: string
  updatedAt?: string
}

interface Course {
  id: string
  courseCode: string
  name: LocalizedName
  credits?: number
  programIds: string[]
  status: 'active'
  createdAt?: string
  updatedAt?: string
}

interface AcademicTerm {
  id: string
  code: string
  academicYear: number
  semester: string
  startsAt: string
  endsAt: string
  timezone?: string
  status: 'planned' | 'open' | 'closed'
  createdAt?: string
  updatedAt?: string
}

interface PageResult<T> {
  items: T[]
  meta: {
    total: number
    page: number
    pageSize: number
    totalPages: number
  }
}

const api = useApi()
const auth = useAuthStore()
const toast = useToast()
const { invalidateReferenceData } = useReferenceData()

const canManage = computed(() =>
  auth.actor?.roles.some((r) => ['systemAdmin', 'internshipStaff'].includes(r))
)

// Active Tab: 'schools' | 'programs' | 'courses' | 'terms'
const activeTab = ref<'schools' | 'programs' | 'courses' | 'terms'>('schools')

// Schools state
const schoolSearch = ref('')
const schoolStatusFilter = ref<'all' | 'active'>('all')
const schoolPage = ref(1)
const schoolPageSize = ref(5)

// Programs state
const programSearch = ref('')
const programSchoolFilter = ref<string>('all')
const programStatusFilter = ref<'all' | 'active'>('all')
const programPage = ref(1)
const programPageSize = ref(5)

// Courses state
const courseSearch = ref('')
const courseStatusFilter = ref<'all' | 'active'>('all')
const coursePage = ref(1)
const coursePageSize = ref(5)

// Terms state
const termPage = ref(1)

// Fetch Schools
const {
  data: schoolsData,
  error: schoolsError,
  pending: schoolsPending,
  refresh: refreshSchools
} = useAsyncData(
  'settings-schools',
  () =>
    api<PageResult<School>>('/academic/schools', {
      query: {
        page: 1,
        pageSize: 100,
        archived: false
      }
    }),
  { lazy: true }
)

// Fetch Programs
const {
  data: programsData,
  error: programsError,
  pending: programsPending,
  refresh: refreshPrograms
} = useAsyncData(
  'settings-programs',
  () =>
    loadAllPages<Program>((page, pageSize) =>
      api<PageResult<Program>>('/academic/programs', {
        query: { page, pageSize, archived: false }
      })
    ),
  { lazy: true }
)

// Fetch Courses
const {
  data: coursesData,
  error: coursesError,
  pending: coursesPending,
  refresh: refreshCourses
} = useAsyncData(
  'settings-courses',
  () =>
    api<PageResult<Course>>('/academic/courses', {
      query: {
        page: 1,
        pageSize: 100,
        archived: false
      }
    }),
  { lazy: true }
)

// Fetch Terms
const {
  data: termsData,
  error: termsError,
  pending: termsPending,
  refresh: refreshTerms
} = useAsyncData(
  'settings-terms',
  () =>
    api<PageResult<AcademicTerm>>('/academic/terms', {
      query: {
        page: termPage.value,
        pageSize: 50,
        archived: false
      }
    }),
  { lazy: true, watch: [termPage] }
)

// School lookup map
const schoolMap = computed(() => {
  const map = new Map<string, School>()
  for (const s of schoolsData.value?.items ?? []) {
    map.set(s.id, s)
  }
  return map
})

// Program lookup map
const programMap = computed(() => {
  const map = new Map<string, Program>()
  for (const p of programsData.value?.items ?? []) {
    map.set(p.id, p)
  }
  return map
})

function getSingleProgram(course: Course): Program | undefined {
  const id = course.programIds[0]
  return id ? programMap.value.get(id) : undefined
}

// Filtered Schools
const filteredSchools = computed(() => {
  let list = schoolsData.value?.items ?? []
  if (schoolStatusFilter.value !== 'all') {
    list = list.filter((s) => s.status === schoolStatusFilter.value)
  }
  const q = schoolSearch.value.trim().toLowerCase()
  if (q) {
    list = list.filter(
      (s) =>
        s.schoolCode.toLowerCase().includes(q) ||
        s.name.th.toLowerCase().includes(q) ||
        s.name.en.toLowerCase().includes(q)
    )
  }
  return list
})

// Filtered Programs
const filteredPrograms = computed(() => {
  let list = programsData.value?.items ?? []
  if (programSchoolFilter.value !== 'all') {
    list = list.filter((p) => p.schoolId === programSchoolFilter.value)
  }
  if (programStatusFilter.value !== 'all') {
    list = list.filter((p) => p.status === programStatusFilter.value)
  }
  const q = programSearch.value.trim().toLowerCase()
  if (q) {
    list = list.filter(
      (p) =>
        p.programCode.toLowerCase().includes(q) ||
        p.name.th.toLowerCase().includes(q) ||
        p.name.en.toLowerCase().includes(q)
    )
  }
  return list
})

// Filtered Courses
const filteredCourses = computed(() => {
  let list = coursesData.value?.items ?? []
  if (courseStatusFilter.value !== 'all') {
    list = list.filter((c) => c.status === courseStatusFilter.value)
  }
  const q = courseSearch.value.trim().toLowerCase()
  if (q) {
    list = list.filter(
      (c) =>
        c.courseCode.toLowerCase().includes(q) ||
        c.name.th.toLowerCase().includes(q) ||
        c.name.en.toLowerCase().includes(q)
    )
  }
  return list
})

// Active filters and reset helpers
const hasActiveSchoolFilters = computed(
  () => !!schoolSearch.value.trim() || schoolStatusFilter.value !== 'all'
)
function resetSchoolFilters() {
  schoolSearch.value = ''
  schoolStatusFilter.value = 'all'
  schoolPage.value = 1
}

const hasActiveProgramFilters = computed(
  () =>
    !!programSearch.value.trim() ||
    programSchoolFilter.value !== 'all' ||
    programStatusFilter.value !== 'all'
)
function resetProgramFilters() {
  programSearch.value = ''
  programSchoolFilter.value = 'all'
  programStatusFilter.value = 'all'
  programPage.value = 1
}

const hasActiveCourseFilters = computed(
  () => !!courseSearch.value.trim() || courseStatusFilter.value !== 'all'
)
function resetCourseFilters() {
  courseSearch.value = ''
  courseStatusFilter.value = 'all'
  coursePage.value = 1
}

// Pagination for Schools (Configurable: 5, 10, 15, 20 items per page)
const paginatedSchools = computed(() => {
  const start = (schoolPage.value - 1) * schoolPageSize.value
  return filteredSchools.value.slice(start, start + schoolPageSize.value)
})
watch([schoolStatusFilter, schoolSearch, schoolPageSize], () => {
  schoolPage.value = 1
})

// Pagination for Programs (Configurable: 5, 10, 15, 20 items per page)
const paginatedPrograms = computed(() => {
  const start = (programPage.value - 1) * programPageSize.value
  return filteredPrograms.value.slice(start, start + programPageSize.value)
})
watch(
  [programStatusFilter, programSearch, programSchoolFilter, programPageSize],
  () => {
    programPage.value = 1
  }
)

// Pagination for Courses (Configurable: 5, 10, 15, 20 items per page)
const paginatedCourses = computed(() => {
  const start = (coursePage.value - 1) * coursePageSize.value
  return filteredCourses.value.slice(start, start + coursePageSize.value)
})
watch([courseStatusFilter, courseSearch, coursePageSize], () => {
  coursePage.value = 1
})

// Modal states
const isSchoolModalOpen = ref(false)
const isProgramModalOpen = ref(false)
const modalSaving = ref(false)
const editingSchoolId = ref<string | null>(null)
const editingProgramId = ref<string | null>(null)

const itemToDelete = ref<{
  type: 'school' | 'program' | 'course' | 'term'
  id: string
  name: string
  code?: string
} | null>(null)
const isDeletingItem = ref(false)

function openDeleteAcademicModal(
  type: 'school' | 'program' | 'course' | 'term',
  item: {
    id: string
    name: { th: string; en?: string } | string
    code?: string
  }
): void {
  const nameStr = typeof item.name === 'string' ? item.name : item.name.th
  itemToDelete.value = {
    type,
    id: item.id,
    name: nameStr,
    code: item.code
  }
}

async function confirmDeleteAcademicItem(): Promise<void> {
  if (!itemToDelete.value) return
  isDeletingItem.value = true
  const item = itemToDelete.value
  const typeLabels: Record<string, string> = {
    school: t('academic.school'),
    program: t('academic.program'),
    course: t('academic.course'),
    term: t('academic.term')
  }
  const label = typeLabels[item.type] || t('academic.item')

  try {
    if (item.type === 'school') {
      await api(`/academic/schools/${item.id}`, { method: 'DELETE' })
      await refreshSchools()
    } else if (item.type === 'program') {
      await api(`/academic/programs/${item.id}`, { method: 'DELETE' })
      await refreshPrograms()
    } else if (item.type === 'course') {
      await api(`/academic/courses/${item.id}`, { method: 'DELETE' })
      await refreshCourses()
    } else if (item.type === 'term') {
      await api(`/academic/terms/${item.id}`, { method: 'DELETE' })
      invalidateReferenceData('terms')
      await refreshTerms()
    }

    invalidateReferenceData()

    toast.add({
      title: t('academic.p0Deleted', { p0: label }),
      description: t('academic.deletedP0', { p0: item.name }),
      color: 'success'
    })
    itemToDelete.value = null
  } catch (err: unknown) {
    let msg = t('academic.couldNotDeleteTheP0', { p0: label })
    if (err && typeof err === 'object') {
      const code =
        (
          err as {
            data?: { code?: string }
            response?: { _data?: { code?: string } }
          }
        ).data?.code ||
        (err as { response?: { _data?: { code?: string } } }).response?._data
          ?.code
      if (code === 'SCHOOL_HAS_ACTIVE_PROGRAMS') {
        msg = t('academic.thisSchoolCannotBeDeletedBecause')
      } else if (code === 'PROGRAM_HAS_OPEN_WORK') {
        msg = t('academic.thisProgramCannotBeDeletedBecause')
      } else if (code === 'COURSE_ARCHIVE_REQUIRES_MIGRATION') {
        msg = t('academic.thisCourseCannotBeDeletedBecause')
      } else if (code === 'ACADEMIC_TERM_ARCHIVE_GUARD_UNAVAILABLE') {
        msg = t('academic.thisTermCannotBeDeletedBecause')
      } else if (err instanceof Error) {
        msg = err.message
      }
    }
    toast.add({
      title: t('academic.couldNotDeleteTheP0', { p0: label }),
      description: msg,
      color: 'error'
    })
  } finally {
    isDeletingItem.value = false
  }
}

// Validation schemas
const schoolFormSchema = z.object({
  schoolCode: z
    .string()
    .trim()
    .min(1, t('academic.pleaseEnterTheSchoolCode'))
    .max(20, t('academic.theCodeMustBe20Characters')),
  nameTh: z.string().trim().min(1, t('academic.pleaseEnterTheThaiSchoolName')),
  nameEn: z
    .string()
    .trim()
    .min(1, t('academic.pleaseEnterTheEnglishSchoolName')),
  status: z.enum(['active'])
})

const programFormSchema = z.object({
  schoolId: z.string().min(1, t('academic.pleaseChooseTheSchool')),
  programCode: z
    .string()
    .trim()
    .min(1, t('academic.pleaseEnterTheProgramCode'))
    .max(20, t('academic.theCodeMustBe20Characters')),
  nameTh: z.string().trim().min(1, t('academic.pleaseEnterTheThaiProgramName')),
  nameEn: z
    .string()
    .trim()
    .min(1, t('academic.pleaseEnterTheEnglishProgramName')),
  status: z.enum(['active'])
})

// Form data
const schoolForm = reactive({
  schoolCode: '',
  nameTh: '',
  nameEn: '',
  status: 'active' as const
})

const programForm = reactive({
  schoolId: '',
  programCode: '',
  nameTh: '',
  nameEn: '',
  status: 'active' as const
})

const schoolFormErrors = ref<Record<string, string>>({})
const programFormErrors = ref<Record<string, string>>({})
const academicSaveErrors = reactive({
  school: '',
  program: '',
  course: '',
  term: ''
})

function academicSaveError(error: unknown): string {
  const failure = error as {
    statusCode?: number
    status?: number
    data?: { code?: string; error?: { code?: string } }
  } | null
  const code = failure?.data?.error?.code ?? failure?.data?.code
  if (code === 'DUPLICATE_RESOURCE')
    return t('academic.thisCodeAlreadyExistsPleaseUse')
  if (code?.endsWith('_CHANGED'))
    return t('academic.theDataWasChangedPleaseReload')
  if (failure?.statusCode === 403 || failure?.status === 403)
    return t('academic.youCannotSaveThisData')
  return t('academic.couldNotSaveCheckTheData')
}

// Open School Modal
function openCreateSchoolModal() {
  academicSaveErrors.school = ''
  editingSchoolId.value = null
  schoolForm.schoolCode = ''
  schoolForm.nameTh = ''
  schoolForm.nameEn = ''
  schoolForm.status = 'active'
  schoolFormErrors.value = {}
  isSchoolModalOpen.value = true
}

function openEditSchoolModal(school: School) {
  academicSaveErrors.school = ''
  editingSchoolId.value = school.id
  schoolForm.schoolCode = school.schoolCode
  schoolForm.nameTh = school.name.th
  schoolForm.nameEn = school.name.en
  schoolForm.status = school.status
  schoolFormErrors.value = {}
  isSchoolModalOpen.value = true
}

// Open Program Modal
function openCreateProgramModal() {
  academicSaveErrors.program = ''
  editingProgramId.value = null
  programForm.schoolId =
    programSchoolFilter.value !== 'all'
      ? programSchoolFilter.value
      : (schoolsData.value?.items[0]?.id ?? '')
  programForm.programCode = ''
  programForm.nameTh = ''
  programForm.nameEn = ''
  programForm.status = 'active'
  programFormErrors.value = {}
  isProgramModalOpen.value = true
}

function openEditProgramModal(program: Program) {
  academicSaveErrors.program = ''
  editingProgramId.value = program.id
  programForm.schoolId = program.schoolId
  programForm.programCode = program.programCode
  programForm.nameTh = program.name.th
  programForm.nameEn = program.name.en
  programForm.status = program.status
  programFormErrors.value = {}
  isProgramModalOpen.value = true
}

// Save School
async function handleSaveSchool() {
  academicSaveErrors.school = ''
  schoolFormErrors.value = {}
  const result = schoolFormSchema.safeParse(schoolForm)
  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = issue.path[0] as string
      schoolFormErrors.value[field] = issue.message
    }
    return
  }

  modalSaving.value = true
  try {
    const payload = {
      schoolCode: result.data.schoolCode.toUpperCase(),
      name: {
        th: result.data.nameTh,
        en: result.data.nameEn
      },
      status: result.data.status
    }

    if (editingSchoolId.value) {
      await api(`/academic/schools/${editingSchoolId.value}`, {
        method: 'PATCH',
        body: payload
      })
      toast.add({
        title: t('academic.schoolUpdated'),
        description: t('academic.updatedP0', { p0: payload.name.th }),
        color: 'success'
      })
    } else {
      await api('/academic/schools', {
        method: 'POST',
        body: payload
      })
      toast.add({
        title: t('academic.schoolAdded'),
        description: t('academic.addedTheSchoolP0', { p0: payload.name.th }),
        color: 'success'
      })
    }
    isSchoolModalOpen.value = false
    invalidateReferenceData('schools')
    await refreshSchools()
  } catch (err: unknown) {
    academicSaveErrors.school = academicSaveError(err)
  } finally {
    modalSaving.value = false
  }
}

// Save Program
async function handleSaveProgram() {
  academicSaveErrors.program = ''
  programFormErrors.value = {}
  const result = programFormSchema.safeParse(programForm)
  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = issue.path[0] as string
      programFormErrors.value[field] = issue.message
    }
    return
  }

  modalSaving.value = true
  try {
    const payload = {
      schoolId: result.data.schoolId,
      programCode: result.data.programCode.toUpperCase(),
      name: {
        th: result.data.nameTh,
        en: result.data.nameEn
      },
      status: result.data.status
    }

    if (editingProgramId.value) {
      await api(`/academic/programs/${editingProgramId.value}`, {
        method: 'PATCH',
        body: payload
      })
      toast.add({
        title: t('academic.programUpdated'),
        description: t('academic.updatedP0', { p0: payload.name.th }),
        color: 'success'
      })
    } else {
      await api('/academic/programs', {
        method: 'POST',
        body: payload
      })
      toast.add({
        title: t('academic.programAdded'),
        description: t('academic.addedTheProgramP0', { p0: payload.name.th }),
        color: 'success'
      })
    }
    isProgramModalOpen.value = false
    invalidateReferenceData('programs')
    await refreshPrograms()
  } catch (err: unknown) {
    academicSaveErrors.program = academicSaveError(err)
  } finally {
    modalSaving.value = false
  }
}

// =========================================================================
// COURSE MODAL & ACTIONS
// =========================================================================
const isCourseModalOpen = ref(false)
const editingCourseId = ref<string | null>(null)

const courseFormSchema = z.object({
  nameTh: z.string().trim().min(1, t('academic.pleaseEnterTheThaiCourseName')),
  nameEn: z
    .string()
    .trim()
    .min(1, t('academic.pleaseEnterTheEnglishCourseName')),
  status: z.enum(['active'])
})

const courseForm = reactive({
  nameTh: '',
  nameEn: '',
  status: 'active' as const
})

const courseFormErrors = ref<Record<string, string>>({})

function openCreateCourseModal() {
  academicSaveErrors.course = ''
  editingCourseId.value = null
  courseForm.nameTh = ''
  courseForm.nameEn = ''
  courseForm.status = 'active'
  courseFormErrors.value = {}
  isCourseModalOpen.value = true
}

function openEditCourseModal(course: Course) {
  academicSaveErrors.course = ''
  editingCourseId.value = course.id
  courseForm.nameTh = course.name.th
  courseForm.nameEn = course.name.en
  courseForm.status = course.status
  courseFormErrors.value = {}
  isCourseModalOpen.value = true
}

async function handleSaveCourse() {
  academicSaveErrors.course = ''
  courseFormErrors.value = {}
  const result = courseFormSchema.safeParse(courseForm)
  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = issue.path[0] as string
      courseFormErrors.value[field] = issue.message
    }
    return
  }

  modalSaving.value = true
  try {
    const payload: {
      name: { th: string; en: string }
      status: 'active'
      courseCode?: string
    } = {
      name: {
        th: result.data.nameTh,
        en: result.data.nameEn
      },
      status: result.data.status
    }

    if (editingCourseId.value) {
      await api(`/academic/courses/${editingCourseId.value}`, {
        method: 'PATCH',
        body: payload
      })
      toast.add({
        title: t('academic.courseUpdated'),
        description: t('academic.updatedP0', { p0: payload.name.th }),
        color: 'success'
      })
    } else {
      payload.courseCode = `CRS-${Date.now().toString(36).toUpperCase()}`
      await api('/academic/courses', {
        method: 'POST',
        body: payload
      })
      toast.add({
        title: t('academic.courseAdded'),
        description: t('academic.addedTheCourseP0', { p0: payload.name.th }),
        color: 'success'
      })
    }
    isCourseModalOpen.value = false
    invalidateReferenceData('courses')
    await refreshCourses()
  } catch (err: unknown) {
    academicSaveErrors.course = academicSaveError(err)
  } finally {
    modalSaving.value = false
  }
}

// =========================================================================

// =========================================================================
// MASTER TERM STRUCTURE (โครงสร้างรอบภาคการศึกษาประจำปี)
// =========================================================================
export interface MasterTermSlot {
  id: string
  termNumber: number
  nameTh: string
  nameEn: string
  codeSuffix: string
  monthsRangeTh: string
  startMonth: number
  startDay: number
  endMonth: number
  endDay: number
  type: 'regular' | 'summer' | 'special'
  isActive: boolean
  description: string
}

const DEFAULT_MASTER_TERMS: MasterTermSlot[] = [
  {
    id: 'term-slot-1',
    termNumber: 1,
    nameTh: 'ภาคการศึกษาที่ 1 (เทอมหนึ่ง)',
    nameEn: 'First Semester',
    codeSuffix: '1',
    monthsRangeTh: 'สิงหาคม – ธันวาคม',
    startMonth: 8,
    startDay: 1,
    endMonth: 12,
    endDay: 31,
    type: 'regular',
    isActive: true,
    description: 'ภาคการศึกษาต้น สำหรับการเรียนและการฝึกงานตามแผนการศึกษา'
  },
  {
    id: 'term-slot-2',
    termNumber: 2,
    nameTh: 'ภาคการศึกษาที่ 2 (เทอมสอง)',
    nameEn: 'Second Semester',
    codeSuffix: '2',
    monthsRangeTh: 'มกราคม – พฤษภาคม',
    startMonth: 1,
    startDay: 1,
    endMonth: 5,
    endDay: 31,
    type: 'regular',
    isActive: true,
    description: 'ภาคการศึกษาปลาย สำหรับการเรียนและการฝึกงานตามแผนการศึกษา'
  },
  {
    id: 'term-slot-3',
    termNumber: 3,
    nameTh: 'ภาคการศึกษาที่ 3 (ภาคฤดูร้อน)',
    nameEn: 'Summer Semester',
    codeSuffix: '3',
    monthsRangeTh: 'มิถุนายน – กรกฎาคม',
    startMonth: 6,
    startDay: 1,
    endMonth: 7,
    endDay: 31,
    type: 'summer',
    isActive: true,
    description: 'ภาคการศึกษาฤดูร้อน สำหรับการฝึกงานภาคบังคับหรือสหกิจศึกษา'
  }
]

const masterTermStructure = ref<MasterTermSlot[]>([...DEFAULT_MASTER_TERMS])

onMounted(() => {
  if (import.meta.client) {
    try {
      const saved = localStorage.getItem('mfu_academic_term_structure')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) {
          masterTermStructure.value = parsed
        }
      }
    } catch {
      // Ignore
    }
  }
})

function saveMasterTermStructure() {
  if (import.meta.client) {
    localStorage.setItem(
      'mfu_academic_term_structure',
      JSON.stringify(masterTermStructure.value)
    )
  }
}

// Master Term Slot Modal
const isSlotModalOpen = ref(false)
const editingSlotId = ref<string | null>(null)

const slotForm = reactive({
  termNumber: 4,
  nameTh: '',
  nameEn: '',
  codeSuffix: '',
  monthsRangeTh: '',
  type: 'special' as 'regular' | 'summer' | 'special',
  isActive: true,
  description: ''
})

function openCreateSlotModal() {
  editingSlotId.value = null
  const nextNum = masterTermStructure.value.length + 1
  slotForm.termNumber = nextNum
  slotForm.nameTh = `ภาคการศึกษาที่ ${nextNum} (เทอม${nextNum === 4 ? 'สี่' : nextNum === 5 ? 'ห้า' : nextNum})`
  slotForm.nameEn = `Semester ${nextNum}`
  slotForm.codeSuffix = String(nextNum)
  slotForm.monthsRangeTh = 'กรกฎาคม – สิงหาคม'
  slotForm.type = 'special'
  slotForm.isActive = true
  slotForm.description = 'ภาคการศึกษาพิเศษเพิ่มเติมตามเงื่อนไขของหลักสูตร'
  isSlotModalOpen.value = true
}

function openEditSlotModal(slot: MasterTermSlot) {
  editingSlotId.value = slot.id
  slotForm.termNumber = slot.termNumber
  slotForm.nameTh = slot.nameTh
  slotForm.nameEn = slot.nameEn
  slotForm.codeSuffix = slot.codeSuffix
  slotForm.monthsRangeTh = slot.monthsRangeTh
  slotForm.type = slot.type
  slotForm.isActive = slot.isActive
  slotForm.description = slot.description
  isSlotModalOpen.value = true
}

function handleSaveSlot() {
  if (!slotForm.nameTh.trim()) {
    toast.add({ title: t('academic.pleaseEnterTheTermName'), color: 'error' })
    return
  }
  if (editingSlotId.value) {
    const idx = masterTermStructure.value.findIndex(
      (s) => s.id === editingSlotId.value
    )
    if (idx !== -1) {
      masterTermStructure.value[idx] = {
        ...masterTermStructure.value[idx]!,
        nameTh: slotForm.nameTh,
        nameEn: slotForm.nameEn || slotForm.nameTh,
        codeSuffix: slotForm.codeSuffix || String(slotForm.termNumber),
        monthsRangeTh: slotForm.monthsRangeTh,
        type: slotForm.type,
        isActive: slotForm.isActive,
        description: slotForm.description
      }
    }
  } else {
    masterTermStructure.value.push({
      id: `term-slot-${Date.now()}`,
      termNumber: slotForm.termNumber,
      nameTh: slotForm.nameTh,
      nameEn: slotForm.nameEn || slotForm.nameTh,
      codeSuffix: slotForm.codeSuffix || String(slotForm.termNumber),
      monthsRangeTh: slotForm.monthsRangeTh,
      startMonth: 7,
      startDay: 1,
      endMonth: 8,
      endDay: 31,
      type: slotForm.type,
      isActive: slotForm.isActive,
      description: slotForm.description
    })
  }
  saveMasterTermStructure()
  isSlotModalOpen.value = false
  toast.add({ title: t('academic.termStructureSaved'), color: 'success' })
}

function handleDeleteSlot(slotId: string) {
  if (masterTermStructure.value.length <= 1) {
    toast.add({
      title: t('academic.atLeastOneTermIsRequired'),
      color: 'warning'
    })
    return
  }
  masterTermStructure.value = masterTermStructure.value.filter(
    (s) => s.id !== slotId
  )
  masterTermStructure.value.forEach((s, idx) => {
    s.termNumber = idx + 1
  })
  saveMasterTermStructure()
  toast.add({
    title: t('academic.termRemovedFromTheStructure'),
    color: 'success'
  })
}

function handleResetSlotsToDefault() {
  masterTermStructure.value = JSON.parse(JSON.stringify(DEFAULT_MASTER_TERMS))
  saveMasterTermStructure()
  toast.add({
    title: t('academic.resetToTheStandard3Terms'),
    color: 'success'
  })
}

// Academic Term Modal & Actions
const isTermModalOpen = ref(false)
const editingTermId = ref<string | null>(null)

const termForm = reactive({
  code: '',
  academicYear: new Date().getFullYear(),
  semester: '1',
  startsAt: '',
  endsAt: '',
  status: 'planned' as 'planned' | 'open' | 'closed'
})

const termFormErrors = ref<Record<string, string>>({})

function openCreateTermModal(prefillYear?: number, prefillSemester?: string) {
  academicSaveErrors.term = ''
  editingTermId.value = null
  const currentYear = prefillYear ?? new Date().getFullYear()
  const sem = prefillSemester ?? '1'

  termForm.academicYear = currentYear
  termForm.semester = sem
  termForm.code = `${currentYear}-${sem}`

  if (sem === '1') {
    termForm.startsAt = `${currentYear}-08-01`
    termForm.endsAt = `${currentYear}-12-31`
    termForm.status = 'open'
  } else if (sem === '2') {
    termForm.startsAt = `${currentYear + 1}-01-01`
    termForm.endsAt = `${currentYear + 1}-05-31`
    termForm.status = 'planned'
  } else {
    termForm.code = `${currentYear}-S`
    termForm.startsAt = `${currentYear + 1}-06-01`
    termForm.endsAt = `${currentYear + 1}-07-31`
    termForm.status = 'planned'
  }

  termFormErrors.value = {}
  isTermModalOpen.value = true
}

function openEditTermModal(term: AcademicTerm) {
  academicSaveErrors.term = ''
  editingTermId.value = term.id
  termForm.code = term.code
  termForm.academicYear = term.academicYear
  termForm.semester = term.semester
  termForm.startsAt = term.startsAt ? term.startsAt.split('T')[0]! : ''
  termForm.endsAt = term.endsAt ? term.endsAt.split('T')[0]! : ''
  termForm.status = term.status
  termFormErrors.value = {}
  isTermModalOpen.value = true
}

async function handleSaveTerm() {
  academicSaveErrors.term = ''
  termFormErrors.value = {}
  if (!termForm.code.trim()) {
    termFormErrors.value.code = t('academic.pleaseEnterTheTermCode')
    return
  }
  if (!termForm.startsAt || !termForm.endsAt) {
    termFormErrors.value.dates = t('academic.pleaseEnterTheStartAndEnd')
    return
  }
  if (new Date(termForm.endsAt) <= new Date(termForm.startsAt)) {
    termFormErrors.value.dates = t('academic.theEndDateMustBeAfter')
    return
  }

  modalSaving.value = true
  try {
    const payload = {
      code: termForm.code.trim(),
      academicYear: Number(termForm.academicYear),
      semester: termForm.semester,
      startsAt: new Date(termForm.startsAt).toISOString(),
      endsAt: new Date(termForm.endsAt).toISOString(),
      status: termForm.status
    }

    if (editingTermId.value) {
      await api(`/academic/terms/${editingTermId.value}`, {
        method: 'PATCH',
        body: payload
      })
      toast.add({
        title: t('academic.termUpdated'),
        description: t('academic.updatedTheTermP0', { p0: payload.code }),
        color: 'success'
      })
    } else {
      await api('/academic/terms', {
        method: 'POST',
        body: payload
      })
      toast.add({
        title: t('academic.termAdded'),
        description: t('academic.addedTheTermP0', { p0: payload.code }),
        color: 'success'
      })
    }
    isTermModalOpen.value = false
    invalidateReferenceData('terms')
    invalidateReferenceData('terms')
    await refreshTerms()
  } catch (err: unknown) {
    academicSaveErrors.term = academicSaveError(err)
  } finally {
    modalSaving.value = false
  }
}

async function handleToggleTermStatus(term: AcademicTerm) {
  const nextStatus = term.status === 'open' ? 'closed' : 'open'
  const opening = nextStatus === 'open'
  try {
    await api(`/academic/terms/${term.id}`, {
      method: 'PATCH',
      body: { status: nextStatus }
    })
    toast.add({
      title: opening ? t('academic.termOpened') : t('academic.termClosed'),
      description: opening
        ? t('academic.p0IsNowOpen', { p0: term.code })
        : t('academic.p0IsNowClosed', { p0: term.code }),
      color: 'success'
    })
    invalidateReferenceData('terms')
    await refreshTerms()
  } catch {
    toast.add({
      title: t('academic.actionFailed'),
      description: t('academic.couldNotChangeTheTermStatus'),
      color: 'error'
    })
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Page Header -->
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="mfu-eyebrow">
          {{ $t('academic.organizationAndStudyStructure') }}
        </p>
        <h1 class="mt-2 text-3xl font-bold text-highlighted">
          {{ $t('academic.schoolsAndPrograms') }}
        </h1>
        <p class="mt-1 text-sm text-muted">
          {{ $t('academic.manageSchoolsAndProgramsForInternships') }}
        </p>
      </div>

      <div class="flex items-center gap-3">
        <UButton
          color="neutral"
          icon="i-lucide-refresh-cw"
          :label="$t('academic.refresh')"
          :loading="
            schoolsPending || programsPending || coursesPending || termsPending
          "
          variant="outline"
          @click="
            () => {
              refreshSchools()
              refreshPrograms()
              refreshCourses()
              refreshTerms()
            }
          "
        />
        <UButton
          v-if="canManage && activeTab === 'schools'"
          color="primary"
          icon="i-lucide-plus"
          :label="$t('academic.addSchool')"
          @click="openCreateSchoolModal"
        />
        <UButton
          v-if="canManage && activeTab === 'programs'"
          color="primary"
          icon="i-lucide-plus"
          :label="$t('academic.addProgram')"
          @click="openCreateProgramModal"
        />
        <UButton
          v-if="canManage && activeTab === 'courses'"
          color="primary"
          icon="i-lucide-plus"
          :label="$t('academic.addCourse')"
          @click="openCreateCourseModal"
        />
        <UButton
          v-if="canManage && activeTab === 'terms'"
          color="primary"
          icon="i-lucide-plus"
          :label="$t('academic.addTerm')"
          size="md"
          @click="openCreateTermModal()"
        />
      </div>
    </header>

    <!-- Navigation Tabs -->
    <div class="flex border-b border-default">
      <button
        type="button"
        class="flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors"
        :class="
          activeTab === 'schools'
            ? 'border-primary text-primary'
            : 'border-transparent text-muted hover:text-highlighted'
        "
        @click="activeTab = 'schools'"
      >
        <UIcon name="i-lucide-building-2" class="size-4" />
        <span>{{ $t('academic.schools') }}</span>
        <UBadge
          :color="activeTab === 'schools' ? 'primary' : 'neutral'"
          :label="`${schoolsData?.items.length ?? 0}`"
          size="sm"
          variant="subtle"
        />
      </button>

      <button
        type="button"
        class="flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors"
        :class="
          activeTab === 'programs'
            ? 'border-primary text-primary'
            : 'border-transparent text-muted hover:text-highlighted'
        "
        @click="activeTab = 'programs'"
      >
        <UIcon name="i-lucide-school" class="size-4" />
        <span>{{ $t('academic.programs') }}</span>
        <UBadge
          :color="activeTab === 'programs' ? 'primary' : 'neutral'"
          :label="`${programsData?.items.length ?? 0}`"
          size="sm"
          variant="subtle"
        />
      </button>

      <button
        type="button"
        class="flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors"
        :class="
          activeTab === 'courses'
            ? 'border-primary text-primary'
            : 'border-transparent text-muted hover:text-highlighted'
        "
        @click="activeTab = 'courses'"
      >
        <UIcon name="i-lucide-book-open" class="size-4" />
        <span>{{ $t('academic.courses') }}</span>
        <UBadge
          :color="activeTab === 'courses' ? 'primary' : 'neutral'"
          :label="`${coursesData?.items.length ?? 0}`"
          size="sm"
          variant="subtle"
        />
      </button>

      <button
        type="button"
        class="flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors"
        :class="
          activeTab === 'terms'
            ? 'border-primary text-primary'
            : 'border-transparent text-muted hover:text-highlighted'
        "
        @click="activeTab = 'terms'"
      >
        <UIcon name="i-lucide-calendar-range" class="size-4" />
        <span>{{ $t('academic.academicTerms') }}</span>
        <UBadge
          :color="activeTab === 'terms' ? 'primary' : 'neutral'"
          :label="$t('academic.p0Terms', { p0: termsData?.meta.total ?? 0 })"
          size="sm"
          variant="subtle"
        />
      </button>
    </div>

    <!-- TAB 1: สำนักวิชา (Schools) -->
    <div v-if="activeTab === 'schools'" class="space-y-4">
      <!-- Standardized Modern Multi-Filter Card: Schools -->
      <div
        class="rounded-xl border border-default bg-default p-4 shadow-sm space-y-3"
      >
        <div class="flex flex-col gap-3 md:flex-row md:items-center">
          <div class="relative flex-1">
            <UInput
              v-model="schoolSearch"
              class="w-full"
              icon="i-lucide-search"
              :placeholder="$t('academic.searchSchoolCodeOrNameThai')"
              size="md"
            >
              <template #trailing>
                <button
                  v-if="schoolSearch"
                  type="button"
                  class="text-muted hover:text-highlighted cursor-pointer p-0.5"
                  :title="$t('academic.clearSearch')"
                  @click="schoolSearch = ''"
                >
                  <UIcon name="i-lucide-x" class="size-4" />
                </button>
              </template>
            </UInput>
          </div>
        </div>

        <div
          class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-default/70 text-xs text-muted"
        >
          <div class="flex items-center gap-2">
            <span
              class="inline-flex items-center gap-1.5 font-medium text-highlighted"
            >
              <UIcon name="i-lucide-filter" class="size-3.5 text-primary" />
              <span>{{ $t('academic.results') }}</span>
              <span class="font-bold text-primary">{{
                filteredSchools.length
              }}</span>
              {{ $t('academic.school') }}
            </span>
            <span
              v-if="(schoolsData?.items.length ?? 0) > filteredSchools.length"
              class="text-muted"
            >
              {{ $t('academic.of') }} {{ schoolsData?.items.length ?? 0 }}
              {{ $t('academic.schools2') }}
            </span>
          </div>

          <button
            v-if="hasActiveSchoolFilters"
            type="button"
            class="inline-flex items-center gap-1 font-medium text-primary hover:underline cursor-pointer"
            @click="resetSchoolFilters"
          >
            <UIcon name="i-lucide-rotate-ccw" class="size-3.5" />
            <span>{{ $t('academic.clearAllFilters') }}</span>
          </button>
        </div>
      </div>

      <UAlert
        v-if="schoolsError"
        color="error"
        icon="i-lucide-circle-alert"
        :title="$t('academic.couldNotLoadSchools')"
        :description="$t('academic.pleaseCheckTheApiConnectionOr')"
        variant="soft"
      >
        <template #actions
          ><UButton
            :label="$t('academic.reloadSchools')"
            @click="refreshSchools()"
        /></template>
      </UAlert>

      <!-- Schools Table -->
      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th class="w-32">{{ $t('academic.schoolCode') }}</th>
                <th>{{ $t('academic.thaiName') }}</th>
                <th>{{ $t('academic.englishName') }}</th>
                <th class="w-32">{{ $t('academic.programs2') }}</th>
                <th
                  v-if="canManage"
                  class="w-24 text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-muted"
                >
                  {{ $t('academic.actions') }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-if="
                  !schoolsPending &&
                  !schoolsError &&
                  filteredSchools.length === 0
                "
              >
                <td
                  :colspan="canManage ? 5 : 4"
                  class="py-12 text-center text-muted"
                >
                  <UIcon
                    name="i-lucide-building-2"
                    class="mx-auto mb-2 size-8 text-muted"
                  />
                  <p class="font-medium">{{ $t('academic.noSchoolsFound') }}</p>
                  <p class="text-xs">
                    {{ $t('academic.clickAddSchoolAboveToStart') }}
                  </p>
                </td>
              </tr>
              <tr v-for="school in paginatedSchools" :key="school.id">
                <td class="font-mono font-bold text-highlighted">
                  {{ school.schoolCode }}
                </td>
                <td class="font-medium text-highlighted">
                  {{ school.name.th }}
                </td>
                <td class="text-muted">
                  {{ school.name.en }}
                </td>
                <td>
                  <UBadge
                    color="neutral"
                    :label="
                      $t('academic.p0Programs', {
                        p0:
                          programsData?.items.filter(
                            (p) => p.schoolId === school.id
                          ).length ?? 0
                      })
                    "
                    size="sm"
                    variant="subtle"
                  />
                </td>
                <td
                  v-if="canManage"
                  class="text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-default"
                >
                  <div class="flex items-center justify-end gap-1">
                    <UButton
                      color="neutral"
                      icon="i-lucide-pencil"
                      size="xs"
                      :title="$t('academic.editSchool')"
                      variant="ghost"
                      class="hidden sm:inline-flex cursor-pointer"
                      @click="openEditSchoolModal(school)"
                    />
                    <UButton
                      color="error"
                      icon="i-lucide-trash-2"
                      size="xs"
                      :title="$t('academic.deleteSchool')"
                      variant="ghost"
                      class="hidden sm:inline-flex cursor-pointer hover:bg-red-500/10 text-red-600 dark:text-red-400"
                      @click="openDeleteAcademicModal('school', school)"
                    />
                    <UDropdownMenu
                      :items="[
                        [
                          {
                            label: $t('academic.editSchool'),
                            icon: 'i-lucide-pencil',
                            onSelect: () => openEditSchoolModal(school)
                          },
                          {
                            label: $t('academic.deleteSchool2'),
                            icon: 'i-lucide-trash-2',
                            color: 'error',
                            onSelect: () =>
                              openDeleteAcademicModal('school', school)
                          }
                        ]
                      ]"
                      :content="{ align: 'end' }"
                    >
                      <UButton
                        :aria-label="$t('academic.schoolActions')"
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
          v-model:page="schoolPage"
          v-model:page-size="schoolPageSize"
          :total="filteredSchools.length"
          :items-name="$t('academic.school')"
        />
      </UCard>
    </div>

    <!-- TAB 2: หลักสูตร / สาขาวิชา (Programs) -->
    <div v-if="activeTab === 'programs'" class="space-y-4">
      <!-- Standardized Modern Multi-Filter Card: Programs -->
      <div
        class="rounded-xl border border-default bg-default p-4 shadow-sm space-y-3"
      >
        <div class="flex flex-col gap-3 md:flex-row md:items-center">
          <div class="flex items-center gap-2 sm:w-72">
            <label
              for="prog-school-filter"
              class="shrink-0 text-xs font-semibold text-muted"
              >{{ $t('academic.school2') }}</label
            >
            <select
              id="prog-school-filter"
              v-model="programSchoolFilter"
              class="h-9 w-full rounded-lg border border-default bg-default px-3 text-xs text-highlighted focus:outline-none focus:ring-1 focus:ring-primary font-medium"
            >
              <option value="all">{{ $t('academic.allSchools') }}</option>
              <option
                v-for="school in schoolsData?.items"
                :key="school.id"
                :value="school.id"
              >
                [{{ school.schoolCode }}] {{ school.name.th }}
              </option>
            </select>
          </div>

          <div class="relative flex-1">
            <UInput
              v-model="programSearch"
              class="w-full"
              icon="i-lucide-search"
              :placeholder="$t('academic.searchProgramCodeOrNameThai')"
              size="md"
            >
              <template #trailing>
                <button
                  v-if="programSearch"
                  type="button"
                  class="text-muted hover:text-highlighted cursor-pointer p-0.5"
                  :title="$t('academic.clearSearch')"
                  @click="programSearch = ''"
                >
                  <UIcon name="i-lucide-x" class="size-4" />
                </button>
              </template>
            </UInput>
          </div>
        </div>

        <div
          class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-default/70 text-xs text-muted"
        >
          <div class="flex items-center gap-2">
            <span
              class="inline-flex items-center gap-1.5 font-medium text-highlighted"
            >
              <UIcon name="i-lucide-filter" class="size-3.5 text-primary" />
              <span>{{ $t('academic.results') }}</span>
              <span class="font-bold text-primary">{{
                filteredPrograms.length
              }}</span>
              {{ $t('academic.program2') }}
            </span>
            <span
              v-if="(programsData?.items.length ?? 0) > filteredPrograms.length"
              class="text-muted"
            >
              {{ $t('academic.of') }} {{ programsData?.items.length ?? 0 }}
              {{ $t('academic.programs3') }}
            </span>
          </div>

          <button
            v-if="hasActiveProgramFilters"
            type="button"
            class="inline-flex items-center gap-1 font-medium text-primary hover:underline cursor-pointer"
            @click="resetProgramFilters"
          >
            <UIcon name="i-lucide-rotate-ccw" class="size-3.5" />
            <span>{{ $t('academic.clearAllFilters') }}</span>
          </button>
        </div>
      </div>

      <UAlert
        v-if="programsError"
        color="error"
        icon="i-lucide-circle-alert"
        :title="$t('academic.couldNotLoadPrograms')"
        :description="$t('academic.pleaseCheckTheApiConnectionOr')"
        variant="soft"
      >
        <template #actions
          ><UButton
            :label="$t('academic.reloadPrograms')"
            @click="refreshPrograms()"
        /></template>
      </UAlert>

      <!-- Programs Table -->
      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th class="w-28">{{ $t('academic.programCode') }}</th>
                <th>{{ $t('academic.thaiProgramName') }}</th>
                <th>{{ $t('academic.englishName') }}</th>
                <th class="w-48">{{ $t('academic.school3') }}</th>
                <th
                  v-if="canManage"
                  class="w-24 text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-muted"
                >
                  {{ $t('academic.actions') }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-if="
                  !programsPending &&
                  !programsError &&
                  filteredPrograms.length === 0
                "
              >
                <td
                  :colspan="canManage ? 5 : 4"
                  class="py-12 text-center text-muted"
                >
                  <UIcon
                    name="i-lucide-school"
                    class="mx-auto mb-2 size-8 text-muted"
                  />
                  <p class="font-medium">
                    {{ $t('academic.noProgramsFound') }}
                  </p>
                  <p class="text-xs">
                    {{ $t('academic.clickAddProgramAboveToCreate') }}
                  </p>
                </td>
              </tr>
              <tr v-for="prog in paginatedPrograms" :key="prog.id">
                <td class="font-mono font-bold text-highlighted">
                  {{ prog.programCode }}
                </td>
                <td class="font-medium text-highlighted">
                  {{ prog.name.th }}
                </td>
                <td class="text-muted">
                  {{ prog.name.en }}
                </td>
                <td>
                  <span
                    v-if="schoolMap.get(prog.schoolId)"
                    class="inline-flex items-center gap-1.5 text-sm text-highlighted"
                  >
                    <span class="font-mono text-xs font-semibold text-primary">
                      [{{ schoolMap.get(prog.schoolId)?.schoolCode }}]
                    </span>
                    <span class="truncate">{{
                      schoolMap.get(prog.schoolId)?.name.th
                    }}</span>
                  </span>
                  <span v-else class="text-xs text-muted">
                    {{ prog.schoolId }}
                  </span>
                </td>
                <td
                  v-if="canManage"
                  class="text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-default"
                >
                  <div class="flex items-center justify-end gap-1">
                    <UButton
                      color="neutral"
                      icon="i-lucide-pencil"
                      size="xs"
                      :title="$t('academic.editProgram')"
                      variant="ghost"
                      class="hidden sm:inline-flex cursor-pointer"
                      @click="openEditProgramModal(prog)"
                    />
                    <UButton
                      color="error"
                      icon="i-lucide-trash-2"
                      size="xs"
                      :title="$t('academic.deleteProgram')"
                      variant="ghost"
                      class="hidden sm:inline-flex cursor-pointer hover:bg-red-500/10 text-red-600 dark:text-red-400"
                      @click="openDeleteAcademicModal('program', prog)"
                    />
                    <UDropdownMenu
                      :items="[
                        [
                          {
                            label: $t('academic.editProgram'),
                            icon: 'i-lucide-pencil',
                            onSelect: () => openEditProgramModal(prog)
                          },
                          {
                            label: $t('academic.deleteProgram2'),
                            icon: 'i-lucide-trash-2',
                            color: 'error',
                            onSelect: () =>
                              openDeleteAcademicModal('program', prog)
                          }
                        ]
                      ]"
                      :content="{ align: 'end' }"
                    >
                      <UButton
                        :aria-label="$t('academic.programActions')"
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
          v-model:page="programPage"
          v-model:page-size="programPageSize"
          :total="filteredPrograms.length"
          :items-name="$t('academic.program2')"
        />
      </UCard>
    </div>

    <!-- ================================================================= -->
    <!-- TAB 3: รายวิชา (Courses)                                          -->
    <!-- ================================================================= -->
    <div v-if="activeTab === 'courses'" class="space-y-4">
      <!-- Standardized Modern Multi-Filter Card: Courses -->
      <div
        class="rounded-xl border border-default bg-default p-4 shadow-sm space-y-3"
      >
        <div class="flex flex-col gap-3 md:flex-row md:items-center">
          <div class="relative flex-1">
            <UInput
              v-model="courseSearch"
              class="w-full"
              icon="i-lucide-search"
              :placeholder="$t('academic.searchCourseCodeOrNameThai')"
              size="md"
            >
              <template #trailing>
                <button
                  v-if="courseSearch"
                  type="button"
                  class="text-muted hover:text-highlighted cursor-pointer p-0.5"
                  :title="$t('academic.clearSearch')"
                  @click="courseSearch = ''"
                >
                  <UIcon name="i-lucide-x" class="size-4" />
                </button>
              </template>
            </UInput>
          </div>
        </div>

        <div
          class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-default/70 text-xs text-muted"
        >
          <div class="flex items-center gap-2">
            <span
              class="inline-flex items-center gap-1.5 font-medium text-highlighted"
            >
              <UIcon name="i-lucide-filter" class="size-3.5 text-primary" />
              <span>{{ $t('academic.results') }}</span>
              <span class="font-bold text-primary">{{
                filteredCourses.length
              }}</span>
              {{ $t('academic.course') }}
            </span>
            <span
              v-if="(coursesData?.items.length ?? 0) > filteredCourses.length"
              class="text-muted"
            >
              {{ $t('academic.of') }} {{ coursesData?.items.length ?? 0 }}
              {{ $t('academic.courses2') }}
            </span>
          </div>

          <button
            v-if="hasActiveCourseFilters"
            type="button"
            class="inline-flex items-center gap-1 font-medium text-primary hover:underline cursor-pointer"
            @click="resetCourseFilters"
          >
            <UIcon name="i-lucide-rotate-ccw" class="size-3.5" />
            <span>{{ $t('academic.clearAllFilters') }}</span>
          </button>
        </div>
      </div>

      <UAlert
        v-if="coursesError"
        color="error"
        :title="$t('academic.couldNotLoadCourses')"
        :description="$t('academic.reload')"
      >
        <template #actions
          ><UButton
            :label="$t('academic.reloadCourses')"
            @click="refreshCourses()"
        /></template>
      </UAlert>
      <!-- Courses Table -->
      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th class="w-28">{{ $t('academic.courseCode') }}</th>
                <th>{{ $t('academic.thaiCourseName') }}</th>
                <th>{{ $t('academic.englishName') }}</th>
                <th class="w-48">{{ $t('academic.programs4') }}</th>
                <th
                  v-if="canManage"
                  class="w-24 text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-muted"
                >
                  {{ $t('academic.actions') }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-if="
                  !coursesPending &&
                  !coursesError &&
                  filteredCourses.length === 0
                "
              >
                <td
                  :colspan="canManage ? 5 : 4"
                  class="py-12 text-center text-muted"
                >
                  <UIcon
                    name="i-lucide-book-open"
                    class="mx-auto mb-2 size-8 text-muted"
                  />
                  <p class="font-medium">{{ $t('academic.noCoursesFound') }}</p>
                  <p class="text-xs text-muted">
                    {{ $t('academic.clickAddCourseAboveToAdd') }}
                  </p>
                </td>
              </tr>
              <tr v-for="course in paginatedCourses" :key="course.id">
                <td class="font-mono font-bold text-highlighted">
                  {{ course.courseCode }}
                </td>
                <td class="font-medium text-highlighted">
                  {{ course.name.th }}
                </td>
                <td class="text-muted">
                  {{ course.name.en }}
                </td>
                <td>
                  <span
                    v-if="!course.programIds?.length"
                    class="inline-flex items-center gap-1.5 text-sm text-highlighted"
                  >
                    <UBadge
                      color="neutral"
                      :label="
                        $t('academic.allProgramsP0', {
                          p0: programsData?.items.length ?? 0
                        })
                      "
                      size="sm"
                      variant="subtle"
                    />
                  </span>
                  <span
                    v-else-if="
                      course.programIds.length === 1 && getSingleProgram(course)
                    "
                    class="inline-flex items-center gap-1.5 text-sm text-highlighted"
                  >
                    <span class="font-mono text-xs font-semibold text-primary">
                      [{{ getSingleProgram(course)?.programCode }}]
                    </span>
                    <span class="truncate">{{
                      getSingleProgram(course)?.name.th
                    }}</span>
                  </span>
                  <span v-else>
                    <UBadge
                      color="neutral"
                      :label="
                        $t('academic.p0Programs2', {
                          p0: course.programIds.length
                        })
                      "
                      size="sm"
                      variant="subtle"
                    />
                  </span>
                </td>
                <td
                  v-if="canManage"
                  class="text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-default"
                >
                  <div class="flex items-center justify-end gap-1">
                    <UButton
                      color="neutral"
                      icon="i-lucide-pencil"
                      size="xs"
                      :title="$t('academic.editCourse')"
                      variant="ghost"
                      class="hidden sm:inline-flex cursor-pointer"
                      @click="openEditCourseModal(course)"
                    />
                    <UButton
                      color="error"
                      icon="i-lucide-trash-2"
                      size="xs"
                      :title="$t('academic.deleteCourse')"
                      variant="ghost"
                      class="hidden sm:inline-flex cursor-pointer hover:bg-red-500/10 text-red-600 dark:text-red-400"
                      @click="openDeleteAcademicModal('course', course)"
                    />
                    <UDropdownMenu
                      :items="[
                        [
                          {
                            label: $t('academic.editCourse'),
                            icon: 'i-lucide-pencil',
                            onSelect: () => openEditCourseModal(course)
                          },
                          {
                            label: $t('academic.deleteCourse2'),
                            icon: 'i-lucide-trash-2',
                            color: 'error',
                            onSelect: () =>
                              openDeleteAcademicModal('course', course)
                          }
                        ]
                      ]"
                      :content="{ align: 'end' }"
                    >
                      <UButton
                        :aria-label="$t('academic.courseActions')"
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
          v-model:page="coursePage"
          v-model:page-size="coursePageSize"
          :total="filteredCourses.length"
          :items-name="$t('academic.course')"
        />
      </UCard>
    </div>

    <!-- ================================================================= -->
    <!-- TAB 4: โครงสร้างรอบภาคการศึกษา (Academic Term Structure)             -->
    <!-- ================================================================= -->
    <div v-if="activeTab === 'terms'" class="space-y-8">
      <!-- SECTION 1: โครงสร้างรอบภาคการศึกษาประจำปี (Master Term Structure) -->
      <div class="space-y-4">
        <!-- Header Card with quick actions -->
        <div
          class="rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/5 via-transparent to-primary/10 p-6 shadow-sm"
        >
          <div
            class="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4"
          >
            <div class="flex items-start gap-3.5">
              <span
                class="grid size-12 place-items-center rounded-2xl bg-primary/15 text-primary shrink-0 ring-1 ring-primary/25"
              >
                <UIcon name="i-lucide-calendar-range" class="size-6" />
              </span>
              <div>
                <div class="flex items-center gap-2 flex-wrap">
                  <h2 class="text-xl font-bold text-highlighted tracking-tight">
                    {{ $t('academic.yearlyTermStructure') }}
                  </h2>
                  <UBadge
                    color="primary"
                    :label="
                      $t('academic.p0TermsSetUp', {
                        p0: masterTermStructure.length
                      })
                    "
                    size="sm"
                    variant="subtle"
                  />
                </div>
                <p class="mt-1 text-sm text-muted max-w-3xl leading-relaxed">
                  {{ $t('academic.setTheStandardTermsUsedEvery') }}
                </p>
                <p
                  class="mt-2 text-xs font-medium text-warning-700 dark:text-warning-300"
                >
                  {{ $t('academic.theCardsBelowAreADisplay') }}
                </p>
              </div>
            </div>

            <div
              v-if="canManage"
              class="flex items-center gap-2.5 shrink-0 self-end lg:self-center"
            >
              <UButton
                v-if="masterTermStructure.length !== 3"
                color="neutral"
                icon="i-lucide-rotate-ccw"
                :label="$t('academic.resetTo3StandardTerms')"
                size="sm"
                variant="outline"
                @click="handleResetSlotsToDefault"
              />
              <UButton
                color="primary"
                icon="i-lucide-plus"
                :label="$t('academic.addTerm2')"
                size="md"
                @click="openCreateSlotModal"
              />
            </div>
          </div>
        </div>

        <!-- Master Term Cards Grid -->
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          <div
            v-for="slot in masterTermStructure"
            :key="slot.id"
            class="rounded-2xl border p-5 transition-all relative flex flex-col justify-between shadow-sm hover:shadow-md"
            :class="[
              slot.type === 'summer'
                ? 'border-amber-500/30 bg-amber-500/[0.03] dark:bg-amber-500/[0.06]'
                : slot.type === 'special'
                  ? 'border-purple-500/30 bg-purple-500/[0.03] dark:bg-purple-500/[0.06]'
                  : slot.termNumber === 1
                    ? 'border-sky-500/30 bg-sky-500/[0.03] dark:bg-sky-500/[0.06]'
                    : 'border-emerald-500/30 bg-emerald-500/[0.03] dark:bg-emerald-500/[0.06]'
            ]"
          >
            <div>
              <!-- Top Row: Slot Number Badge & Type Badge -->
              <div
                class="flex items-center justify-between gap-2 pb-3 border-b border-default"
              >
                <span
                  class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold font-mono tracking-wide"
                  :class="[
                    slot.type === 'summer'
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      : slot.type === 'special'
                        ? 'bg-purple-500/20 text-purple-700 dark:text-purple-300'
                        : slot.termNumber === 1
                          ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
                          : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                  ]"
                >
                  <UIcon name="i-lucide-clock-4" class="size-3.5" />
                  <span>{{ $t('academic.term2') }} {{ slot.termNumber }}</span>
                </span>

                <UBadge
                  :color="
                    slot.type === 'summer'
                      ? 'warning'
                      : slot.type === 'special'
                        ? 'neutral'
                        : 'primary'
                  "
                  :label="
                    slot.type === 'summer'
                      ? $t('academic.summer')
                      : slot.type === 'special'
                        ? $t('academic.special')
                        : $t('academic.regular')
                  "
                  size="xs"
                  variant="subtle"
                />
              </div>

              <!-- Term Title & Details -->
              <div class="mt-3.5 space-y-2">
                <h3
                  class="text-base font-bold text-highlighted flex items-center gap-2"
                >
                  <span>{{ slot.nameTh }}</span>
                </h3>
                <p class="text-xs text-muted font-medium">
                  {{ slot.nameEn }}
                </p>

                <div
                  class="mt-3 pt-3 border-t border-default/60 space-y-2 text-xs"
                >
                  <div class="flex items-center gap-2 text-muted">
                    <UIcon
                      name="i-lucide-calendar"
                      class="size-4 text-primary shrink-0"
                    />
                    <span
                      >{{ $t('academic.standardPeriod') }}
                      <strong class="text-highlighted">{{
                        slot.monthsRangeTh
                      }}</strong></span
                    >
                  </div>

                  <div class="flex items-center gap-2 text-muted">
                    <UIcon
                      name="i-lucide-tag"
                      class="size-4 text-primary shrink-0"
                    />
                    <span
                      >{{ $t('academic.codeSuffix') }}
                      <code
                        class="px-1.5 py-0.5 rounded bg-muted/30 font-mono text-highlighted"
                        >-{{ slot.codeSuffix }}</code
                      >
                      {{ $t('academic.eGYear') }}{{ slot.codeSuffix }})</span
                    >
                  </div>

                  <div class="flex items-start gap-2 text-muted mt-1">
                    <UIcon
                      name="i-lucide-info"
                      class="size-4 text-muted shrink-0 mt-0.5"
                    />
                    <span class="leading-relaxed">{{ slot.description }}</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Footer: Status & Actions -->
            <div
              class="mt-5 pt-3.5 border-t border-default flex items-center justify-between gap-2"
            >
              <span
                class="inline-flex items-center gap-1.5 text-xs font-semibold"
                :class="
                  slot.isActive
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-muted'
                "
              >
                <span
                  class="size-2 rounded-full"
                  :class="
                    slot.isActive ? 'bg-emerald-500 animate-pulse' : 'bg-muted'
                  "
                />
                {{
                  slot.isActive ? $t('academic.inUse') : $t('academic.paused')
                }}
              </span>

              <div v-if="canManage" class="flex items-center gap-1">
                <UButton
                  color="neutral"
                  icon="i-lucide-pencil"
                  size="xs"
                  variant="ghost"
                  :title="$t('academic.editThisTerm')"
                  @click="openEditSlotModal(slot)"
                />
                <UButton
                  v-if="masterTermStructure.length > 3"
                  color="error"
                  icon="i-lucide-trash-2"
                  size="xs"
                  variant="ghost"
                  :title="$t('academic.deleteThisTerm')"
                  @click="handleDeleteSlot(slot.id)"
                />
              </div>
            </div>
          </div>
        </div>

        <section
          class="rounded-2xl border border-default bg-default p-5 shadow-sm"
        >
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-lg font-bold text-highlighted">
                {{ $t('academic.termsInUse') }}
              </h2>
              <p class="mt-1 text-sm text-muted">
                {{ $t('academic.systemDataLinkedToStudentsInternship') }}
              </p>
            </div>
          </div>

          <div
            v-if="termsPending"
            class="py-8 text-center text-sm text-muted"
            role="status"
          >
            {{ $t('academic.loadingTerms') }}
          </div>
          <div
            v-else-if="termsError"
            class="mt-4 rounded-xl border border-error/30 bg-error/5 p-4 text-sm text-error"
            role="alert"
          >
            {{ $t('academic.couldNotLoadTerms') }}
            <UButton
              color="error"
              :label="$t('academic.tryAgain')"
              size="xs"
              variant="ghost"
              @click="refreshTerms()"
            />
          </div>
          <div v-else-if="termsData?.items.length" class="mt-4 overflow-x-auto">
            <table class="w-full min-w-[720px] text-left text-sm">
              <thead class="border-b border-default text-xs text-muted">
                <tr>
                  <th class="px-3 py-2 font-medium">
                    {{ $t('academic.codeAcademicYear') }}
                  </th>
                  <th class="px-3 py-2 font-medium">
                    {{ $t('academic.term3') }}
                  </th>
                  <th class="px-3 py-2 font-medium">
                    {{ $t('academic.dates') }}
                  </th>
                  <th class="px-3 py-2 font-medium">
                    {{ $t('academic.status') }}
                  </th>
                  <th
                    class="px-3 py-2 text-right font-medium max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-muted"
                  >
                    {{ $t('academic.actions2') }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="term in termsData.items"
                  :key="term.id"
                  class="border-b border-default/70 last:border-0"
                >
                  <td class="px-3 py-3">
                    <div class="font-mono font-semibold text-highlighted">
                      {{ term.code }}
                    </div>
                    <div class="text-xs text-muted">
                      {{ $t('academic.year') }} {{ term.academicYear }}
                    </div>
                  </td>
                  <td class="px-3 py-3">
                    {{ $t('academic.term4') }} {{ term.semester }}
                  </td>
                  <td class="px-3 py-3 text-muted">
                    {{ new Date(term.startsAt).toLocaleDateString(dateLocale) }}
                    –
                    {{ new Date(term.endsAt).toLocaleDateString(dateLocale) }}
                  </td>
                  <td class="px-3 py-3">
                    <UBadge
                      :color="
                        term.status === 'open'
                          ? 'success'
                          : term.status === 'planned'
                            ? 'warning'
                            : 'neutral'
                      "
                      :label="
                        term.status === 'open'
                          ? $t('academic.open')
                          : term.status === 'planned'
                            ? $t('academic.planned')
                            : $t('academic.closed')
                      "
                      variant="subtle"
                    />
                  </td>
                  <td class="px-3 py-3">
                    <div v-if="canManage" class="flex justify-end gap-1">
                      <UButton
                        color="neutral"
                        icon="i-lucide-pencil"
                        size="xs"
                        :title="$t('academic.editTerm')"
                        variant="ghost"
                        @click="openEditTermModal(term)"
                      />
                      <UButton
                        color="error"
                        icon="i-lucide-trash-2"
                        size="xs"
                        :title="$t('academic.deleteTerm')"
                        variant="ghost"
                        class="hover:bg-red-500/10 text-red-600 dark:text-red-400"
                        @click="
                          openDeleteAcademicModal('term', {
                            id: term.id,
                            name: `${term.semester}/${term.academicYear}`,
                            code: term.code
                          })
                        "
                      />
                      <UButton
                        :color="term.status === 'open' ? 'warning' : 'success'"
                        :icon="
                          term.status === 'open'
                            ? 'i-lucide-lock-keyhole'
                            : 'i-lucide-lock-keyhole-open'
                        "
                        :label="
                          term.status === 'open'
                            ? $t('academic.closed')
                            : $t('academic.open')
                        "
                        size="xs"
                        variant="ghost"
                        @click="handleToggleTermStatus(term)"
                      />
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
            <div
              class="mt-3 flex items-center justify-between text-xs text-muted"
            >
              <span>{{ termsData.meta.total }} {{ $t('academic.term') }}</span>
              <div class="flex items-center gap-2">
                <UButton
                  color="neutral"
                  :label="$t('academic.previous')"
                  size="xs"
                  variant="outline"
                  :disabled="termPage <= 1"
                  @click="termPage -= 1"
                />
                <span>{{ $t('academic.page') }} {{ termPage }}</span>
                <UButton
                  color="neutral"
                  :label="$t('academic.next')"
                  size="xs"
                  variant="outline"
                  :disabled="termPage * 50 >= termsData.meta.total"
                  @click="termPage += 1"
                />
              </div>
            </div>
          </div>
          <p v-else class="py-8 text-center text-sm text-muted">
            {{ $t('academic.noTermsAreSavedYet') }}
          </p>
        </section>
      </div>
    </div>

    <!-- MODAL: สร้าง/แก้ไข สำนักวิชา -->
    <AppModal
      v-if="isSchoolModalOpen"
      :open="true"
      :title="$t('academic.manageData')"
      :ui="{
        content:
          'w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto'
      }"
      @update:open="
        ($event) => {
          if (!$event) {
            isSchoolModalOpen = false
          }
        }
      "
    >
      <div
        class="w-full max-w-lg rounded-xl border border-default bg-default p-6 shadow-xl"
      >
        <div
          class="flex items-center justify-between border-b border-default pb-4"
        >
          <h2 class="text-lg font-bold text-highlighted">
            {{
              editingSchoolId
                ? $t('academic.editSchool2')
                : $t('academic.addSchool2')
            }}
          </h2>
          <UButton
            :aria-label="$t('academic.close')"
            color="neutral"
            icon="i-lucide-x"
            size="xs"
            variant="ghost"
            @click="isSchoolModalOpen = false"
          />
        </div>

        <form class="mt-4 space-y-4" @submit.prevent="handleSaveSchool">
          <UAlert
            v-if="academicSaveErrors.school"
            role="alert"
            color="error"
            :description="academicSaveErrors.school"
          />
          <div>
            <label class="block text-sm font-medium text-highlighted">
              {{ $t('academic.schoolCode') }} <span class="text-error">*</span>
            </label>
            <input
              v-model="schoolForm.schoolCode"
              type="text"
              :placeholder="$t('academic.eGItLibNurMgt')"
              class="mt-1.5 h-11 w-full rounded-lg border border-default bg-default px-3.5 font-mono text-sm uppercase text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
              :class="{ 'border-error': schoolFormErrors.schoolCode }"
            />
            <p
              v-if="schoolFormErrors.schoolCode"
              class="mt-1 text-xs text-error"
            >
              {{ schoolFormErrors.schoolCode }}
            </p>
          </div>

          <div>
            <label class="block text-sm font-medium text-highlighted">
              {{ $t('academic.thaiSchoolName') }}
              <span class="text-error">*</span>
            </label>
            <input
              v-model="schoolForm.nameTh"
              type="text"
              :placeholder="$t('academic.eG')"
              class="mt-1.5 h-11 w-full rounded-lg border border-default bg-default px-3.5 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
              :class="{ 'border-error': schoolFormErrors.nameTh }"
            />
            <p v-if="schoolFormErrors.nameTh" class="mt-1 text-xs text-error">
              {{ schoolFormErrors.nameTh }}
            </p>
          </div>

          <div>
            <label class="block text-sm font-medium text-highlighted">
              {{ $t('academic.englishSchoolName') }}
              <span class="text-error">*</span>
            </label>
            <input
              v-model="schoolForm.nameEn"
              type="text"
              :placeholder="$t('academic.eGSchoolOfInformationTechnology')"
              class="mt-1.5 h-11 w-full rounded-lg border border-default bg-default px-3.5 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
              :class="{ 'border-error': schoolFormErrors.nameEn }"
            />
            <p v-if="schoolFormErrors.nameEn" class="mt-1 text-xs text-error">
              {{ schoolFormErrors.nameEn }}
            </p>
          </div>

          <div class="flex justify-end gap-2 border-t border-default pt-4">
            <UButton
              color="neutral"
              :label="$t('academic.cancel')"
              variant="outline"
              @click="isSchoolModalOpen = false"
            />
            <UButton
              color="primary"
              :label="
                editingSchoolId
                  ? $t('academic.saveChanges')
                  : $t('academic.createSchool')
              "
              :loading="modalSaving"
              type="submit"
            />
          </div>
        </form>
      </div>
    </AppModal>

    <!-- MODAL: สร้าง/แก้ไข หลักสูตร -->
    <AppModal
      v-if="isProgramModalOpen"
      :open="true"
      :title="$t('academic.manageData')"
      :ui="{
        content:
          'w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto'
      }"
      @update:open="
        ($event) => {
          if (!$event) {
            isProgramModalOpen = false
          }
        }
      "
    >
      <div
        class="w-full max-w-lg rounded-xl border border-default bg-default p-6 shadow-xl"
      >
        <div
          class="flex items-center justify-between border-b border-default pb-4"
        >
          <h2 class="text-lg font-bold text-highlighted">
            {{
              editingProgramId
                ? $t('academic.editProgram2')
                : $t('academic.addProgram2')
            }}
          </h2>
          <UButton
            :aria-label="$t('academic.close')"
            color="neutral"
            icon="i-lucide-x"
            size="xs"
            variant="ghost"
            @click="isProgramModalOpen = false"
          />
        </div>

        <form class="mt-4 space-y-4" @submit.prevent="handleSaveProgram">
          <UAlert
            v-if="academicSaveErrors.program"
            role="alert"
            color="error"
            :description="academicSaveErrors.program"
          />
          <div>
            <label class="block text-sm font-medium text-highlighted">
              {{ $t('academic.school3') }} <span class="text-error">*</span>
            </label>
            <select
              v-model="programForm.schoolId"
              class="mt-1.5 h-11 w-full rounded-lg border border-default bg-default px-3.5 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
              :class="{ 'border-error': programFormErrors.schoolId }"
            >
              <option value="" disabled>
                {{ $t('academic.chooseASchool') }}
              </option>
              <option
                v-for="school in schoolsData?.items"
                :key="school.id"
                :value="school.id"
              >
                [{{ school.schoolCode }}] {{ school.name.th }}
              </option>
            </select>
            <p
              v-if="programFormErrors.schoolId"
              class="mt-1 text-xs text-error"
            >
              {{ programFormErrors.schoolId }}
            </p>
          </div>

          <div>
            <label class="block text-sm font-medium text-highlighted">
              {{ $t('academic.programCode') }} <span class="text-error">*</span>
            </label>
            <input
              v-model="programForm.programCode"
              type="text"
              :placeholder="$t('academic.eGSeCsItLaw')"
              class="mt-1.5 h-11 w-full rounded-lg border border-default bg-default px-3.5 font-mono text-sm uppercase text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
              :class="{ 'border-error': programFormErrors.programCode }"
            />
            <p
              v-if="programFormErrors.programCode"
              class="mt-1 text-xs text-error"
            >
              {{ programFormErrors.programCode }}
            </p>
          </div>

          <div>
            <label class="block text-sm font-medium text-highlighted">
              {{ $t('academic.thaiProgramName2') }}
              <span class="text-error">*</span>
            </label>
            <input
              v-model="programForm.nameTh"
              type="text"
              :placeholder="$t('academic.eG2')"
              class="mt-1.5 h-11 w-full rounded-lg border border-default bg-default px-3.5 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
              :class="{ 'border-error': programFormErrors.nameTh }"
            />
            <p v-if="programFormErrors.nameTh" class="mt-1 text-xs text-error">
              {{ programFormErrors.nameTh }}
            </p>
          </div>

          <div>
            <label class="block text-sm font-medium text-highlighted">
              {{ $t('academic.englishProgramName') }}
              <span class="text-error">*</span>
            </label>
            <input
              v-model="programForm.nameEn"
              type="text"
              :placeholder="$t('academic.eGSoftwareEngineering')"
              class="mt-1.5 h-11 w-full rounded-lg border border-default bg-default px-3.5 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
              :class="{ 'border-error': programFormErrors.nameEn }"
            />
            <p v-if="programFormErrors.nameEn" class="mt-1 text-xs text-error">
              {{ programFormErrors.nameEn }}
            </p>
          </div>

          <div class="flex justify-end gap-2 border-t border-default pt-4">
            <UButton
              color="neutral"
              :label="$t('academic.cancel')"
              variant="outline"
              @click="isProgramModalOpen = false"
            />
            <UButton
              color="primary"
              :label="
                editingProgramId
                  ? $t('academic.saveChanges')
                  : $t('academic.createProgram')
              "
              :loading="modalSaving"
              type="submit"
            />
          </div>
        </form>
      </div>
    </AppModal>

    <!-- MODAL: สร้าง/แก้ไข รายวิชา -->
    <AppModal
      v-if="isCourseModalOpen"
      :open="true"
      :title="$t('academic.manageData')"
      :ui="{
        content:
          'w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto'
      }"
      @update:open="
        ($event) => {
          if (!$event) {
            isCourseModalOpen = false
          }
        }
      "
    >
      <div
        class="w-full max-w-lg rounded-xl border border-default bg-default p-6 shadow-xl"
      >
        <div
          class="flex items-center justify-between border-b border-default pb-4"
        >
          <h2 class="text-lg font-bold text-highlighted">
            {{
              editingCourseId
                ? $t('academic.editCourse2')
                : $t('academic.addCourse2')
            }}
          </h2>
          <UButton
            :aria-label="$t('academic.close')"
            color="neutral"
            icon="i-lucide-x"
            size="xs"
            variant="ghost"
            @click="isCourseModalOpen = false"
          />
        </div>

        <form class="mt-4 space-y-4" @submit.prevent="handleSaveCourse">
          <UAlert
            v-if="academicSaveErrors.course"
            role="alert"
            color="error"
            :description="academicSaveErrors.course"
          />
          <div>
            <label class="block text-sm font-medium text-highlighted">
              {{ $t('academic.thaiCourseName2') }}
              <span class="text-error">*</span>
            </label>
            <input
              v-model="courseForm.nameTh"
              type="text"
              :placeholder="$t('academic.eG3')"
              class="mt-1.5 h-11 w-full rounded-lg border border-default bg-default px-3.5 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
              :class="{ 'border-error': courseFormErrors.nameTh }"
            />
            <p v-if="courseFormErrors.nameTh" class="mt-1 text-xs text-error">
              {{ courseFormErrors.nameTh }}
            </p>
          </div>

          <div>
            <label class="block text-sm font-medium text-highlighted">
              {{ $t('academic.englishCourseName') }}
              <span class="text-error">*</span>
            </label>
            <input
              v-model="courseForm.nameEn"
              type="text"
              :placeholder="
                $t('academic.eGProfessionalExperienceSoftwareEngineering')
              "
              class="mt-1.5 h-11 w-full rounded-lg border border-default bg-default px-3.5 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
              :class="{ 'border-error': courseFormErrors.nameEn }"
            />
            <p v-if="courseFormErrors.nameEn" class="mt-1 text-xs text-error">
              {{ courseFormErrors.nameEn }}
            </p>
          </div>

          <div class="flex justify-end gap-2 border-t border-default pt-4">
            <UButton
              color="neutral"
              :label="$t('academic.cancel')"
              variant="outline"
              @click="isCourseModalOpen = false"
            />
            <UButton
              color="primary"
              :label="
                editingCourseId
                  ? $t('academic.saveChanges')
                  : $t('academic.createCourse')
              "
              :loading="modalSaving"
              type="submit"
            />
          </div>
        </form>
      </div>
    </AppModal>

    <!-- MODAL: สร้าง/แก้ไข ภาคการศึกษา -->
    <AppModal
      v-if="isTermModalOpen"
      :open="true"
      :title="$t('academic.manageData')"
      :ui="{
        content:
          'w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto'
      }"
      @update:open="
        ($event) => {
          if (!$event) {
            isTermModalOpen = false
          }
        }
      "
    >
      <div
        class="w-full max-w-lg rounded-xl border border-default bg-default p-6 shadow-xl"
      >
        <div
          class="flex items-center justify-between border-b border-default pb-4"
        >
          <h2 class="text-lg font-bold text-highlighted">
            {{
              editingTermId ? $t('academic.editTerm2') : $t('academic.addTerm3')
            }}
          </h2>
          <UButton
            :aria-label="$t('academic.close')"
            color="neutral"
            icon="i-lucide-x"
            size="xs"
            variant="ghost"
            @click="isTermModalOpen = false"
          />
        </div>

        <form class="mt-4 space-y-4" @submit.prevent="handleSaveTerm">
          <UAlert
            v-if="academicSaveErrors.term"
            role="alert"
            color="error"
            :description="academicSaveErrors.term"
          />
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-highlighted">
                {{ $t('academic.academicYear') }}
                <span class="text-error">*</span>
              </label>
              <input
                v-model.number="termForm.academicYear"
                type="number"
                min="2000"
                class="mt-1.5 h-11 w-full rounded-lg border border-default bg-default px-3.5 font-mono text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                required
                @change="
                  () => {
                    if (!editingTermId) {
                      termForm.code = `${termForm.academicYear}-${termForm.semester === '3' ? 'S' : termForm.semester}`
                    }
                  }
                "
              />
            </div>

            <div>
              <label class="block text-sm font-medium text-highlighted">
                {{ $t('academic.term5') }} <span class="text-error">*</span>
              </label>
              <select
                v-model="termForm.semester"
                class="mt-1.5 h-11 w-full rounded-lg border border-default bg-default px-3.5 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                @change="
                  () => {
                    if (!editingTermId) {
                      termForm.code = `${termForm.academicYear}-${termForm.semester === '3' ? 'S' : termForm.semester}`
                      if (termForm.semester === '1') {
                        termForm.startsAt = `${termForm.academicYear}-08-01`
                        termForm.endsAt = `${termForm.academicYear}-12-31`
                      } else if (termForm.semester === '2') {
                        termForm.startsAt = `${termForm.academicYear + 1}-01-01`
                        termForm.endsAt = `${termForm.academicYear + 1}-05-31`
                      } else {
                        termForm.startsAt = `${termForm.academicYear + 1}-06-01`
                        termForm.endsAt = `${termForm.academicYear + 1}-07-31`
                      }
                    }
                  }
                "
              >
                <option value="1">{{ $t('academic.term1') }}</option>
                <option value="2">{{ $t('academic.term22') }}</option>
                <option value="3">{{ $t('academic.term3Summer') }}</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-highlighted">
              {{ $t('academic.termCode') }} <span class="text-error">*</span>
            </label>
            <input
              v-model="termForm.code"
              type="text"
              :placeholder="$t('academic.eG2026120262')"
              class="mt-1.5 h-11 w-full rounded-lg border border-default bg-default px-3.5 font-mono text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
              :class="{ 'border-error': termFormErrors.code }"
              required
            />
            <p v-if="termFormErrors.code" class="mt-1 text-xs text-error">
              {{ termFormErrors.code }}
            </p>
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-highlighted">
                {{ $t('academic.startDate') }} <span class="text-error">*</span>
              </label>
              <input
                v-model="termForm.startsAt"
                type="date"
                class="mt-1.5 h-11 w-full rounded-lg border border-default bg-default px-3 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                required
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-highlighted">
                {{ $t('academic.endDate') }} <span class="text-error">*</span>
              </label>
              <input
                v-model="termForm.endsAt"
                type="date"
                class="mt-1.5 h-11 w-full rounded-lg border border-default bg-default px-3 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                required
              />
            </div>
          </div>
          <p v-if="termFormErrors.dates" class="text-xs text-error">
            {{ termFormErrors.dates }}
          </p>

          <div>
            <label class="block text-sm font-medium text-highlighted">
              {{ $t('academic.status') }}
            </label>
            <select
              v-model="termForm.status"
              class="mt-1.5 h-11 w-full rounded-lg border border-default bg-default px-3.5 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
            >
              <option value="open">{{ $t('academic.open2') }}</option>
              <option value="planned">{{ $t('academic.planned2') }}</option>
              <option value="closed">{{ $t('academic.closed2') }}</option>
            </select>
          </div>

          <div class="flex justify-end gap-2 border-t border-default pt-4">
            <UButton
              color="neutral"
              :label="$t('academic.cancel')"
              variant="outline"
              @click="isTermModalOpen = false"
            />
            <UButton
              color="primary"
              :label="
                editingTermId
                  ? $t('academic.saveChanges')
                  : $t('academic.createTerm')
              "
              :loading="modalSaving"
              type="submit"
            />
          </div>
        </form>
      </div>
    </AppModal>

    <!-- ================================================================= -->
    <!-- MODAL: เพิ่ม/แก้ไขรอบภาคการศึกษา (Master Term Slot)                 -->
    <!-- ================================================================= -->
    <AppModal
      v-if="isSlotModalOpen"
      :open="true"
      :title="$t('academic.manageData')"
      :ui="{
        content:
          'w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto'
      }"
      @update:open="
        ($event) => {
          if (!$event) {
            isSlotModalOpen = false
          }
        }
      "
    >
      <div
        class="w-full max-w-lg rounded-2xl border border-default bg-default p-6 shadow-2xl space-y-5"
        @click.stop
      >
        <div
          class="flex items-center justify-between border-b border-default pb-4"
        >
          <div class="flex items-center gap-2.5">
            <span
              class="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary"
            >
              <UIcon name="i-lucide-calendar-plus" class="size-5" />
            </span>
            <div>
              <h2 class="text-lg font-bold text-highlighted">
                {{
                  editingSlotId
                    ? $t('academic.editTerm3')
                    : $t('academic.addAYearlyTerm')
                }}
              </h2>
              <p class="text-xs text-muted">
                {{ $t('academic.setTheStandardTermUsedEvery') }}
              </p>
            </div>
          </div>
          <UButton
            :aria-label="$t('academic.close')"
            color="neutral"
            icon="i-lucide-x"
            size="sm"
            variant="ghost"
            @click="isSlotModalOpen = false"
          />
        </div>

        <form class="space-y-4" @submit.prevent="handleSaveSlot">
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-highlighted mb-1">
                {{ $t('academic.termNumber') }}
                <span class="text-rose-500">*</span>
              </label>
              <input
                v-model.number="slotForm.termNumber"
                type="number"
                min="1"
                class="h-10 w-full rounded-lg border border-default bg-default px-3 font-mono text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                required
              />
            </div>

            <div>
              <label class="block text-xs font-semibold text-highlighted mb-1">
                {{ $t('academic.termType') }}
                <span class="text-rose-500">*</span>
              </label>
              <select
                v-model="slotForm.type"
                class="h-10 w-full rounded-lg border border-default bg-default px-3 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="regular">{{ $t('academic.regular') }}</option>
                <option value="summer">{{ $t('academic.summer') }}</option>
                <option value="special">
                  {{ $t('academic.specialCooperative') }}
                </option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-highlighted mb-1">
              {{ $t('academic.thaiTermName') }}
              <span class="text-rose-500">*</span>
            </label>
            <input
              v-model="slotForm.nameTh"
              type="text"
              :placeholder="$t('academic.eG4')"
              class="h-10 w-full rounded-lg border border-default bg-default px-3 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              required
            />
          </div>

          <div>
            <label class="block text-xs font-semibold text-highlighted mb-1">
              {{ $t('academic.englishTermName') }}
            </label>
            <input
              v-model="slotForm.nameEn"
              type="text"
              :placeholder="$t('academic.eGFourthSemesterCoOperative')"
              class="h-10 w-full rounded-lg border border-default bg-default px-3 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-highlighted mb-1">
                {{ $t('academic.codeSuffix2') }}
                <span class="text-rose-500">*</span>
              </label>
              <input
                v-model="slotForm.codeSuffix"
                type="text"
                :placeholder="$t('academic.eG4SSp')"
                class="h-10 w-full rounded-lg border border-default bg-default px-3 font-mono text-sm uppercase text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                required
              />
            </div>

            <div>
              <label class="block text-xs font-semibold text-highlighted mb-1">
                {{ $t('academic.standardMonths') }}
              </label>
              <input
                v-model="slotForm.monthsRangeTh"
                type="text"
                :placeholder="$t('academic.eGJulyAugust')"
                class="h-10 w-full rounded-lg border border-default bg-default px-3 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-highlighted mb-1">
              {{ $t('academic.descriptionConditions') }}
            </label>
            <textarea
              v-model="slotForm.description"
              rows="2"
              :placeholder="$t('academic.eGForASpecialCooperative')"
              class="w-full rounded-lg border border-default bg-default p-2.5 text-xs text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div class="flex items-center gap-2 pt-1">
            <input
              id="slot-is-active"
              v-model="slotForm.isActive"
              type="checkbox"
              class="size-4 rounded border-default text-primary focus:ring-primary"
            />
            <label
              for="slot-is-active"
              class="text-xs font-medium text-highlighted cursor-pointer"
            >
              {{ $t('academic.useThisTermInTheMain') }}
            </label>
          </div>

          <div class="flex justify-end gap-2 border-t border-default pt-4">
            <UButton
              color="neutral"
              :label="$t('academic.cancel')"
              variant="outline"
              @click="isSlotModalOpen = false"
            />
            <UButton
              color="primary"
              :label="
                editingSlotId
                  ? $t('academic.saveChanges')
                  : $t('academic.addTerm2')
              "
              type="submit"
            />
          </div>
        </form>
      </div>
    </AppModal>
    <!-- MODAL: ยืนยันการลบข้อมูลโครงสร้างการศึกษา -->
    <AppModal
      v-if="itemToDelete"
      :open="true"
      :title="$t('academic.confirmDeletion')"
      @update:open="
        (open) => {
          if (!open) itemToDelete = null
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
              {{ $t('academic.delete')
              }}{{
                itemToDelete.type === 'school'
                  ? $t('academic.school')
                  : itemToDelete.type === 'program'
                    ? $t('academic.program2')
                    : itemToDelete.type === 'course'
                      ? $t('academic.course')
                      : $t('academic.term')
              }}
            </h2>
            <p class="text-xs text-muted">
              {{ $t('academic.theDataWillBeArchived') }}
            </p>
          </div>
        </div>
        <p class="text-sm text-foreground">
          {{ $t('academic.delete2') }}
          {{
            itemToDelete.type === 'school'
              ? $t('academic.school')
              : itemToDelete.type === 'program'
                ? $t('academic.program2')
                : itemToDelete.type === 'course'
                  ? $t('academic.course')
                  : $t('academic.term')
          }}
          <strong class="font-medium text-red-600 dark:text-red-400">{{
            itemToDelete.name
          }}</strong>
          <span v-if="itemToDelete.code" class="text-xs text-muted">
            ({{ itemToDelete.code }})</span
          >
          {{ $t('academic.text') }}
        </p>
        <div class="flex justify-end gap-2 pt-2 border-t border-default">
          <UButton
            :label="$t('academic.cancel')"
            color="neutral"
            variant="outline"
            :disabled="isDeletingItem"
            @click="itemToDelete = null"
          />
          <UButton
            :label="$t('academic.delete')"
            color="error"
            icon="i-lucide-trash-2"
            :loading="isDeletingItem"
            @click="confirmDeleteAcademicItem"
          />
        </div>
      </div>
    </AppModal>
  </div>
</template>
