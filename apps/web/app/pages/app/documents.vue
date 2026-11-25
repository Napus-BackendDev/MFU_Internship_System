<script setup lang="ts">
import {
  boundingRect,
  findOverlappingPairs,
  measureDistances,
  normalizeCanvasElement,
  rectsIntersect,
  resizeRect,
  snapToGuides,
  tableRowHeight,
  upgradeLegacyScoreTable,
  type CanvasDistance,
  type CanvasGuide,
  type CanvasRect,
  type ResizeHandle
} from '~/utils/document-canvas'
import { resolveUniqueStudentPlacement } from '~/utils/document-preview'
import { adaptCanonicalDocumentForEditor } from '~/utils/document-template-editor'
import { loadAllPages, type PaginatedItems } from '~/utils/load-all-pages'

const { t } = useI18n()
const { dateLocale } = useLocalizedText()

definePageMeta({ layout: 'app', middleware: 'auth' })

interface StudentItem {
  readonly id: string
  readonly studentId: string
  readonly name: { readonly th: string; readonly en: string }
  readonly email: string
  readonly schoolId: string
  readonly programId: string
  readonly academicYear?: number
  readonly status: string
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

interface PlacementItem {
  readonly id: string
  readonly studentId: string
  readonly organizationId: string
  readonly positionTitle?: { readonly th: string; readonly en: string }
  readonly startsAt?: string
  readonly endsAt?: string
}

interface OrganizationItem {
  readonly id: string
  readonly name: { readonly th: string; readonly en: string }
}

export type BackgroundType =
  'watermark' | 'certificate_pattern' | 'geometric' | 'custom' | 'none'

export interface TableData {
  headers: string[]
  rows: string[][]
}

// Canvas element definition for Canva-like layout
export interface CanvasElement {
  id: string
  type:
    | 'text'
    | 'variable'
    | 'heading'
    | 'badge'
    | 'table'
    | 'custom_table'
    | 'signature'
    | 'emblem'
    | 'divider'
    | 'shape'
  content: string
  variableKey?: string
  x: number // px on canvas
  y: number // px on canvas
  width?: number
  height?: number
  fontSize: number // px
  fontFamily?: string
  fontWeight: 'normal' | 'bold' | 'semibold'
  fontStyle?: 'normal' | 'italic'
  textDecoration?: 'none' | 'underline'
  color: string
  textAlign: 'left' | 'center' | 'right'
  letterSpacing?: string
  bgColor?: string
  borderWidth?: number
  borderColor?: string
  borderRadius?: number
  padding?: number
  shapeType?: 'rectangle' | 'circle' | 'line' | 'star'
  tableData?: TableData
  assetKey?: string
  assetKeys?: string[]
}

export interface DocumentTemplateItem {
  id: string
  templateId?: string
  versionId?: string
  versionNumber?: number
  revision?: number
  versionStatus?: 'draft' | 'published' | 'retired'
  templateStatus?: 'active' | 'inactive' | 'archived'
  hasPublishedVersion?: boolean
  canvasWidth?: number
  canvasHeight?: number
  requiresSchemaMigration?: boolean
  fontAssetKeys?: string[]
  isLegacy?: boolean
  code: string
  nameTh: string
  nameEn: string
  docType: 'pdf' | 'certificate'
  description: string
  createdAt: string
  status: 'active' | 'inactive'
  backgroundType: BackgroundType
  backgroundAssetKey?: string
  // Browser-only preview of the background asset; never saved in the template.
  customBgUrl?: string
  bgOpacity: number
  elements: CanvasElement[]
}

interface DocumentTemplateEditorMetadata {
  readonly nameTh?: string
  readonly nameEn?: string
  readonly description?: string
  readonly backgroundType?: BackgroundType
  readonly backgroundAssetKey?: string
  readonly bgOpacity?: number
}

interface DocumentTemplateVersionSummary {
  readonly id: string
  readonly versionNumber: number
  readonly status: 'draft' | 'published' | 'retired'
  readonly schemaVersion: number
  readonly revision: number
  readonly editorMetadata?: DocumentTemplateEditorMetadata | null
  readonly fontAssetKeys?: readonly string[]
}

interface DocumentAssetApiItem {
  readonly id: string
  readonly key: string
  readonly assetType: 'font' | 'emblem' | 'signature' | 'background'
  readonly originalName: string
  readonly fontFamily?: string
  readonly contentType: 'font/ttf' | 'font/otf' | 'image/png'
  readonly size: number
  readonly sha256?: string
}

interface DocumentAssetPage {
  readonly items: readonly DocumentAssetApiItem[]
  readonly meta: { readonly totalPages: number }
}

interface DocumentTemplateApiItem {
  readonly id: string
  readonly code: string
  readonly name: string
  readonly documentType?: 'transcript' | 'certificate' | null
  readonly status: 'active' | 'inactive' | 'archived'
  readonly hasPublishedVersion?: boolean
  readonly createdAt: string
  readonly latestVersion?: DocumentTemplateVersionSummary | null
}

interface DocumentTemplatePage {
  readonly items: readonly DocumentTemplateApiItem[]
  readonly meta: { readonly totalPages: number }
}

interface DocumentTemplateVersionApiRecord extends DocumentTemplateVersionSummary {
  readonly templateId: string
  readonly canonicalJson: Readonly<Record<string, unknown>>
  readonly placeholders: readonly string[]
}

interface PersistedDocumentTemplate extends DocumentTemplateApiItem {
  readonly versions: readonly DocumentTemplateVersionApiRecord[]
}

const api = useApi()
const toast = useToast()
const authStore = useAuthStore()
const isSavingTemplate = ref(false)
const isPublishingTemplate = ref(false)
const canManageDocumentTemplates = computed(() => {
  const actor = authStore.actor
  if (!actor) return false
  if (actor.roles.includes('systemAdmin')) return true
  if (!actor.roles.includes('internshipStaff')) return false
  if (actor.roleScopes) {
    return actor.roleScopes.some(
      (scope) => scope.role === 'internshipStaff' && scope.tenant
    )
  }
  return actor.roles.length === 1 && actor.scope.tenant
})
const availableFontAssets = ref<DocumentAssetApiItem[]>([])
const availableImageAssets = ref<DocumentAssetApiItem[]>([])
const isLoadingFontAssets = ref(false)
const isUploadingFontAsset = ref(false)
const selectedFontFile = ref<File | null>(null)
const selectedFontFileInput = ref<HTMLInputElement | null>(null)
const fontRightsBasis = ref('')
const fontRightsConfirmed = ref(false)
const isUploadingImageAsset = ref(false)
const imageRightsBasis = ref('')
const imageRightsConfirmed = ref(false)
const selectedImageAssetType = computed(() => {
  const type = selectedElement.value?.type
  return type === 'emblem' || type === 'signature' ? type : null
})
const selectableImageAssets = computed(() =>
  selectedImageAssetType.value
    ? availableImageAssets.value.filter(
        (asset) => asset.assetType === selectedImageAssetType.value
      )
    : []
)

function showTemplateApiError(error: unknown): void {
  // useApi has already turned API codes into a message a person can act on.
  toast.add({
    title: t('documents.templateActionFailed'),
    description:
      error instanceof Error && error.message
        ? error.message
        : t('documents.couldNotSaveYourEditsAre'),
    color: 'error'
  })
}

function isTemplateLive(doc: DocumentTemplateItem): boolean {
  return (
    doc.templateStatus === 'active' &&
    (doc.hasPublishedVersion ?? doc.versionStatus === 'published')
  )
}

function isBackgroundType(value: unknown): value is BackgroundType {
  return (
    value === 'watermark' ||
    value === 'certificate_pattern' ||
    value === 'geometric' ||
    value === 'custom' ||
    value === 'none'
  )
}

function readEditorMetadata(value: unknown): DocumentTemplateEditorMetadata {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {}
  }
  return value as DocumentTemplateEditorMetadata
}

function mapApiTemplate(
  template: DocumentTemplateApiItem
): DocumentTemplateItem {
  const version = template.latestVersion
  const metadata = readEditorMetadata(version?.editorMetadata)
  const inferredDocType: 'certificate' | 'transcript' =
    template.documentType === 'certificate' ||
    template.code?.toUpperCase().includes('CERT') ||
    template.name?.includes('ประกาศนียบัตร') ||
    template.name?.includes('รับรอง')
      ? 'certificate'
      : 'transcript'

  return {
    id: template.id,
    templateId: template.id,
    ...(version ? { versionId: version.id } : {}),
    ...(version ? { versionNumber: version.versionNumber } : {}),
    ...(version ? { revision: version.revision } : {}),
    ...(version ? { versionStatus: version.status } : {}),
    templateStatus: template.status,
    ...(template.hasPublishedVersion === undefined
      ? {}
      : { hasPublishedVersion: template.hasPublishedVersion }),
    isLegacy: false,
    code: template.code,
    nameTh:
      typeof metadata.nameTh === 'string' ? metadata.nameTh : template.name,
    nameEn: typeof metadata.nameEn === 'string' ? metadata.nameEn : '',
    docType: inferredDocType === 'certificate' ? 'certificate' : 'pdf',
    description:
      typeof metadata.description === 'string' ? metadata.description : '',
    createdAt: template.createdAt,
    status:
      template.status === 'active' &&
      (template.hasPublishedVersion ?? version?.status === 'published')
        ? 'active'
        : 'inactive',
    backgroundType: isBackgroundType(metadata.backgroundType)
      ? metadata.backgroundType
      : inferredDocType === 'certificate'
        ? 'certificate_pattern'
        : 'none',
    backgroundAssetKey:
      typeof metadata.backgroundAssetKey === 'string'
        ? metadata.backgroundAssetKey
        : undefined,
    bgOpacity:
      typeof metadata.bgOpacity === 'number' &&
      metadata.bgOpacity >= 0 &&
      metadata.bgOpacity <= 100
        ? metadata.bgOpacity
        : inferredDocType === 'certificate'
          ? 15
          : 10,
    elements: []
  }
}

async function fetchAllDocumentTemplates(): Promise<{
  readonly items: readonly DocumentTemplateApiItem[]
}> {
  const firstPage = await api<DocumentTemplatePage>('/document-templates', {
    query: { page: 1, limit: 100 }
  })
  const remainingPages = await Promise.all(
    Array.from({ length: Math.max(0, firstPage.meta.totalPages - 1) }, (_, i) =>
      api<DocumentTemplatePage>('/document-templates', {
        query: { page: i + 2, limit: 100 }
      })
    )
  )
  return {
    items: [...firstPage.items, ...remainingPages.flatMap((page) => page.items)]
  }
}

const {
  data: templatesData,
  error: templatesError,
  pending: templatesFetching,
  status: templatesStatus,
  refresh: refreshTemplates
} = useAsyncData('document-templates-list', fetchAllDocumentTemplates, {
  lazy: true,
  server: false
})
// A lazy fetch is 'idle' during SSR; treat that as loading so the server never prints an empty state.
const templatesPending = computed(
  () => templatesFetching.value || templatesStatus.value === 'idle'
)

// Load dynamic data from system API
const {
  data: studentsData,
  error: studentsError,
  pending: studentsPending,
  refresh: refreshStudents
} = useAsyncData(
  'docs-students',
  () =>
    loadAllPages(
      (page, pageSize) =>
        api<
          PaginatedItems<
            Omit<StudentItem, 'name'> & {
              readonly name: string | StudentItem['name']
            }
          >
        >('/students', {
          query: { page, pageSize }
        }).then((response) => ({
          ...response,
          items: response.items.map((student) => ({
            ...student,
            name:
              typeof student.name === 'string'
                ? { th: student.name, en: student.name }
                : student.name
          }))
        })),
      100
    ),
  { lazy: true, server: false }
)

const activeStudentId = ref('')
watch(
  () => studentsData.value?.items,
  (items) => {
    if (!activeStudentId.value && items && items.length > 0) {
      activeStudentId.value = items[0]?.studentId ?? ''
    }
  },
  { immediate: true }
)

const {
  data: schoolsData,
  error: schoolsError,
  pending: schoolsPending,
  refresh: refreshSchools
} = useAsyncData(
  'docs-schools',
  () =>
    loadAllPages(
      (page, pageSize) =>
        api<PaginatedItems<SchoolItem>>('/academic/schools', {
          query: { page, pageSize }
        }),
      100
    ),
  { lazy: true, server: false }
)

const {
  data: programsData,
  error: programsError,
  pending: programsPending,
  refresh: refreshPrograms
} = useAsyncData(
  'docs-programs',
  () =>
    loadAllPages(
      (page, pageSize) =>
        api<PaginatedItems<ProgramItem>>('/academic/programs', {
          query: { page, pageSize }
        }),
      100
    ),
  { lazy: true, server: false }
)

const {
  data: placementsData,
  error: placementsError,
  pending: placementsPending,
  refresh: refreshPlacements
} = useAsyncData(
  'docs-placements',
  async () => {
    if (!activeStudentId.value) return { items: [] as PlacementItem[] }
    return loadAllPages(
      (page, pageSize) =>
        api<PaginatedItems<PlacementItem>>('/placements', {
          query: { studentId: activeStudentId.value, page, pageSize }
        }),
      100
    )
  },
  { lazy: true, server: false, watch: [activeStudentId] }
)

const {
  data: orgsData,
  error: organizationsError,
  pending: organizationsPending,
  refresh: refreshOrganizations
} = useAsyncData(
  'docs-orgs',
  () =>
    loadAllPages(
      (page, pageSize) =>
        api<PaginatedItems<OrganizationItem>>('/organizations', {
          query: { page, pageSize }
        }),
      100
    ),
  { lazy: true, server: false }
)

const referenceDataError = computed(
  () =>
    Boolean(studentsError.value) ||
    Boolean(schoolsError.value) ||
    Boolean(programsError.value) ||
    Boolean(placementsError.value) ||
    Boolean(organizationsError.value)
)
const referenceDataPending = computed(
  () =>
    studentsPending.value ||
    schoolsPending.value ||
    programsPending.value ||
    placementsPending.value ||
    organizationsPending.value
)

async function retryReferenceData(): Promise<void> {
  await Promise.allSettled([
    refreshStudents(),
    refreshSchools(),
    refreshPrograms(),
    refreshPlacements(),
    refreshOrganizations()
  ])
  if (!activeStudentId.value) {
    activeStudentId.value = studentsData.value?.items[0]?.studentId ?? ''
  }
}

// Font Options for Canvas typography
const fontFamilies = [
  {
    label: t('documents.sarabunFormalGovernmentStandard'),
    value: 'Sarabun, sans-serif'
  },
  { label: t('documents.promptModern'), value: 'Prompt, sans-serif' },
  {
    label: t('documents.kanitRoundedContemporary'),
    value: 'Kanit, sans-serif'
  },
  { label: t('documents.charmCertificateScript'), value: 'Charm, cursive' },
  {
    label: t('documents.serifClassicFormal'),
    value: 'ui-serif, Georgia, serif'
  },
  {
    label: t('documents.monospaceReferenceNumbers'),
    value: 'ui-monospace, monospace'
  }
]

// Default Elements for Transcript Template
const defaultTranscriptElements: CanvasElement[] = [
  {
    id: 'el-tr-emblem',
    type: 'emblem',
    content: 'MFU-CREST',
    x: 360,
    y: 35,
    width: 74,
    height: 74,
    fontSize: 14,
    fontWeight: 'normal',
    color: '#b45309',
    textAlign: 'center'
  },
  {
    id: 'el-tr-title-th',
    type: 'heading',
    content: 'มหาวิทยาลัยแม่ฟ้าหลวง',
    x: 0,
    y: 118,
    width: 794,
    fontSize: 22,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'center'
  },
  {
    id: 'el-tr-title-en',
    type: 'text',
    content: 'MAE FAH LUANG UNIVERSITY',
    x: 0,
    y: 148,
    width: 794,
    fontSize: 12,
    fontFamily: 'Prompt, sans-serif',
    fontWeight: 'bold',
    letterSpacing: '0.2em',
    color: '#b45309',
    textAlign: 'center'
  },
  {
    id: 'el-tr-dept',
    type: 'text',
    content:
      'ศูนย์บริการวิชาการและสหกิจศึกษา ฝ่ายส่งเสริมและพัฒนาการฝึกงานวิชาชีพ',
    x: 0,
    y: 172,
    width: 794,
    fontSize: 11,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#64748b',
    textAlign: 'center'
  },
  {
    id: 'el-tr-docbadge',
    type: 'badge',
    content: 'ใบบันทึกผลการประเมินการฝึกงาน (INTERNSHIP TRANSCRIPT)',
    x: 217,
    y: 200,
    width: 360,
    fontSize: 13,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'bold',
    color: '#1e293b',
    bgColor: '#f1f5f9',
    borderRadius: 6,
    padding: 6,
    textAlign: 'center'
  },
  {
    id: 'el-tr-meta-docno',
    type: 'text',
    content: 'เลขที่เอกสาร: {{doc_number}}',
    x: 60,
    y: 250,
    width: 300,
    fontSize: 11,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#475569',
    textAlign: 'left'
  },
  {
    id: 'el-tr-meta-date',
    type: 'text',
    content: 'วันที่ออกเอกสาร: {{issue_date}}',
    x: 434,
    y: 250,
    width: 300,
    fontSize: 11,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#475569',
    textAlign: 'right'
  },
  {
    id: 'el-tr-box1',
    type: 'text',
    content: '1. ข้อมูลนักศึกษา (Student Information)',
    x: 60,
    y: 280,
    width: 674,
    fontSize: 12,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'bold',
    color: '#92400e',
    textAlign: 'left'
  },
  {
    id: 'el-tr-std-id',
    type: 'variable',
    variableKey: 'student_id',
    content: 'รหัสนักศึกษา: {{student_id}}',
    x: 75,
    y: 310,
    width: 300,
    fontSize: 12,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'left'
  },
  {
    id: 'el-tr-std-name-th',
    type: 'variable',
    variableKey: 'student_name_th',
    content: 'ชื่อ-นามสกุล (TH): {{student_name_th}}',
    x: 380,
    y: 310,
    width: 340,
    fontSize: 12,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'left'
  },
  {
    id: 'el-tr-std-name-en',
    type: 'variable',
    variableKey: 'student_name_en',
    content: 'Full Name (EN): {{student_name_en}}',
    x: 75,
    y: 338,
    width: 300,
    fontSize: 12,
    fontFamily: 'Prompt, sans-serif',
    fontWeight: 'normal',
    color: '#334155',
    textAlign: 'left'
  },
  {
    id: 'el-tr-std-year',
    type: 'text',
    content: 'ปีการศึกษา: {{academic_year}}',
    x: 380,
    y: 338,
    width: 340,
    fontSize: 12,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#334155',
    textAlign: 'left'
  },
  {
    id: 'el-tr-std-school',
    type: 'variable',
    variableKey: 'school_name',
    content: 'สำนักวิชา: {{school_name}}',
    x: 75,
    y: 366,
    width: 640,
    fontSize: 12,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#334155',
    textAlign: 'left'
  },
  {
    id: 'el-tr-std-prog',
    type: 'variable',
    variableKey: 'program_name',
    content: 'หลักสูตร/สาขาวิชา: {{program_name}}',
    x: 75,
    y: 394,
    width: 640,
    fontSize: 12,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#334155',
    textAlign: 'left'
  },
  {
    id: 'el-tr-box2',
    type: 'text',
    content: '2. ข้อมูลการฝึกงานวิชาชีพ (Internship Placement)',
    x: 60,
    y: 435,
    width: 674,
    fontSize: 12,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'bold',
    color: '#92400e',
    textAlign: 'left'
  },
  {
    id: 'el-tr-place-org',
    type: 'variable',
    variableKey: 'organization_name',
    content: 'สถานประกอบการ: {{organization_name}}',
    x: 75,
    y: 462,
    width: 640,
    fontSize: 12,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'left'
  },
  {
    id: 'el-tr-place-pos',
    type: 'variable',
    variableKey: 'position_title',
    content: 'ตำแหน่ง: {{position_title}}',
    x: 75,
    y: 490,
    width: 320,
    fontSize: 12,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#334155',
    textAlign: 'left'
  },
  {
    id: 'el-tr-place-hrs',
    type: 'text',
    content: 'จำนวนชั่วโมงรวม: 400 ชั่วโมง (ครบตามเกณฑ์มาตรฐาน)',
    x: 380,
    y: 490,
    width: 340,
    fontSize: 12,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'bold',
    color: '#047857',
    textAlign: 'left'
  },
  {
    id: 'el-tr-place-period',
    type: 'variable',
    variableKey: 'training_period',
    content: 'ระยะเวลา: {{training_period}}',
    x: 75,
    y: 518,
    width: 640,
    fontSize: 12,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#334155',
    textAlign: 'left'
  },
  {
    id: 'el-tr-table',
    type: 'table',
    content: 'COMPETENCY_TABLE',
    x: 60,
    y: 560,
    width: 674,
    height: 190,
    fontSize: 11,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#0f172a',
    textAlign: 'left'
  },
  {
    id: 'el-tr-signatures',
    type: 'signature',
    content: 'DUAL_SIGNATURES',
    x: 60,
    y: 780,
    width: 674,
    height: 90,
    fontSize: 11,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#0f172a',
    textAlign: 'center'
  },
  {
    id: 'el-tr-footer',
    type: 'text',
    content:
      'เอกสารนี้สร้างและรับรองความถูกต้องจากระบบสารสนเทศมหาวิทยาลัยแม่ฟ้าหลวง • รหัสอ้างอิง: {{doc_number}}',
    x: 0,
    y: 910,
    width: 794,
    fontSize: 9,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#94a3b8',
    textAlign: 'center'
  }
]

// Default Elements for Certificate Template
const defaultCertificateElements: CanvasElement[] = [
  {
    id: 'el-cr-emblem',
    type: 'emblem',
    content: 'GOLD-AWARD',
    x: 476,
    y: 45,
    width: 72,
    height: 72,
    fontSize: 16,
    fontWeight: 'normal',
    color: '#b45309',
    textAlign: 'center'
  },
  {
    id: 'el-cr-univ',
    type: 'text',
    content: 'มหาวิทยาลัยแม่ฟ้าหลวง • MAE FAH LUANG UNIVERSITY',
    x: 0,
    y: 128,
    width: 1024,
    fontSize: 13,
    fontFamily: 'Charm, cursive',
    fontWeight: 'bold',
    letterSpacing: '0.25em',
    color: '#b45309',
    textAlign: 'center'
  },
  {
    id: 'el-cr-title-th',
    type: 'heading',
    content: 'ใบประกาศนียบัตรรับรองการฝึกงาน',
    x: 0,
    y: 156,
    width: 1024,
    fontSize: 34,
    fontFamily: 'Prompt, sans-serif',
    fontWeight: 'bold',
    letterSpacing: '0.05em',
    color: '#0f172a',
    textAlign: 'center'
  },
  {
    id: 'el-cr-title-en',
    type: 'text',
    content: 'CERTIFICATE OF INTERNSHIP COMPLETION',
    x: 0,
    y: 202,
    width: 1024,
    fontSize: 13,
    fontFamily: 'Prompt, sans-serif',
    fontWeight: 'bold',
    letterSpacing: '0.2em',
    color: '#64748b',
    textAlign: 'center'
  },
  {
    id: 'el-cr-certify-line',
    type: 'text',
    content: 'ใบประกาศนียบัตรนี้ออกให้เพื่อแสดงว่า / This is to certify that',
    x: 0,
    y: 240,
    width: 1024,
    fontSize: 13,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#475569',
    textAlign: 'center'
  },
  {
    id: 'el-cr-std-name-th',
    type: 'variable',
    variableKey: 'student_name_th',
    content: '{{student_name_th}}',
    x: 0,
    y: 270,
    width: 1024,
    fontSize: 34,
    fontFamily: 'Prompt, sans-serif',
    fontWeight: 'bold',
    color: '#78350f',
    textAlign: 'center'
  },
  {
    id: 'el-cr-std-name-en',
    type: 'variable',
    variableKey: 'student_name_en',
    content: '({{student_name_en}})',
    x: 0,
    y: 318,
    width: 1024,
    fontSize: 16,
    fontFamily: 'Prompt, sans-serif',
    fontWeight: 'semibold',
    color: '#475569',
    textAlign: 'center'
  },
  {
    id: 'el-cr-std-id',
    type: 'variable',
    variableKey: 'student_id',
    content: 'รหัสนักศึกษา (Student ID): {{student_id}}',
    x: 0,
    y: 346,
    width: 1024,
    fontSize: 13,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'semibold',
    color: '#64748b',
    textAlign: 'center'
  },
  {
    id: 'el-cr-detail-text1',
    type: 'text',
    content:
      'ได้ผ่านการฝึกปฏิบัติงานวิชาชีพตามเกณฑ์มาตรฐานการศึกษา ระดับปริญญาตรี',
    x: 0,
    y: 382,
    width: 1024,
    fontSize: 13,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#334155',
    textAlign: 'center'
  },
  {
    id: 'el-cr-detail-school-prog',
    type: 'text',
    content: '{{school_name}} • {{program_name}}',
    x: 0,
    y: 406,
    width: 1024,
    fontSize: 13,
    fontFamily: 'Prompt, sans-serif',
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'center'
  },
  {
    id: 'el-cr-detail-org',
    type: 'text',
    content:
      'ณ สถานประกอบการ: {{organization_name}} (ตำแหน่ง: {{position_title}})',
    x: 0,
    y: 432,
    width: 1024,
    fontSize: 13,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'center'
  },
  {
    id: 'el-cr-detail-time',
    type: 'text',
    content:
      'ระหว่างวันที่ {{training_period}} (ครบตามเกณฑ์มาตรฐานการฝึกปฏิบัติงานวิชาชีพ)',
    x: 0,
    y: 458,
    width: 1024,
    fontSize: 12,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#475569',
    textAlign: 'center'
  },
  {
    id: 'el-cr-detail-training',
    type: 'text',
    content: 'ได้เข้ารับการฝึกงาน ณ สถานประกอบการตามหลักสูตร',
    x: 0,
    y: 486,
    width: 1024,
    fontSize: 14,
    fontFamily: 'Prompt, sans-serif',
    fontWeight: 'bold',
    color: '#047857',
    textAlign: 'center'
  },
  {
    id: 'el-cr-signatures',
    type: 'signature',
    content: 'CERTIFICATE_SIGNATURES',
    x: 100,
    y: 530,
    width: 824,
    height: 90,
    fontSize: 12,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#0f172a',
    textAlign: 'center'
  },
  {
    id: 'el-cr-footer-meta',
    type: 'text',
    content:
      'เลขที่รับรอง: {{doc_number}}  |  ออกให้ ณ วันที่: {{issue_date}}  |  ตรวจสอบความถูกต้อง: verify.mfu.ac.th',
    x: 0,
    y: 645,
    width: 1024,
    fontSize: 10,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#94a3b8',
    textAlign: 'center'
  }
]

// The designer reads persisted templates only; no demo records are mixed into API data.
const documents = ref<DocumentTemplateItem[]>(
  (templatesData.value?.items ?? []).map(mapApiTemplate)
)

watch(
  templatesData,
  (result) => {
    if (result) documents.value = result.items.map(mapApiTemplate)
  },
  { immediate: true }
)

// Search & Filter state
const searchQuery = ref('')
const statusFilter = ref<'all' | 'active' | 'draft' | 'inactive'>('all')
const typeFilter = ref<'all' | 'pdf' | 'certificate'>('all')

const docTypeOptions = [
  { value: 'all', label: t('documents.allTypes') },
  { value: 'pdf', label: t('documents.pdfTranscript') },
  { value: 'certificate', label: t('documents.certificate') }
]

const docStatusOptions = [
  { value: 'all', label: t('documents.all') },
  { value: 'active', label: t('documents.active') },
  { value: 'draft', label: t('documents.draft') },
  { value: 'inactive', label: t('documents.inactive') }
]

const filteredDocuments = computed(() => {
  return documents.value.filter((doc) => {
    const q = searchQuery.value.toLowerCase().trim()
    const matchesSearch =
      !q ||
      doc.code.toLowerCase().includes(q) ||
      doc.nameTh.toLowerCase().includes(q) ||
      doc.nameEn.toLowerCase().includes(q)

    const docDisplayStatus =
      doc.templateStatus === 'active' && doc.versionStatus === 'published'
        ? 'active'
        : doc.versionStatus === 'draft'
          ? 'draft'
          : 'inactive'

    const matchesStatus =
      statusFilter.value === 'all' || docDisplayStatus === statusFilter.value

    const matchesType =
      typeFilter.value === 'all' || doc.docType === typeFilter.value

    return matchesSearch && matchesStatus && matchesType
  })
})

const hasActiveFilters = computed(
  () =>
    !!searchQuery.value.trim() ||
    statusFilter.value !== 'all' ||
    typeFilter.value !== 'all'
)

function resetFilters() {
  searchQuery.value = ''
  statusFilter.value = 'all'
  typeFilter.value = 'all'
  page.value = 1
}

// Pagination (Configurable: 5, 10, 15, 20 items per page)
const page = ref(1)
const pageSize = ref(5)
const paginatedDocuments = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredDocuments.value.slice(start, start + pageSize.value)
})

watch([searchQuery, statusFilter, typeFilter, pageSize], () => {
  page.value = 1
})

// =========================================================================
// CANVA DESIGNER STUDIO STATE
// =========================================================================
const isCanvaStudioOpen = ref(false)
const studioConfirmation = ref<{ title: string; description: string } | null>(
  null
)
let resolveStudioConfirmation: ((confirmed: boolean) => void) | null = null
function confirmStudioAction(
  title: string,
  description: string
): Promise<boolean> {
  if (studioConfirmation.value) return Promise.resolve(false)
  studioConfirmation.value = { title, description }
  return new Promise((resolve) => {
    resolveStudioConfirmation = resolve
  })
}
function finishStudioConfirmation(confirmed: boolean): void {
  const resolve = resolveStudioConfirmation
  resolveStudioConfirmation = null
  studioConfirmation.value = null
  resolve?.(confirmed)
}
onBeforeUnmount(() => finishStudioConfirmation(false))
const activeEditingDoc = ref<DocumentTemplateItem | null>(null)
const savedEditorState = ref<string | null>(null)
function getDocumentCanvasSize(doc: DocumentTemplateItem): {
  readonly width: number
  readonly height: number
} {
  return {
    width: doc.canvasWidth ?? (doc.docType === 'pdf' ? 794 : 1024),
    height: doc.canvasHeight ?? (doc.docType === 'pdf' ? 1040 : 724)
  }
}
const studioCanvasWidth = computed(() =>
  activeEditingDoc.value
    ? getDocumentCanvasSize(activeEditingDoc.value).width
    : 794
)
const studioCanvasHeight = computed(() =>
  activeEditingDoc.value
    ? getDocumentCanvasSize(activeEditingDoc.value).height
    : 1040
)
function getStudioEditorState(doc: DocumentTemplateItem): string {
  return JSON.stringify({
    canonicalJson: buildCanonicalJson(doc),
    fontAssetKeys: doc.fontAssetKeys ?? []
  })
}

const selectedDocumentFontKey = computed({
  get: () => activeEditingDoc.value?.fontAssetKeys?.[0] ?? '',
  set: (key: string) => {
    if (activeEditingDoc.value) {
      activeEditingDoc.value.fontAssetKeys = key ? [key] : []
      const family = availableFontAssets.value.find(
        (asset) => asset.key === key
      )?.fontFamily
      if (family) {
        for (const element of activeEditingDoc.value.elements)
          element.fontFamily = family
      }
    }
  }
})
const selectedFontAssetUnavailable = computed(() => {
  const selectedKey = selectedDocumentFontKey.value
  return (
    !!selectedKey &&
    !availableFontAssets.value.some((asset) => asset.key === selectedKey)
  )
})

const hasUnsavedChanges = computed(() => {
  const doc = activeEditingDoc.value
  if (!doc) return false
  const currentState = getStudioEditorState(doc)
  return (
    !doc.templateId ||
    doc.requiresSchemaMigration === true ||
    savedEditorState.value !== currentState
  )
})
const selectedElementIds = ref<string[]>([])
// The last selected element drives the properties panel and resize handles.
const selectedElementId = computed<string | null>({
  get: () => selectedElementIds.value.at(-1) ?? null,
  set: (id) => {
    selectedElementIds.value = id ? [id] : []
  }
})
const showCenterGuides = ref(true)
const activeGuides = ref<readonly CanvasGuide[]>([])
const activeDistances = ref<readonly CanvasDistance[]>([])
const marqueeRect = ref<CanvasRect | null>(null)
const overlappingPairs = ref<readonly [string, string][]>([])
const previewScores = ref<Readonly<Record<string, string>>>({})
const canvasScale = ref<number>(0.9) // zoom level
const studioPanel = ref<'canvas' | 'tools' | 'properties'>('canvas')
type StudioSidebarTab =
  | 'text'
  | 'variables'
  | 'shapes'
  | 'tables'
  | 'uploads'
  | 'background'
  | 'layers'
// null collapses the side panel, as clicking the active rail icon does in Canva.
const canvaSidebarTab = ref<StudioSidebarTab | null>('text')
const STUDIO_RAIL: readonly {
  readonly id: StudioSidebarTab
  readonly icon: string
  readonly labelKey: string
}[] = [
  { id: 'text', icon: 'i-lucide-type', labelKey: 'documents.text' },
  {
    id: 'variables',
    icon: 'i-lucide-braces',
    labelKey: 'documents.variables2'
  },
  { id: 'shapes', icon: 'i-lucide-shapes', labelKey: 'documents.railElements' },
  { id: 'tables', icon: 'i-lucide-table', labelKey: 'documents.table' },
  {
    id: 'uploads',
    icon: 'i-lucide-cloud-upload',
    labelKey: 'documents.railUploads'
  },
  {
    id: 'background',
    icon: 'i-lucide-image',
    labelKey: 'documents.background3'
  },
  { id: 'layers', icon: 'i-lucide-layers', labelKey: 'documents.railLayers' }
]
function toggleSidebarTab(tab: StudioSidebarTab): void {
  canvaSidebarTab.value = canvaSidebarTab.value === tab ? null : tab
}
const SHORTCUT_GROUPS: readonly {
  readonly titleKey: string
  readonly items: readonly {
    readonly labelKey: string
    readonly keys: readonly string[]
  }[]
}[] = [
  {
    titleKey: 'documents.shortcutsBasics',
    items: [
      { labelKey: 'documents.scUndo', keys: ['Ctrl', 'Z'] },
      { labelKey: 'documents.scRedo', keys: ['Ctrl', 'Shift', 'Z'] },
      { labelKey: 'documents.scSave', keys: ['Ctrl', 'S'] },
      { labelKey: 'documents.scCopy', keys: ['Ctrl', 'C'] },
      { labelKey: 'documents.scCut', keys: ['Ctrl', 'X'] },
      { labelKey: 'documents.scPaste', keys: ['Ctrl', 'V'] },
      { labelKey: 'documents.scDuplicate', keys: ['Ctrl', 'D'] },
      { labelKey: 'documents.scDelete', keys: ['Delete'] },
      { labelKey: 'documents.scSelectAll', keys: ['Ctrl', 'A'] },
      { labelKey: 'documents.scMulti', keys: ['Shift', 'Click'] },
      { labelKey: 'documents.scDeselect', keys: ['Esc'] },
      { labelKey: 'documents.scEdit', keys: ['Enter'] },
      { labelKey: 'documents.scHelp', keys: ['?'] }
    ]
  },
  {
    titleKey: 'documents.shortcutsAdd',
    items: [
      { labelKey: 'documents.scText', keys: ['T'] },
      { labelKey: 'documents.scRect', keys: ['R'] },
      { labelKey: 'documents.scCircle', keys: ['C'] },
      { labelKey: 'documents.scLine', keys: ['L'] }
    ]
  },
  {
    titleKey: 'documents.shortcutsText',
    items: [
      { labelKey: 'documents.scBold', keys: ['Ctrl', 'B'] },
      { labelKey: 'documents.scItalic', keys: ['Ctrl', 'I'] },
      { labelKey: 'documents.scUnderline', keys: ['Ctrl', 'U'] }
    ]
  },
  {
    titleKey: 'documents.shortcutsArrange',
    items: [
      { labelKey: 'documents.scNudge', keys: ['←', '↑', '→', '↓'] },
      { labelKey: 'documents.scNudgeBig', keys: ['Shift', '←'] },
      { labelKey: 'documents.scForward', keys: ['Ctrl', ']'] },
      { labelKey: 'documents.scBackward', keys: ['Ctrl', '['] },
      { labelKey: 'documents.scFront', keys: ['Ctrl', 'Alt', ']'] },
      { labelKey: 'documents.scBack', keys: ['Ctrl', 'Alt', '['] },
      { labelKey: 'documents.scFreeMove', keys: ['Alt', 'Drag'] }
    ]
  },
  {
    titleKey: 'documents.shortcutsView',
    items: [
      { labelKey: 'documents.scZoomIn', keys: ['Ctrl', '+'] },
      { labelKey: 'documents.scZoomOut', keys: ['Ctrl', '−'] },
      { labelKey: 'documents.scFit', keys: ['Ctrl', '0'] },
      { labelKey: 'documents.scWheel', keys: ['Ctrl', 'Wheel'] }
    ]
  }
]
const showDocSettings = ref(false)
const showShortcutHelp = ref(false)
const showArrangeMenu = ref(false)
const canvasScrollEl = ref<HTMLElement | null>(null)
const contentTextareaEl = ref<HTMLTextAreaElement | null>(null)
const livePreviewMode = ref<'variables' | 'real_data'>('real_data')

const dynamicStudentValues = computed<Record<string, string>>(() => ({
  ...previewValuesFor(
    studentsData.value?.items?.find(
      (s) => s.studentId === activeStudentId.value
    )
  ),
  hard_skill_score: '—',
  hard_skill_max_score: '—',
  soft_skill_score: '—',
  soft_skill_max_score: '—',
  ...previewScores.value
}))

function previewValuesFor(
  std: StudentItem | undefined
): Record<string, string> {
  const school = schoolsData.value?.items?.find((s) => s.id === std?.schoolId)
  const program = programsData.value?.items?.find(
    (p) => p.id === std?.programId
  )
  const { placement, ambiguous: placementAmbiguous } =
    resolveUniqueStudentPlacement(
      placementsData.value?.items ?? [],
      std?.id,
      std?.studentId
    )
  const org = orgsData.value?.items?.find(
    (o) => o.id === placement?.organizationId
  )

  let period = placementAmbiguous
    ? t('documents.chooseTheInternshipTerm')
    : t('documents.noInternshipDates')
  if (placement?.startsAt && placement?.endsAt) {
    const sDate = new Date(placement.startsAt).toLocaleDateString('th-TH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
    const eDate = new Date(placement.endsAt).toLocaleDateString('th-TH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
    period = t('documents.p0ToP1', { p0: sDate, p1: eDate })
  }

  return {
    student_id: std?.studentId || t('documents.noStudentId'),
    academic_year: std?.academicYear
      ? String(std.academicYear)
      : t('documents.noAcademicYear'),
    student_name:
      std?.name?.th || std?.name?.en || t('documents.noStudentName'),
    student_name_th: std?.name?.th || t('documents.noStudentName'),
    student_name_en: std?.name?.en || t('documents.noEnglishName'),
    school_name: school
      ? `${school.name.th} (${school.name.en})`
      : t('documents.noSchool'),
    program_name: program
      ? `${program.name.th} (${program.name.en})`
      : t('documents.noProgram'),
    organization_name: org
      ? `${org.name.th} (${org.name.en})`
      : t('documents.noOrganization'),
    company_name: org
      ? `${org.name.th} (${org.name.en})`
      : t('documents.noOrganization'),
    position_title: placement?.positionTitle?.th || t('documents.noPosition'),
    training_period: period,
    total_hours: t('documents.noHoursDataYet'),
    evaluation_grade: t('documents.noOverallGradeUnderTheCurrent'),
    issue_date: t('documents.setWhenTheDocumentIsIssued'),
    doc_number: t('documents.numberedWhenTheDocumentIsIssued'),
    suggestion:
      'มีความกระตือรือร้นในการเรียนรู้ และทำงานร่วมกับผู้อื่นได้ดีมาก',
    evaluator_suggestion:
      'มีความกระตือรือร้นในการเรียนรู้ และทำงานร่วมกับผู้อื่นได้ดีมาก'
  }
}

function fillPlaceholders(
  text: string,
  values: Readonly<Record<string, string>>
): string {
  return text.replace(
    /\{\{\s*([\w.-]+)\s*\}\}/g,
    (match, key: string) => values[key] ?? match
  )
}

// The designer shows the same earned score the PDF prints for the previewed student.
async function loadPreviewScores(studentId: string): Promise<void> {
  previewScores.value = {}
  if (!studentId || !isCanvaStudioOpen.value) return
  try {
    const result = await api<{
      readonly items: readonly {
        readonly studentId: string
        readonly directoryRelations?: {
          readonly assignments?: readonly {
            readonly categoryScores?: Readonly<
              Record<
                string,
                {
                  readonly average: number | null
                  readonly answeredCount: number
                  readonly scaleMax: number | null
                }
              >
            >
          }[]
        }
      }[]
    }>('/students', {
      query: {
        search: studentId,
        page: 1,
        pageSize: 5,
        includeDirectoryData: true
      }
    })
    if (studentId !== activeStudentId.value) return
    const assignments =
      result.items.find((item) => item.studentId === studentId)
        ?.directoryRelations?.assignments ?? []
    const scores: Record<string, string> = {}
    for (const [category, prefix] of [
      ['hardSkill', 'hard_skill'],
      ['softSkill', 'soft_skill']
    ] as const) {
      let earned = 0
      let max = 0
      let answered = 0
      for (const assignment of assignments) {
        const score = assignment.categoryScores?.[category]
        if (!score || score.average === null) continue
        earned += score.average * score.answeredCount
        max += (score.scaleMax ?? 0) * score.answeredCount
        answered += score.answeredCount
      }
      if (answered > 0) {
        scores[`${prefix}_score`] = String(Math.round(earned * 100) / 100)
        scores[`${prefix}_max_score`] = String(Math.round(max * 100) / 100)
        scores[`${prefix}_mean`] = (earned / answered).toFixed(2)
        scores[`${prefix}_mean_max`] = String(
          Math.round((max / answered) * 100) / 100
        )
      }
    }
    previewScores.value = scores
  } catch {
    // Scores are preview-only; the table keeps showing "—" when unavailable.
    previewScores.value = {}
  }
}
watch([activeStudentId, isCanvaStudioOpen], ([studentId]) => {
  void loadPreviewScores(studentId)
})

// Replace dynamic variables in element content
function renderElementContent(text: string): string {
  if (livePreviewMode.value === 'variables') return text
  return fillPlaceholders(text, dynamicStudentValues.value)
}

function scorePreviewCell(key: string): string {
  if (livePreviewMode.value !== 'variables') {
    return dynamicStudentValues.value[key] ?? '—'
  }
  // The mean is computed by the table itself; it is not a template variable.
  return key.endsWith('_mean') || key.endsWith('_mean_max')
    ? t('documents.calculatedAutomatically')
    : `{{${key}}}`
}

// Available Dynamic Variables Chips
const availableVariables = [
  { key: 'student_id', label: t('documents.studentId'), tag: '{{student_id}}' },
  {
    key: 'academic_year',
    label: t('documents.academicYear'),
    tag: '{{academic_year}}'
  },
  {
    key: 'student_name_th',
    label: t('documents.fullNameThai'),
    tag: '{{student_name_th}}'
  },
  {
    key: 'student_name_en',
    label: 'Student Full Name (EN)',
    tag: '{{student_name_en}}'
  },
  {
    key: 'student_name',
    label: t('documents.studentNameGeneral'),
    tag: '{{student_name}}'
  },
  { key: 'school_name', label: t('documents.school'), tag: '{{school_name}}' },
  {
    key: 'program_name',
    label: t('documents.program'),
    tag: '{{program_name}}'
  },
  {
    key: 'organization_name',
    label: t('documents.organization'),
    tag: '{{organization_name}}'
  },
  {
    key: 'company_name',
    label: t('documents.organizationName'),
    tag: '{{company_name}}'
  },
  {
    key: 'position_title',
    label: t('documents.position'),
    tag: '{{position_title}}'
  },
  {
    key: 'training_period',
    label: t('documents.internshipPeriod'),
    tag: '{{training_period}}'
  },
  {
    key: 'total_hours',
    label: t('documents.totalHours'),
    tag: '{{total_hours}}'
  },
  {
    key: 'suggestion',
    label: t('documents.evaluatorFeedback'),
    tag: '{{suggestion}}'
  },
  {
    key: 'hard_skill_score',
    label: t('documents.hardSkillScore'),
    tag: '{{hard_skill_score}}'
  },
  {
    key: 'soft_skill_score',
    label: t('documents.softSkillScore'),
    tag: '{{soft_skill_score}}'
  },
  { key: 'issue_date', label: t('documents.issueDate'), tag: '{{issue_date}}' },
  {
    key: 'doc_number',
    label: t('documents.documentNumber'),
    tag: '{{doc_number}}'
  }
]

// Format Selection Modal state
const isFormatSelectModalOpen = ref(false)

function openCreateChooser() {
  if (!canManageDocumentTemplates.value) return
  isFormatSelectModalOpen.value = true
}

async function selectFormatAndOpenStudio(type: 'pdf' | 'certificate') {
  if (!canManageDocumentTemplates.value) return
  isFormatSelectModalOpen.value = false
  const code = `DOC-${type === 'certificate' ? 'CR' : 'TR'}-${Date.now().toString(36).toUpperCase()}`
  if (type === 'certificate') {
    const newDoc: DocumentTemplateItem = {
      id: `draft-${code}`,
      code,
      nameTh: t('documents.certificateOfCompletion'),
      nameEn: 'Certificate of Professional Internship Completion',
      docType: 'certificate',
      description: t(
        'documents.officialInternshipCompletionCertificateA4Landsca'
      ),
      createdAt: new Date().toISOString(),
      status: 'inactive',
      versionStatus: 'draft',
      backgroundType: 'none',
      bgOpacity: 15,
      elements: supportedStarterElements(defaultCertificateElements)
    }
    activeEditingDoc.value = newDoc
  } else {
    const newDoc: DocumentTemplateItem = {
      id: `draft-${code}`,
      code,
      nameTh: t('documents.internshipTranscript'),
      nameEn: 'Internship Transcript & Competency Report',
      docType: 'pdf',
      description: t('documents.competencyScoresByCategoryAndInternship'),
      createdAt: new Date().toISOString(),
      status: 'inactive',
      versionStatus: 'draft',
      backgroundType: 'none',
      bgOpacity: 12,
      elements: supportedStarterElements(defaultTranscriptElements)
    }
    activeEditingDoc.value = newDoc
  }

  selectedElementId.value = activeEditingDoc.value?.elements?.[0]?.id || null
  savedEditorState.value = null
  isCanvaStudioOpen.value = true
  studioPanel.value = 'canvas'
  const openedDoc = activeEditingDoc.value
  await refreshFontAssets()
  if (
    activeEditingDoc.value !== openedDoc ||
    isSavingTemplate.value ||
    isPublishingTemplate.value
  )
    return
  void refreshImageAssets()
  await useStandardDocumentFont()
}

function supportedStarterElements(
  elements: readonly CanvasElement[]
): CanvasElement[] {
  return structuredClone(
    elements.filter(
      (element) =>
        element.type !== 'emblem' &&
        element.type !== 'signature' &&
        element.id !== 'el-tr-place-hrs' &&
        element.id !== 'el-cr-footer-meta'
    )
  ).map((element) => ({ ...element, fontFamily: 'Sarabun' }))
}

async function useStandardDocumentFont(): Promise<void> {
  if (
    !activeEditingDoc.value ||
    !canManageDocumentTemplates.value ||
    isLoadingFontAssets.value ||
    isUploadingFontAsset.value ||
    isSavingTemplate.value ||
    isPublishingTemplate.value
  )
    return
  const doc = activeEditingDoc.value
  isUploadingFontAsset.value = true
  try {
    const response = await fetch('/fonts/Sarabun-Regular.ttf')
    if (!response.ok)
      throw new Error(t('documents.couldNotLoadTheStandardFont'))
    const bytes = await response.arrayBuffer()
    const sha256 = Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
      (byte) => byte.toString(16).padStart(2, '0')
    ).join('')
    let asset = availableFontAssets.value.find(
      (item) => item.sha256 === sha256 && item.fontFamily === 'Sarabun'
    )
    if (!asset) {
      const form = new FormData()
      form.append(
        'file',
        new File([bytes], 'Sarabun-Regular.ttf', { type: 'font/ttf' })
      )
      form.append('assetType', 'font')
      form.append(
        'rightsBasis',
        'SIL Open Font License 1.1; /fonts/OFL.txt; google/fonts/ofl/sarabun'
      )
      form.append('rightsConfirmed', 'true')
      asset = await api<DocumentAssetApiItem>('/document-assets', {
        method: 'POST',
        body: form
      })
      availableFontAssets.value = [asset, ...availableFontAssets.value]
    }
    if (activeEditingDoc.value === doc)
      selectedDocumentFontKey.value = asset.key
  } catch (error: unknown) {
    showTemplateApiError(error)
  } finally {
    isUploadingFontAsset.value = false
  }
}

async function prepareSupportedDocumentCopy(): Promise<void> {
  const doc = activeEditingDoc.value
  if (
    !doc ||
    !(await confirmStudioAction(
      t('documents.prepareACopyForPdf'),
      t('documents.prepareThisCopyForPdfBlank')
    ))
  )
    return
  doc.backgroundType = 'none'
  doc.elements = doc.elements.filter(
    (element) =>
      !(element.type === 'emblem' && !element.assetKey) &&
      !(element.type === 'signature' && element.assetKeys?.length !== 2)
  )
  for (const element of doc.elements) {
    const unavailableHours = /\{\{\s*total_hours\s*\}\}/gu
    element.content = element.content.replace(
      unavailableHours,
      t('documents.noHoursData')
    )
    if (element.variableKey === 'total_hours') {
      element.type = 'text'
      delete element.variableKey
    }
    if (element.tableData) {
      element.tableData.headers = element.tableData.headers.map((value) =>
        value.replace(unavailableHours, t('documents.noHoursData'))
      )
      element.tableData.rows = element.tableData.rows.map((row) =>
        row.map((value) =>
          value.replace(unavailableHours, t('documents.noHoursData'))
        )
      )
    }
  }
  await useStandardDocumentFont()
}

async function refreshFontAssets(showError = true): Promise<void> {
  isLoadingFontAssets.value = true
  try {
    availableFontAssets.value = await fetchAllDocumentAssets('font')
  } catch (error: unknown) {
    if (showError) showTemplateApiError(error)
  } finally {
    isLoadingFontAssets.value = false
  }
}

async function refreshImageAssets(showError = true): Promise<void> {
  try {
    availableImageAssets.value = [
      ...(await fetchAllDocumentAssets('emblem')),
      ...(await fetchAllDocumentAssets('signature'))
    ]
  } catch (error: unknown) {
    if (showError) showTemplateApiError(error)
  }
}

async function fetchAllDocumentAssets(
  assetType: 'font' | 'emblem' | 'signature'
): Promise<DocumentAssetApiItem[]> {
  const firstPage = await api<DocumentAssetPage>('/document-assets', {
    query: { assetType, page: 1, pageSize: 100 }
  })
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, firstPage.meta.totalPages - 1) }, (_, i) =>
      api<DocumentAssetPage>('/document-assets', {
        query: { assetType, page: i + 2, pageSize: 100 }
      })
    )
  )
  return [firstPage.items, ...rest.map((page) => page.items)].flat()
}

function handleSelectedFontFileChange(event: Event): void {
  const input = event.target
  selectedFontFile.value =
    input instanceof HTMLInputElement ? (input.files?.[0] ?? null) : null
}

async function uploadSelectedFont(): Promise<void> {
  if (!canManageDocumentTemplates.value) return
  const file = selectedFontFile.value
  const rightsBasis = fontRightsBasis.value.trim()
  if (!file || !rightsBasis || !fontRightsConfirmed.value) {
    toast.add({
      title: t('documents.fontDetailsAreIncomplete'),
      description: t('documents.chooseAFileGiveItsLicence'),
      color: 'warning'
    })
    return
  }

  const form = new FormData()
  form.append('file', file)
  form.append('assetType', 'font')
  form.append('rightsBasis', rightsBasis)
  form.append('rightsConfirmed', 'true')
  isUploadingFontAsset.value = true
  try {
    const asset = await api<DocumentAssetApiItem>('/document-assets', {
      method: 'POST',
      body: form
    })
    availableFontAssets.value = [
      asset,
      ...availableFontAssets.value.filter((item) => item.key !== asset.key)
    ]
    selectedDocumentFontKey.value = asset.key
    selectedFontFile.value = null
    if (selectedFontFileInput.value) selectedFontFileInput.value.value = ''
    fontRightsConfirmed.value = false
    toast.add({
      title: t('documents.fontRegistered'),
      description: t('documents.theFontIsSelectedForThis'),
      color: 'success'
    })
  } catch (error: unknown) {
    showTemplateApiError(error)
  } finally {
    isUploadingFontAsset.value = false
  }
}

async function openCanvaStudio(doc?: DocumentTemplateItem) {
  if (!canManageDocumentTemplates.value) return
  if (!doc) {
    openCreateChooser()
    return
  }
  if (doc.templateStatus === 'archived') {
    toast.add({
      title: t('documents.templateArchived'),
      description: t('documents.archivedTemplatesCannotBeOpenedOr'),
      color: 'warning'
    })
    return
  }

  if (!doc.versionId) {
    const isCert =
      doc.docType === 'certificate' || doc.code?.toUpperCase().includes('CERT')
    activeEditingDoc.value = {
      ...doc,
      canvasWidth: isCert ? 1024 : 794,
      canvasHeight: isCert ? 724 : 1040,
      requiresSchemaMigration: false,
      backgroundType:
        doc.backgroundType ?? (isCert ? 'certificate_pattern' : 'watermark'),
      bgOpacity: doc.bgOpacity ?? (isCert ? 15 : 12),
      elements: JSON.parse(
        JSON.stringify(
          isCert ? defaultCertificateElements : defaultTranscriptElements
        )
      )
    }
    selectedElementIds.value = []
    savedEditorState.value = null
    isCanvaStudioOpen.value = true
    void refreshFontAssets()
    void refreshImageAssets()
    return
  }

  try {
    const version = await api<DocumentTemplateVersionApiRecord>(
      `/document-template-versions/${doc.versionId}`
    )
    if ((version.fontAssetKeys?.length ?? 0) > 1) {
      toast.add({
        title: t('documents.theTemplateUsesSeveralFontFiles'),
        description: t('documents.thisRendererSupportsOneMainFont'),
        color: 'warning'
      })
      return
    }
    const adapted = adaptCanonicalDocumentForEditor(
      version.canonicalJson,
      version.schemaVersion,
      version.placeholders
    )
    if (!adapted) {
      const isCert =
        doc.docType === 'certificate' ||
        (version.canonicalJson as Record<string, unknown>)?.docType ===
          'certificate' ||
        doc.code?.toUpperCase().includes('CERT')
      const defaultElements = isCert
        ? defaultCertificateElements
        : defaultTranscriptElements
      const rawElements = Array.isArray(version.canonicalJson?.elements)
        ? (version.canonicalJson.elements as CanvasElement[])
        : []
      const elements = rawElements.length > 0 ? rawElements : defaultElements
      const width =
        typeof version.canonicalJson?.width === 'number'
          ? version.canonicalJson.width
          : isCert
            ? 1024
            : 794
      const height =
        typeof version.canonicalJson?.height === 'number'
          ? version.canonicalJson.height
          : isCert
            ? 724
            : 1040

      activeEditingDoc.value = {
        ...doc,
        customBgUrl: undefined,
        canvasWidth: width,
        canvasHeight: height,
        requiresSchemaMigration: true,
        nameTh: doc.nameTh,
        nameEn: doc.nameEn,
        description: doc.description,
        backgroundType: doc.backgroundType,
        bgOpacity: doc.bgOpacity,
        versionId: version.id,
        versionNumber: version.versionNumber,
        revision: version.revision ?? 1,
        versionStatus: version.status,
        fontAssetKeys: [...(version.fontAssetKeys ?? [])],
        elements: JSON.parse(JSON.stringify(elements))
      }
      selectedElementIds.value = []
      savedEditorState.value = getStudioEditorState(activeEditingDoc.value)
      isCanvaStudioOpen.value = true
      toast.add({
        title: t('documents.templateOpened'),
        description: t('documents.theDesignerLayoutIsReadySaving'),
        color: 'info'
      })
      void refreshFontAssets()
      void refreshImageAssets()
      return
    }
    const canonical = adapted.document
    const metadata = readEditorMetadata(canonical.editorMetadata)
    activeEditingDoc.value = {
      ...doc,
      canvasWidth: canonical.width,
      canvasHeight: canonical.height,
      requiresSchemaMigration: adapted.migratedFromV1,
      nameTh:
        typeof metadata.nameTh === 'string' ? metadata.nameTh : doc.nameTh,
      nameEn:
        typeof metadata.nameEn === 'string' ? metadata.nameEn : doc.nameEn,
      description:
        typeof metadata.description === 'string'
          ? metadata.description
          : doc.description,
      backgroundType: isBackgroundType(metadata.backgroundType)
        ? metadata.backgroundType
        : doc.backgroundType,
      backgroundAssetKey:
        typeof metadata.backgroundAssetKey === 'string'
          ? metadata.backgroundAssetKey
          : doc.backgroundAssetKey,
      bgOpacity:
        typeof metadata.bgOpacity === 'number'
          ? metadata.bgOpacity
          : doc.bgOpacity,
      versionId: version.id,
      versionNumber: version.versionNumber,
      revision: version.revision,
      versionStatus: version.status,
      fontAssetKeys: [...(version.fontAssetKeys ?? [])],
      elements: canonical.elements.map((element) =>
        structuredClone(element)
      ) as CanvasElement[]
    }
    selectedElementIds.value = []
    savedEditorState.value = getStudioEditorState(activeEditingDoc.value)
    // Tables made before earned scores held a literal "—"; the upgrade counts as an edit.
    activeEditingDoc.value.elements = activeEditingDoc.value.elements.map(
      upgradeLegacyScoreTable
    )
    isCanvaStudioOpen.value = true
    void loadBackgroundPreview(activeEditingDoc.value)
    if (adapted.migratedFromV1) {
      toast.add({
        title: t('documents.olderTemplateOpened'),
        description: t('documents.savingMovesThisDraftToThe'),
        color: 'warning'
      })
    }
    void refreshFontAssets()
    void refreshImageAssets()
  } catch (error: unknown) {
    showTemplateApiError(error)
  }
}

function selectedSignatureAssetKey(index: 0 | 1): string {
  const selected = selectedElement.value
  return selected?.type === 'signature'
    ? (selected.assetKeys?.[index] ?? '')
    : ''
}

function imageAssetLabel(key: string | undefined): string {
  if (!key) return t('documents.noApprovedImageSelected')
  return (
    availableImageAssets.value.find((asset) => asset.key === key)
      ?.originalName ?? t('documents.thisImageIsNotInThe')
  )
}

function setSignatureAssetKey(index: 0 | 1, key: string): void {
  const selected = selectedElement.value
  if (selected?.type !== 'signature') return
  const keys: [string, string] = [
    selected.assetKeys?.[0] ?? '',
    selected.assetKeys?.[1] ?? ''
  ]
  keys[index] = key
  selected.assetKeys = keys
}

function buildCanonicalJson(
  doc: DocumentTemplateItem
): Record<string, unknown> {
  const canvas = getDocumentCanvasSize(doc)
  return {
    width: canvas.width,
    height: canvas.height,
    elements: JSON.parse(JSON.stringify(doc.elements)) as CanvasElement[],
    editorMetadata: {
      nameTh: doc.nameTh,
      nameEn: doc.nameEn,
      description: doc.description,
      backgroundType: doc.backgroundType,
      ...(doc.backgroundAssetKey
        ? { backgroundAssetKey: doc.backgroundAssetKey }
        : {}),
      bgOpacity: doc.bgOpacity
    }
  }
}

async function requestCloseStudio(): Promise<void> {
  if (isSavingTemplate.value || isPublishingTemplate.value) return
  if (
    hasUnsavedChanges.value &&
    !(await confirmStudioAction(
      t('documents.closeTheDesigner'),
      t('documents.youHaveUnsavedChangesCloseAnd')
    ))
  ) {
    return
  }
  isCanvaStudioOpen.value = false
  activeEditingDoc.value = null
  savedEditorState.value = null
  selectedElementIds.value = []
  overlappingPairs.value = []
}

// The designer is a dialog over this page, so leaving it must return here rather
// than follow browser history to whichever page came before.
onBeforeRouteLeave(() => {
  if (!isCanvaStudioOpen.value) return true
  void requestCloseStudio()
  return false
})

function getTemplatePlaceholders(elements: readonly CanvasElement[]): string[] {
  const content = JSON.stringify(elements)
  return [
    ...new Set(
      [...content.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)].map(
        (match) => match[1] ?? ''
      )
    )
  ]
    .filter(Boolean)
    .sort()
}

async function publishStudioDraft(): Promise<void> {
  const doc = activeEditingDoc.value
  if (
    !doc ||
    !canManageDocumentTemplates.value ||
    !doc.templateId ||
    !doc.versionId ||
    doc.versionStatus !== 'draft' ||
    doc.templateStatus === 'archived' ||
    isLoadingFontAssets.value ||
    isUploadingFontAsset.value ||
    isSavingTemplate.value ||
    isPublishingTemplate.value
  ) {
    return
  }
  if (hasUnsavedChanges.value) {
    toast.add({
      title: t('documents.saveTheDraftBeforePublishing'),
      description: t('documents.onlyASavedVersionCanBe'),
      color: 'warning'
    })
    return
  }
  if (
    !(await confirmStudioAction(
      t('documents.publishTheTemplate'),
      t('documents.aPublishedVersionCannotBeEdited')
    ))
  ) {
    return
  }

  isPublishingTemplate.value = true
  try {
    const publishedVersion = await api<DocumentTemplateVersionApiRecord>(
      `/document-template-versions/${doc.versionId}/publish`,
      { method: 'POST' }
    )
    const publishedDoc: DocumentTemplateItem = {
      ...doc,
      versionId: publishedVersion.id,
      versionNumber: publishedVersion.versionNumber,
      revision: publishedVersion.revision,
      versionStatus: publishedVersion.status,
      hasPublishedVersion: true,
      status: doc.templateStatus === 'active' ? 'active' : 'inactive'
    }
    activeEditingDoc.value = publishedDoc
    savedEditorState.value = getStudioEditorState(publishedDoc)
    documents.value = documents.value.map((item) =>
      item.templateId === doc.templateId ? publishedDoc : item
    )
    toast.add({
      title: t('documents.templatePublished'),
      description: t('documents.thisVersionIsCheckedAndLocked'),
      color: 'success'
    })
    void refreshTemplates().catch(() => {
      toast.add({
        title: t('documents.publishedButTheListCouldNot'),
        description: t('documents.theTemplateWasPublishedReloadThe'),
        color: 'warning'
      })
    })
  } catch (error: unknown) {
    toast.add({
      title: t('documents.publishFailed'),
      description:
        error instanceof Error && error.message
          ? error.message
          : t('documents.publishFailedTheDraftIsKept'),
      color: 'error'
    })
  } finally {
    isPublishingTemplate.value = false
  }
}

const isActivatingTemplate = ref<string | null>(null)
const activationTarget = ref<DocumentTemplateItem | null>(null)

async function activateDocumentTemplate(
  doc: DocumentTemplateItem
): Promise<void> {
  if (!canManageDocumentTemplates.value || isActivatingTemplate.value) return
  activationTarget.value = doc
}

async function confirmTemplateActivation(): Promise<void> {
  const doc = activationTarget.value
  if (!doc || !canManageDocumentTemplates.value || isActivatingTemplate.value)
    return
  const typeLabel = doc.docType === 'certificate' ? 'Certification' : 'PDF'

  isActivatingTemplate.value = doc.id
  try {
    await api(`/document-templates/${doc.id}/activate`, { method: 'POST' })

    documents.value = documents.value.map((item) => {
      if (item.docType === doc.docType) {
        if (item.id === doc.id) {
          return {
            ...item,
            status: 'active',
            templateStatus: 'active',
            hasPublishedVersion: true
          }
        }
        return {
          ...item,
          status: 'inactive',
          templateStatus:
            item.templateStatus === 'active' ? 'inactive' : item.templateStatus
        }
      }
      return item
    })

    toast.add({
      title: t('documents.templateActivated'),
      description: t('documents.p0IsNowTheMainP1', {
        p0: doc.nameTh || doc.code,
        p1: typeLabel
      }),
      color: 'success'
    })

    void refreshTemplates().catch(() => {})
    activationTarget.value = null
  } catch (error: unknown) {
    showTemplateApiError(error)
  } finally {
    isActivatingTemplate.value = null
  }
}

async function deactivateDocumentTemplate(
  doc: DocumentTemplateItem
): Promise<void> {
  if (!canManageDocumentTemplates.value || isActivatingTemplate.value) return
  if (
    !(await confirmStudioAction(
      t('documents.deactivateTheTemplate'),
      t('documents.deactivateP0StudentsCannotIssueDocuments', {
        p0: doc.nameTh || doc.code
      })
    ))
  ) {
    return
  }
  isActivatingTemplate.value = doc.id
  try {
    await api(`/document-templates/${doc.id}/deactivate`, { method: 'POST' })
    documents.value = documents.value.map((item) =>
      item.id === doc.id
        ? { ...item, status: 'inactive', templateStatus: 'inactive' }
        : item
    )
    toast.add({
      title: t('documents.templateDeactivated'),
      description: t('documents.p0StaysInTheListAnd', {
        p0: doc.nameTh || doc.code
      }),
      color: 'success'
    })
    void refreshTemplates().catch(() => {})
  } catch (error: unknown) {
    showTemplateApiError(error)
  } finally {
    isActivatingTemplate.value = null
  }
}

const templateToDeactivate = ref<DocumentTemplateItem | null>(null)
const isDeactivatingTemplate = ref(false)

function openDeactivateDocumentModal(doc: DocumentTemplateItem): void {
  templateToDeactivate.value = doc
}

async function confirmDeactivateDocument(): Promise<void> {
  if (!templateToDeactivate.value) return
  isDeactivatingTemplate.value = true
  const doc = templateToDeactivate.value
  try {
    await api(`/document-templates/${doc.id}`, { method: 'DELETE' })
    toast.add({
      title: t('documents.templateRemoved'),
      description: t('documents.removedAndArchivedP0', {
        p0: doc.nameTh || doc.nameEn
      }),
      color: 'success'
    })
    templateToDeactivate.value = null
    await refreshTemplates()
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : t('documents.couldNotDeactivate')
    toast.add({
      title: t('documents.couldNotDeactivate'),
      description: msg,
      color: 'error'
    })
  } finally {
    isDeactivatingTemplate.value = false
  }
}

interface ActionMenuItem {
  readonly label: string
  readonly icon?: string
  readonly disabled?: boolean
  readonly color?: 'error' | 'primary' | 'warning' | 'neutral'
  readonly onSelect?: () => void
}

function getDocMenuItems(doc: DocumentTemplateItem): ActionMenuItem[][] {
  const isCurrentlyActive = isTemplateLive(doc)
  const typeLabel = doc.docType === 'certificate' ? 'Certification' : 'PDF'

  const items: ActionMenuItem[] = [
    {
      label: t('documents.openInDesigner'),
      icon: 'i-lucide-layout-template',
      onSelect: () => {
        void openCanvaStudio(doc)
      }
    }
  ]

  if (isCurrentlyActive) {
    items.push({
      label: t('documents.deactivateMainP0', { p0: typeLabel }),
      icon: 'i-lucide-power-off',
      onSelect: () => {
        void deactivateDocumentTemplate(doc)
      }
    })
  } else {
    items.push({
      label: t('documents.activateMainP0', { p0: typeLabel }),
      icon: 'i-lucide-power',
      onSelect: () => {
        void activateDocumentTemplate(doc)
      }
    })
  }

  const deleteGroup: ActionMenuItem[] = [
    {
      label: t('documents.removeArchiveTemplate'),
      icon: 'i-lucide-trash-2',
      color: 'error',
      disabled: isCurrentlyActive,
      onSelect: () => {
        openDeactivateDocumentModal(doc)
      }
    }
  ]

  return [items, deleteGroup]
}

// Persist edits as versioned Drafts; PDF issuance remains disabled pending official UAT.
async function saveStudioChanges() {
  const doc = activeEditingDoc.value
  if (
    !canManageDocumentTemplates.value ||
    !doc ||
    isLoadingFontAssets.value ||
    isUploadingFontAsset.value ||
    isSavingTemplate.value ||
    isPublishingTemplate.value
  )
    return
  // A template without its font can never be published, so choose it up front.
  if (!doc.fontAssetKeys?.length) await useStandardDocumentFont()
  const documentFontFamily = availableFontAssets.value.find(
    (asset) => asset.key === doc.fontAssetKeys?.[0]
  )?.fontFamily
  const page = getDocumentCanvasSize(doc)
  doc.elements = doc.elements.map((element) =>
    normalizeCanvasElement(element, page, documentFontFamily)
  )
  if (
    doc.templateId &&
    !doc.requiresSchemaMigration &&
    !hasUnsavedChanges.value
  ) {
    toast.add({
      title: t('documents.noNewChanges'),
      description: t('documents.noNewVersionWasCreatedBecause'),
      color: 'neutral'
    })
    return
  }

  const canonicalJson = buildCanonicalJson(doc)
  const placeholders = getTemplatePlaceholders(doc.elements)
  const payload = {
    schemaVersion: 2,
    canonicalJson,
    placeholders,
    fontAssetKeys: [...(doc.fontAssetKeys ?? [])]
  }
  isSavingTemplate.value = true
  try {
    let templateId = doc.templateId
    let templateStatus = doc.templateStatus
    let savedVersion: DocumentTemplateVersionApiRecord
    if (!templateId) {
      const created = await api<PersistedDocumentTemplate>(
        '/document-templates',
        {
          method: 'POST',
          body: {
            code: doc.code,
            name: doc.nameTh,
            documentType:
              doc.docType === 'certificate' ? 'certificate' : 'transcript',
            ...payload
          }
        }
      )
      templateId = created.id
      templateStatus = created.status
      const initialVersion = created.versions[0]
      if (!initialVersion) throw new Error('Initial template version missing')
      savedVersion = initialVersion
    } else if (doc.versionStatus === 'draft' && doc.versionId) {
      savedVersion = await api<DocumentTemplateVersionApiRecord>(
        `/document-template-versions/${doc.versionId}`,
        {
          method: 'PATCH',
          body: { revision: doc.revision ?? 1, ...payload }
        }
      )
    } else {
      savedVersion = await api<DocumentTemplateVersionApiRecord>(
        `/document-templates/${templateId}/versions`,
        { method: 'POST', body: payload }
      )
    }

    const savedDoc: DocumentTemplateItem = {
      ...doc,
      id: templateId,
      templateId,
      templateStatus,
      versionId: savedVersion.id,
      versionNumber: savedVersion.versionNumber,
      revision: savedVersion.revision,
      versionStatus: savedVersion.status,
      requiresSchemaMigration: false,
      fontAssetKeys: [...(savedVersion.fontAssetKeys ?? payload.fontAssetKeys)],
      isLegacy: false,
      status: savedVersion.status === 'published' ? 'active' : 'inactive'
    }
    documents.value = [
      savedDoc,
      ...documents.value.filter((item) => item.templateId !== templateId)
    ]
    activeEditingDoc.value = savedDoc
    savedEditorState.value = getStudioEditorState(savedDoc)
    toast.add({
      title: t('documents.draftSaved'),
      description: t('documents.theTemplateIsSavedAsA'),
      color: 'success'
    })
    refreshOverlaps()
    if (overlappingPairs.value.length > 0) {
      toast.add({
        title: t('documents.p0OverlappingElements', {
          p0: overlappingPairs.value.length
        }),
        description: t('documents.savedButTextMayOverlapIn'),
        color: 'warning'
      })
    }
    await refreshTemplates()
  } catch (error: unknown) {
    showTemplateApiError(error)
  } finally {
    isSavingTemplate.value = false
  }
}

// Current Selected Element in Studio
const selectedElement = computed(() => {
  return (
    activeEditingDoc.value?.elements.find(
      (el) => el.id === selectedElementId.value
    ) || null
  )
})

// =========================================================================
// LAYERING (Z-INDEX / ARRANGE FORWARD & BACKWARD)
// =========================================================================
function bringToFront() {
  if (!activeEditingDoc.value || !selectedElementId.value) return
  const els = activeEditingDoc.value.elements
  const idx = els.findIndex((el) => el.id === selectedElementId.value)
  if (idx !== -1 && idx < els.length - 1) {
    const [item] = els.splice(idx, 1)
    if (item) {
      els.push(item)
    }
  }
}

function bringForward() {
  if (!activeEditingDoc.value || !selectedElementId.value) return
  const els = activeEditingDoc.value.elements
  const idx = els.findIndex((el) => el.id === selectedElementId.value)
  if (idx !== -1 && idx < els.length - 1) {
    const itemA = els[idx]
    const itemB = els[idx + 1]
    if (itemA && itemB) {
      els[idx] = itemB
      els[idx + 1] = itemA
    }
  }
}

function sendBackward() {
  if (!activeEditingDoc.value || !selectedElementId.value) return
  const els = activeEditingDoc.value.elements
  const idx = els.findIndex((el) => el.id === selectedElementId.value)
  if (idx > 0) {
    const itemA = els[idx]
    const itemB = els[idx - 1]
    if (itemA && itemB) {
      els[idx] = itemB
      els[idx - 1] = itemA
    }
  }
}

function sendToBack() {
  if (!activeEditingDoc.value || !selectedElementId.value) return
  const els = activeEditingDoc.value.elements
  const idx = els.findIndex((el) => el.id === selectedElementId.value)
  if (idx > 0) {
    const [item] = els.splice(idx, 1)
    if (item) {
      els.unshift(item)
    }
  }
}

function centerHorizontally() {
  if (!activeEditingDoc.value || !selectedElement.value) return
  const canvasWidth = getDocumentCanvasSize(activeEditingDoc.value).width
  const elWidth = selectedElement.value.width || 200
  selectedElement.value.x = Math.round((canvasWidth - elWidth) / 2)
}

function centerVertically() {
  if (!activeEditingDoc.value || !selectedElement.value) return
  const canvasHeight = getDocumentCanvasSize(activeEditingDoc.value).height
  const elHeight = selectedElement.value.height || 40
  selectedElement.value.y = Math.round((canvasHeight - elHeight) / 2)
}

// =========================================================================
// SHAPES ADDITION
// =========================================================================
function addShape(
  shape: 'rectangle' | 'rounded' | 'circle' | 'line' | 'star' | 'banner'
) {
  if (!activeEditingDoc.value) return
  let newEl: CanvasElement

  if (shape === 'rectangle') {
    newEl = {
      id: `el-shape-${Date.now()}`,
      type: 'shape',
      shapeType: 'rectangle',
      content: '',
      x: 100,
      y: 200,
      width: 250,
      height: 120,
      bgColor: '#f8fafc',
      borderWidth: 1,
      borderColor: '#cbd5e1',
      borderRadius: 0,
      fontSize: 12,
      fontWeight: 'normal',
      color: '#0f172a',
      textAlign: 'center'
    }
  } else if (shape === 'rounded') {
    newEl = {
      id: `el-shape-${Date.now()}`,
      type: 'shape',
      shapeType: 'rectangle',
      content: '',
      x: 100,
      y: 200,
      width: 280,
      height: 140,
      bgColor: '#f1f5f9',
      borderWidth: 1,
      borderColor: '#94a3b8',
      borderRadius: 14,
      fontSize: 12,
      fontWeight: 'normal',
      color: '#0f172a',
      textAlign: 'center'
    }
  } else if (shape === 'circle') {
    newEl = {
      id: `el-shape-${Date.now()}`,
      type: 'shape',
      shapeType: 'circle',
      content: '',
      x: 150,
      y: 200,
      width: 100,
      height: 100,
      bgColor: '#fef3c7',
      borderWidth: 2,
      borderColor: '#f59e0b',
      borderRadius: 9999,
      fontSize: 12,
      fontWeight: 'normal',
      color: '#b45309',
      textAlign: 'center'
    }
  } else if (shape === 'line') {
    newEl = {
      id: `el-shape-${Date.now()}`,
      type: 'shape',
      shapeType: 'line',
      content: '',
      x: 60,
      y: 240,
      width: 674,
      height: 2,
      bgColor: '#cbd5e1',
      borderWidth: 0,
      fontSize: 12,
      fontWeight: 'normal',
      color: '#cbd5e1',
      textAlign: 'center'
    }
  } else if (shape === 'banner') {
    newEl = {
      id: `el-shape-${Date.now()}`,
      type: 'shape',
      shapeType: 'rectangle',
      content: 'ป้ายเน้นข้อความ (Accent Banner)',
      x: 60,
      y: 200,
      width: 674,
      height: 36,
      bgColor: '#0f172a',
      color: '#ffffff',
      fontSize: 13,
      fontWeight: 'bold',
      borderRadius: 4,
      padding: 8,
      textAlign: 'center'
    }
  } else {
    // Star shape
    newEl = {
      id: `el-shape-${Date.now()}`,
      type: 'shape',
      shapeType: 'star',
      content: '',
      x: 200,
      y: 200,
      width: 64,
      height: 64,
      fontSize: 12,
      bgColor: '#f59e0b',
      color: '#f59e0b',
      fontWeight: 'bold',
      textAlign: 'center'
    }
  }

  activeEditingDoc.value.elements.push(newEl)
  selectedElementId.value = newEl.id
}

// =========================================================================
// CUSTOM TABLES ADDITION
// =========================================================================
function addCustomTable(preset: 'competency' | 'hours_log' | 'blank_3x3') {
  if (!activeEditingDoc.value) return
  let tableData: TableData

  if (preset === 'hours_log') {
    tableData = {
      headers: [
        'ลำดับ',
        'วัน/เดือน/ปี',
        'กิจกรรมการฝึกงาน',
        'จำนวน ชม.',
        'ลายมือชื่อผู้คุม'
      ],
      rows: [
        ['1', '', '', '', ''],
        ['2', '', '', '', ''],
        ['3', '', '', '', '']
      ]
    }
  } else if (preset === 'blank_3x3') {
    tableData = {
      headers: ['หัวข้อคอลัมน์ 1', 'หัวข้อคอลัมน์ 2', 'หัวข้อคอลัมน์ 3'],
      rows: [
        ['', '', ''],
        ['', '', '']
      ]
    }
  } else {
    tableData = {
      headers: ['หมวดทักษะ', 'คะแนนที่ได้ (Earned Score)', 'คะแนนเต็ม'],
      rows: [
        ['Hard Skill', '{{hard_skill_score}}', '{{hard_skill_max_score}}'],
        ['Soft Skill', '{{soft_skill_score}}', '{{soft_skill_max_score}}']
      ]
    }
  }

  const newTableEl: CanvasElement = {
    id: `el-tbl-${Date.now()}`,
    type: 'custom_table',
    content: 'CUSTOM_TABLE',
    tableData,
    x: 60,
    y: 400,
    width: 674,
    height: (tableData.rows.length + 1) * 30,
    fontSize: 11,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#0f172a',
    textAlign: 'left'
  }

  activeEditingDoc.value.elements.push(newTableEl)
  selectedElementId.value = newTableEl.id
}

function addTableRow() {
  const table = selectedElement.value
  if (!table?.tableData) return
  const cols = table.tableData.headers.length
  const rowCount = table.tableData.rows.length + 1
  if (table.height) table.height += table.height / rowCount
  table.tableData.rows.push(Array(cols).fill(''))
}

function addTableColumn() {
  if (!selectedElement.value?.tableData) return
  const colNum = selectedElement.value.tableData.headers.length + 1
  selectedElement.value.tableData.headers.push(`หัวข้อ ${colNum}`)
  for (const row of selectedElement.value.tableData.rows) {
    row.push('')
  }
}

function removeTableRow(idx: number) {
  const table = selectedElement.value
  if (!table?.tableData) return
  const rowCount = table.tableData.rows.length + 1
  if (table.height && rowCount > 1) table.height -= table.height / rowCount
  table.tableData.rows.splice(idx, 1)
}

// Text & Variable elements addition
function addVariableElement(vKey: string, vTag: string) {
  if (!activeEditingDoc.value) return
  const newEl: CanvasElement = {
    id: `el-var-${Date.now()}`,
    type: 'variable',
    variableKey: vKey,
    content: vTag,
    x: 100,
    y: 200,
    width: 400,
    fontSize: 14,
    fontFamily: 'Prompt, sans-serif',
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'left'
  }
  activeEditingDoc.value.elements.push(newEl)
  selectedElementId.value = newEl.id
  const added = activeEditingDoc.value.elements.at(-1)
  if (added) fitVariableToContent(added)
}

function addTextElement(type: 'heading' | 'subheading' | 'body') {
  if (!activeEditingDoc.value) return
  const newEl: CanvasElement = {
    id: `el-txt-${Date.now()}`,
    type: 'text',
    content:
      type === 'heading'
        ? 'หัวข้อเอกสาร (Heading)'
        : type === 'subheading'
          ? 'หัวข้อย่อย (Subheading)'
          : 'ข้อความรายละเอียดเพิ่มเติมพิมพ์ที่นี่...',
    x: 100,
    y: 220,
    width: type === 'heading' ? 600 : 400,
    fontSize: type === 'heading' ? 24 : type === 'subheading' ? 16 : 12,
    fontFamily:
      type === 'heading' ? 'Prompt, sans-serif' : 'Sarabun, sans-serif',
    fontWeight: type === 'heading' ? 'bold' : 'normal',
    color: '#0f172a',
    textAlign: 'left'
  }
  activeEditingDoc.value.elements.push(newEl)
  selectedElementId.value = newEl.id
}

function duplicateSelectedElement() {
  const doc = activeEditingDoc.value
  if (!doc) return
  const page = getDocumentCanvasSize(doc)
  const copies = doc.elements
    .filter((el) => selectedElementIds.value.includes(el.id))
    .map((el, index): CanvasElement =>
      normalizeCanvasElement(
        {
          ...(JSON.parse(JSON.stringify(el)) as CanvasElement),
          id: `el-copy-${Date.now()}-${index}`,
          x: el.x + 20,
          y: el.y + 20
        },
        page
      )
    )
  doc.elements.push(...copies)
  selectedElementIds.value = copies.map((copy) => copy.id)
}

function deleteSelectedElement() {
  if (!activeEditingDoc.value) return
  activeEditingDoc.value.elements = activeEditingDoc.value.elements.filter(
    (el) => !selectedElementIds.value.includes(el.id)
  )
  selectedElementIds.value = []
}

function addEmblemElement(assetKey?: string): void {
  const doc = activeEditingDoc.value
  if (!doc) return
  const el: CanvasElement = {
    id: `el-emblem-${Date.now()}`,
    type: 'emblem',
    content: 'MFU-CREST',
    x: Math.round((getDocumentCanvasSize(doc).width - 74) / 2),
    y: 50,
    width: 74,
    height: 74,
    fontSize: 14,
    fontWeight: 'normal',
    color: '#b45309',
    textAlign: 'center',
    ...(assetKey ? { assetKey } : {})
  }
  doc.elements.push(el)
  selectedElementId.value = el.id
}

function addSignatureElement(assetKey?: string): void {
  const doc = activeEditingDoc.value
  if (!doc) return
  const el: CanvasElement = {
    id: `el-sig-${Date.now()}`,
    type: 'signature',
    content: 'DUAL_SIGNATURES',
    x: 60,
    y: Math.max(0, getDocumentCanvasSize(doc).height - 260),
    width: Math.min(674, getDocumentCanvasSize(doc).width - 120),
    height: 90,
    fontSize: 11,
    fontFamily: 'Sarabun, sans-serif',
    fontWeight: 'normal',
    color: '#0f172a',
    textAlign: 'center',
    ...(assetKey ? { assetKeys: [assetKey, ''] } : {})
  }
  doc.elements.push(el)
  selectedElementId.value = el.id
}

// =========================================================================
// UNDO / REDO — whole-design snapshots; a drag settles into one step.
// =========================================================================
const historyPast = ref<string[]>([])
const historyFuture = ref<string[]>([])
let historyBase: string | null = null
let historyTimer: ReturnType<typeof setTimeout> | undefined
const HISTORY_LIMIT = 100

function studioSnapshotOf(doc: DocumentTemplateItem): string {
  return JSON.stringify({
    elements: doc.elements,
    backgroundType: doc.backgroundType,
    backgroundAssetKey: doc.backgroundAssetKey ?? null,
    bgOpacity: doc.bgOpacity,
    fontAssetKeys: doc.fontAssetKeys ?? []
  })
}
const studioSnapshot = computed(() =>
  activeEditingDoc.value && isCanvaStudioOpen.value
    ? studioSnapshotOf(activeEditingDoc.value)
    : null
)
function commitHistory(): void {
  clearTimeout(historyTimer)
  const current = studioSnapshot.value
  if (current && historyBase !== null && current !== historyBase) {
    historyPast.value.push(historyBase)
    if (historyPast.value.length > HISTORY_LIMIT) historyPast.value.shift()
    historyFuture.value = []
  }
  historyBase = current
}
watch(isCanvaStudioOpen, () => {
  clearTimeout(historyTimer)
  historyPast.value = []
  historyFuture.value = []
  historyBase = studioSnapshot.value
})
watch(studioSnapshot, (next) => {
  if (next === null || historyBase === null) {
    historyBase = next
    return
  }
  clearTimeout(historyTimer)
  if (next === historyBase) return
  historyTimer = setTimeout(commitHistory, 350)
})
function applyStudioSnapshot(snapshot: string): void {
  const doc = activeEditingDoc.value
  if (!doc) return
  const data = JSON.parse(snapshot) as {
    elements: CanvasElement[]
    backgroundType: DocumentTemplateItem['backgroundType']
    backgroundAssetKey: string | null
    bgOpacity: number
    fontAssetKeys: string[]
  }
  historyBase = snapshot
  doc.elements = data.elements
  doc.backgroundType = data.backgroundType
  if (data.backgroundAssetKey) doc.backgroundAssetKey = data.backgroundAssetKey
  else delete doc.backgroundAssetKey
  doc.bgOpacity = data.bgOpacity
  doc.fontAssetKeys = data.fontAssetKeys
  const ids = new Set(data.elements.map((el) => el.id))
  selectedElementIds.value = selectedElementIds.value.filter((id) =>
    ids.has(id)
  )
}
function undoStudio(): void {
  commitHistory()
  const previous = historyPast.value.pop()
  if (previous === undefined || historyBase === null) return
  historyFuture.value.push(historyBase)
  applyStudioSnapshot(previous)
}
function redoStudio(): void {
  commitHistory()
  const next = historyFuture.value.pop()
  if (next === undefined || historyBase === null) return
  historyPast.value.push(historyBase)
  applyStudioSnapshot(next)
}

// =========================================================================
// CLIPBOARD (in-designer only; nothing touches the system clipboard)
// =========================================================================
const studioClipboard = ref<CanvasElement[]>([])
let pasteCount = 0
function copySelection(): void {
  const doc = activeEditingDoc.value
  if (!doc) return
  const picked = doc.elements.filter((el) =>
    selectedElementIds.value.includes(el.id)
  )
  if (picked.length === 0) return
  studioClipboard.value = picked.map((el) => structuredClone(toRaw(el)))
  pasteCount = 0
}
function cutSelection(): void {
  copySelection()
  deleteSelectedElement()
}
function pasteClipboard(): void {
  const doc = activeEditingDoc.value
  if (!doc || studioClipboard.value.length === 0) return
  pasteCount += 1
  const page = getDocumentCanvasSize(doc)
  const stamp = Date.now()
  const copies = studioClipboard.value.map((el, index) =>
    normalizeCanvasElement(
      {
        ...structuredClone(toRaw(el)),
        id: `el-copy-${stamp}-${index}`,
        x: el.x + 20 * pasteCount,
        y: el.y + 20 * pasteCount
      },
      page
    )
  )
  doc.elements.push(...copies)
  selectedElementIds.value = copies.map((copy) => copy.id)
}

// =========================================================================
// ZOOM
// =========================================================================
const MIN_ZOOM = 0.25
const MAX_ZOOM = 2
function setZoom(value: number): void {
  canvasScale.value =
    Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)) * 100) / 100
}
function zoomIn(): void {
  setZoom(canvasScale.value + 0.1)
}
function zoomOut(): void {
  setZoom(canvasScale.value - 0.1)
}
function zoomToFit(): void {
  const box = canvasScrollEl.value
  if (!box || box.clientWidth === 0) return
  setZoom(
    Math.min(
      (box.clientWidth - 48) / studioCanvasWidth.value,
      (box.clientHeight - 96) / studioCanvasHeight.value
    )
  )
}
function handleCanvasWheel(e: WheelEvent): void {
  if (!e.ctrlKey && !e.metaKey) return
  e.preventDefault()
  setZoom(canvasScale.value + (e.deltaY < 0 ? 0.05 : -0.05))
}

// =========================================================================
// LAYERS
// =========================================================================
function moveLayer(id: string, to: 'front' | 'forward' | 'backward' | 'back') {
  const els = activeEditingDoc.value?.elements
  if (!els) return
  const idx = els.findIndex((el) => el.id === id)
  if (idx === -1) return
  const target =
    to === 'front'
      ? els.length - 1
      : to === 'back'
        ? 0
        : to === 'forward'
          ? Math.min(els.length - 1, idx + 1)
          : Math.max(0, idx - 1)
  if (target === idx) return
  const [item] = els.splice(idx, 1)
  if (item) els.splice(target, 0, item)
}
// Topmost first, as Canva lists layers.
const layerList = computed(() =>
  [...(activeEditingDoc.value?.elements ?? [])].reverse()
)
function layerIcon(el: CanvasElement): string {
  if (el.type === 'custom_table' || el.type === 'table') return 'i-lucide-table'
  if (el.type === 'emblem') return 'i-lucide-image'
  if (el.type === 'signature') return 'i-lucide-pen-line'
  if (el.type === 'variable') return 'i-lucide-braces'
  if (el.type === 'shape' || el.type === 'divider') return 'i-lucide-square'
  return 'i-lucide-type'
}
function selectLayer(e: MouseEvent, id: string): void {
  if (e.shiftKey || e.ctrlKey || e.metaKey) {
    selectedElementIds.value = selectedElementIds.value.includes(id)
      ? selectedElementIds.value.filter((item) => item !== id)
      : [...selectedElementIds.value, id]
    return
  }
  selectedElementIds.value = [id]
}

// =========================================================================
// STYLE SHORTCUTS
// =========================================================================
const TEXT_STYLED_TYPES = new Set([
  'text',
  'variable',
  'heading',
  'badge',
  'shape',
  'custom_table'
])
function selectedStyledElements(): CanvasElement[] {
  return (activeEditingDoc.value?.elements ?? []).filter(
    (el) =>
      selectedElementIds.value.includes(el.id) && TEXT_STYLED_TYPES.has(el.type)
  )
}
function toggleTextStyle(style: 'bold' | 'italic' | 'underline'): void {
  const targets = selectedStyledElements()
  if (targets.length === 0) return
  const first = targets[0]!
  if (style === 'bold') {
    const next = first.fontWeight === 'bold' ? 'normal' : 'bold'
    for (const el of targets) el.fontWeight = next
  } else if (style === 'italic') {
    const next = first.fontStyle === 'italic' ? 'normal' : 'italic'
    for (const el of targets) el.fontStyle = next
  } else {
    const next = first.textDecoration === 'underline' ? 'none' : 'underline'
    for (const el of targets) el.textDecoration = next
  }
}
function stepFontSize(delta: number): void {
  for (const el of selectedStyledElements()) {
    el.fontSize = Math.min(72, Math.max(8, Math.round(el.fontSize + delta)))
  }
}

// =========================================================================
// DRAG FROM THE SIDE PANEL ONTO THE PAGE
// =========================================================================
type PaletteItem =
  | {
      readonly kind: 'text'
      readonly variant: 'heading' | 'subheading' | 'body'
    }
  | { readonly kind: 'variable'; readonly key: string; readonly tag: string }
  | {
      readonly kind: 'shape'
      readonly shape:
        'rectangle' | 'rounded' | 'circle' | 'line' | 'star' | 'banner'
    }
  | {
      readonly kind: 'table'
      readonly preset: 'competency' | 'hours_log' | 'blank_3x3'
    }
  | { readonly kind: 'emblem'; readonly assetKey?: string }
  | { readonly kind: 'signature'; readonly assetKey?: string }
const PALETTE_MIME = 'application/x-studio-item'

function insertPaletteItem(item: PaletteItem): void {
  if (item.kind === 'text') addTextElement(item.variant)
  else if (item.kind === 'variable') addVariableElement(item.key, item.tag)
  else if (item.kind === 'shape') addShape(item.shape)
  else if (item.kind === 'table') addCustomTable(item.preset)
  else if (item.kind === 'emblem') addEmblemElement(item.assetKey)
  else addSignatureElement(item.assetKey)
  // On a phone the panel covers the page, so show the result.
  if (import.meta.client && window.innerWidth < 1024)
    studioPanel.value = 'canvas'
}
function startPaletteDrag(e: DragEvent, item: PaletteItem): void {
  if (!e.dataTransfer) return
  e.dataTransfer.setData(PALETTE_MIME, JSON.stringify(item))
  e.dataTransfer.effectAllowed = 'copy'
}
const isPaperDropTarget = ref(false)
function handlePaperDragOver(e: DragEvent): void {
  const types = e.dataTransfer?.types ?? []
  if (!types.includes(PALETTE_MIME) && !types.includes('Files')) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
  isPaperDropTarget.value = true
}
function handlePaperDrop(e: DragEvent): void {
  isPaperDropTarget.value = false
  const doc = activeEditingDoc.value
  const transfer = e.dataTransfer
  if (!doc || !transfer) return
  e.preventDefault()
  const file = transfer.files?.[0]
  if (file) {
    queueStudioUpload(file)
    return
  }
  const raw = transfer.getData(PALETTE_MIME)
  if (!raw) return
  const item = JSON.parse(raw) as PaletteItem
  const paper = e.currentTarget as HTMLElement
  const bounds = paper.getBoundingClientRect()
  const scale = canvasScale.value || 1
  const at = {
    x: (e.clientX - bounds.left) / scale,
    y: (e.clientY - bounds.top) / scale
  }
  insertPaletteItem(item)
  const el = doc.elements.at(-1)
  if (!el) return
  const page = getDocumentCanvasSize(doc)
  const rect = elementRect(el)
  el.x = Math.round(
    Math.max(0, Math.min(page.width - rect.width, at.x - rect.width / 2))
  )
  el.y = Math.round(
    Math.max(0, Math.min(page.height - rect.height, at.y - rect.height / 2))
  )
}

// =========================================================================
// RIGHT-CLICK MENU
// =========================================================================
const contextMenu = ref<{ x: number; y: number } | null>(null)
function openContextMenu(e: MouseEvent, el?: CanvasElement): void {
  e.preventDefault()
  e.stopPropagation()
  if (el && !selectedElementIds.value.includes(el.id)) {
    selectedElementIds.value = [el.id]
  }
  contextMenu.value = {
    x: Math.min(e.clientX, window.innerWidth - 232),
    y: Math.min(e.clientY, window.innerHeight - 380)
  }
}
function runContextAction(action: () => void): void {
  contextMenu.value = null
  action()
}
function editSelectedContent(): void {
  studioPanel.value = 'properties'
  void nextTick(() => contentTextareaEl.value?.focus())
}

// =========================================================================
// UPLOADS (images, signatures and backgrounds)
// =========================================================================
type StudioUploadKind = 'emblem' | 'signature' | 'background'
const uploadKind = ref<StudioUploadKind>('emblem')
const pendingUploadFile = ref<File | null>(null)
const pendingUploadPreview = ref<string | null>(null)
const isUploadDropActive = ref(false)
const uploadLibraryFilter = ref<'emblem' | 'signature'>('emblem')
const assetPreviews = ref<Record<string, string>>({})
const loadingPreviews = new Set<string>()

// Files are resized and converted to PNG before upload (the API allows 8 MB);
// refuse very large originals up front so the browser does not stall.
const MAX_RAW_UPLOAD_BYTES = 20 * 1024 * 1024
function queueStudioUpload(file: File): void {
  if (!file.type.startsWith('image/')) {
    toast.add({
      title: t('documents.uploadImagesOnly'),
      description: `${t('documents.uploadNotAnImage', { p0: file.name })}\nCode: UPLOAD_NOT_AN_IMAGE`,
      color: 'error',
      icon: 'i-lucide-bug',
      ui: { description: 'whitespace-pre-line' }
    })
    return
  }
  if (file.size > MAX_RAW_UPLOAD_BYTES) {
    toast.add({
      title: t('documents.imageDetailsAreIncomplete'),
      description: `${t('documents.uploadFileTooLarge', {
        p0: (file.size / 1024 / 1024).toFixed(1),
        p1: MAX_RAW_UPLOAD_BYTES / 1024 / 1024
      })}\nCode: UPLOAD_FILE_TOO_LARGE`,
      color: 'error',
      icon: 'i-lucide-bug',
      ui: { description: 'whitespace-pre-line' }
    })
    return
  }
  if (pendingUploadPreview.value)
    URL.revokeObjectURL(pendingUploadPreview.value)
  pendingUploadFile.value = file
  pendingUploadPreview.value = URL.createObjectURL(file)
  canvaSidebarTab.value = 'uploads'
  studioPanel.value = 'tools'
}
function clearPendingUpload(): void {
  if (pendingUploadPreview.value)
    URL.revokeObjectURL(pendingUploadPreview.value)
  pendingUploadFile.value = null
  pendingUploadPreview.value = null
}
function handleUploadInput(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) queueStudioUpload(file)
}
function handleUploadDrop(e: DragEvent): void {
  isUploadDropActive.value = false
  const file = e.dataTransfer?.files?.[0]
  if (file) queueStudioUpload(file)
}
const libraryAssets = computed(() =>
  availableImageAssets.value.filter(
    (asset) => asset.assetType === uploadLibraryFilter.value
  )
)
async function loadAssetPreview(key: string): Promise<void> {
  if (assetPreviews.value[key] || loadingPreviews.has(key)) return
  loadingPreviews.add(key)
  try {
    const { dataUrl } = await api<{ readonly dataUrl: string }>(
      '/document-assets/preview',
      { query: { key } }
    )
    assetPreviews.value = { ...assetPreviews.value, [key]: dataUrl }
  } catch {
    // The tile keeps its file-name placeholder.
  } finally {
    loadingPreviews.delete(key)
  }
}
watch(
  () => [
    ...libraryAssets.value.map((asset) => asset.key),
    ...(activeEditingDoc.value?.elements ?? []).flatMap((el) =>
      el.type === 'emblem'
        ? [el.assetKey ?? '']
        : el.type === 'signature'
          ? [...(el.assetKeys ?? [])]
          : []
    )
  ],
  (keys) => {
    if (!isCanvaStudioOpen.value) return
    for (const key of keys) if (key) void loadAssetPreview(key)
  }
)
function useLibraryAsset(asset: DocumentAssetApiItem): void {
  const selected = selectedElement.value
  if (asset.assetType === 'emblem') {
    if (selected?.type === 'emblem') selected.assetKey = asset.key
    else addEmblemElement(asset.key)
    return
  }
  if (selected?.type === 'signature') {
    const keys = selected.assetKeys ?? []
    setSignatureAssetKey(keys[0] ? 1 : 0, asset.key)
  } else {
    addSignatureElement(asset.key)
  }
}

async function uploadStudioImage(): Promise<void> {
  if (!canManageDocumentTemplates.value) return
  const file = pendingUploadFile.value
  const rightsBasis =
    imageRightsBasis.value.trim() || t('documents.defaultRightsBasis')
  if (!file || !imageRightsConfirmed.value) {
    toast.add({
      title: t('documents.imageDetailsAreIncomplete'),
      description: t('documents.chooseAPngGiveItsLicence'),
      color: 'warning'
    })
    return
  }
  const kind = uploadKind.value
  isUploadingImageAsset.value = true
  try {
    const png = await backgroundFileToPng(file)
    if (png.size === 0 || png.size > 8 * 1024 * 1024) {
      throw new Error(t('documents.imagesMustBe8MbOr'))
    }
    const form = new FormData()
    form.append('file', png)
    form.append('assetType', kind)
    form.append('rightsBasis', rightsBasis)
    form.append('rightsConfirmed', 'true')
    const asset = await api<DocumentAssetApiItem>('/document-assets', {
      method: 'POST',
      body: form
    })
    const previewUrl = URL.createObjectURL(png)
    if (kind === 'background') {
      if (activeEditingDoc.value) {
        activeEditingDoc.value.backgroundAssetKey = asset.key
        activeEditingDoc.value.backgroundType = 'custom'
        activeEditingDoc.value.customBgUrl = previewUrl
      }
    } else {
      assetPreviews.value = { ...assetPreviews.value, [asset.key]: previewUrl }
      availableImageAssets.value = [
        asset,
        ...availableImageAssets.value.filter((item) => item.key !== asset.key)
      ]
      uploadLibraryFilter.value = kind
      useLibraryAsset(asset)
    }
    clearPendingUpload()
    toast.add({
      title:
        kind === 'background'
          ? t('documents.backgroundUploaded')
          : t('documents.imageRegistered'),
      description: t('documents.saveTheDraftToKeepThis'),
      color: 'success'
    })
  } catch (error: unknown) {
    showTemplateApiError(error)
  } finally {
    isUploadingImageAsset.value = false
  }
}

// =========================================================================
// CANVAS GEOMETRY, GUIDES AND SELECTION
// =========================================================================
function elementRect(el: CanvasElement): CanvasRect {
  // Auto-sized text has no stored size; offset sizes ignore the zoom transform.
  const node = import.meta.client
    ? document.querySelector<HTMLElement>(
        `[data-element-id="${CSS.escape(el.id)}"]`
      )
    : null
  return {
    x: el.x,
    y: el.y,
    width: el.width ?? node?.offsetWidth ?? 0,
    height: el.height ?? node?.offsetHeight ?? 0
  }
}

function elementLabel(el: CanvasElement | undefined): string {
  if (!el) return t('documents.element')
  if (el.type === 'table' || el.type === 'custom_table')
    return t('documents.table')
  if (el.type === 'signature') return t('documents.signature')
  if (el.type === 'emblem') return t('documents.emblem')
  const text = el.content.trim()
  if (!text) return t('documents.shape')
  return text.length > 24 ? `${text.slice(0, 24)}…` : text
}

// Decorative shapes are meant to sit behind content, so they never count as a clash.
function refreshOverlaps(): void {
  const doc = activeEditingDoc.value
  overlappingPairs.value = doc
    ? findOverlappingPairs(
        doc.elements
          .filter((el) => el.type !== 'shape' && el.type !== 'divider')
          .map((el) => ({ id: el.id, ...elementRect(el) }))
      )
    : []
}
watch(
  () => activeEditingDoc.value?.elements,
  () => {
    void nextTick(refreshOverlaps)
  },
  { deep: true }
)
function overlapLabel([first, second]: readonly [string, string]): string {
  const find = (id: string) =>
    activeEditingDoc.value?.elements.find((el) => el.id === id)
  return `${elementLabel(find(first))} ↔ ${elementLabel(find(second))}`
}

const textMeasureContext = import.meta.client
  ? document.createElement('canvas').getContext('2d')
  : null
// Free-text comments have no meaningful longest value to size against.
const FREE_TEXT_VARIABLES = new Set(['suggestion', 'evaluator_suggestion'])

function longestContentWidth(el: CanvasElement): number {
  if (!textMeasureContext) return 0
  textMeasureContext.font = `${el.fontStyle === 'italic' ? 'italic ' : ''}${el.fontWeight === 'normal' ? 400 : 700} ${el.fontSize}px ${el.fontFamily || 'Sarabun, sans-serif'}`
  const students = studentsData.value?.items ?? []
  const texts = students.length
    ? students.map((student) => {
        // "[ไม่พบ...]" stand-ins never reach a PDF, so they must not widen the box.
        const known = Object.entries(previewValuesFor(student)).map(
          ([key, value]) => [key, value.startsWith('[') ? '' : value] as const
        )
        return fillPlaceholders(el.content, Object.fromEntries(known))
      })
    : [renderElementContent(el.content)]
  const widest = Math.max(
    ...texts.map((text) => textMeasureContext.measureText(text).width)
  )
  // The PDF font's metrics differ slightly from the browser's; leave room for that.
  return Math.ceil(widest * 1.04) + 2 * (el.padding ?? 0)
}

function fitVariableToContent(el: CanvasElement): void {
  if (el.type !== 'variable' || !activeEditingDoc.value) return
  if (FREE_TEXT_VARIABLES.has(el.variableKey ?? '')) return
  const page = getDocumentCanvasSize(activeEditingDoc.value)
  const width = Math.min(page.width, Math.max(8, longestContentWidth(el)))
  el.width = width
  el.x = Math.min(el.x, page.width - width)
}
watch(
  () => {
    const el = selectedElement.value
    return el?.type === 'variable'
      ? `${el.id}|${el.content}|${el.fontSize}|${el.fontWeight}|${el.fontStyle}|${el.fontFamily}|${el.padding}`
      : ''
  },
  (next, previous) => {
    // Selecting another element is not an edit; only a change to this one refits.
    if (next.split('|')[0] !== previous.split('|')[0]) return
    if (selectedElement.value) fitVariableToContent(selectedElement.value)
  }
)

function canvasPage(): { width: number; height: number } {
  return { width: studioCanvasWidth.value, height: studioCanvasHeight.value }
}

let dragStart: {
  readonly mouseX: number
  readonly mouseY: number
  readonly rect: CanvasRect
  readonly origins: ReadonlyMap<string, { x: number; y: number }>
} | null = null

function handleElementMouseDown(e: MouseEvent, el: CanvasElement) {
  e.stopPropagation()
  if (e.shiftKey || e.ctrlKey || e.metaKey) {
    selectedElementIds.value = selectedElementIds.value.includes(el.id)
      ? selectedElementIds.value.filter((id) => id !== el.id)
      : [...selectedElementIds.value, el.id]
    return
  }
  if (!selectedElementIds.value.includes(el.id)) {
    selectedElementIds.value = [el.id]
  }
  const moving = (activeEditingDoc.value?.elements ?? []).filter((item) =>
    selectedElementIds.value.includes(item.id)
  )
  dragStart = {
    mouseX: e.clientX,
    mouseY: e.clientY,
    rect: boundingRect(moving.map(elementRect)),
    origins: new Map(moving.map((item) => [item.id, { x: item.x, y: item.y }]))
  }
  window.addEventListener('mousemove', handleWindowMouseMove)
  window.addEventListener('mouseup', handleWindowMouseUp)
}

function handleWindowMouseMove(e: MouseEvent) {
  const doc = activeEditingDoc.value
  if (!dragStart || !doc) return
  const scale = canvasScale.value || 1
  const page = canvasPage()
  const { rect, origins } = dragStart
  const clampX = (x: number) =>
    Math.max(0, Math.min(page.width - rect.width, x))
  const clampY = (y: number) =>
    Math.max(0, Math.min(page.height - rect.height, y))
  const moved = {
    ...rect,
    x: clampX(rect.x + (e.clientX - dragStart.mouseX) / scale),
    y: clampY(rect.y + (e.clientY - dragStart.mouseY) / scale)
  }
  const others = doc.elements
    .filter((el) => !origins.has(el.id))
    .map(elementRect)
  // Holding Alt places freely, without snapping to guides.
  const snap = e.altKey
    ? {
        dx: 0,
        dy: 0,
        guides: [],
        distances: measureDistances(moved, others)
      }
    : snapToGuides(moved, others, page)
  const finalX = Math.round(clampX(moved.x + snap.dx))
  const finalY = Math.round(clampY(moved.y + snap.dy))
  activeGuides.value = snap.guides
  activeDistances.value = snap.distances
  for (const el of doc.elements) {
    const origin = origins.get(el.id)
    if (!origin) continue
    el.x = origin.x + finalX - rect.x
    el.y = origin.y + finalY - rect.y
  }
}

function handleWindowMouseUp() {
  dragStart = null
  activeGuides.value = []
  activeDistances.value = []
  window.removeEventListener('mousemove', handleWindowMouseMove)
  window.removeEventListener('mouseup', handleWindowMouseUp)
}

const RESIZE_HANDLES: readonly {
  readonly id: ResizeHandle
  readonly className: string
}[] = [
  { id: 'nw', className: '-left-1 -top-1 cursor-nwse-resize' },
  { id: 'n', className: 'left-1/2 -top-1 -ml-1 cursor-ns-resize' },
  { id: 'ne', className: '-right-1 -top-1 cursor-nesw-resize' },
  { id: 'e', className: '-right-1 top-1/2 -mt-1 cursor-ew-resize' },
  { id: 'se', className: '-bottom-1 -right-1 cursor-nwse-resize' },
  { id: 's', className: '-bottom-1 left-1/2 -ml-1 cursor-ns-resize' },
  { id: 'sw', className: '-bottom-1 -left-1 cursor-nesw-resize' },
  { id: 'w', className: '-left-1 top-1/2 -mt-1 cursor-ew-resize' }
]

function minimumSize(el: CanvasElement): { width: number; height: number } {
  const lineHeight = el.fontSize * 1.25
  if (el.type === 'table' || el.type === 'custom_table') {
    // Below this the PDF renderer rejects the table layout.
    const rows = (el.tableData?.rows.length ?? 2) + 1
    return { width: 40, height: rows * (el.fontSize + 8) }
  }
  if (el.type === 'shape' || el.type === 'divider') {
    return { width: 1, height: 1 }
  }
  return {
    width:
      el.type === 'variable' && !FREE_TEXT_VARIABLES.has(el.variableKey ?? '')
        ? longestContentWidth(el)
        : 8,
    height: lineHeight
  }
}

function startElementResize(
  e: MouseEvent,
  el: CanvasElement,
  handle: ResizeHandle
): void {
  e.stopPropagation()
  e.preventDefault()
  const start = elementRect(el)
  const { clientX, clientY } = e
  const minimum = minimumSize(el)
  const page = canvasPage()
  const others = (activeEditingDoc.value?.elements ?? [])
    .filter((item) => item.id !== el.id)
    .map(elementRect)
  const onMove = (event: MouseEvent): void => {
    const scale = canvasScale.value || 1
    const next = resizeRect(
      start,
      handle,
      (event.clientX - clientX) / scale,
      (event.clientY - clientY) / scale,
      {
        pageWidth: page.width,
        pageHeight: page.height,
        minWidth: minimum.width,
        minHeight: minimum.height
      }
    )
    Object.assign(el, next)
    activeDistances.value = measureDistances(next, others)
  }
  const onUp = (): void => {
    activeDistances.value = []
    window.removeEventListener('mousemove', onMove)
    window.removeEventListener('mouseup', onUp)
  }
  window.addEventListener('mousemove', onMove)
  window.addEventListener('mouseup', onUp)
}

function handleCanvasMouseDown(e: MouseEvent): void {
  const paper = e.currentTarget
  if (!(paper instanceof HTMLElement) || e.button !== 0) return
  const additive = e.shiftKey || e.ctrlKey || e.metaKey
  const baseSelection = additive ? [...selectedElementIds.value] : []
  selectedElementIds.value = baseSelection
  const bounds = paper.getBoundingClientRect()
  const scale = canvasScale.value || 1
  const startX = (e.clientX - bounds.left) / scale
  const startY = (e.clientY - bounds.top) / scale
  const onMove = (event: MouseEvent): void => {
    const x = (event.clientX - bounds.left) / scale
    const y = (event.clientY - bounds.top) / scale
    const rect = {
      x: Math.min(startX, x),
      y: Math.min(startY, y),
      width: Math.abs(x - startX),
      height: Math.abs(y - startY)
    }
    marqueeRect.value = rect
    const inside = (activeEditingDoc.value?.elements ?? [])
      .filter((el) => rectsIntersect(rect, elementRect(el)))
      .map((el) => el.id)
    selectedElementIds.value = [...new Set([...baseSelection, ...inside])]
  }
  const onUp = (): void => {
    marqueeRect.value = null
    window.removeEventListener('mousemove', onMove)
    window.removeEventListener('mouseup', onUp)
  }
  window.addEventListener('mousemove', onMove)
  window.addEventListener('mouseup', onUp)
}

function handleStudioKeydown(e: KeyboardEvent): void {
  const doc = activeEditingDoc.value
  if (
    !isCanvaStudioOpen.value ||
    !doc ||
    studioConfirmation.value ||
    showShortcutHelp.value
  )
    return
  const mod = e.ctrlKey || e.metaKey
  const key = e.key.toLowerCase()
  // Save works everywhere, as in Canva, so typing never loses a draft.
  if (mod && key === 's') {
    e.preventDefault()
    if (
      canManageDocumentTemplates.value &&
      !isLoadingFontAssets.value &&
      !isUploadingFontAsset.value &&
      !isSavingTemplate.value &&
      !isPublishingTemplate.value
    )
      void saveStudioChanges()
    return
  }
  const target = e.target
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  ) {
    return
  }
  contextMenu.value = null
  if (mod) {
    const shortcut: Readonly<Record<string, () => void>> = {
      z: () => (e.shiftKey ? redoStudio() : undoStudio()),
      y: redoStudio,
      a: () => {
        selectedElementIds.value = doc.elements.map((el) => el.id)
      },
      c: copySelection,
      x: cutSelection,
      v: pasteClipboard,
      d: duplicateSelectedElement,
      b: () => toggleTextStyle('bold'),
      i: () => toggleTextStyle('italic'),
      u: () => toggleTextStyle('underline'),
      '=': zoomIn,
      '+': zoomIn,
      '-': zoomOut,
      '0': zoomToFit,
      '/': () => {
        showShortcutHelp.value = true
      }
    }
    const layer: Readonly<Record<string, 'forward' | 'backward'>> = {
      BracketRight: 'forward',
      BracketLeft: 'backward'
    }
    const direction = layer[e.code]
    if (direction) {
      e.preventDefault()
      const id = selectedElementId.value
      if (id)
        moveLayer(
          id,
          e.altKey ? (direction === 'forward' ? 'front' : 'back') : direction
        )
      return
    }
    const run = shortcut[key]
    if (run) {
      e.preventDefault()
      run()
    }
    return
  }
  if (e.altKey) return
  if (e.key === '?') {
    e.preventDefault()
    showShortcutHelp.value = true
    return
  }
  const quickAdd: Readonly<Record<string, () => void>> = {
    t: () => addTextElement('body'),
    r: () => addShape('rectangle'),
    c: () => addShape('circle'),
    l: () => addShape('line')
  }
  const add = !e.shiftKey ? quickAdd[key] : undefined
  if (add) {
    e.preventDefault()
    add()
    return
  }
  if (selectedElementIds.value.length === 0) return
  if (e.key === 'Enter') {
    e.preventDefault()
    editSelectedContent()
    return
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault()
    deleteSelectedElement()
    return
  }
  const step = e.shiftKey ? 10 : 1
  const delta: Readonly<Record<string, readonly [number, number]>> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step]
  }
  const move = delta[e.key]
  if (!move) return
  e.preventDefault()
  const selected = doc.elements.filter((el) =>
    selectedElementIds.value.includes(el.id)
  )
  const rect = boundingRect(selected.map(elementRect))
  const page = canvasPage()
  const dx = Math.max(
    -rect.x,
    Math.min(page.width - rect.x - rect.width, move[0])
  )
  const dy = Math.max(
    -rect.y,
    Math.min(page.height - rect.y - rect.height, move[1])
  )
  for (const el of selected) {
    el.x += dx
    el.y += dy
  }
}
// Esc first clears menus and the selection; only an idle Esc closes the designer.
function handleStudioEscape(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || !isCanvaStudioOpen.value) return
  if (studioConfirmation.value || showShortcutHelp.value) return
  const consume = (): void => {
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  if (contextMenu.value || showDocSettings.value || showArrangeMenu.value) {
    consume()
    contextMenu.value = null
    showDocSettings.value = false
    showArrangeMenu.value = false
    return
  }
  const target = e.target
  if (
    target instanceof HTMLElement &&
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  ) {
    consume()
    target.blur()
    return
  }
  if (selectedElementIds.value.length > 0) {
    consume()
    selectedElementIds.value = []
  }
}
onMounted(() => {
  window.addEventListener('keydown', handleStudioKeydown)
  window.addEventListener('keydown', handleStudioEscape, true)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleStudioKeydown)
  window.removeEventListener('keydown', handleStudioEscape, true)
})

// Background Image Upload for Studio
const MAX_BACKGROUND_SIDE = 4096

async function loadBackgroundPreview(doc: DocumentTemplateItem): Promise<void> {
  const key = doc.backgroundAssetKey
  if (!key) return
  try {
    const { dataUrl } = await api<{ readonly dataUrl: string }>(
      '/document-assets/preview',
      { query: { key } }
    )
    if (activeEditingDoc.value?.backgroundAssetKey === key) {
      activeEditingDoc.value.customBgUrl = dataUrl
    }
  } catch {
    // The saved key still drives the PDF; only the designer preview is missing.
  }
}

// The PDF renderer embeds PNG only, so any browser-readable image is converted here.
async function backgroundFileToPng(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(
    1,
    MAX_BACKGROUND_SIDE / Math.max(bitmap.width, bitmap.height)
  )
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  )
  if (!blob) throw new Error(t('documents.couldNotConvertTheImagePlease'))
  return new File([blob], `${file.name.replace(/\.[^.]+$/u, '')}.png`, {
    type: 'image/png'
  })
}
</script>

<template>
  <div class="space-y-6">
    <UAlert
      color="warning"
      icon="i-lucide-shield-check"
      :title="$t('documents.templatesAreSavedAsDrafts')"
      :description="$t('documents.publishADraftThatPassesThe')"
      variant="soft"
    />

    <div
      v-if="templatesError"
      class="flex flex-col gap-2 sm:flex-row sm:items-center"
    >
      <UAlert
        class="flex-1"
        color="error"
        icon="i-lucide-circle-alert"
        :title="$t('documents.couldNotLoadTemplates')"
        :description="$t('documents.noSampleDataIsShownInstead')"
        variant="soft"
      />
      <UButton
        color="neutral"
        icon="i-lucide-refresh-cw"
        :label="$t('documents.reload')"
        :loading="templatesPending"
        @click="refreshTemplates()"
      />
    </div>

    <div
      v-if="referenceDataError"
      class="flex flex-col gap-2 sm:flex-row sm:items-center"
    >
      <UAlert
        class="flex-1"
        color="warning"
        icon="i-lucide-circle-alert"
        :title="$t('documents.someReferenceDataDidNotLoad')"
        :description="
          $t('documents.studentsSchoolsProgramsPlacementsOrOrganizations')
        "
        variant="soft"
      />
      <UButton
        color="neutral"
        icon="i-lucide-refresh-cw"
        :label="$t('documents.reloadReferenceData')"
        :loading="referenceDataPending"
        :disabled="referenceDataPending"
        @click="retryReferenceData"
      />
    </div>

    <!-- Top Action Header -->
    <div
      class="no-print flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ $t('documents.documentsAndTemplateDesigner') }}
        </h1>
        <p class="mt-1 text-sm text-muted">
          {{ $t('documents.arrangeComponentsShapesTablesTextAnd') }}
        </p>
      </div>

      <UButton
        v-if="canManageDocumentTemplates"
        color="primary"
        icon="i-lucide-plus"
        :label="$t('documents.createDocument')"
        size="lg"
        @click="openCreateChooser"
      />
    </div>

    <!-- Filters & Search Card -->
    <div
      class="no-print rounded-xl border border-default bg-default p-4 shadow-sm space-y-3"
    >
      <div class="flex flex-col gap-3 md:flex-row md:items-center">
        <!-- Search Input with Clear Button -->
        <div class="relative flex-1">
          <UInput
            v-model="searchQuery"
            class="w-full"
            icon="i-lucide-search"
            :placeholder="$t('documents.searchDocumentNameThaiEnglish')"
            size="md"
          >
            <template #trailing>
              <button
                v-if="searchQuery"
                type="button"
                class="text-muted hover:text-highlighted cursor-pointer p-0.5"
                :title="$t('documents.clearSearch')"
                @click="searchQuery = ''"
              >
                <UIcon name="i-lucide-x" class="size-4" />
              </button>
            </template>
          </UInput>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <div class="flex items-center gap-1.5">
            <label
              for="doc-type-filter"
              class="text-xs font-semibold text-muted whitespace-nowrap"
              >{{ $t('documents.type') }}</label
            >
            <SearchableSelect
              v-model="typeFilter"
              :options="docTypeOptions"
              :search-placeholder="$t('documents.searchTypes')"
              :aria-label="$t('documents.documentType')"
            />
          </div>

          <div class="flex items-center gap-1.5">
            <label class="text-xs font-semibold text-muted whitespace-nowrap">{{
              $t('documents.status')
            }}</label>
            <SearchableSelect
              v-model="statusFilter"
              :options="docStatusOptions"
              :search-placeholder="$t('documents.searchStatuses')"
              :aria-label="$t('documents.documentStatus')"
            />
          </div>
        </div>
      </div>

      <!-- Filter Summary & Reset Bar -->
      <div
        class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-default/70 text-xs text-muted"
      >
        <div class="flex items-center gap-2">
          <span
            class="inline-flex items-center gap-1.5 font-medium text-highlighted"
          >
            <UIcon name="i-lucide-filter" class="size-3.5 text-primary" />
            <span>{{ $t('documents.results') }}</span>
            <span class="font-bold text-primary">{{
              filteredDocuments.length
            }}</span>
            {{ $t('documents.items') }}
          </span>
          <span
            v-if="documents.length > filteredDocuments.length"
            class="text-muted"
          >
            {{ $t('documents.of') }} {{ documents.length }}
            {{ $t('documents.items2') }}
          </span>
        </div>

        <button
          v-if="hasActiveFilters"
          type="button"
          class="inline-flex items-center gap-1 font-medium text-primary hover:underline cursor-pointer"
          @click="resetFilters"
        >
          <UIcon name="i-lucide-rotate-ccw" class="size-3.5" />
          <span>{{ $t('documents.clearAllFilters') }}</span>
        </button>
      </div>

      <div
        class="flex flex-col gap-2 border-t border-dashed border-default/60 pt-2.5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="flex items-center gap-1.5">
          <UIcon name="i-lucide-info" class="size-4 text-primary shrink-0" />
          <span>
            {{ $t('documents.thisListShowsTheRealTemplate') }}
          </span>
        </div>
        <div class="flex flex-wrap items-center gap-3 text-[11px] font-mono">
          <span
            class="inline-flex items-center gap-1.5 rounded-md bg-rose-50 px-2 py-0.5 text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-400"
          >
            <span class="size-1.5 rounded-full bg-rose-500"></span>
            {{ $t('documents.activePdf') }}
            <strong
              >{{
                documents.filter(
                  (d) => d.docType === 'pdf' && d.status === 'active'
                ).length
              }}/1</strong
            >
          </span>
          <span
            class="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-0.5 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-400"
          >
            <span class="size-1.5 rounded-full bg-amber-500"></span>
            {{ $t('documents.activeCertificate') }}
            <strong
              >{{
                documents.filter(
                  (d) => d.docType === 'certificate' && d.status === 'active'
                ).length
              }}/1</strong
            >
          </span>
        </div>
      </div>
    </div>

    <!-- Documents Main Table -->
    <UCard :ui="{ body: 'p-0 sm:p-0' }" class="no-print">
      <div class="overflow-x-auto">
        <table class="data-table">
          <thead>
            <tr>
              <th class="w-36">{{ $t('documents.documentType') }}</th>
              <th>{{ $t('documents.documentName') }}</th>
              <th class="w-40">{{ $t('documents.background') }}</th>
              <th class="w-36">{{ $t('documents.created') }}</th>
              <th class="w-28 text-center">{{ $t('documents.status2') }}</th>
              <th
                class="w-24 text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-muted"
              >
                {{ $t('documents.actions') }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="templatesPending">
              <td colspan="6" class="py-12 text-center text-muted">
                <UIcon
                  name="i-lucide-loader-circle"
                  class="mx-auto mb-2 size-8 animate-spin text-primary"
                />
                <p class="font-medium">
                  {{ $t('documents.loadingTemplates') }}
                </p>
              </td>
            </tr>
            <tr v-else-if="filteredDocuments.length === 0">
              <td colspan="6" class="py-12 text-center text-muted">
                <UIcon
                  name="i-lucide-file-x"
                  class="mx-auto mb-2 size-8 text-muted"
                />
                <p class="font-medium">
                  {{ $t('documents.noDocumentsMatch') }}
                </p>
                <p class="text-xs">
                  {{ $t('documents.clickCreateDocumentAboveToOpen') }}
                </p>
              </td>
            </tr>

            <tr v-for="doc in paginatedDocuments" :key="doc.id">
              <!-- Column 1: รูปแบบเอกสาร -->
              <td>
                <div class="flex items-center gap-2.5">
                  <span
                    class="grid size-9 shrink-0 place-items-center rounded-lg"
                    :class="
                      doc.docType === 'pdf'
                        ? 'bg-rose-50 text-rose-600 ring-1 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:ring-rose-800'
                        : 'bg-amber-50 text-amber-600 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:ring-amber-800'
                    "
                  >
                    <UIcon
                      :name="
                        doc.docType === 'pdf'
                          ? 'i-lucide-file-text'
                          : 'i-lucide-award'
                      "
                      class="size-5"
                    />
                  </span>
                  <div>
                    <span class="block text-xs font-bold text-highlighted">
                      {{ doc.docType === 'pdf' ? 'PDF' : 'Certification' }}
                    </span>
                    <span class="block text-[11px] text-muted">
                      {{
                        doc.docType === 'pdf'
                          ? $t('documents.transcript')
                          : $t('documents.certificate')
                      }}
                    </span>
                  </div>
                </div>
              </td>

              <!-- Column 3: ชื่อเอกสาร -->
              <td>
                <div>
                  <button
                    v-if="canManageDocumentTemplates"
                    type="button"
                    class="text-left font-medium text-highlighted hover:underline hover:text-primary cursor-pointer transition-colors"
                    @click="openCanvaStudio(doc)"
                  >
                    {{ doc.nameTh }}
                  </button>
                  <p v-else class="font-medium text-highlighted">
                    {{ doc.nameTh }}
                  </p>
                  <p v-if="doc.nameEn" class="text-xs text-muted">
                    {{ doc.nameEn }}
                  </p>
                  <p
                    v-if="doc.description"
                    class="mt-0.5 line-clamp-1 text-[11px] text-muted/80"
                  >
                    {{ doc.description }}
                  </p>
                  <UBadge
                    v-if="doc.isLegacy"
                    class="mt-1"
                    color="warning"
                    :label="$t('documents.legacyReadOnly')"
                    size="xs"
                    variant="subtle"
                  />
                </div>
              </td>

              <!-- Column 4: พื้นหลังแม่แบบ -->
              <td>
                <div class="flex items-center gap-1.5 text-xs">
                  <span
                    class="size-2 rounded-full"
                    :class="{
                      'bg-amber-500': doc.backgroundType === 'watermark',
                      'bg-indigo-500':
                        doc.backgroundType === 'certificate_pattern',
                      'bg-emerald-500': doc.backgroundType === 'geometric',
                      'bg-purple-500': doc.backgroundType === 'custom',
                      'bg-slate-300 dark:bg-slate-700':
                        doc.backgroundType === 'none'
                    }"
                  ></span>
                  <span class="font-medium text-highlighted">
                    {{
                      doc.backgroundType === 'watermark'
                        ? $t('documents.mfuWatermark')
                        : doc.backgroundType === 'certificate_pattern'
                          ? $t('documents.certificatePattern')
                          : doc.backgroundType === 'geometric'
                            ? $t('documents.geometricPattern')
                            : doc.backgroundType === 'custom'
                              ? $t('documents.customImage')
                              : $t('documents.noBackground')
                    }}
                  </span>
                  <span
                    v-if="doc.backgroundType !== 'none'"
                    class="text-[10px] text-muted"
                  >
                    ({{ doc.bgOpacity }}%)
                  </span>
                </div>
              </td>

              <!-- Column 5: วันที่สร้าง -->
              <td class="text-xs text-muted">
                {{
                  new Date(doc.createdAt).toLocaleDateString(dateLocale, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric'
                  })
                }}
              </td>

              <!-- Column 6: Persisted template/version state -->
              <td class="text-center">
                <UBadge
                  :color="
                    isTemplateLive(doc)
                      ? 'success'
                      : doc.versionStatus === 'draft'
                        ? 'warning'
                        : 'neutral'
                  "
                  size="sm"
                  variant="subtle"
                >
                  {{
                    isTemplateLive(doc)
                      ? $t('documents.active')
                      : doc.versionStatus === 'draft'
                        ? $t('documents.draft')
                        : $t('documents.inactive')
                  }}
                </UBadge>
              </td>

              <!-- Column 7: การจัดการ -->
              <td
                class="text-right max-lg:sticky max-lg:right-0 max-lg:z-[1] max-lg:bg-default"
              >
                <div
                  v-if="canManageDocumentTemplates"
                  class="flex items-center justify-end gap-1"
                >
                  <UButton
                    color="neutral"
                    icon="i-lucide-layout-template"
                    size="xs"
                    :title="$t('documents.openInDesigner')"
                    variant="ghost"
                    class="hidden sm:inline-flex cursor-pointer"
                    @click="openCanvaStudio(doc)"
                  />
                  <UButton
                    color="error"
                    icon="i-lucide-trash-2"
                    size="xs"
                    :title="$t('documents.removeArchiveTemplate2')"
                    variant="ghost"
                    :disabled="isTemplateLive(doc)"
                    class="hidden sm:inline-flex cursor-pointer hover:bg-red-500/10 text-red-600 dark:text-red-400 disabled:opacity-30 disabled:pointer-events-none"
                    @click="openDeactivateDocumentModal(doc)"
                  />
                  <UDropdownMenu
                    :items="getDocMenuItems(doc)"
                    :content="{ align: 'end' }"
                  >
                    <UButton
                      :aria-label="$t('documents.documentActions')"
                      color="neutral"
                      icon="i-lucide-ellipsis-vertical"
                      size="sm"
                      variant="ghost"
                      :loading="isActivatingTemplate === doc.id"
                      class="!rounded-full size-8 p-0 flex items-center justify-center cursor-pointer hover:bg-muted/60"
                    />
                  </UDropdownMenu>
                </div>
                <span v-else class="text-xs text-muted">{{
                  $t('documents.published')
                }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <AppPagination
        v-model:page="page"
        v-model:page-size="pageSize"
        :total="filteredDocuments.length"
        :items-name="$t('documents.documents')"
      />
    </UCard>

    <!-- ================================================================= -->
    <!-- MODAL: SELECT DOCUMENT FORMAT (PDF VS CERTIFICATE)                -->
    <!-- ================================================================= -->
    <AppModal
      v-if="isFormatSelectModalOpen"
      :open="true"
      :title="$t('documents.chooseADocumentType')"
      :ui="{
        content:
          'w-[calc(100%-2rem)] max-w-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto'
      }"
      @update:open="
        ($event) => {
          if (!$event) {
            isFormatSelectModalOpen = false
          }
        }
      "
    >
      <div
        class="w-full max-w-2xl rounded-2xl border border-default bg-default p-6 shadow-2xl space-y-6"
        @click.stop
      >
        <div
          class="flex items-center justify-between border-b border-default pb-4"
        >
          <div>
            <h2 class="text-xl font-bold text-highlighted">
              {{ $t('documents.chooseADocumentType') }}
            </h2>
            <p class="text-xs text-muted mt-1">
              {{ $t('documents.chooseAStartingLayoutToOpen') }}
            </p>
          </div>
          <UButton
            :aria-label="$t('documents.close')"
            color="neutral"
            icon="i-lucide-x"
            size="sm"
            variant="ghost"
            @click="isFormatSelectModalOpen = false"
          />
        </div>

        <!-- 2 Format Cards -->
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <!-- Card 1: PDF Transcript -->
          <div
            class="group relative flex flex-col justify-between rounded-xl border-2 border-default bg-default p-5 transition-all hover:border-primary hover:bg-primary/5 cursor-pointer shadow-sm hover:shadow-md"
            @click="selectFormatAndOpenStudio('pdf')"
          >
            <div>
              <div class="flex items-center justify-between mb-3">
                <span
                  class="grid size-12 place-items-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-400"
                >
                  <UIcon name="i-lucide-file-text" class="size-6" />
                </span>
                <UBadge
                  color="primary"
                  :label="$t('documents.a4Portrait')"
                  size="xs"
                  variant="subtle"
                />
              </div>
              <h3
                class="text-base font-bold text-highlighted group-hover:text-primary transition-colors"
              >
                {{ $t('documents.createAPdf') }}
              </h3>
              <p class="text-xs font-medium text-muted mt-0.5">
                {{ $t('documents.internshipTranscript2') }}
              </p>
              <ul class="mt-4 space-y-2 text-xs text-muted">
                <li class="flex items-center gap-2">
                  <UIcon
                    name="i-lucide-check"
                    class="size-4 text-emerald-500 shrink-0"
                  />
                  <span>{{ $t('documents.officialMfuLetterhead') }}</span>
                </li>
                <li class="flex items-center gap-2">
                  <UIcon
                    name="i-lucide-check"
                    class="size-4 text-emerald-500 shrink-0"
                  />
                  <span>{{
                    $t('documents.studentAndOrganizationDetails')
                  }}</span>
                </li>
                <li class="flex items-center gap-2">
                  <UIcon
                    name="i-lucide-check"
                    class="size-4 text-emerald-500 shrink-0"
                  />
                  <span>{{ $t('documents.competencyScoreTable') }}</span>
                </li>
                <li class="flex items-center gap-2">
                  <UIcon
                    name="i-lucide-check"
                    class="size-4 text-emerald-500 shrink-0"
                  />
                  <span>{{
                    $t('documents.twoSignatureBoxesAndMfuWatermark')
                  }}</span>
                </li>
              </ul>
            </div>

            <div class="mt-6 pt-3 border-t border-default/60">
              <UButton
                block
                color="primary"
                icon="i-lucide-layout-template"
                :label="$t('documents.designAPdf')"
                @click.stop="selectFormatAndOpenStudio('pdf')"
              />
            </div>
          </div>

          <!-- Card 2: Certificate -->
          <div
            class="group relative flex flex-col justify-between rounded-xl border-2 border-default bg-default p-5 transition-all hover:border-amber-500 hover:bg-amber-500/5 cursor-pointer shadow-sm hover:shadow-md"
            @click="selectFormatAndOpenStudio('certificate')"
          >
            <div>
              <div class="flex items-center justify-between mb-3">
                <span
                  class="grid size-12 place-items-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-400"
                >
                  <UIcon name="i-lucide-award" class="size-6" />
                </span>
                <UBadge
                  color="warning"
                  :label="$t('documents.a4Landscape')"
                  size="xs"
                  variant="subtle"
                />
              </div>
              <h3
                class="text-base font-bold text-highlighted group-hover:text-amber-600 transition-colors"
              >
                {{ $t('documents.createACertificate') }}
              </h3>
              <p class="text-xs font-medium text-muted mt-0.5">
                ใบประกาศนียบัตรรับรองการฝึกงาน
              </p>
              <ul class="mt-4 space-y-2 text-xs text-muted">
                <li class="flex items-center gap-2">
                  <UIcon
                    name="i-lucide-check"
                    class="size-4 text-amber-500 shrink-0"
                  />
                  <span>{{ $t('documents.ornateGoldDoubleBorder') }}</span>
                </li>
                <li class="flex items-center gap-2">
                  <UIcon
                    name="i-lucide-check"
                    class="size-4 text-amber-500 shrink-0"
                  />
                  <span>{{ $t('documents.goldUniversityEmblem') }}</span>
                </li>
                <li class="flex items-center gap-2">
                  <UIcon
                    name="i-lucide-check"
                    class="size-4 text-amber-500 shrink-0"
                  />
                  <span>{{ $t('documents.internshipCertificationText') }}</span>
                </li>
                <li class="flex items-center gap-2">
                  <UIcon
                    name="i-lucide-check"
                    class="size-4 text-amber-500 shrink-0"
                  />
                  <span>{{ $t('documents.signatureLinesForTheDeanAnd') }}</span>
                </li>
              </ul>
            </div>

            <div class="mt-6 pt-3 border-t border-default/60">
              <UButton
                block
                color="warning"
                icon="i-lucide-award"
                :label="$t('documents.designACertificate')"
                @click.stop="selectFormatAndOpenStudio('certificate')"
              />
            </div>
          </div>
        </div>
      </div>
    </AppModal>

    <!-- ================================================================= -->
    <!-- CANVA-LIKE DOCUMENT DESIGNER STUDIO (FULL MODAL)                   -->
    <!-- ================================================================= -->
    <AppModal
      v-if="isCanvaStudioOpen && activeEditingDoc && canManageDocumentTemplates"
      :open="true"
      :title="$t('documents.documentTemplateDesigner')"
      fullscreen
      :ui="{
        content:
          'flex flex-col w-screen max-w-none min-w-0 h-dvh rounded-none overflow-hidden bg-default text-default'
      }"
      @update:open="
        ($event) => {
          if (!$event) requestCloseStudio()
        }
      "
    >
      <div
        v-if="isSavingTemplate || isPublishingTemplate"
        class="absolute inset-0 z-[100] flex items-center justify-center bg-default/75"
        role="status"
        aria-live="polite"
      >
        <div
          class="flex items-center gap-3 rounded-xl bg-default px-5 py-4 text-sm text-highlighted shadow-xl"
        >
          <UIcon name="i-lucide-loader-circle" class="size-5 animate-spin" />
          {{
            isPublishingTemplate
              ? $t('documents.checkingAndPublishing')
              : $t('documents.savingDraft')
          }}
        </div>
      </div>
      <!-- Studio top bar: file, history, zoom, preview, save -->
      <div
        class="no-print relative flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-default bg-default px-3 py-2"
      >
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <UButton
            color="neutral"
            icon="i-lucide-chevron-left"
            variant="ghost"
            size="sm"
            :disabled="
              isLoadingFontAssets ||
              isUploadingFontAsset ||
              isSavingTemplate ||
              isPublishingTemplate
            "
            :aria-label="$t('documents.closeTheDesignerAndGoBack')"
            @click="requestCloseStudio"
          >
            <span class="hidden xl:inline">{{
              $t('documents.backToDocuments')
            }}</span>
          </UButton>
          <input
            v-model="activeEditingDoc.nameTh"
            :disabled="!!activeEditingDoc.templateId"
            class="min-w-0 max-w-72 flex-1 truncate rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-bold text-highlighted hover:border-accented focus:border-primary focus:outline-none"
            :placeholder="$t('documents.templateName')"
            :aria-label="$t('documents.templateName')"
            :title="
              activeEditingDoc.templateId
                ? $t('documents.theTemplateNameIsFixedAfter')
                : $t('documents.clickToEditTheName')
            "
          />
          <UBadge
            :color="activeEditingDoc.docType === 'pdf' ? 'primary' : 'warning'"
            :label="
              activeEditingDoc.docType === 'pdf'
                ? $t('documents.a4Portrait')
                : $t('documents.a4Landscape')
            "
            size="sm"
            variant="soft"
            class="hidden shrink-0 sm:inline-flex"
          />
        </div>

        <div class="flex items-center gap-1">
          <UButton
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-lucide-undo-2"
            :disabled="historyPast.length === 0"
            :aria-label="$t('documents.undo')"
            :title="$t('documents.undo')"
            @click="undoStudio"
          />
          <UButton
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-lucide-redo-2"
            :disabled="historyFuture.length === 0"
            :aria-label="$t('documents.redo')"
            :title="$t('documents.redo')"
            @click="redoStudio"
          />
          <span class="mx-1 h-5 w-px bg-accented" aria-hidden="true"></span>
          <UButton
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-lucide-zoom-out"
            :disabled="canvasScale <= MIN_ZOOM"
            :aria-label="$t('documents.zoomOut')"
            :title="$t('documents.zoomOut')"
            @click="zoomOut"
          />
          <button
            type="button"
            class="min-w-14 rounded-md px-1.5 py-1 text-center font-mono text-xs font-semibold text-highlighted hover:bg-elevated"
            :aria-label="$t('documents.zoomFit')"
            :title="$t('documents.zoomFit')"
            @click="zoomToFit"
          >
            {{ Math.round(canvasScale * 100) }}%
          </button>
          <UButton
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-lucide-zoom-in"
            :disabled="canvasScale >= MAX_ZOOM"
            :aria-label="$t('documents.zoomIn')"
            :title="$t('documents.zoomIn')"
            @click="zoomIn"
          />
        </div>

        <div class="flex min-w-0 flex-wrap items-center gap-2">
          <div
            class="flex min-w-0 max-w-full items-center gap-1 rounded-lg bg-elevated p-1 text-xs"
          >
            <span class="hidden pl-1.5 text-muted 2xl:inline">{{
              $t('documents.previewStudent')
            }}</span>
            <select
              v-model="activeStudentId"
              :aria-label="$t('documents.previewStudent')"
              class="h-7 min-w-0 max-w-44 rounded border-none bg-default px-2 text-xs font-semibold text-highlighted focus:outline-none"
            >
              <option
                v-for="std in studentsData?.items"
                :key="std.id"
                :value="std.studentId"
              >
                {{ std.studentId }} - {{ std.name.th }}
              </option>
            </select>
            <button
              type="button"
              class="rounded px-2 py-1 font-semibold transition-colors"
              :class="
                livePreviewMode === 'real_data'
                  ? 'bg-success text-inverted shadow-sm'
                  : 'text-muted hover:text-highlighted'
              "
              @click="livePreviewMode = 'real_data'"
            >
              {{ $t('documents.realData') }}
            </button>
            <button
              type="button"
              class="rounded px-2 py-1 font-semibold transition-colors"
              :class="
                livePreviewMode === 'variables'
                  ? 'bg-primary text-inverted shadow-sm'
                  : 'text-muted hover:text-highlighted'
              "
              @click="livePreviewMode = 'variables'"
            >
              {{ $t('documents.variables') }}
            </button>
          </div>

          <UButton
            v-if="canManageDocumentTemplates"
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-settings-2"
            :aria-expanded="showDocSettings"
            @click="showDocSettings = !showDocSettings"
          >
            <span class="hidden md:inline">{{
              $t('documents.pdfFontSettings')
            }}</span>
            <span class="sr-only md:hidden">{{
              $t('documents.pdfFontSettings')
            }}</span>
            <span
              v-if="!selectedDocumentFontKey"
              class="size-2 rounded-full bg-warning"
              :title="$t('documents.fontMissing')"
            ></span>
          </UButton>
          <UButton
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-lucide-keyboard"
            :aria-label="$t('documents.keyboardShortcuts')"
            :title="$t('documents.keyboardShortcuts')"
            @click="showShortcutHelp = true"
          />

          <UButton
            v-if="
              canManageDocumentTemplates &&
              activeEditingDoc.templateId &&
              activeEditingDoc.versionId &&
              activeEditingDoc.versionStatus === 'draft' &&
              activeEditingDoc.templateStatus !== 'archived'
            "
            color="success"
            size="sm"
            icon="i-lucide-shield-check"
            :label="
              isPublishingTemplate
                ? $t('documents.publishing')
                : $t('documents.publishTemplate')
            "
            :loading="isPublishingTemplate"
            :disabled="
              isUploadingFontAsset ||
              isSavingTemplate ||
              isPublishingTemplate ||
              hasUnsavedChanges
            "
            :title="
              hasUnsavedChanges
                ? $t('documents.saveTheDraftBeforePublishing')
                : $t('documents.checkAndPublishTheSavedDraft')
            "
            @click="publishStudioDraft"
          />
          <UButton
            v-if="canManageDocumentTemplates"
            color="primary"
            size="sm"
            icon="i-lucide-save"
            :label="
              isSavingTemplate
                ? $t('documents.saving')
                : $t('documents.saveDraft')
            "
            :loading="isSavingTemplate"
            :disabled="
              isLoadingFontAssets ||
              isUploadingFontAsset ||
              isSavingTemplate ||
              isPublishingTemplate
            "
            :title="$t('documents.saveShortcut')"
            @click="saveStudioChanges"
          />
        </div>

        <!-- Font & PDF settings dropdown -->
        <template v-if="showDocSettings && canManageDocumentTemplates">
          <div
            class="fixed inset-0 z-40"
            aria-hidden="true"
            @click="showDocSettings = false"
          ></div>
          <div
            class="absolute right-3 top-full z-50 mt-1 w-[min(26rem,calc(100vw-1.5rem))] space-y-3 rounded-xl border border-default bg-default p-4 text-xs text-toned shadow-xl"
            role="dialog"
            :aria-label="$t('documents.pdfFontSettings')"
          >
            <div>
              <p class="text-sm font-semibold text-highlighted">
                {{ $t('documents.mainPdfFont') }}
              </p>
              <p class="text-muted">
                {{ $t('documents.chooseOneFileToRenderThe') }}
              </p>
            </div>
            <select
              v-model="selectedDocumentFontKey"
              :aria-label="$t('documents.chooseTheMainPdfFont')"
              class="h-9 w-full rounded-md border border-accented bg-elevated px-2 text-xs text-highlighted"
              :disabled="isLoadingFontAssets"
            >
              <option value="">{{ $t('documents.noUploadedFont') }}</option>
              <option
                v-if="selectedFontAssetUnavailable"
                :value="selectedDocumentFontKey"
              >
                {{ $t('documents.thePreviouslySelectedFileWasNot') }}
              </option>
              <option
                v-for="asset in availableFontAssets"
                :key="asset.key"
                :value="asset.key"
              >
                {{ asset.originalName }} ·
                {{ asset.fontFamily ?? $t('documents.familyNotConfirmed') }}
                ({{ Math.ceil(asset.size / 1024) }} KB)
              </option>
            </select>
            <div class="flex flex-wrap gap-2">
              <UButton
                size="xs"
                :loading="isUploadingFontAsset"
                :disabled="
                  isLoadingFontAssets ||
                  isUploadingFontAsset ||
                  isSavingTemplate ||
                  isPublishingTemplate
                "
                @click="useStandardDocumentFont"
                >{{ $t('documents.useTheStandardSarabunFont') }}</UButton
              >
              <UButton
                size="xs"
                variant="outline"
                :disabled="
                  isLoadingFontAssets ||
                  isUploadingFontAsset ||
                  isSavingTemplate ||
                  isPublishingTemplate
                "
                @click="
                  () => {
                    showDocSettings = false
                    prepareSupportedDocumentCopy()
                  }
                "
                >{{ $t('documents.prepareCopyForPdf') }}</UButton
              >
            </div>
            <p class="text-muted">
              {{ $t('documents.theChosenFontAppliesToAll') }}
            </p>
            <div class="space-y-2 border-t border-default pt-3">
              <label class="flex items-center gap-2">
                <span class="shrink-0">{{ $t('documents.ttfOtfFile') }}</span>
                <input
                  ref="selectedFontFileInput"
                  type="file"
                  accept=".ttf,.otf,font/ttf,font/otf"
                  class="min-w-0 flex-1 text-xs"
                  :disabled="isUploadingFontAsset"
                  @change="handleSelectedFontFileChange"
                />
              </label>
              <input
                v-model="fontRightsBasis"
                type="text"
                maxlength="1000"
                :aria-label="$t('documents.fontLicenceSource')"
                :placeholder="$t('documents.fontLicenceSourceEGThe')"
                class="h-8 w-full rounded-md border border-accented bg-elevated px-2 text-xs text-highlighted placeholder:text-dimmed"
                :disabled="isUploadingFontAsset"
              />
              <label class="flex items-center gap-1.5 text-warning">
                <input
                  v-model="fontRightsConfirmed"
                  type="checkbox"
                  class="accent-amber-500"
                  :disabled="isUploadingFontAsset"
                />
                {{ $t('documents.iMayUseThisFile') }}
              </label>
              <UButton
                size="xs"
                color="neutral"
                variant="outline"
                icon="i-lucide-upload"
                :label="
                  isUploadingFontAsset
                    ? $t('documents.uploading')
                    : $t('documents.uploadFont')
                "
                :loading="isUploadingFontAsset"
                :disabled="isUploadingFontAsset"
                @click="uploadSelectedFont"
              />
            </div>
          </div>
        </template>
      </div>

      <!-- Contextual toolbar: changes with the selection, as in Canva -->
      <div
        class="no-print relative min-h-12 shrink-0 flex-wrap items-center gap-2 border-b border-default bg-default px-3 py-1.5 text-xs"
        :class="studioPanel === 'properties' ? 'flex' : 'hidden lg:flex'"
      >
        <template v-if="selectedElement">
          <span
            class="flex max-w-40 items-center gap-1.5 truncate rounded-md bg-elevated px-2 py-1.5 font-semibold text-highlighted"
          >
            <UIcon
              :name="layerIcon(selectedElement)"
              class="size-3.5 shrink-0"
            />
            <span class="truncate">{{
              selectedElementIds.length > 1
                ? $t('documents.multiSelected', {
                    n: selectedElementIds.length
                  })
                : elementLabel(selectedElement)
            }}</span>
          </span>

          <template v-if="TEXT_STYLED_TYPES.has(selectedElement.type)">
            <select
              v-model="selectedElement.fontFamily"
              :aria-label="$t('documents.font')"
              class="h-8 max-w-36 rounded-md border border-default bg-default px-2 text-xs font-medium text-highlighted focus:outline-none"
            >
              <option
                v-for="font in fontFamilies"
                :key="font.value"
                :value="font.value"
              >
                {{ font.label }}
              </option>
            </select>
            <div class="flex items-center gap-1">
              <button
                type="button"
                class="grid size-8 place-items-center rounded-md border border-default text-toned hover:bg-elevated"
                :aria-label="
                  $t('documents.stepperDecrease', { p0: $t('documents.size') })
                "
                @click="stepFontSize(-1)"
              >
                <UIcon name="i-lucide-minus" class="size-3.5" />
              </button>
              <label class="sr-only" for="studio-font-size">{{
                $t('documents.size')
              }}</label>
              <input
                id="studio-font-size"
                v-model.number="selectedElement.fontSize"
                type="number"
                min="8"
                max="72"
                class="h-8 w-12 rounded-md border border-default bg-default text-center font-bold text-highlighted [appearance:textfield] focus:border-primary focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button
                type="button"
                class="grid size-8 place-items-center rounded-md border border-default text-toned hover:bg-elevated"
                :aria-label="
                  $t('documents.stepperIncrease', { p0: $t('documents.size') })
                "
                @click="stepFontSize(1)"
              >
                <UIcon name="i-lucide-plus" class="size-3.5" />
              </button>
            </div>
            <div
              class="flex items-center rounded-md border border-default p-0.5"
            >
              <button
                type="button"
                class="size-7 rounded font-bold"
                :class="
                  selectedElement.fontWeight === 'bold'
                    ? 'bg-primary/15 text-primary'
                    : 'text-toned hover:bg-elevated'
                "
                :aria-pressed="selectedElement.fontWeight === 'bold'"
                :title="$t('documents.scBold') + ' (Ctrl+B)'"
                @click="toggleTextStyle('bold')"
              >
                B
              </button>
              <button
                type="button"
                class="size-7 rounded italic"
                :class="
                  selectedElement.fontStyle === 'italic'
                    ? 'bg-primary/15 text-primary'
                    : 'text-toned hover:bg-elevated'
                "
                :aria-pressed="selectedElement.fontStyle === 'italic'"
                :title="$t('documents.scItalic') + ' (Ctrl+I)'"
                @click="toggleTextStyle('italic')"
              >
                I
              </button>
              <button
                type="button"
                class="size-7 rounded underline"
                :class="
                  selectedElement.textDecoration === 'underline'
                    ? 'bg-primary/15 text-primary'
                    : 'text-toned hover:bg-elevated'
                "
                :aria-pressed="selectedElement.textDecoration === 'underline'"
                :title="$t('documents.scUnderline') + ' (Ctrl+U)'"
                @click="toggleTextStyle('underline')"
              >
                U
              </button>
            </div>
            <label
              class="flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-default px-2"
              :title="$t('documents.textColor')"
            >
              <span class="font-bold text-highlighted">A</span>
              <input
                v-model="selectedElement.color"
                type="color"
                class="size-5 cursor-pointer rounded border-none bg-transparent"
                :aria-label="$t('documents.textColor')"
              />
            </label>
            <div
              class="flex items-center rounded-md border border-default p-0.5"
            >
              <button
                v-for="align in ['left', 'center', 'right'] as const"
                :key="align"
                type="button"
                class="grid size-7 place-items-center rounded"
                :class="
                  selectedElement.textAlign === align
                    ? 'bg-primary/15 text-primary'
                    : 'text-toned hover:bg-elevated'
                "
                :aria-pressed="selectedElement.textAlign === align"
                :aria-label="align"
                @click="selectedElement.textAlign = align"
              >
                <UIcon :name="`i-lucide-align-${align}`" class="size-3.5" />
              </button>
            </div>
          </template>
          <label
            v-if="
              selectedElement.type === 'shape' ||
              selectedElement.type === 'badge'
            "
            class="flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-default px-2"
          >
            <span class="text-muted">{{ $t('documents.background2') }}</span>
            <input
              v-model="selectedElement.bgColor"
              type="color"
              class="size-5 cursor-pointer rounded border-none bg-transparent"
            />
          </label>

          <div class="ml-auto flex items-center gap-1">
            <div class="relative">
              <UButton
                color="neutral"
                variant="outline"
                size="sm"
                icon="i-lucide-layers-2"
                :label="$t('documents.arrange')"
                :aria-expanded="showArrangeMenu"
                @click="showArrangeMenu = !showArrangeMenu"
              />
              <template v-if="showArrangeMenu">
                <div
                  class="fixed inset-0 z-40"
                  aria-hidden="true"
                  @click="showArrangeMenu = false"
                ></div>
                <div
                  class="absolute right-0 top-full z-50 mt-1 w-64 space-y-3 rounded-xl border border-default bg-default p-3 shadow-xl"
                >
                  <p class="font-semibold text-highlighted">
                    {{ $t('documents.layer') }}
                  </p>
                  <div class="grid grid-cols-2 gap-1.5">
                    <UButton
                      size="xs"
                      color="neutral"
                      variant="soft"
                      icon="i-lucide-arrow-up"
                      :label="$t('documents.bringForward')"
                      @click="bringForward"
                    />
                    <UButton
                      size="xs"
                      color="neutral"
                      variant="soft"
                      icon="i-lucide-arrow-down"
                      :label="$t('documents.sendBackward')"
                      @click="sendBackward"
                    />
                    <UButton
                      size="xs"
                      color="neutral"
                      variant="soft"
                      icon="i-lucide-arrow-up-to-line"
                      :label="$t('documents.bringToFront')"
                      @click="bringToFront"
                    />
                    <UButton
                      size="xs"
                      color="neutral"
                      variant="soft"
                      icon="i-lucide-arrow-down-to-line"
                      :label="$t('documents.sendToBack')"
                      @click="sendToBack"
                    />
                  </div>
                  <p class="font-semibold text-highlighted">
                    {{ $t('documents.alignOnPage') }}
                  </p>
                  <div class="grid grid-cols-2 gap-1.5">
                    <UButton
                      size="xs"
                      color="neutral"
                      variant="soft"
                      icon="i-lucide-align-center-horizontal"
                      :label="$t('documents.centerHorizontally')"
                      @click="centerHorizontally"
                    />
                    <UButton
                      size="xs"
                      color="neutral"
                      variant="soft"
                      icon="i-lucide-align-center-vertical"
                      :label="$t('documents.centerVertically')"
                      @click="centerVertically"
                    />
                  </div>
                  <p class="font-semibold text-highlighted">
                    {{ $t('documents.positionAndSize') }}
                  </p>
                  <div class="grid grid-cols-2 gap-2">
                    <StudioNumberStepper
                      v-model="selectedElement.x"
                      :label="$t('documents.xPx')"
                      :min="0"
                    />
                    <StudioNumberStepper
                      v-model="selectedElement.y"
                      :label="$t('documents.yPx')"
                      :min="0"
                    />
                  </div>
                </div>
              </template>
            </div>
            <UButton
              color="neutral"
              variant="ghost"
              size="sm"
              icon="i-lucide-copy-plus"
              :aria-label="$t('documents.duplicate')"
              :title="$t('documents.duplicate') + ' (Ctrl+D)'"
              @click="duplicateSelectedElement"
            />
            <UButton
              color="error"
              variant="ghost"
              size="sm"
              icon="i-lucide-trash-2"
              :aria-label="$t('documents.delete')"
              :title="$t('documents.delete') + ' (Delete)'"
              @click="deleteSelectedElement"
            />
          </div>
        </template>
        <template v-else>
          <span class="text-muted">{{ $t('documents.pageEmptyHint') }}</span>
          <UButton
            class="ml-auto"
            color="neutral"
            icon="i-lucide-crosshair"
            :label="$t('documents.centerGuides')"
            size="xs"
            :aria-pressed="showCenterGuides"
            :variant="showCenterGuides ? 'soft' : 'outline'"
            @click="showCenterGuides = !showCenterGuides"
          />
        </template>
      </div>

      <div
        v-if="overlappingPairs.length > 0"
        class="no-print flex shrink-0 flex-wrap items-center gap-2 border-b border-default bg-warning/10 px-4 py-1.5 text-xs text-warning"
        role="status"
      >
        <UIcon name="i-lucide-triangle-alert" class="size-4 shrink-0" />
        <span
          >{{ $t('documents.overlappingElements') }}
          {{ overlappingPairs.length }} {{ $t('documents.places') }}</span
        >
        <button
          v-for="pair in overlappingPairs.slice(0, 3)"
          :key="pair.join('|')"
          type="button"
          class="cursor-pointer underline underline-offset-2"
          @click="selectedElementIds = [...pair]"
        >
          {{ overlapLabel(pair) }}
        </button>
        <span v-if="overlappingPairs.length > 3"
          >{{ $t('documents.and') }} {{ overlappingPairs.length - 3 }}
          {{ $t('documents.more') }}</span
        >
      </div>

      <!-- Phone view switcher -->
      <div
        class="no-print flex shrink-0 gap-2 p-2 lg:hidden"
        :aria-label="$t('documents.documentTools')"
      >
        <UButton
          size="sm"
          :variant="studioPanel === 'canvas' ? 'solid' : 'outline'"
          @click="studioPanel = 'canvas'"
          >{{ $t('documents.documents') }}</UButton
        >
        <UButton
          size="sm"
          :variant="studioPanel === 'tools' ? 'solid' : 'outline'"
          @click="studioPanel = 'tools'"
          >{{ $t('documents.tools') }}</UButton
        >
        <UButton
          size="sm"
          :variant="studioPanel === 'properties' ? 'solid' : 'outline'"
          :disabled="!selectedElement"
          @click="studioPanel = 'properties'"
          >{{ $t('documents.properties') }}</UButton
        >
      </div>
      <div class="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <!-- Left icon rail + side panel -->
        <div
          class="no-print min-h-0 w-full min-w-0 shrink-0 flex-col border-r border-default bg-default lg:w-auto lg:flex-row"
          :class="studioPanel === 'tools' ? 'flex' : 'hidden lg:flex'"
        >
          <nav
            class="flex shrink-0 gap-1 overflow-x-auto border-b border-default p-1.5 lg:w-[76px] lg:flex-col lg:overflow-x-visible lg:border-r lg:border-b-0"
            :aria-label="$t('documents.documentTools')"
          >
            <button
              v-for="item in STUDIO_RAIL"
              :key="item.id"
              type="button"
              class="flex min-w-16 shrink-0 flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-colors"
              :class="
                canvaSidebarTab === item.id
                  ? 'bg-primary/10 text-primary'
                  : 'text-toned hover:bg-elevated hover:text-highlighted'
              "
              :aria-pressed="canvaSidebarTab === item.id"
              @click="toggleSidebarTab(item.id)"
            >
              <UIcon :name="item.icon" class="size-5" aria-hidden="true" />
              <span>{{ $t(item.labelKey) }}</span>
            </button>
          </nav>

          <div
            v-if="canvaSidebarTab"
            class="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 lg:w-80 lg:flex-none"
          >
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-bold text-highlighted">
                {{
                  $t(
                    STUDIO_RAIL.find((item) => item.id === canvaSidebarTab)
                      ?.labelKey ?? ''
                  )
                }}
              </h3>
              <UButton
                class="hidden lg:inline-flex"
                color="neutral"
                variant="ghost"
                size="xs"
                icon="i-lucide-chevrons-left"
                :aria-label="$t('documents.collapsePanel')"
                @click="canvaSidebarTab = null"
              />
            </div>
            <p
              v-if="
                canvaSidebarTab !== 'layers' && canvaSidebarTab !== 'uploads'
              "
              class="text-xs text-muted"
            >
              {{ $t('documents.dragOrClickHint') }}
            </p>

            <!-- TEXT -->
            <div v-if="canvaSidebarTab === 'text'" class="space-y-2">
              <UButton
                block
                icon="i-lucide-type"
                :label="$t('documents.addTextBox')"
                draggable="true"
                @dragstart="
                  startPaletteDrag($event, { kind: 'text', variant: 'body' })
                "
                @click="insertPaletteItem({ kind: 'text', variant: 'body' })"
              />
              <button
                v-for="variant in ['heading', 'subheading', 'body'] as const"
                :key="variant"
                type="button"
                draggable="true"
                class="w-full cursor-grab rounded-lg border border-default bg-elevated/60 p-3 text-left transition-colors hover:border-primary active:cursor-grabbing"
                @dragstart="startPaletteDrag($event, { kind: 'text', variant })"
                @click="insertPaletteItem({ kind: 'text', variant })"
              >
                <p
                  class="text-highlighted"
                  :class="
                    variant === 'heading'
                      ? 'font-prompt text-xl font-bold'
                      : variant === 'subheading'
                        ? 'font-prompt text-base font-semibold'
                        : 'font-sarabun text-sm'
                  "
                >
                  {{
                    variant === 'heading'
                      ? $t('documents.addHeading')
                      : variant === 'subheading'
                        ? $t('documents.addSubheading')
                        : $t('documents.addBodyText')
                  }}
                </p>
                <p class="text-xs text-muted">
                  {{
                    variant === 'heading'
                      ? $t('documents.forTheDocumentTitleOrMain')
                      : variant === 'subheading'
                        ? $t('documents.forSectionTitles')
                        : $t('documents.forDetailsDescriptionsOrFormalText')
                  }}
                </p>
              </button>
            </div>

            <!-- VARIABLES -->
            <div v-if="canvaSidebarTab === 'variables'" class="space-y-1.5">
              <p class="text-xs text-muted">
                {{ $t('documents.clickAVariableToInsertIt') }}
              </p>
              <button
                v-for="v in availableVariables"
                :key="v.key"
                type="button"
                draggable="true"
                class="flex w-full cursor-grab items-center justify-between gap-2 rounded-lg border border-default bg-elevated/60 px-3 py-2 text-left text-xs transition-colors hover:border-primary active:cursor-grabbing"
                @dragstart="
                  startPaletteDrag($event, {
                    kind: 'variable',
                    key: v.key,
                    tag: v.tag
                  })
                "
                @click="
                  insertPaletteItem({
                    kind: 'variable',
                    key: v.key,
                    tag: v.tag
                  })
                "
              >
                <span class="font-medium text-highlighted">{{ v.label }}</span>
                <span class="truncate font-mono text-[11px] text-warning">{{
                  v.tag
                }}</span>
              </button>
            </div>

            <!-- ELEMENTS: shapes, image frame, signatures -->
            <div v-if="canvaSidebarTab === 'shapes'" class="space-y-4">
              <div class="grid grid-cols-3 gap-2">
                <button
                  v-for="shape in [
                    { id: 'rectangle', labelKey: 'documents.rectangle' },
                    { id: 'rounded', labelKey: 'documents.roundedBox' },
                    { id: 'circle', labelKey: 'documents.circle' },
                    { id: 'line', labelKey: 'documents.divider' },
                    { id: 'banner', labelKey: 'documents.accentBanner' },
                    { id: 'star', labelKey: 'documents.star' }
                  ] as const"
                  :key="shape.id"
                  type="button"
                  draggable="true"
                  class="flex aspect-square cursor-grab flex-col items-center justify-center gap-1.5 rounded-lg border border-default bg-elevated/60 p-2 transition-colors hover:border-primary active:cursor-grabbing"
                  @dragstart="
                    startPaletteDrag($event, { kind: 'shape', shape: shape.id })
                  "
                  @click="insertPaletteItem({ kind: 'shape', shape: shape.id })"
                >
                  <span
                    v-if="shape.id === 'rectangle'"
                    class="size-8 border border-accented bg-accented/60"
                  ></span>
                  <span
                    v-else-if="shape.id === 'rounded'"
                    class="size-8 rounded-lg border border-accented bg-accented/60"
                  ></span>
                  <span
                    v-else-if="shape.id === 'circle'"
                    class="size-8 rounded-full border border-warning bg-warning/20"
                  ></span>
                  <span
                    v-else-if="shape.id === 'line'"
                    class="my-4 h-0.5 w-10 bg-accented"
                  ></span>
                  <span
                    v-else-if="shape.id === 'banner'"
                    class="my-2 h-4 w-10 rounded bg-primary/80"
                  ></span>
                  <span v-else class="text-2xl leading-8 text-warning">★</span>
                  <span
                    class="text-center text-[11px] leading-tight font-medium text-highlighted"
                    >{{ $t(shape.labelKey) }}</span
                  >
                </button>
              </div>
              <div class="space-y-2">
                <p class="text-xs font-semibold text-highlighted">
                  {{ $t('documents.imagesAndSignatures') }}
                </p>
                <button
                  type="button"
                  draggable="true"
                  class="flex w-full cursor-grab items-center gap-3 rounded-lg border border-default bg-elevated/60 p-2.5 text-left transition-colors hover:border-primary active:cursor-grabbing"
                  @dragstart="startPaletteDrag($event, { kind: 'emblem' })"
                  @click="insertPaletteItem({ kind: 'emblem' })"
                >
                  <span
                    class="grid size-10 shrink-0 place-items-center rounded bg-warning/15 text-warning"
                  >
                    <UIcon name="i-lucide-image" class="size-6" />
                  </span>
                  <span>
                    <span class="block text-xs font-bold text-highlighted">{{
                      $t('documents.imageElement')
                    }}</span>
                    <span class="block text-[11px] text-muted">{{
                      $t('documents.imageElementHint')
                    }}</span>
                  </span>
                </button>
                <button
                  type="button"
                  draggable="true"
                  class="flex w-full cursor-grab items-center gap-3 rounded-lg border border-default bg-elevated/60 p-2.5 text-left transition-colors hover:border-primary active:cursor-grabbing"
                  @dragstart="startPaletteDrag($event, { kind: 'signature' })"
                  @click="insertPaletteItem({ kind: 'signature' })"
                >
                  <span
                    class="grid size-10 shrink-0 place-items-center rounded bg-info/15 text-info"
                  >
                    <UIcon name="i-lucide-pen-line" class="size-6" />
                  </span>
                  <span>
                    <span class="block text-xs font-bold text-highlighted">{{
                      $t('documents.twoSignatureBoxes')
                    }}</span>
                    <span class="block text-[11px] text-muted">{{
                      $t('documents.supervisingAdvisorMentor')
                    }}</span>
                  </span>
                </button>
              </div>
            </div>

            <!-- TABLES -->
            <div v-if="canvaSidebarTab === 'tables'" class="space-y-2">
              <button
                v-for="preset in [
                  {
                    id: 'competency',
                    titleKey: 'documents.competencyScoreTable2',
                    hintKey: 'documents.n3ColumnsCompetencyCriteriaResult',
                    cols: 3
                  },
                  {
                    id: 'hours_log',
                    titleKey: 'documents.internshipTimesheet',
                    hintKey: 'documents.n5ColumnsNoDateActivityHours',
                    cols: 5
                  },
                  {
                    id: 'blank_3x3',
                    titleKey: 'documents.customTable3Columns',
                    hintKey: 'documents.addOrRemoveRowsAndEdit',
                    cols: 3
                  }
                ] as const"
                :key="preset.id"
                type="button"
                draggable="true"
                class="w-full cursor-grab rounded-lg border border-default bg-elevated/60 p-3 text-left transition-colors hover:border-primary active:cursor-grabbing"
                @dragstart="
                  startPaletteDrag($event, { kind: 'table', preset: preset.id })
                "
                @click="insertPaletteItem({ kind: 'table', preset: preset.id })"
              >
                <span
                  class="mb-2 grid gap-px overflow-hidden rounded border border-accented bg-accented"
                  :style="{
                    gridTemplateColumns: `repeat(${preset.cols}, minmax(0, 1fr))`
                  }"
                  aria-hidden="true"
                >
                  <span
                    v-for="cell in preset.cols * 3"
                    :key="cell"
                    class="h-3"
                    :class="
                      cell <= preset.cols ? 'bg-primary/25' : 'bg-default'
                    "
                  ></span>
                </span>
                <span class="block text-xs font-bold text-highlighted">{{
                  $t(preset.titleKey)
                }}</span>
                <span class="block text-[11px] text-muted">{{
                  $t(preset.hintKey)
                }}</span>
              </button>
            </div>

            <!-- UPLOADS -->
            <div v-if="canvaSidebarTab === 'uploads'" class="space-y-3">
              <template v-if="canManageDocumentTemplates">
                <label
                  v-if="!pendingUploadFile"
                  class="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-5 text-center transition-colors"
                  :class="
                    isUploadDropActive
                      ? 'border-primary bg-primary/10'
                      : 'border-accented hover:border-primary hover:bg-elevated/60'
                  "
                  @dragover.prevent="isUploadDropActive = true"
                  @dragleave="isUploadDropActive = false"
                  @drop.prevent="handleUploadDrop"
                >
                  <UIcon
                    name="i-lucide-cloud-upload"
                    class="size-8 text-primary"
                  />
                  <span class="text-sm font-semibold text-highlighted">{{
                    $t('documents.uploadDropTitle')
                  }}</span>
                  <span class="text-[11px] text-muted">{{
                    $t('documents.uploadDropHint')
                  }}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/svg+xml"
                    class="sr-only"
                    @change="handleUploadInput"
                  />
                </label>
                <div
                  v-else
                  class="space-y-3 rounded-xl border border-default bg-elevated/40 p-3"
                >
                  <div class="flex items-center gap-3">
                    <img
                      v-if="pendingUploadPreview"
                      :src="pendingUploadPreview"
                      alt=""
                      class="size-16 shrink-0 rounded border border-default bg-white object-contain"
                    />
                    <div class="min-w-0 flex-1">
                      <p
                        class="truncate text-xs font-semibold text-highlighted"
                      >
                        {{ pendingUploadFile.name }}
                      </p>
                      <p class="text-[11px] text-muted">
                        {{ Math.ceil(pendingUploadFile.size / 1024) }} KB
                      </p>
                    </div>
                    <UButton
                      color="neutral"
                      variant="ghost"
                      size="xs"
                      icon="i-lucide-x"
                      :aria-label="$t('documents.clearUpload')"
                      :disabled="isUploadingImageAsset"
                      @click="clearPendingUpload"
                    />
                  </div>
                  <fieldset class="space-y-1.5">
                    <legend class="mb-1 text-xs font-semibold text-highlighted">
                      {{ $t('documents.uploadAs') }}
                    </legend>
                    <div class="grid grid-cols-3 gap-1.5">
                      <button
                        v-for="kind in [
                          {
                            id: 'emblem',
                            icon: 'i-lucide-image',
                            labelKey: 'documents.uploadKindEmblem'
                          },
                          {
                            id: 'signature',
                            icon: 'i-lucide-pen-line',
                            labelKey: 'documents.uploadKindSignature'
                          },
                          {
                            id: 'background',
                            icon: 'i-lucide-wallpaper',
                            labelKey: 'documents.uploadKindBackground'
                          }
                        ] as const"
                        :key="kind.id"
                        type="button"
                        class="flex flex-col items-center gap-1 rounded-lg border p-2 text-[11px] font-medium"
                        :class="
                          uploadKind === kind.id
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-default text-toned hover:border-accented'
                        "
                        :aria-pressed="uploadKind === kind.id"
                        @click="uploadKind = kind.id"
                      >
                        <UIcon :name="kind.icon" class="size-4" />
                        {{ $t(kind.labelKey) }}
                      </button>
                    </div>
                  </fieldset>
                  <input
                    v-model="imageRightsBasis"
                    type="text"
                    maxlength="1000"
                    :aria-label="$t('documents.imageLicenceSource')"
                    :placeholder="
                      $t('documents.approvalLetterNumberOrLicenceSource')
                    "
                    class="h-8 w-full rounded-md border border-accented bg-default px-2 text-xs text-highlighted"
                    :disabled="isUploadingImageAsset"
                  />
                  <label class="flex items-start gap-1.5 text-xs text-warning">
                    <input
                      v-model="imageRightsConfirmed"
                      type="checkbox"
                      class="mt-0.5 accent-amber-500"
                      :disabled="isUploadingImageAsset"
                    />
                    {{ $t('documents.iMayUseThisFileIn') }}
                  </label>
                  <UButton
                    block
                    icon="i-lucide-upload"
                    :label="
                      isUploadingImageAsset
                        ? $t('documents.uploading')
                        : $t('documents.uploadAndUse')
                    "
                    :loading="isUploadingImageAsset"
                    :disabled="isUploadingImageAsset || !imageRightsConfirmed"
                    @click="uploadStudioImage"
                  />
                </div>
              </template>

              <div class="space-y-2 border-t border-default pt-3">
                <p class="text-xs font-semibold text-highlighted">
                  {{ $t('documents.yourUploads') }}
                </p>
                <div class="grid grid-cols-2 gap-1 rounded-lg bg-elevated p-1">
                  <button
                    v-for="filter in ['emblem', 'signature'] as const"
                    :key="filter"
                    type="button"
                    class="rounded-md py-1 text-xs font-medium"
                    :class="
                      uploadLibraryFilter === filter
                        ? 'bg-default text-highlighted shadow-sm'
                        : 'text-muted'
                    "
                    :aria-pressed="uploadLibraryFilter === filter"
                    @click="uploadLibraryFilter = filter"
                  >
                    {{
                      filter === 'emblem'
                        ? $t('documents.uploadKindEmblem')
                        : $t('documents.uploadKindSignature')
                    }}
                  </button>
                </div>
                <p
                  v-if="libraryAssets.length === 0"
                  class="py-4 text-center text-xs text-muted"
                >
                  {{ $t('documents.noUploadsYet') }}
                </p>
                <div v-else class="grid grid-cols-2 gap-2">
                  <button
                    v-for="asset in libraryAssets"
                    :key="asset.key"
                    type="button"
                    draggable="true"
                    class="group flex cursor-grab flex-col overflow-hidden rounded-lg border border-default text-left transition-colors hover:border-primary active:cursor-grabbing"
                    :title="asset.originalName"
                    @dragstart="
                      startPaletteDrag(
                        $event,
                        asset.assetType === 'signature'
                          ? { kind: 'signature', assetKey: asset.key }
                          : { kind: 'emblem', assetKey: asset.key }
                      )
                    "
                    @click="useLibraryAsset(asset)"
                  >
                    <span
                      class="grid aspect-[4/3] place-items-center bg-white p-1.5"
                    >
                      <img
                        v-if="assetPreviews[asset.key]"
                        :src="assetPreviews[asset.key]"
                        :alt="asset.originalName"
                        class="max-h-full max-w-full object-contain"
                      />
                      <UIcon
                        v-else
                        name="i-lucide-image"
                        class="size-6 text-dimmed"
                      />
                    </span>
                    <span
                      class="truncate border-t border-default px-1.5 py-1 text-[10px] text-toned"
                      >{{ asset.originalName }}</span
                    >
                  </button>
                </div>
              </div>
            </div>

            <!-- BACKGROUND -->
            <div v-if="canvaSidebarTab === 'background'" class="space-y-3">
              <div class="grid grid-cols-2 gap-2">
                <button
                  v-for="bg in [
                    { id: 'none', labelKey: 'documents.noBackgroundWhite' },
                    { id: 'watermark', labelKey: 'documents.mfuWatermark2' },
                    {
                      id: 'certificate_pattern',
                      labelKey: 'documents.guillochPattern'
                    },
                    { id: 'geometric', labelKey: 'documents.geometricPattern2' }
                  ] as const"
                  :key="bg.id"
                  type="button"
                  class="flex flex-col overflow-hidden rounded-lg border-2 text-left transition-colors"
                  :class="
                    activeEditingDoc.backgroundType === bg.id
                      ? 'border-primary'
                      : 'border-default hover:border-accented'
                  "
                  :aria-pressed="activeEditingDoc.backgroundType === bg.id"
                  @click="activeEditingDoc.backgroundType = bg.id"
                >
                  <span
                    class="relative block aspect-[4/3] overflow-hidden bg-white"
                    aria-hidden="true"
                  >
                    <span
                      v-if="bg.id === 'watermark'"
                      class="absolute inset-0 m-auto size-10 rounded-full border-2 border-dashed border-amber-600/60"
                    ></span>
                    <span
                      v-else-if="bg.id === 'certificate_pattern'"
                      class="absolute inset-0 bg-[radial-gradient(#b45309_1px,transparent_1px)] [background-size:8px_8px] opacity-40"
                    ></span>
                    <template v-else-if="bg.id === 'geometric'">
                      <span
                        class="absolute -right-4 -top-4 size-14 rounded-full bg-amber-500/50 blur-md"
                      ></span>
                      <span
                        class="absolute -bottom-4 -left-4 size-14 rounded-full bg-sky-600/50 blur-md"
                      ></span>
                    </template>
                  </span>
                  <span
                    class="px-2 py-1.5 text-[11px] font-medium text-highlighted"
                    >{{ $t(bg.labelKey) }}</span
                  >
                </button>
                <button
                  v-if="activeEditingDoc.backgroundAssetKey"
                  type="button"
                  class="flex flex-col overflow-hidden rounded-lg border-2 text-left transition-colors"
                  :class="
                    activeEditingDoc.backgroundType === 'custom'
                      ? 'border-primary'
                      : 'border-default hover:border-accented'
                  "
                  :aria-pressed="activeEditingDoc.backgroundType === 'custom'"
                  @click="activeEditingDoc.backgroundType = 'custom'"
                >
                  <span
                    class="block aspect-[4/3] overflow-hidden bg-white"
                    aria-hidden="true"
                  >
                    <img
                      v-if="activeEditingDoc.customBgUrl"
                      :src="activeEditingDoc.customBgUrl"
                      alt=""
                      class="size-full object-cover"
                    />
                  </span>
                  <span
                    class="px-2 py-1.5 text-[11px] font-medium text-highlighted"
                    >{{ $t('documents.currentCustomBackground') }}</span
                  >
                </button>
              </div>
              <UButton
                v-if="canManageDocumentTemplates"
                block
                color="neutral"
                variant="outline"
                icon="i-lucide-cloud-upload"
                :label="$t('documents.uploadBackgroundImage')"
                @click="
                  () => {
                    uploadKind = 'background'
                    canvaSidebarTab = 'uploads'
                  }
                "
              />
              <div class="space-y-2 border-t border-default pt-3">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs text-muted">{{
                    $t('documents.backgroundOpacity')
                  }}</span>
                  <StudioNumberStepper
                    v-model="activeEditingDoc.bgOpacity"
                    :label="$t('documents.backgroundOpacity')"
                    :min="5"
                    :max="100"
                    :step="5"
                    suffix="%"
                  />
                </div>
                <input
                  v-model.number="activeEditingDoc.bgOpacity"
                  type="range"
                  min="5"
                  max="100"
                  step="1"
                  class="w-full cursor-pointer accent-primary"
                  :aria-label="$t('documents.backgroundOpacity')"
                />
              </div>
            </div>

            <!-- LAYERS -->
            <div v-if="canvaSidebarTab === 'layers'" class="space-y-2">
              <p class="text-xs text-muted">{{ $t('documents.layersHint') }}</p>
              <p
                v-if="layerList.length === 0"
                class="py-4 text-center text-xs text-muted"
              >
                {{ $t('documents.noLayers') }}
              </p>
              <ul v-else class="space-y-1">
                <li
                  v-for="(layer, index) in layerList"
                  :key="layer.id"
                  class="group flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs"
                  :class="
                    selectedElementIds.includes(layer.id)
                      ? 'border-primary bg-primary/10'
                      : 'border-default hover:bg-elevated/60'
                  "
                >
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 items-center gap-2 text-left"
                    @click="selectLayer($event, layer.id)"
                  >
                    <UIcon
                      :name="layerIcon(layer)"
                      class="size-4 shrink-0 text-muted"
                    />
                    <span class="truncate text-highlighted">{{
                      elementLabel(layer)
                    }}</span>
                  </button>
                  <UButton
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    icon="i-lucide-chevron-up"
                    :disabled="index === 0"
                    :aria-label="$t('documents.bringForward')"
                    @click="moveLayer(layer.id, 'forward')"
                  />
                  <UButton
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    icon="i-lucide-chevron-down"
                    :disabled="index === layerList.length - 1"
                    :aria-label="$t('documents.sendBackward')"
                    @click="moveLayer(layer.id, 'backward')"
                  />
                </li>
              </ul>
            </div>
          </div>
        </div>

        <!-- Center Canvas Workspace Area -->
        <div
          ref="canvasScrollEl"
          data-testid="studio-canvas-scroll"
          class="relative min-w-0 flex-1 overflow-auto bg-elevated/60 p-4 select-none lg:px-8"
          :class="studioPanel === 'canvas' ? 'block' : 'hidden lg:block'"
          @click="selectedElementId = null"
          @wheel="handleCanvasWheel"
        >
          <!-- Scaled Canvas Outer Box for Accurate Scroll Bounds -->
          <div
            class="shrink-0 relative transition-all duration-150"
            :style="{
              width: `${studioCanvasWidth * canvasScale}px`,
              height: `${studioCanvasHeight * canvasScale}px`,
              margin: '2rem auto'
            }"
            @click.stop
          >
            <!-- Authentic A4 Paper Canvas Container -->
            <div
              id="printable-document"
              class="absolute left-0 top-0 origin-top-left border bg-white text-slate-900 shadow-2xl transition-transform duration-150"
              :class="
                isPaperDropTarget
                  ? 'border-primary ring-4 ring-primary/30'
                  : 'border-slate-300'
              "
              :style="{
                width: `${studioCanvasWidth}px`,
                height: `${studioCanvasHeight}px`,
                transform: `scale(${canvasScale})`
              }"
              @mousedown="handleCanvasMouseDown"
              @contextmenu="openContextMenu($event)"
              @dragover="handlePaperDragOver"
              @dragleave="isPaperDropTarget = false"
              @drop="handlePaperDrop"
            >
              <!-- DYNAMIC BACKGROUND UNDERNEATH ALL ELEMENTS -->
              <div
                class="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden"
                :style="{ opacity: activeEditingDoc.bgOpacity / 100 }"
              >
                <!-- Watermark -->
                <svg
                  v-if="activeEditingDoc.backgroundType === 'watermark'"
                  class="size-[380px] text-amber-700 select-none"
                  viewBox="0 0 200 200"
                  fill="none"
                  stroke="currentColor"
                >
                  <circle
                    cx="100"
                    cy="100"
                    r="92"
                    stroke-width="3"
                    stroke-dasharray="4 4"
                  />
                  <circle cx="100" cy="100" r="82" stroke-width="2" />
                  <circle cx="100" cy="100" r="74" stroke-width="1" />
                  <polygon
                    points="100,35 125,75 110,75 125,115 108,115 120,155 100,140 80,155 92,115 75,115 90,75 75,75"
                    fill="currentColor"
                    opacity="0.35"
                    stroke-width="2"
                  />
                  <text
                    x="100"
                    y="174"
                    font-size="8.5"
                    text-anchor="middle"
                    font-family="serif"
                    font-weight="bold"
                    fill="currentColor"
                  >
                    MAE FAH LUANG UNIVERSITY
                  </text>
                </svg>

                <!-- Certificate Pattern -->
                <div
                  v-else-if="
                    activeEditingDoc.backgroundType === 'certificate_pattern'
                  "
                  class="absolute inset-0 bg-[radial-gradient(#b45309_1.2px,transparent_1.2px)] [background-size:24px_24px]"
                >
                  <div
                    class="absolute inset-0 flex items-center justify-center"
                  >
                    <svg
                      class="size-[440px] text-amber-800"
                      viewBox="0 0 100 100"
                      fill="none"
                      stroke="currentColor"
                    >
                      <circle cx="50" cy="50" r="46" stroke-width="0.8" />
                      <circle
                        cx="50"
                        cy="50"
                        r="39"
                        stroke-width="0.5"
                        stroke-dasharray="1 1"
                      />
                      <circle cx="50" cy="50" r="32" stroke-width="0.8" />
                      <path
                        d="M50 5 L50 95 M5 50 L95 50 M18 18 L82 82 M18 82 L82 18"
                        stroke-width="0.5"
                      />
                    </svg>
                  </div>
                </div>

                <!-- Geometric -->
                <div
                  v-else-if="activeEditingDoc.backgroundType === 'geometric'"
                  class="absolute inset-0 size-full"
                >
                  <div
                    class="absolute -right-24 -top-24 size-96 rounded-full bg-gradient-to-br from-amber-500 to-amber-800 blur-3xl opacity-60"
                  ></div>
                  <div
                    class="absolute -bottom-24 -left-24 size-96 rounded-full bg-gradient-to-tr from-sky-600 to-indigo-900 blur-3xl opacity-60"
                  ></div>
                </div>

                <!-- Custom Image -->
                <img
                  v-else-if="
                    activeEditingDoc.backgroundType === 'custom' &&
                    activeEditingDoc.customBgUrl
                  "
                  :src="activeEditingDoc.customBgUrl"
                  :alt="$t('documents.customBackground')"
                  class="size-full object-cover select-none"
                />
              </div>

              <!-- CERTIFICATE ORNATE FRAME BORDER (If certificate mode) -->
              <div
                v-if="activeEditingDoc.docType === 'certificate'"
                class="pointer-events-none absolute inset-4 border-4 border-double border-amber-600/70"
              >
                <div
                  class="absolute -left-1 -top-1 size-5 border-l-4 border-t-4 border-amber-600"
                ></div>
                <div
                  class="absolute -right-1 -top-1 size-5 border-r-4 border-t-4 border-amber-600"
                ></div>
                <div
                  class="absolute -bottom-1 -left-1 size-5 border-b-4 border-l-4 border-amber-600"
                ></div>
                <div
                  class="absolute -bottom-1 -right-1 size-5 border-b-4 border-r-4 border-amber-600"
                ></div>
              </div>

              <!-- CANVAS DRAGGABLE & EDITABLE ELEMENTS -->
              <div
                v-for="el in activeEditingDoc.elements"
                :key="el.id"
                :data-element-id="el.id"
                class="absolute select-none cursor-move transition-shadow"
                :class="{
                  'ring-2 ring-primary ring-offset-1 shadow-lg z-30':
                    selectedElementIds.includes(el.id),
                  'hover:ring-1 hover:ring-primary/50 z-20':
                    !selectedElementIds.includes(el.id)
                }"
                :style="{
                  left: `${el.x}px`,
                  top: `${el.y}px`,
                  width: el.width ? `${el.width}px` : 'auto',
                  height: el.height ? `${el.height}px` : 'auto',
                  lineHeight: 1.25,
                  fontSize: `${el.fontSize}px`,
                  fontFamily: el.fontFamily || 'Sarabun, sans-serif',
                  fontWeight: el.fontWeight,
                  fontStyle: el.fontStyle || 'normal',
                  textDecoration: el.textDecoration || 'none',
                  color: el.color,
                  textAlign: el.textAlign,
                  letterSpacing: el.letterSpacing || 'normal',
                  backgroundColor:
                    el.shapeType === 'star'
                      ? 'transparent'
                      : el.bgColor || 'transparent',
                  borderWidth: el.borderWidth ? `${el.borderWidth}px` : '0px',
                  borderColor: el.borderColor || 'transparent',
                  borderStyle: el.borderWidth ? 'solid' : 'none',
                  borderRadius:
                    el.shapeType === 'circle'
                      ? '50%'
                      : el.borderRadius
                        ? `${el.borderRadius}px`
                        : '0px',
                  padding: el.padding ? `${el.padding}px` : '0px'
                }"
                @mousedown="handleElementMouseDown($event, el)"
                @contextmenu="openContextMenu($event, el)"
                @dblclick.stop="editSelectedContent"
              >
                <!-- Shape Component -->
                <div
                  v-if="el.type === 'shape'"
                  class="size-full flex items-center justify-center"
                >
                  <svg
                    v-if="el.shapeType === 'star'"
                    class="absolute inset-0 size-full"
                    viewBox="0 0 100 100"
                    aria-hidden="true"
                  >
                    <polygon
                      points="50,0 61.8,33.8 97.6,34.5 69,56.2 79.4,90.5 50,70 20.6,90.5 31,56.2 2.4,34.5 38.2,33.8"
                      :fill="el.bgColor || el.color"
                    />
                  </svg>
                  <span v-if="el.content && el.content !== '★'">{{
                    renderElementContent(el.content)
                  }}</span>
                </div>

                <!-- Emblem Component -->
                <img
                  v-else-if="
                    el.type === 'emblem' &&
                    el.assetKey &&
                    assetPreviews[el.assetKey]
                  "
                  :src="assetPreviews[el.assetKey]"
                  :alt="imageAssetLabel(el.assetKey)"
                  class="pointer-events-none size-full object-contain"
                  draggable="false"
                />
                <div
                  v-else-if="el.type === 'emblem'"
                  class="flex size-full flex-col items-center justify-center gap-1 overflow-hidden rounded border border-dashed border-amber-600 bg-amber-50 p-2 text-amber-800"
                >
                  <UIcon name="i-lucide-image" class="size-6" />
                  <span class="max-w-full truncate text-center text-[9px]">
                    {{ imageAssetLabel(el.assetKey) }}
                  </span>
                </div>

                <!-- Custom Dynamic Table Component -->
                <!-- Same grid as the PDF: equal columns filling the element's box. -->
                <table
                  v-else-if="el.type === 'custom_table' && el.tableData"
                  class="size-full table-fixed border-collapse text-center"
                  :style="{
                    height: `${tableRowHeight(el, el.tableData.rows.length + 1) * (el.tableData.rows.length + 1)}px`
                  }"
                >
                  <thead>
                    <tr class="bg-slate-100 font-bold">
                      <th
                        v-for="(header, hIdx) in el.tableData.headers"
                        :key="hIdx"
                        class="border border-slate-300 px-[3px] align-middle"
                      >
                        {{ renderElementContent(header) }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(row, rIdx) in el.tableData.rows" :key="rIdx">
                      <td
                        v-for="(cell, cIdx) in row"
                        :key="cIdx"
                        class="border border-slate-300 px-[3px] align-middle"
                      >
                        {{ renderElementContent(cell) }}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <!-- Category score table: sub-items, total and mean per category; never an overall grade.
                     The PDF prints one row per rated question; the designer has no question data, so it shows a placeholder row. -->
                <table
                  v-else-if="el.type === 'table'"
                  class="w-full table-fixed border-collapse text-center"
                >
                  <colgroup>
                    <col class="w-3/5" />
                    <col class="w-1/5" />
                    <col class="w-1/5" />
                  </colgroup>
                  <thead>
                    <tr class="bg-slate-100 font-bold">
                      <th class="border border-slate-300 p-1 align-middle">
                        รายการประเมิน (Competency)
                      </th>
                      <th class="border border-slate-300 p-1 align-middle">
                        คะแนนที่ได้ (Score)
                      </th>
                      <th class="border border-slate-300 p-1 align-middle">
                        คะแนนเต็ม (Max)
                      </th>
                    </tr>
                  </thead>
                  <tbody
                    v-for="row in [
                      ['Hard Skill — ทักษะวิชาชีพเฉพาะด้าน', 'hard_skill'],
                      ['Soft Skill — ทักษะทั่วไปและความประพฤติ', 'soft_skill']
                    ]"
                    :key="row[0]"
                  >
                    <tr class="bg-amber-50 font-bold">
                      <td
                        class="border border-slate-300 p-1 text-left align-middle"
                        colspan="3"
                      >
                        {{ row[0] }}
                      </td>
                    </tr>
                    <tr class="italic text-slate-500">
                      <td
                        class="border border-slate-300 p-1 text-left align-middle"
                      >
                        1. [ข้อย่อยตามแบบประเมินของนักศึกษา]
                      </td>
                      <td class="border border-slate-300 p-1 align-middle">
                        —
                      </td>
                      <td class="border border-slate-300 p-1 align-middle">
                        —
                      </td>
                    </tr>
                    <tr class="font-bold">
                      <td
                        class="border border-slate-300 p-1 text-left align-middle"
                      >
                        คะแนนรวม (Total)
                      </td>
                      <td class="border border-slate-300 p-1 align-middle">
                        {{ scorePreviewCell(`${row[1]}_score`) }}
                      </td>
                      <td class="border border-slate-300 p-1 align-middle">
                        {{ scorePreviewCell(`${row[1]}_max_score`) }}
                      </td>
                    </tr>
                    <tr class="font-bold">
                      <td
                        class="border border-slate-300 p-1 text-left align-middle"
                      >
                        ค่าเฉลี่ย (Mean)
                      </td>
                      <td class="border border-slate-300 p-1 align-middle">
                        {{ scorePreviewCell(`${row[1]}_mean`) }}
                      </td>
                      <td class="border border-slate-300 p-1 align-middle">
                        {{ scorePreviewCell(`${row[1]}_mean_max`) }}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <!-- Signature Component -->
                <div
                  v-else-if="el.type === 'signature'"
                  class="grid grid-cols-2 gap-8 text-center text-xs w-full"
                >
                  <div>
                    <p
                      v-if="!assetPreviews[el.assetKeys?.[0] ?? '']"
                      class="mb-1 text-[9px] text-amber-700"
                    >
                      {{ imageAssetLabel(el.assetKeys?.[0]) }}
                    </p>
                    <div
                      class="mx-auto flex h-10 w-44 items-end justify-center border-b border-dashed border-slate-400"
                    >
                      <img
                        v-if="assetPreviews[el.assetKeys?.[0] ?? '']"
                        :src="assetPreviews[el.assetKeys?.[0] ?? '']"
                        alt=""
                        class="pointer-events-none max-h-full max-w-full object-contain"
                        draggable="false"
                      />
                    </div>
                    <p class="mt-2 font-bold text-slate-900">
                      (
                      ................................................................
                      )
                    </p>
                    <p class="text-slate-600">
                      ผู้ควบคุมการฝึกงาน (Mentor / Supervisor)
                    </p>
                    <p class="text-[11px] text-slate-500">
                      {{ dynamicStudentValues.organization_name }}
                    </p>
                  </div>
                  <div>
                    <p
                      v-if="!assetPreviews[el.assetKeys?.[1] ?? '']"
                      class="mb-1 text-[9px] text-amber-700"
                    >
                      {{ imageAssetLabel(el.assetKeys?.[1]) }}
                    </p>
                    <div
                      class="mx-auto flex h-10 w-44 items-end justify-center border-b border-dashed border-slate-400"
                    >
                      <img
                        v-if="assetPreviews[el.assetKeys?.[1] ?? '']"
                        :src="assetPreviews[el.assetKeys?.[1] ?? '']"
                        alt=""
                        class="pointer-events-none max-h-full max-w-full object-contain"
                        draggable="false"
                      />
                    </div>
                    <p class="mt-2 font-bold text-slate-900">
                      (
                      ................................................................
                      )
                    </p>
                    <p class="text-slate-600">
                      อาจารย์ผู้ประสานงาน / คณบดีสำนักวิชา
                    </p>
                    <p class="text-[11px] text-slate-500">
                      มหาวิทยาลัยแม่ฟ้าหลวง
                    </p>
                  </div>
                </div>

                <!-- Standard Text & Variable Component -->
                <div v-else class="whitespace-pre-wrap">
                  {{ renderElementContent(el.content) }}
                </div>

                <!-- Drag Handle / Element Indicator when selected -->
                <div
                  v-if="selectedElementId === el.id"
                  class="no-print absolute -top-5 left-0 rounded bg-primary px-1.5 py-0.5 text-[9px] font-bold text-inverted uppercase shadow"
                >
                  {{ el.type }} ({{ el.x }}, {{ el.y }})
                </div>
                <template
                  v-if="
                    selectedElementId === el.id &&
                    selectedElementIds.length === 1
                  "
                >
                  <span
                    v-for="handle in RESIZE_HANDLES"
                    :key="handle.id"
                    class="no-print absolute z-40 size-2 rounded-sm border border-primary bg-white"
                    :class="handle.className"
                    :data-resize-handle="handle.id"
                    @mousedown="startElementResize($event, el, handle.id)"
                  ></span>
                </template>
              </div>

              <!-- Alignment overlays; none of this reaches the saved template or the PDF. -->
              <div
                class="no-print pointer-events-none absolute inset-0 z-40"
                aria-hidden="true"
              >
                <template v-if="showCenterGuides">
                  <div
                    data-testid="center-guide-vertical"
                    class="absolute inset-y-0 left-1/2 border-l border-dashed border-sky-400/50"
                  ></div>
                  <div
                    data-testid="center-guide-horizontal"
                    class="absolute inset-x-0 top-1/2 border-t border-dashed border-sky-400/50"
                  ></div>
                </template>
                <div
                  v-for="guide in activeGuides"
                  :key="`${guide.axis}-${guide.position}`"
                  data-testid="smart-guide"
                  class="absolute bg-fuchsia-500"
                  :style="
                    guide.axis === 'x'
                      ? {
                          left: `${guide.position}px`,
                          top: 0,
                          bottom: 0,
                          width: '1px'
                        }
                      : {
                          top: `${guide.position}px`,
                          left: 0,
                          right: 0,
                          height: '1px'
                        }
                  "
                ></div>
                <div
                  v-for="gap in activeDistances"
                  :key="`${gap.axis}-${gap.at}-${gap.from}`"
                  data-testid="distance-indicator"
                  class="absolute flex items-center justify-center bg-rose-500"
                  :style="
                    gap.axis === 'x'
                      ? {
                          left: `${gap.from}px`,
                          top: `${gap.at}px`,
                          width: `${gap.to - gap.from}px`,
                          height: '1px'
                        }
                      : {
                          left: `${gap.at}px`,
                          top: `${gap.from}px`,
                          width: '1px',
                          height: `${gap.to - gap.from}px`
                        }
                  "
                >
                  <span
                    class="rounded bg-rose-500 px-1 text-[9px] leading-tight whitespace-nowrap text-white"
                    >{{ Math.round(gap.to - gap.from) }}</span
                  >
                </div>
                <div
                  v-if="marqueeRect"
                  class="absolute border border-primary bg-primary/10"
                  :style="{
                    left: `${marqueeRect.x}px`,
                    top: `${marqueeRect.y}px`,
                    width: `${marqueeRect.width}px`,
                    height: `${marqueeRect.height}px`
                  }"
                ></div>
              </div>
            </div>
          </div>
        </div>

        <!-- Right properties panel -->
        <div
          v-if="selectedElement"
          class="no-print w-full shrink-0 space-y-4 overflow-y-auto border-l border-default bg-default p-4 lg:w-80"
          :class="studioPanel === 'properties' ? 'block' : 'hidden lg:block'"
        >
          <div
            class="flex items-center justify-between border-b border-default pb-2"
          >
            <span class="text-sm font-bold text-highlighted">{{
              $t('documents.elementProperties')
            }}</span>
            <UButton
              color="neutral"
              icon="i-lucide-x"
              size="xs"
              variant="ghost"
              :aria-label="$t('documents.scDeselect')"
              @click="selectedElementId = null"
            />
          </div>

          <!-- Table editor -->
          <div
            v-if="
              selectedElement.type === 'custom_table' &&
              selectedElement.tableData
            "
            class="space-y-3"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-highlighted">{{
                $t('documents.table2')
              }}</span>
              <div class="flex items-center gap-1">
                <UButton
                  color="neutral"
                  icon="i-lucide-plus"
                  :label="$t('documents.row')"
                  size="xs"
                  variant="outline"
                  @click="addTableRow"
                />
                <UButton
                  color="neutral"
                  icon="i-lucide-plus"
                  :label="$t('documents.column')"
                  size="xs"
                  variant="outline"
                  @click="addTableColumn"
                />
              </div>
            </div>
            <div class="space-y-1 text-xs">
              <p class="font-semibold text-muted">
                {{ $t('documents.columnHeaders') }}
              </p>
              <input
                v-for="(_, hIdx) in selectedElement.tableData.headers"
                :key="hIdx"
                v-model="selectedElement.tableData.headers[hIdx]"
                :aria-label="`${$t('documents.columnHeaders')} ${hIdx + 1}`"
                class="w-full rounded-md border border-default bg-elevated p-1.5 text-xs text-highlighted focus:border-primary focus:outline-none"
              />
            </div>
            <div class="space-y-2 border-t border-default pt-2 text-xs">
              <p class="font-semibold text-muted">{{ $t('documents.rows') }}</p>
              <div
                v-for="(row, rIdx) in selectedElement.tableData.rows"
                :key="rIdx"
                class="space-y-1 rounded-lg bg-elevated/60 p-2"
              >
                <div class="flex items-center justify-between text-muted">
                  <span>{{ $t('documents.row2') }} {{ rIdx + 1 }}</span>
                  <button
                    type="button"
                    class="text-error hover:underline"
                    @click="removeTableRow(rIdx)"
                  >
                    {{ $t('documents.deleteRow') }}
                  </button>
                </div>
                <input
                  v-for="(_, cIdx) in row"
                  :key="cIdx"
                  v-model="selectedElement.tableData.rows[rIdx]![cIdx]"
                  :aria-label="`${$t('documents.row2')} ${rIdx + 1} · ${cIdx + 1}`"
                  class="w-full rounded-md border border-default bg-default p-1 text-xs text-highlighted focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          </div>

          <!-- Text content -->
          <div
            v-else-if="
              selectedElement.type !== 'emblem' &&
              selectedElement.type !== 'signature'
            "
            class="space-y-1"
          >
            <label
              class="block text-xs font-semibold text-muted"
              for="studio-element-content"
            >
              {{ $t('documents.editContent') }}
            </label>
            <textarea
              id="studio-element-content"
              ref="contentTextareaEl"
              v-model="selectedElement.content"
              rows="3"
              class="w-full rounded-lg border border-default bg-elevated/80 p-2 text-xs text-highlighted focus:border-primary focus:outline-none"
            ></textarea>
            <select
              v-if="selectedElement.type !== 'shape'"
              :aria-label="$t('documents.insertAVariable')"
              class="w-full rounded-lg border border-default bg-elevated/80 p-2 text-xs text-warning focus:border-primary focus:outline-none"
              @change="
                (e) => {
                  const tag = (e.target as HTMLSelectElement).value
                  if (tag && selectedElement) {
                    selectedElement.content += ' ' + tag
                    ;(e.target as HTMLSelectElement).value = ''
                  }
                }
              "
            >
              <option value="">{{ $t('documents.insertAVariable') }}</option>
              <option
                v-for="v in availableVariables"
                :key="v.key"
                :value="v.tag"
              >
                {{ v.label }} ({{ v.tag }})
              </option>
            </select>
          </div>

          <!-- Image / emblem -->
          <div v-if="selectedElement.type === 'emblem'" class="space-y-2">
            <div
              class="grid aspect-[4/3] place-items-center rounded-lg border border-default bg-white p-2"
            >
              <img
                v-if="
                  selectedElement.assetKey &&
                  assetPreviews[selectedElement.assetKey]
                "
                :src="assetPreviews[selectedElement.assetKey]"
                alt=""
                class="max-h-full max-w-full object-contain"
              />
              <UIcon v-else name="i-lucide-image" class="size-8 text-dimmed" />
            </div>
            <select
              v-model="selectedElement.assetKey"
              :aria-label="$t('documents.registeredEmblemsWithConfirmedRights')"
              class="w-full rounded-lg border border-default bg-elevated/80 p-2 text-xs text-highlighted"
            >
              <option value="">{{ $t('documents.chooseAnEmblem') }}</option>
              <option
                v-for="asset in selectableImageAssets"
                :key="asset.key"
                :value="asset.key"
              >
                {{ asset.originalName }}
              </option>
            </select>
          </div>

          <!-- Signatures -->
          <div v-if="selectedElement.type === 'signature'" class="space-y-2">
            <p class="text-xs font-semibold text-muted">
              {{ $t('documents.registeredSignaturesWithConfirmedRights2') }}
            </p>
            <select
              v-for="slot in [0, 1] as const"
              :key="slot"
              :value="selectedSignatureAssetKey(slot)"
              :aria-label="
                slot === 0
                  ? $t('documents.chooseTheMentorSSignature')
                  : $t('documents.chooseTheCoordinatingAdvisor')
              "
              class="w-full rounded-lg border border-default bg-elevated/80 p-2 text-xs text-highlighted"
              @change="
                setSignatureAssetKey(
                  slot,
                  ($event.target as HTMLSelectElement).value
                )
              "
            >
              <option value="">
                {{
                  slot === 0
                    ? $t('documents.chooseTheMentorSSignature')
                    : $t('documents.chooseTheCoordinatingAdvisor')
                }}
              </option>
              <option
                v-for="asset in selectableImageAssets"
                :key="asset.key"
                :value="asset.key"
              >
                {{ asset.originalName }}
              </option>
            </select>
          </div>

          <UButton
            v-if="canManageDocumentTemplates && selectedImageAssetType"
            block
            color="neutral"
            variant="outline"
            icon="i-lucide-cloud-upload"
            :label="$t('documents.uploadNewImage')"
            @click="
              () => {
                uploadKind = selectedImageAssetType ?? 'emblem'
                uploadLibraryFilter = selectedImageAssetType ?? 'emblem'
                canvaSidebarTab = 'uploads'
                studioPanel = 'tools'
              }
            "
          />

          <!-- Position & size -->
          <div class="space-y-2 border-t border-default pt-3 text-xs">
            <p class="font-semibold text-highlighted">
              {{ $t('documents.positionAndSize') }}
            </p>
            <div class="grid grid-cols-2 gap-x-2 gap-y-2">
              <div class="space-y-1">
                <span class="text-muted">{{ $t('documents.xPx') }}</span>
                <StudioNumberStepper
                  v-model="selectedElement.x"
                  :label="$t('documents.xPx')"
                  :min="0"
                  :max="studioCanvasWidth"
                />
              </div>
              <div class="space-y-1">
                <span class="text-muted">{{ $t('documents.yPx') }}</span>
                <StudioNumberStepper
                  v-model="selectedElement.y"
                  :label="$t('documents.yPx')"
                  :min="0"
                  :max="studioCanvasHeight"
                />
              </div>
              <div class="space-y-1">
                <span class="text-muted">{{ $t('documents.widthPx') }}</span>
                <StudioNumberStepper
                  v-model="selectedElement.width"
                  :label="$t('documents.widthPx')"
                  :min="1"
                  :max="studioCanvasWidth"
                  :fallback="Math.round(elementRect(selectedElement).width)"
                />
              </div>
              <div class="space-y-1">
                <span class="text-muted">{{ $t('documents.heightPx') }}</span>
                <StudioNumberStepper
                  v-model="selectedElement.height"
                  :label="$t('documents.heightPx')"
                  :min="1"
                  :max="studioCanvasHeight"
                  :fallback="Math.round(elementRect(selectedElement).height)"
                />
              </div>
            </div>
          </div>

          <!-- Shape style -->
          <div
            v-if="
              selectedElement.type === 'shape' ||
              selectedElement.type === 'badge'
            "
            class="space-y-2 border-t border-default pt-3 text-xs"
          >
            <p class="font-semibold text-highlighted">
              {{ $t('documents.appearance') }}
            </p>
            <div class="flex items-center justify-between gap-2">
              <span class="text-muted">{{ $t('documents.radius') }}</span>
              <StudioNumberStepper
                v-model="selectedElement.borderRadius"
                :label="$t('documents.radius')"
                :min="0"
                :max="100"
              />
            </div>
            <div class="flex items-center justify-between gap-2">
              <span class="text-muted">{{ $t('documents.borderWidth') }}</span>
              <StudioNumberStepper
                v-model="selectedElement.borderWidth"
                :label="$t('documents.borderWidth')"
                :min="0"
                :max="10"
              />
            </div>
            <div class="flex items-center justify-between gap-2">
              <span class="text-muted">{{ $t('documents.borderColor') }}</span>
              <input
                v-model="selectedElement.borderColor"
                type="color"
                :aria-label="$t('documents.borderColor')"
                class="size-7 cursor-pointer rounded border-none bg-transparent"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- Right-click menu -->
      <template v-if="contextMenu">
        <div
          class="no-print fixed inset-0 z-[105]"
          aria-hidden="true"
          @click="contextMenu = null"
          @contextmenu.prevent="contextMenu = null"
        ></div>
        <div
          class="no-print fixed z-[106] w-56 rounded-xl border border-default bg-default p-1 text-xs shadow-xl"
          role="menu"
          :style="{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }"
        >
          <template
            v-for="item in [
              {
                key: 'copy',
                icon: 'i-lucide-copy',
                label: $t('documents.copy'),
                hint: 'Ctrl+C',
                run: copySelection,
                needsSelection: true
              },
              {
                key: 'cut',
                icon: 'i-lucide-scissors',
                label: $t('documents.cut'),
                hint: 'Ctrl+X',
                run: cutSelection,
                needsSelection: true
              },
              {
                key: 'paste',
                icon: 'i-lucide-clipboard-paste',
                label: $t('documents.paste'),
                hint: 'Ctrl+V',
                run: pasteClipboard,
                needsSelection: false
              },
              {
                key: 'duplicate',
                icon: 'i-lucide-copy-plus',
                label: $t('documents.duplicate'),
                hint: 'Ctrl+D',
                run: duplicateSelectedElement,
                needsSelection: true
              },
              {
                key: 'forward',
                icon: 'i-lucide-arrow-up',
                label: $t('documents.bringForward'),
                hint: 'Ctrl+]',
                run: bringForward,
                needsSelection: true
              },
              {
                key: 'front',
                icon: 'i-lucide-arrow-up-to-line',
                label: $t('documents.bringToFront'),
                hint: 'Ctrl+Alt+]',
                run: bringToFront,
                needsSelection: true
              },
              {
                key: 'backward',
                icon: 'i-lucide-arrow-down',
                label: $t('documents.sendBackward'),
                hint: 'Ctrl+[',
                run: sendBackward,
                needsSelection: true
              },
              {
                key: 'back',
                icon: 'i-lucide-arrow-down-to-line',
                label: $t('documents.sendToBack'),
                hint: 'Ctrl+Alt+[',
                run: sendToBack,
                needsSelection: true
              },
              {
                key: 'edit',
                icon: 'i-lucide-pencil',
                label: $t('documents.editContent'),
                hint: 'Enter',
                run: editSelectedContent,
                needsSelection: true
              },
              {
                key: 'delete',
                icon: 'i-lucide-trash-2',
                label: $t('documents.delete'),
                hint: 'Del',
                run: deleteSelectedElement,
                needsSelection: true
              }
            ]"
            :key="item.key"
          >
            <button
              v-if="
                item.needsSelection
                  ? selectedElementIds.length > 0
                  : studioClipboard.length > 0
              "
              type="button"
              role="menuitem"
              class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-elevated"
              :class="item.key === 'delete' ? 'text-error' : 'text-highlighted'"
              @click="runContextAction(item.run)"
            >
              <UIcon :name="item.icon" class="size-4 shrink-0" />
              <span class="flex-1">{{ item.label }}</span>
              <kbd class="font-mono text-[10px] text-muted">{{
                item.hint
              }}</kbd>
            </button>
          </template>
          <p
            v-if="
              selectedElementIds.length === 0 && studioClipboard.length === 0
            "
            class="px-2.5 py-1.5 text-muted"
          >
            {{ $t('documents.pageEmptyHint') }}
          </p>
        </div>
      </template>
    </AppModal>
    <AppModal
      v-if="showShortcutHelp"
      :open="showShortcutHelp"
      :title="$t('documents.keyboardShortcuts')"
      :ui="{ overlay: 'z-[110]', content: 'z-[111] sm:max-w-2xl' }"
      @update:open="(open) => (showShortcutHelp = open)"
    >
      <div class="max-h-[80dvh] space-y-4 overflow-y-auto p-6">
        <h2 class="text-lg font-semibold text-highlighted">
          {{ $t('documents.keyboardShortcuts') }}
        </h2>
        <div class="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          <section
            v-for="group in SHORTCUT_GROUPS"
            :key="group.titleKey"
            class="space-y-1.5"
          >
            <h3 class="text-xs font-bold tracking-wide text-muted uppercase">
              {{ $t(group.titleKey) }}
            </h3>
            <div
              v-for="row in group.items"
              :key="row.labelKey"
              class="flex items-center justify-between gap-3 text-sm"
            >
              <span class="text-toned">{{ $t(row.labelKey) }}</span>
              <span class="flex shrink-0 gap-1">
                <kbd
                  v-for="k in row.keys"
                  :key="k"
                  class="rounded border border-default bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-highlighted"
                  >{{ k }}</kbd
                >
              </span>
            </div>
          </section>
        </div>
        <div class="flex justify-end">
          <UButton
            :label="$t('documents.gotIt')"
            @click="showShortcutHelp = false"
          />
        </div>
      </div>
    </AppModal>
    <AppModal
      v-if="studioConfirmation"
      :open="Boolean(studioConfirmation)"
      :title="studioConfirmation?.title ?? $t('documents.confirm')"
      :ui="{ overlay: 'z-[110]', content: 'z-[111]' }"
      @update:open="
        (open) => {
          if (!open) finishStudioConfirmation(false)
        }
      "
    >
      <div class="p-6 space-y-4">
        <h2 class="text-lg font-semibold">{{ studioConfirmation?.title }}</h2>
        <p>{{ studioConfirmation?.description }}</p>
        <div class="flex justify-end gap-3">
          <UButton
            :label="$t('documents.cancel')"
            variant="ghost"
            @click="finishStudioConfirmation(false)"
          />
          <UButton
            :label="$t('documents.confirm2')"
            @click="finishStudioConfirmation(true)"
          />
        </div>
      </div>
    </AppModal>
    <AppModal
      :open="Boolean(activationTarget)"
      :title="$t('documents.setAsMainTemplate')"
      :dismissible="!isActivatingTemplate"
      @update:open="
        (value) => {
          if (!value) activationTarget = null
        }
      "
    >
      <div class="p-6 space-y-4">
        <h2 class="text-lg font-semibold">
          {{ $t('documents.setAsMainTemplate') }}
        </h2>
        <p>
          {{ $t('documents.activate2') }} {{ activationTarget?.nameTh }}
          {{ $t('documents.asTheMainTemplateTheCurrent') }}
        </p>
        <div class="flex justify-end gap-3">
          <UButton
            :label="$t('documents.cancel')"
            variant="ghost"
            :disabled="Boolean(isActivatingTemplate)"
            @click="activationTarget = null"
          />
          <UButton
            :label="$t('documents.activate')"
            :loading="Boolean(isActivatingTemplate)"
            @click="confirmTemplateActivation"
          />
        </div>
      </div>
    </AppModal>
    <!-- Modal: ยืนยันการยกเลิก/ลบเทมเพลตเอกสาร -->
    <AppModal
      v-if="templateToDeactivate"
      :open="true"
      :title="$t('documents.removeArchiveTemplate3')"
      @update:open="
        (open) => {
          if (!open) templateToDeactivate = null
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
              {{ $t('documents.archiveTheTemplate') }}
            </h2>
            <p class="text-xs text-muted">
              {{ $t('documents.theTemplateWillBeArchived') }}
            </p>
          </div>
        </div>
        <p class="text-sm text-foreground">
          {{ $t('documents.deactivateAndArchiveTheTemplate') }}
          <strong class="font-medium text-red-600 dark:text-red-400">{{
            templateToDeactivate.nameTh || templateToDeactivate.nameEn
          }}</strong>
          {{ $t('documents.text2') }}
        </p>
        <div class="flex justify-end gap-2 pt-2 border-t border-default">
          <UButton
            :label="$t('documents.cancel')"
            color="neutral"
            variant="outline"
            :disabled="isDeactivatingTemplate"
            @click="templateToDeactivate = null"
          />
          <UButton
            :label="$t('documents.archive')"
            color="error"
            icon="i-lucide-trash-2"
            :loading="isDeactivatingTemplate"
            @click="confirmDeactivateDocument"
          />
        </div>
      </div>
    </AppModal>
  </div>
</template>

<style>
@import url('https://fonts.googleapis.com/css2?family=Charm:wght@400;700&family=Kanit:wght@300;400;500;600;700&family=Prompt:wght@300;400;500;600;700&family=Sarabun:wght@300;400;500;600;700&display=swap');

.font-sarabun {
  font-family: Sarabun, sans-serif;
}
.font-prompt {
  font-family: Prompt, sans-serif;
}
.font-kanit {
  font-family: Kanit, sans-serif;
}
.font-charm {
  font-family: Charm, cursive;
}

@media print {
  body {
    background: white !important;
    color: black !important;
  }
  header,
  nav,
  aside,
  footer,
  .no-print,
  [data-slot='sidebar'],
  [data-slot='navbar'] {
    display: none !important;
  }
  #printable-document {
    position: fixed !important;
    left: 0 !important;
    top: 0 !important;
    width: 100% !important;
    max-width: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
    border: none !important;
    box-shadow: none !important;
    background: white !important;
    transform: none !important;
    z-index: 9999999 !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  @page {
    size: auto;
    margin: 10mm;
  }
}
</style>
