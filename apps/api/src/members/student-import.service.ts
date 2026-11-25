import { createHash } from 'node:crypto'
import { basename } from 'node:path'

import type { AuthenticatedActor } from '@internship/shared-types'
import {
  ConflictException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnprocessableEntityException
} from '@nestjs/common'
import { InjectConnection, InjectModel } from '@nestjs/mongoose'
import type {
  ClientSession,
  Connection,
  HydratedDocument,
  Model
} from 'mongoose'

import {
  AcademicTermRecord,
  CourseRecord,
  ProgramRecord,
  SchoolRecord
} from '../academic/academic.schema.js'
import { lockActiveAcademicScope } from '../academic/academic-reference-lock.js'
import { AuditService } from '../audit/audit.service.js'
import { idempotencyScopeKey, requestHash } from '../common/idempotency.js'
import { runWithTransaction } from '../common/mongo-transaction.js'
import { StudentRecord } from './members.schema.js'
import {
  parseStudentContactsWorkbook,
  STUDENT_CONTACT_FIELDS
} from './student-contacts.parser.js'
import {
  parseStudentWorkbook,
  type StudentImportIssue,
  type StudentImportSourceRow
} from './student-import.parser.js'
import {
  StudentImportBatchRecord,
  StudentImportCommitRecord,
  StudentImportRowRecord
} from './student-import.schema.js'

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
const PREVIEW_TTL_MS = 24 * 60 * 60 * 1000
const MAX_COMMIT_DECISIONS = 100

export interface StudentImportDecision {
  readonly rowId: string
  readonly action: 'create' | 'update'
}

interface ImportPayload extends Record<string, unknown> {
  studentId: string
  name: StudentRecord['name']
  email: string
  schoolId: string
  programId: string
}

@Injectable()
export class StudentImportService {
  public constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(StudentRecord.name)
    private readonly students: Model<StudentRecord>,
    @InjectModel(SchoolRecord.name)
    private readonly schools: Model<SchoolRecord>,
    @InjectModel(ProgramRecord.name)
    private readonly programs: Model<ProgramRecord>,
    @InjectModel(CourseRecord.name)
    private readonly courses: Model<CourseRecord>,
    @InjectModel(AcademicTermRecord.name)
    private readonly terms: Model<AcademicTermRecord>,
    @InjectModel(StudentImportBatchRecord.name)
    private readonly batches: Model<StudentImportBatchRecord>,
    @InjectModel(StudentImportRowRecord.name)
    private readonly rows: Model<StudentImportRowRecord>,
    @InjectModel(StudentImportCommitRecord.name)
    private readonly commits: Model<StudentImportCommitRecord>,
    private readonly auditService: AuditService
  ) {}

  public async preview(
    actor: AuthenticatedActor,
    sourceName: string,
    file: Buffer,
    options: { mode?: 'students' | 'contacts'; academicTermId?: string } = {}
  ): Promise<unknown> {
    if (file.length === 0) {
      throw new UnprocessableEntityException({ code: 'WORKBOOK_EMPTY' })
    }
    if (file.length > MAX_UPLOAD_BYTES) {
      throw new PayloadTooLargeException({ code: 'WORKBOOK_TOO_LARGE' })
    }
    assertSupportedWorkbook(sourceName, file)

    let parsed
    let effectiveMode: 'students' | 'contacts' = options.mode ?? 'students'
    try {
      if (options.mode === 'contacts') {
        parsed = parseStudentContactsWorkbook(file)
      } else {
        try {
          parsed = parseStudentWorkbook(file)
          if (
            !options.mode &&
            parsed.rows.length > 0 &&
            parsed.rows.every(
              (r) =>
                !r.email &&
                ((!r.schoolReference && !r.programReference) ||
                  Boolean(r.schoolProgramInferred)) &&
                Boolean(
                  r.evaluatorEmail ||
                  r.evaluatorName ||
                  r.advisorEmail ||
                  r.advisorName ||
                  r.siteVisitAdvisorEmail ||
                  r.siteVisitAdvisorName ||
                  r.company ||
                  r.companyAddress ||
                  r.province
                )
            )
          ) {
            parsed = parseStudentContactsWorkbook(file)
            effectiveMode = 'contacts'
          }
        } catch (innerError) {
          const innerCode =
            innerError instanceof Error ? innerError.message : ''
          if (
            !options.mode &&
            (innerCode === 'WORKBOOK_NO_STUDENT_ROWS' ||
              innerCode === 'WORKBOOK_INVALID')
          ) {
            try {
              parsed = parseStudentContactsWorkbook(file)
              effectiveMode = 'contacts'
            } catch {
              throw innerError
            }
          } else {
            throw innerError
          }
        }
      }
    } catch (error) {
      const code = error instanceof Error ? error.message : 'WORKBOOK_INVALID'
      if (
        code === 'WORKBOOK_ROW_LIMIT_EXCEEDED' ||
        code === 'WORKBOOK_SHEET_LIMIT_EXCEEDED' ||
        code === 'WORKBOOK_COLUMN_LIMIT_EXCEEDED'
      ) {
        throw new PayloadTooLargeException({ code })
      }
      throw new UnprocessableEntityException({
        code: ['WORKBOOK_NO_STUDENT_ROWS', 'WORKBOOK_INVALID'].includes(code)
          ? code
          : 'WORKBOOK_INVALID'
      })
    }

    const [
      schoolDocuments,
      programDocuments,
      courseDocuments,
      termDocuments,
      existingStudents
    ] = await Promise.all([
      this.schools.find({ status: 'active' }).lean().exec(),
      this.programs.find({ status: 'active' }).lean().exec(),
      this.courses.find({ status: 'active' }).lean().exec(),
      this.terms
        .find({ status: { $ne: 'archived' } })
        .lean()
        .exec(),
      this.students
        .find({
          $or: [
            { studentId: { $in: parsed.rows.map((row) => row.studentId) } },
            { email: { $in: parsed.rows.map((row) => row.email) } }
          ]
        })
        .collation({ locale: 'en', strength: 2 })
        .exec()
    ])
    const schools = schoolDocuments as unknown as readonly Record<
      string,
      unknown
    >[]
    const programs = programDocuments as unknown as readonly Record<
      string,
      unknown
    >[]
    const courses = courseDocuments as unknown as readonly Record<
      string,
      unknown
    >[]
    const terms = termDocuments as unknown as readonly Record<string, unknown>[]
    const existingByStudentId = new Map(
      existingStudents.map((student) => [student.studentId, student])
    )
    const existingByEmail = new Map(
      existingStudents.map((student) => [student.email.toLowerCase(), student])
    )
    const expiresAt = new Date(Date.now() + PREVIEW_TTL_MS)
    const checksum = createHash('sha256').update(file).digest('hex')
    const safeName = sanitizeSourceName(sourceName)
    const prepared: Array<Record<string, unknown>> = []

    for (const source of parsed.rows) {
      const result = this.resolveRow(
        actor,
        source,
        schools,
        programs,
        courses,
        terms,
        existingByStudentId,
        existingByEmail,
        expiresAt,
        options.academicTermId
      )
      prepared.push(result)
    }

    const batch = await runWithTransaction(this.connection, async (session) => {
      const document = await new this.batches({
        actorId: actor.id,
        sourceName: safeName,
        checksum,
        expiresAt,
        sourceRowCount: parsed.rows.length,
        mode: effectiveMode,
        academicTermId: options.academicTermId,
        questionFields: [...parsed.questionFields],
        skippedSheets: parsed.skippedSheets.map((sheet) => ({ ...sheet })),
        status: 'preview'
      }).save(session ? { session } : {})
      const batchId = document.id
      await this.rows.insertMany(
        prepared.map((row) => ({ ...row, batchId, actorId: actor.id })),
        { ordered: true, ...(session ? { session } : {}) }
      )
      return document
    })

    return this.getBatchResponse(actor, batch.id)
  }

  public async getPreview(
    actor: AuthenticatedActor,
    batchId: string
  ): Promise<unknown> {
    return this.getBatchResponse(actor, batchId)
  }

  public async commit(
    actor: AuthenticatedActor,
    batchId: string,
    idempotencyKey: string,
    decisions: readonly StudentImportDecision[],
    requestId: string
  ): Promise<unknown> {
    if (decisions.length === 0 || decisions.length > MAX_COMMIT_DECISIONS) {
      throw new UnprocessableEntityException({
        code: 'IMPORT_DECISION_COUNT_INVALID',
        details: { maximum: MAX_COMMIT_DECISIONS }
      })
    }
    const normalizedDecisions = decisions
      .map((decision) => ({ ...decision, rowId: decision.rowId.toLowerCase() }))
      .sort((left, right) => left.rowId.localeCompare(right.rowId))
    const uniqueRowIds = new Set(normalizedDecisions.map(({ rowId }) => rowId))
    if (uniqueRowIds.size !== normalizedDecisions.length) {
      throw new UnprocessableEntityException({ code: 'IMPORT_ROW_DUPLICATED' })
    }

    const batch = await this.findActiveBatch(actor.id, batchId)
    if (!batch) throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND' })

    const scopedKey = idempotencyScopeKey(
      actor.id,
      `student-import:${batchId}`,
      idempotencyKey
    )
    const payloadHash = requestHash(normalizedDecisions)
    let command = await this.commits
      .findOne({ idempotencyScopeKey: scopedKey, actorId: actor.id })
      .exec()
    if (command) {
      if (command.requestHash !== payloadHash || command.batchId !== batchId) {
        throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED' })
      }
    } else {
      try {
        const [createdCommand] = await this.commits.create([
          {
            batchId,
            actorId: actor.id,
            idempotencyScopeKey: scopedKey,
            requestHash: payloadHash,
            decisions: normalizedDecisions,
            status: 'processing'
          }
        ])
        command = createdCommand ?? null
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error
        command = await this.commits
          .findOne({ idempotencyScopeKey: scopedKey, actorId: actor.id })
          .exec()
        if (!command || command.requestHash !== payloadHash) {
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED' })
        }
      }
    }
    if (!command) throw new ConflictException({ code: 'IMPORT_COMMIT_RETRY' })

    const results: Array<{
      rowId: string
      action: StudentImportDecision['action']
      outcome: 'created' | 'updated' | 'unchanged'
    }> = []
    for (const decision of normalizedDecisions) {
      const outcome = await this.commitRow(
        actor,
        batchId,
        command.id,
        decision,
        requestId
      )
      results.push({ ...decision, outcome })
    }

    await this.commits.updateOne(
      { _id: command.id, actorId: actor.id, requestHash: payloadHash },
      { $set: { status: 'completed' } }
    )
    await this.markBatchCompleted(batchId, actor.id)
    return { batchId, commitId: command.id, status: 'completed', results }
  }

  private resolveRow(
    actor: AuthenticatedActor,
    source: StudentImportSourceRow,
    schools: readonly Record<string, unknown>[],
    programs: readonly Record<string, unknown>[],
    courses: readonly Record<string, unknown>[],
    terms: readonly Record<string, unknown>[],
    existingByStudentId: ReadonlyMap<string, HydratedDocument<StudentRecord>>,
    existingByEmail: ReadonlyMap<string, HydratedDocument<StudentRecord>>,
    expiresAt: Date,
    academicTermId?: string
  ): Record<string, unknown> {
    if (source.contacts !== undefined) {
      return this.resolveContactRow(
        actor,
        source,
        existingByStudentId.get(source.studentId),
        terms,
        academicTermId,
        expiresAt
      )
    }
    const existing = existingByStudentId.get(source.studentId)
    const issues: StudentImportIssue[] = [...source.issues]
    const warnings: StudentImportIssue[] = []
    const sourcePreview = publicSourcePreview(source)
    const sourceRowHash = requestHash(source)
    const schoolMatch = source.schoolReference
      ? findMasterWithFuzzy(schools, source.schoolReference, [
          'schoolCode',
          'name'
        ])
      : {
          record: existing?.schoolId
            ? schools.find((s) => String(s._id) === String(existing.schoolId))
            : undefined,
          fuzzy: false
        }
    let school = schoolMatch.record
    if (school && schoolMatch.fuzzy && source.schoolReference) {
      warnings.push(
        issue(
          'SCHOOL_FUZZY_MATCHED',
          'school',
          `จับคู่สำนักวิชา "${source.schoolReference}" เป็น "${masterDisplayName(school)}"`
        )
      )
    }
    let program: Record<string, unknown> | undefined

    if (school) {
      const schoolId = String(school._id)
      const schoolPrograms = programs.filter(
        (p) => String(p.schoolId) === schoolId
      )
      const programMatch = source.programReference
        ? findMasterWithFuzzy(schoolPrograms, source.programReference, [
            'programCode',
            'name'
          ])
        : {
            record: existing?.programId
              ? schoolPrograms.find(
                  (p) => String(p._id) === String(existing.programId)
                )
              : undefined,
            fuzzy: false
          }
      program = programMatch.record
      if (program && programMatch.fuzzy && source.programReference) {
        warnings.push(
          issue(
            'PROGRAM_FUZZY_MATCHED',
            'program',
            `จับคู่สาขาวิชา "${source.programReference}" เป็น "${masterDisplayName(program)}"`
          )
        )
      }
      if (!program && source.programReference) {
        issues.push(
          issue(
            'PROGRAM_NOT_FOUND',
            'program',
            `Program "${source.programReference}" was not found under the selected school.`
          )
        )
      } else if (!program && !existing?.programId) {
        issues.push(
          issue(
            'PROGRAM_NOT_FOUND',
            'program',
            'Program was not found under the selected school.'
          )
        )
      }
    } else if (!source.schoolReference && source.programReference) {
      const programMatch = findMasterWithFuzzy(
        programs,
        source.programReference,
        ['programCode', 'name']
      )
      program = programMatch.record
      const resolvedProgram = program
      if (resolvedProgram) {
        if (programMatch.fuzzy) {
          warnings.push(
            issue(
              'PROGRAM_FUZZY_MATCHED',
              'program',
              `จับคู่สาขาวิชา "${source.programReference}" เป็น "${masterDisplayName(resolvedProgram)}"`
            )
          )
        }
        const derived = schools.find(
          (s) => String(s._id) === String(resolvedProgram.schoolId)
        )
        if (derived) {
          school = derived
        }
      }
      if (!school) {
        issues.push(
          issue('SCHOOL_NOT_FOUND', 'school', 'School is not in master data.')
        )
      }
      if (!program) {
        issues.push(
          issue(
            'PROGRAM_NOT_FOUND',
            'program',
            `Program "${source.programReference}" was not found under the selected school.`
          )
        )
      }
    } else {
      if (source.schoolReference || !existing?.schoolId) {
        issues.push(
          issue(
            'SCHOOL_NOT_FOUND',
            'school',
            source.schoolReference
              ? `School "${source.schoolReference}" is not in master data.`
              : 'School is not in master data.'
          )
        )
      }
      if (source.programReference) {
        const programMatch = findMasterWithFuzzy(
          programs,
          source.programReference,
          ['programCode', 'name']
        )
        program = programMatch.record
        if (program && programMatch.fuzzy) {
          warnings.push(
            issue(
              'PROGRAM_FUZZY_MATCHED',
              'program',
              `จับคู่สาขาวิชา "${source.programReference}" เป็น "${masterDisplayName(program)}"`
            )
          )
        }
      } else if (existing?.programId) {
        program = programs.find(
          (p) => String(p._id) === String(existing.programId)
        )
      }
      if (!program) {
        issues.push(
          issue(
            'PROGRAM_NOT_FOUND',
            'program',
            source.programReference
              ? `Program "${source.programReference}" was not found under the selected school.`
              : 'Program was not found under the selected school.'
          )
        )
      }
    }

    if (existing) {
      if (school) {
        const idx = issues.findIndex(
          (i) => i.code === 'SCHOOL_REQUIRED' || i.code === 'SCHOOL_NOT_FOUND'
        )
        if (idx >= 0) issues.splice(idx, 1)
      }
      if (program) {
        const idx = issues.findIndex(
          (i) => i.code === 'PROGRAM_REQUIRED' || i.code === 'PROGRAM_NOT_FOUND'
        )
        if (idx >= 0) issues.splice(idx, 1)
      }
      if (!source.name && !source.nameTh && !source.nameEn && existing.name) {
        const idx = issues.findIndex((i) => i.code === 'NAME_REQUIRED')
        if (idx >= 0) issues.splice(idx, 1)
      }
      if (!source.email && existing.email) {
        const idx = issues.findIndex((i) => i.code === 'INVALID_EMAIL')
        if (idx >= 0) issues.splice(idx, 1)
      }
    }
    const schoolId = school ? String(school._id) : undefined
    const programId = program ? String(program._id) : undefined

    if (
      !schoolId ||
      !programId ||
      !actorCanManageStudentScope(actor, schoolId, programId)
    ) {
      return {
        rowKey: source.key,
        sheet: source.sheet,
        rowNumber: source.rowNumber,
        sourceRowHash,
        sourcePreview,
        action: 'invalid',
        status: 'pending',
        issues: [
          ...issues,
          ...(!schoolId || !programId
            ? []
            : [
                issue(
                  'ROW_OUT_OF_SCOPE',
                  'scope',
                  'Row is outside your import scope.'
                )
              ])
        ],
        warnings,
        changes: [],
        expiresAt
      }
    }

    const course = source.courseReference
      ? findMaster(courses, source.courseReference, ['courseCode', 'name'])
      : undefined
    if (source.courseReference && !course) {
      issues.push(
        issue(
          'COURSE_NOT_FOUND',
          'course',
          'Course was not found; no course ID will be guessed.'
        )
      )
    } else if (
      course &&
      (!Array.isArray(course.programIds) ||
        !course.programIds.map(String).includes(programId))
    ) {
      issues.push(
        issue(
          'COURSE_PROGRAM_MISMATCH',
          'course',
          'Course is not explicitly linked to the selected program.'
        )
      )
    }

    const termInput = parseSemesterYear(source.semester, source.academicYear)
    if (termInput.conflict) {
      issues.push(
        issue(
          'ACADEMIC_TERM_YEAR_CONFLICT',
          'academicYear',
          'Semester year conflicts with academic year.'
        )
      )
    }
    const termMatches =
      termInput.semester && termInput.academicYear !== undefined
        ? terms.filter(
            (candidate) =>
              Number(candidate.academicYear) === termInput.academicYear &&
              normalizeSemester(candidate.semester) === termInput.semester
          )
        : []
    const term = termMatches.length === 1 ? termMatches[0] : undefined
    if ((source.semester || source.academicYear) && !term) {
      issues.push(
        issue(
          termMatches.length > 1
            ? 'ACADEMIC_TERM_AMBIGUOUS'
            : 'ACADEMIC_TERM_NOT_FOUND',
          'academicTermId',
          termMatches.length > 1
            ? 'Multiple academic terms match this semester and year.'
            : 'Matching academic term was not found; no term ID will be guessed.'
        )
      )
    }
    if (source.semester && termInput.academicYear === undefined) {
      issues.push(
        issue(
          'ACADEMIC_TERM_YEAR_REQUIRED',
          'academicYear',
          'Academic year is required to resolve the selected semester.'
        )
      )
    }

    // Keep the workbook's English name instead of dropping it when it differs from the Thai one.
    // A later workbook without an English name must not erase the one already stored.
    const thaiName = source.nameTh || source.name
    const sourceEnglish =
      source.nameEn && source.nameEn !== thaiName ? source.nameEn : undefined
    const storedEnglish =
      existing && typeof existing.name === 'object'
        ? existing.name.en
        : undefined
    const englishName = sourceEnglish ?? storedEnglish
    const resolvedName: StudentRecord['name'] =
      thaiName && englishName && englishName !== thaiName
        ? { th: thaiName, en: englishName }
        : source.name || source.nameTh || source.nameEn || existing?.name || ''
    const resolvedEmail = source.email || existing?.email || ''

    const payload: ImportPayload = {
      studentId: source.studentId,
      name: resolvedName,
      email: resolvedEmail,
      schoolId: (schoolId || existing?.schoolId)!,
      programId: (programId || existing?.programId)!,
      ...(source.courseReference ? { course: source.courseReference } : {}),
      ...(course ? { courseId: String(course._id) } : {}),
      ...(source.semester
        ? { semester: storedSemester(termInput.semester, source.semester) }
        : {}),
      ...(termInput.academicYear !== undefined
        ? { academicYear: termInput.academicYear }
        : {}),
      ...(term ? { academicTermId: String(term._id) } : {}),
      ...(source.admissionYear !== undefined
        ? { admissionYear: source.admissionYear }
        : {}),
      ...(source.internshipStartsAt && source.internshipEndsAt
        ? {
            internshipStartsAt: new Date(source.internshipStartsAt),
            internshipEndsAt: new Date(source.internshipEndsAt)
          }
        : {}),
      ...(source.company ? { company: source.company } : {}),
      ...(source.companyAddress
        ? { companyAddress: source.companyAddress }
        : {}),
      ...(source.province ? { province: source.province } : {}),
      ...(source.evaluatorEmail
        ? { evaluatorEmail: source.evaluatorEmail }
        : {}),
      ...(source.evaluatorName ? { evaluatorName: source.evaluatorName } : {}),
      ...(source.advisorEmail ? { advisorEmail: source.advisorEmail } : {}),
      ...(source.advisorName ? { advisorName: source.advisorName } : {}),
      ...(source.siteVisitAdvisorEmail
        ? { siteVisitAdvisorEmail: source.siteVisitAdvisorEmail }
        : {}),
      ...(source.siteVisitAdvisorName
        ? { siteVisitAdvisorName: source.siteVisitAdvisorName }
        : {})
    }

    const emailOwner = resolvedEmail
      ? existingByEmail.get(resolvedEmail)
      : undefined
    if (emailOwner && emailOwner.id !== existing?.id) {
      issues.push(
        issue(
          'STUDENT_EMAIL_ALREADY_USED',
          'email',
          'This email is already assigned to another student record.'
        )
      )
    }
    if (
      existing &&
      !actorCanManageStudentScope(actor, existing.schoolId, existing.programId)
    ) {
      return {
        rowKey: source.key,
        sheet: source.sheet,
        rowNumber: source.rowNumber,
        sourceRowHash,
        sourcePreview,
        action: 'invalid',
        status: 'pending',
        issues: [
          issue(
            'ROW_OUT_OF_SCOPE',
            'scope',
            'Row is outside your import scope.'
          )
        ],
        warnings,
        changes: [],
        expiresAt
      }
    }
    const changes = existing ? diffPayload(existing, payload) : []
    if (existing?.status === 'archived') {
      changes.push({
        field: 'status',
        before: 'archived',
        after: 'active'
      })
    }

    const action =
      issues.length > 0
        ? 'invalid'
        : !existing
          ? 'create'
          : changes.length === 0
            ? 'unchanged'
            : 'update'
    if (issues.length > 0) {
      return {
        rowKey: source.key,
        sheet: source.sheet,
        rowNumber: source.rowNumber,
        sourceRowHash,
        sourcePreview,
        action,
        status: 'pending',
        payload,
        issues,
        warnings,
        changes,
        ...(existing
          ? {
              expectedStudentId: existing.id,
              expectedUpdatedAt: existing.updatedAt,
              expectedPayloadHash: studentPayloadHash(existing)
            }
          : {}),
        expiresAt
      }
    }
    return {
      rowKey: source.key,
      sheet: source.sheet,
      rowNumber: source.rowNumber,
      sourceRowHash,
      sourcePreview,
      action,
      status: 'pending',
      ...(action === 'create' || action === 'update' ? { payload } : {}),
      issues,
      warnings,
      changes,
      ...(existing
        ? {
            expectedStudentId: existing.id,
            expectedUpdatedAt: existing.updatedAt,
            expectedPayloadHash: studentPayloadHash(existing)
          }
        : {}),
      expiresAt
    }
  }

  private resolveContactRow(
    actor: AuthenticatedActor,
    source: StudentImportSourceRow,
    existing: HydratedDocument<StudentRecord> | undefined,
    terms: readonly Record<string, unknown>[],
    academicTermId: string | undefined,
    expiresAt: Date
  ): Record<string, unknown> {
    const base = {
      rowKey: source.key,
      sheet: source.sheet,
      rowNumber: source.rowNumber,
      sourceRowHash: requestHash(source),
      sourcePreview: { studentId: source.studentId },
      status: 'pending',
      expiresAt
    }
    if (
      !existing ||
      existing.status !== 'active' ||
      !actorCanManageStudentScope(actor, existing.schoolId, existing.programId)
    ) {
      return {
        ...base,
        action: 'invalid',
        issues: [
          issue(
            'STUDENT_NOT_FOUND_IN_SCOPE',
            'studentId',
            'No active student in your scope; import students first.'
          )
        ],
        warnings: [],
        changes: []
      }
    }
    const issues = [...source.issues]
    if (
      academicTermId &&
      (existing.academicTermId !== academicTermId ||
        !terms.some((term) => String(term._id) === academicTermId))
    ) {
      issues.push(
        issue(
          'CONTACT_TERM_MISMATCH',
          'academicTermId',
          'Student does not belong to the selected active term.'
        )
      )
    }
    const contacts = source.contacts ?? {}
    const current = existing.toObject() as unknown as Record<string, unknown>
    const merged = { ...current, ...contacts }
    const warnings = []
    if (!merged.evaluatorEmail)
      warnings.push(
        issue(
          'EVALUATOR_EMAIL_MISSING',
          'evaluatorEmail',
          'Missing workplace evaluator email; invitation is not ready.'
        )
      )
    if (!merged.advisorEmail && !merged.siteVisitAdvisorEmail)
      warnings.push(
        issue(
          'ADVISOR_EMAIL_MISSING',
          'advisorEmail',
          'Missing university advisor email.'
        )
      )
    const payload: ImportPayload = {
      studentId: existing.studentId,
      name: existing.name,
      email: existing.email,
      schoolId: existing.schoolId,
      programId: existing.programId,
      academicTermId: existing.academicTermId,
      academicYear: existing.academicYear,
      semester: existing.semester,
      ...(existing.courseId ? { courseId: existing.courseId } : {}),
      ...(existing.course ? { course: existing.course } : {}),
      ...(existing.company ? { company: existing.company } : {}),
      ...(existing.companyAddress
        ? { companyAddress: existing.companyAddress }
        : {}),
      ...(existing.province ? { province: existing.province } : {}),
      ...contacts
    }
    const changes = diffPayload(existing, payload)
    return {
      ...base,
      sourcePreview: { ...publicStudentPayload(payload), ...contacts },
      action: issues.length
        ? 'invalid'
        : changes.length
          ? 'update'
          : 'unchanged',
      ...(issues.length === 0 && changes.length ? { payload } : {}),
      issues,
      warnings,
      changes,
      expectedStudentId: existing.id,
      expectedUpdatedAt: existing.updatedAt,
      expectedPayloadHash: studentPayloadHash(existing)
    }
  }

  private async commitRow(
    actor: AuthenticatedActor,
    batchId: string,
    commitId: string,
    decision: StudentImportDecision,
    requestId: string
  ): Promise<'created' | 'updated' | 'unchanged'> {
    try {
      return await runWithTransaction(this.connection, async (session) => {
        const now = new Date()
        const batch = await this.batches
          .findOne({
            _id: batchId,
            actorId: actor.id,
            expiresAt: { $gt: now }
          })
          .session(session ?? null)
          .exec()
        if (!batch) throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND' })
        const row = await this.rows
          .findOne({ _id: decision.rowId, batchId, actorId: actor.id })
          .session(session ?? null)
          .exec()
        if (!row) throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND' })
        if (row.status === 'committed') {
          if (
            row.confirmedAction !== decision.action ||
            (row.outcome !== 'created' && row.outcome !== 'updated')
          ) {
            throw new ConflictException({
              code: 'IMPORT_ROW_ALREADY_COMMITTED'
            })
          }
          await this.setCommitDecisionOutcome(
            commitId,
            decision.rowId,
            row.outcome,
            session
          )
          return row.outcome
        }
        if (
          row.status !== 'pending' ||
          row.action !== decision.action ||
          (row.action !== 'create' && row.action !== 'update') ||
          row.issues.length > 0 ||
          !row.payload
        ) {
          throw new ConflictException({ code: 'IMPORT_ROW_NOT_COMMITTABLE' })
        }

        const payload = row.payload as ImportPayload
        const resourceScopes = [
          {
            schoolIds: [payload.schoolId],
            programIds: [payload.programId]
          }
        ]
        if (
          !actorCanManageStudentScope(
            actor,
            payload.schoolId,
            payload.programId
          )
        ) {
          throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND' })
        }
        await this.assertCurrentReferences(payload, session)
        let outcome: 'created' | 'updated'
        if (decision.action === 'create') {
          const exists = await this.students
            .findOne({
              $or: [{ studentId: payload.studentId }, { email: payload.email }]
            })
            .collation({ locale: 'en', strength: 2 })
            .session(session ?? null)
            .exec()
          if (exists) {
            throw new ConflictException({ code: 'IMPORT_ROW_CHANGED' })
          }
          await new this.students({
            ...payload,
            status: 'active'
          }).save(session ? { session } : {})
          outcome = 'created'
        } else {
          const emailOwner = await this.students
            .findOne({
              email: payload.email,
              _id: { $ne: row.expectedStudentId }
            })
            .collation({ locale: 'en', strength: 2 })
            .session(session ?? null)
            .exec()
          if (emailOwner) {
            throw new ConflictException({ code: 'IMPORT_EMAIL_ALREADY_USED' })
          }
          const existing = await this.students
            .findOne({
              _id: row.expectedStudentId,
              studentId: payload.studentId,
              updatedAt: row.expectedUpdatedAt
            })
            .session(session ?? null)
            .exec()
          if (
            !existing ||
            !['active', 'archived'].includes(existing.status) ||
            studentPayloadHash(existing) !== row.expectedPayloadHash ||
            !actorCanManageStudentScope(
              actor,
              existing.schoolId,
              existing.programId
            )
          ) {
            throw new ConflictException({ code: 'IMPORT_ROW_CHANGED' })
          }
          resourceScopes.push({
            schoolIds: [existing.schoolId],
            programIds: [existing.programId]
          })
          const update = {
            ...toStudentUpdate(payload),
            ...(existing.status === 'archived'
              ? { status: 'active', archivedAt: null }
              : {})
          }
          const result = await this.students.updateOne(
            { _id: existing.id, updatedAt: row.expectedUpdatedAt },
            { $set: update },
            { runValidators: true, ...(session ? { session } : {}) }
          )
          if (result.matchedCount !== 1) {
            throw new ConflictException({ code: 'IMPORT_ROW_CHANGED' })
          }
          outcome = 'updated'
        }

        const rowUpdate = await this.rows.updateOne(
          { _id: row.id, batchId, actorId: actor.id, status: 'pending' },
          {
            $set: {
              status: 'committed',
              confirmedAction: decision.action,
              outcome
            },
            $unset: {
              payload: '',
              changes: '',
              expectedStudentId: '',
              expectedUpdatedAt: '',
              expectedPayloadHash: ''
            }
          },
          session ? { session } : {}
        )
        if (rowUpdate.matchedCount !== 1) {
          throw new ConflictException({ code: 'IMPORT_ROW_CHANGED' })
        }
        await this.setCommitDecisionOutcome(
          commitId,
          decision.rowId,
          outcome,
          session
        )
        await this.auditService.record(
          {
            requestId,
            actorId: actor.id,
            actorEmail: actor.email,
            action: `students.import.${outcome}`,
            route: 'POST /api/v2/students/imports/:batchId/commit',
            method: 'POST',
            resourceScopes,
            metadata: { batchId, rowId: row.id, commitId, outcome }
          },
          session
        )
        return outcome
      })
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException({ code: 'IMPORT_ROW_CHANGED' })
      }
      throw error
    }
  }

  private async setCommitDecisionOutcome(
    commitId: string,
    rowId: string,
    outcome: 'created' | 'updated' | 'unchanged',
    session?: ClientSession
  ): Promise<void> {
    const result = await this.commits.updateOne(
      { _id: commitId, 'decisions.rowId': rowId },
      { $set: { 'decisions.$.outcome': outcome } },
      session ? { session } : {}
    )
    if (result.matchedCount !== 1) {
      throw new ConflictException({ code: 'IMPORT_COMMIT_RETRY' })
    }
  }

  private async assertCurrentReferences(
    payload: ImportPayload,
    session?: ClientSession
  ): Promise<void> {
    const school = await this.schools
      .exists({ _id: payload.schoolId, status: 'active' })
      .session(session ?? null)
    const program = await this.programs
      .exists({
        _id: payload.programId,
        schoolId: payload.schoolId,
        status: 'active'
      })
      .session(session ?? null)
    if (!school || !program) {
      throw new ConflictException({
        code: 'IMPORT_REFERENCES_CHANGED',
        message:
          'ข้อมูลสำนักวิชาหรือหลักสูตรเปลี่ยนหลังตรวจไฟล์ กรุณาตรวจไฟล์อีกครั้ง'
      })
    }
    try {
      await lockActiveAcademicScope(
        this.schools,
        this.programs,
        { schoolId: payload.schoolId, programId: payload.programId },
        session
      )
    } catch (error) {
      if (
        error instanceof ConflictException ||
        error instanceof UnprocessableEntityException
      ) {
        throw new ConflictException({
          code: 'IMPORT_REFERENCES_CHANGED',
          message:
            'ข้อมูลสำนักวิชาหรือหลักสูตรเปลี่ยนหลังตรวจไฟล์ กรุณาตรวจไฟล์อีกครั้ง'
        })
      }
      throw error
    }

    if (payload.courseId) {
      const course = await this.courses
        .exists({
          _id: payload.courseId,
          programIds: payload.programId,
          status: 'active'
        })
        .session(session ?? null)
      if (!course) {
        throw new ConflictException({
          code: 'IMPORT_REFERENCES_CHANGED',
          message: 'ข้อมูลรายวิชาเปลี่ยนหลังตรวจไฟล์ กรุณาตรวจไฟล์อีกครั้ง'
        })
      }
    }

    if (payload.academicTermId) {
      const term = await this.terms
        .findOne({
          _id: payload.academicTermId,
          status: { $ne: 'archived' }
        })
        .select('academicYear semester')
        .session(session ?? null)
        .lean()
        .exec()
      if (
        !term ||
        payload.academicYear === undefined ||
        payload.semester === undefined ||
        term.academicYear !== payload.academicYear ||
        normalizeSemester(term.semester) !== normalizeSemester(payload.semester)
      ) {
        throw new ConflictException({
          code: 'IMPORT_REFERENCES_CHANGED',
          message: 'ข้อมูลภาคการศึกษาเปลี่ยนหลังตรวจไฟล์ กรุณาตรวจไฟล์อีกครั้ง'
        })
      }
    }
  }

  private async markBatchCompleted(
    batchId: string,
    actorId: string
  ): Promise<void> {
    const pendingRows = await this.rows.countDocuments({
      batchId,
      actorId,
      action: { $in: ['create', 'update'] },
      status: 'pending'
    })
    if (pendingRows === 0) {
      await this.batches.updateOne(
        { _id: batchId, actorId },
        { $set: { status: 'committed' } }
      )
    }
  }

  private async getBatchResponse(
    actor: AuthenticatedActor,
    batchId: string
  ): Promise<unknown> {
    const batch = await this.findActiveBatch(actor.id, batchId)
    if (!batch) throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND' })
    const rows = await this.rows
      .find({ batchId, actorId: actor.id })
      .sort({ rowNumber: 1, _id: 1 })
      .exec()
    const summary = {
      total: rows.length,
      creates: rows.filter((row) => row.action === 'create').length,
      updates: rows.filter((row) => row.action === 'update').length,
      unchanged: rows.filter((row) => row.action === 'unchanged').length,
      invalid: rows.filter((row) => row.action === 'invalid').length,
      warnings: rows.filter((row) => row.warnings.length > 0).length,
      committed: rows.filter((row) => row.status === 'committed').length
    }
    return {
      batchId: batch.id,
      sourceName: batch.sourceName,
      mode: batch.mode ?? 'students',
      academicTermId: batch.academicTermId,
      checksum: batch.checksum,
      expiresAt: batch.expiresAt.toISOString(),
      status: batch.status,
      questionFieldsDetected: batch.questionFields,
      skippedSheets: (batch.skippedSheets ?? []).map((sheet) => ({
        name: sheet.name,
        rows: sheet.rows
      })),
      summary,
      items: rows.map((row) => ({
        id: row.id,
        sheet: row.sheet,
        rowNumber: row.rowNumber,
        student: {
          ...(row.sourcePreview ?? {}),
          ...(row.payload ? publicStudentPayload(row.payload) : {})
        },
        action: row.action,
        status: row.status,
        outcome: row.outcome,
        issues: row.issues,
        warnings: row.warnings,
        changes: row.changes
      }))
    }
  }

  private findActiveBatch(
    actorId: string,
    batchId: string
  ): Promise<HydratedDocument<StudentImportBatchRecord> | null> {
    return this.batches
      .findOne({ _id: batchId, actorId, expiresAt: { $gt: new Date() } })
      .exec()
  }
}

function assertSupportedWorkbook(sourceName: string, buffer: Buffer): void {
  const extension = basename(sourceName.replaceAll('\\', '/'))
    .toLowerCase()
    .split('.')
    .pop()
  const zipSignature =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    [0x03, 0x05, 0x07].includes(buffer[2] ?? -1) &&
    [0x04, 0x06, 0x08].includes(buffer[3] ?? -1)
  if (extension === 'xlsx' && zipSignature) return
  if (extension === 'csv' && !buffer.includes(0) && isUtf8(buffer)) {
    return
  }
  throw new UnprocessableEntityException({ code: 'WORKBOOK_TYPE_INVALID' })
}

function isUtf8(buffer: Buffer): boolean {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buffer)
    return true
  } catch {
    return false
  }
}

function sanitizeSourceName(value: string): string {
  return basename(value.replaceAll('\\', '/'))
    .split('')
    .filter((character) => {
      const code = character.charCodeAt(0)
      return code > 31 && code !== 127
    })
    .join('')
    .slice(0, 120)
}

function findMaster(
  records: readonly Record<string, unknown>[],
  value: string,
  fields: readonly string[]
): Record<string, unknown> | undefined {
  const needle = normalizeLabel(value)
  const matches = records.filter((record) => {
    const candidates = fields.flatMap((field) => {
      const candidate = record[field]
      if (candidate && typeof candidate === 'object') {
        return Object.values(candidate as Record<string, unknown>)
      }
      return [candidate]
    })
    return candidates.some(
      (candidate) => normalizeMasterText(candidate) === needle
    )
  })
  return matches.length === 1 ? matches[0] : undefined
}

function masterDisplayName(record: Record<string, unknown>): string {
  const codeFallback =
    typeof record.schoolCode === 'string'
      ? record.schoolCode
      : typeof record.programCode === 'string'
        ? record.programCode
        : ''
  const name = record.name
  if (name && typeof name === 'object') {
    const obj = name as Record<string, unknown>
    const th = typeof obj.th === 'string' ? obj.th : ''
    const en = typeof obj.en === 'string' ? obj.en : ''
    return th || en || codeFallback
  }
  return typeof name === 'string' ? name : codeFallback
}

function levenshtein(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const dp = Array.from({ length: m + 1 }, (_, i) => i)
  for (let j = 1; j <= n; j++) {
    let prev = dp[0]!
    dp[0] = j
    for (let i = 1; i <= m; i++) {
      const temp = dp[i]!
      dp[i] =
        a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[i]!, dp[i - 1]!)
      prev = temp
    }
  }
  return dp[m]!
}

function findMasterWithFuzzy(
  records: readonly Record<string, unknown>[],
  value: string,
  fields: readonly string[]
): { record: Record<string, unknown> | undefined; fuzzy: boolean } {
  const exact = findMaster(records, value, fields)
  if (exact) return { record: exact, fuzzy: false }
  const needle = normalizeLabel(value)
  if (needle.length < 4) return { record: undefined, fuzzy: false }
  let bestDist = Infinity
  let best: Record<string, unknown>[] = []
  for (const record of records) {
    const candidates = fields.flatMap((field) => {
      const candidate = record[field]
      if (candidate && typeof candidate === 'object') {
        return Object.values(candidate as Record<string, unknown>)
      }
      return [candidate]
    })
    for (const c of candidates) {
      const cand = normalizeMasterText(c)
      if (cand.length < 4) continue
      const maxAllowed = Math.min(
        3,
        Math.floor(Math.max(needle.length, cand.length) * 0.25)
      )
      if (maxAllowed < 1 || Math.abs(cand.length - needle.length) > maxAllowed)
        continue
      const dist = levenshtein(needle, cand)
      if (dist <= maxAllowed) {
        if (dist < bestDist) {
          bestDist = dist
          best = [record]
        } else if (dist === bestDist && !best.includes(record)) {
          best.push(record)
        }
      }
    }
  }
  return best.length === 1
    ? { record: best[0], fuzzy: true }
    : { record: undefined, fuzzy: false }
}

function normalizeLabel(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^school of\s+/i, '')
    .replace(/^สำนักวิชา\s*/, '')
    .replace(/^หลักสูตร\s*/, '')
    .replace(/^สาขาวิชา\s*/, '')
    .replace(/^สาขา\s*/, '')
    .replace(/&/g, 'and')
    .replace(/\s+/g, ' ')
}

function normalizeSemester(value: unknown): string {
  const normalized = normalizeMasterText(value)
  if (['1', 'first', 'ต้น', 'ภาคการศึกษาต้น'].includes(normalized)) return '1'
  if (['2', 'second', 'ปลาย', 'ภาคการศึกษาปลาย'].includes(normalized))
    return '2'
  if (
    ['3', 'third', 'summer', 'ภาคการศึกษาฤดูร้อน'].includes(normalized) ||
    normalized.includes('ฤดูร้อน')
  ) {
    return '3'
  }
  return normalized
}

function normalizeMasterText(value: unknown): string {
  if (typeof value === 'string') return normalizeLabel(value)
  if (typeof value === 'number' && Number.isFinite(value)) {
    return normalizeLabel(String(value))
  }
  return ''
}

function parseSemesterYear(
  sourceSemester: string | undefined,
  sourceYear: number | undefined
): { semester?: string; academicYear?: number; conflict: boolean } {
  if (!sourceSemester) {
    return {
      ...(sourceYear !== undefined ? { academicYear: sourceYear } : {}),
      conflict: false
    }
  }
  const match = sourceSemester.match(
    /^\s*([123]|first|second|third|summer)\s*[-/]\s*(\d{4})\s*$/i
  )
  if (!match) {
    return {
      semester: normalizeSemester(sourceSemester),
      ...(sourceYear !== undefined ? { academicYear: sourceYear } : {}),
      conflict: false
    }
  }
  const semester = normalizeSemester(match[1])
  const year = Number(match[2])
  return {
    semester,
    academicYear: sourceYear ?? year,
    conflict: sourceYear !== undefined && sourceYear !== year
  }
}

function storedSemester(semester: string | undefined, raw: string): string {
  if (semester === '1') return 'ภาคการศึกษาต้น'
  if (semester === '2') return 'ภาคการศึกษาปลาย'
  if (semester === '3') return 'ภาคการศึกษาฤดูร้อน'
  return raw
}

function issue(
  code: string,
  field: string,
  message: string
): StudentImportIssue {
  return { code, field, message }
}

function actorCanManageStudentScope(
  actor: AuthenticatedActor,
  schoolId: string,
  programId: string
): boolean {
  if (actor.roles.includes('systemAdmin')) return true
  const scopes = actor.roleScopes
    ? actor.roleScopes.filter(
        (scope) =>
          scope.role === 'internshipStaff' &&
          actor.roles.includes('internshipStaff')
      )
    : actor.roles.length === 1 && actor.roles[0] === 'internshipStaff'
      ? [
          {
            tenant: actor.scope.tenant,
            schoolIds: actor.scope.schoolIds,
            programIds: actor.scope.programIds
          }
        ]
      : []
  return scopes.some((scope) => {
    if (scope.tenant) return true
    const hasSchool = scope.schoolIds.length > 0
    const hasProgram = scope.programIds.length > 0
    return (
      (hasSchool || hasProgram) &&
      (!hasSchool || scope.schoolIds.includes(schoolId)) &&
      (!hasProgram || scope.programIds.includes(programId))
    )
  })
}

function diffPayload(
  existing: HydratedDocument<StudentRecord>,
  payload: ImportPayload
): Record<string, unknown>[] {
  const current = existing.toObject() as unknown as Record<string, unknown>
  const fields = Object.keys(payload)
  return fields.flatMap((field) => {
    const before = current[field]
    const after = payload[field]
    if (
      field === 'semester' &&
      normalizeSemester(before) === normalizeSemester(after)
    )
      return []
    if (stableValue(before) === stableValue(after)) return []
    return [
      { field, before: safeDiffValue(before), after: safeDiffValue(after) }
    ]
  })
}

function studentPayloadHash(student: HydratedDocument<StudentRecord>): string {
  const value = student.toObject() as unknown as Record<string, unknown>
  return requestHash({
    studentId: value.studentId,
    name: value.name,
    email: value.email,
    schoolId: value.schoolId,
    programId: value.programId,
    courseId: value.courseId,
    course: value.course,
    academicTermId: value.academicTermId,
    semester: value.semester,
    academicYear: value.academicYear,
    admissionYear: value.admissionYear,
    company: value.company,
    companyAddress: value.companyAddress,
    province: value.province,
    ...Object.fromEntries(
      STUDENT_CONTACT_FIELDS.map((field) => [field, value[field]])
    )
  })
}

function toStudentUpdate(payload: ImportPayload): Record<string, unknown> {
  return { ...payload }
}

function publicStudentPayload(
  payload: Record<string, unknown>
): Record<string, unknown> {
  return {
    studentId: payload.studentId,
    name: payload.name,
    email: payload.email,
    schoolId: payload.schoolId,
    programId: payload.programId,
    ...Object.fromEntries(
      STUDENT_CONTACT_FIELDS.filter(
        (field) => payload[field] !== undefined
      ).map((field) => [field, payload[field]])
    ),
    ...(payload.course ? { course: payload.course } : {}),
    ...(payload.semester ? { semester: payload.semester } : {}),
    ...(payload.academicYear ? { academicYear: payload.academicYear } : {}),
    ...(payload.company ? { company: payload.company } : {}),
    ...(payload.companyAddress
      ? { companyAddress: payload.companyAddress }
      : {}),
    ...(payload.province ? { province: payload.province } : {})
  }
}

function publicSourcePreview(
  source: StudentImportSourceRow
): Record<string, unknown> {
  return {
    studentId: source.studentId,
    name: { th: source.nameTh, en: source.nameEn },
    email: source.email,
    schoolReference: source.schoolReference,
    programReference: source.programReference,
    ...(source.courseReference ? { course: source.courseReference } : {}),
    ...(source.semester ? { semester: source.semester } : {}),
    ...(source.company ? { company: source.company } : {}),
    ...(source.companyAddress ? { companyAddress: source.companyAddress } : {}),
    ...(source.province ? { province: source.province } : {}),
    ...(source.evaluatorEmail ? { evaluatorEmail: source.evaluatorEmail } : {}),
    ...(source.evaluatorName ? { evaluatorName: source.evaluatorName } : {}),
    ...(source.advisorEmail ? { advisorEmail: source.advisorEmail } : {}),
    ...(source.advisorName ? { advisorName: source.advisorName } : {}),
    ...(source.siteVisitAdvisorEmail
      ? { siteVisitAdvisorEmail: source.siteVisitAdvisorEmail }
      : {}),
    ...(source.siteVisitAdvisorName
      ? { siteVisitAdvisorName: source.siteVisitAdvisorName }
      : {}),
    ...(source.admissionYear !== undefined
      ? { admissionYear: source.admissionYear }
      : {})
  }
}

function safeDiffValue(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString()
  if (value && typeof value === 'object' && '_id' in value) {
    return String(value._id)
  }
  return value
}

function stableValue(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    item instanceof Date ? item.toISOString() : item
  )
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  )
}
