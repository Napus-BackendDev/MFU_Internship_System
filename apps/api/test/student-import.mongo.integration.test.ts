import * as XLSX from 'xlsx'
import type { INestApplication } from '@nestjs/common'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import { createConnection, type Connection, type Model } from 'mongoose'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { RequestHandler } from 'express'
import type { AuthenticatedActor } from '@internship/shared-types'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest'

import {
  AcademicTermRecord,
  AcademicTermSchema,
  CourseRecord,
  CourseSchema,
  ProgramRecord,
  ProgramSchema,
  SchoolRecord,
  SchoolSchema
} from '../src/academic/academic.schema.js'
import { AuditLogRecord, AuditLogSchema } from '../src/audit/audit.schema.js'
import { AuditService } from '../src/audit/audit.service.js'
import { StudentRecord, StudentSchema } from '../src/members/members.schema.js'
import type { AuthenticatedRequest } from '../src/common/http.js'
import { MembersController } from '../src/members/members.controller.js'
import { MembersService } from '../src/members/members.service.js'
import {
  StudentImportBatchRecord,
  StudentImportBatchSchema,
  StudentImportCommitRecord,
  StudentImportCommitSchema,
  StudentImportRowRecord,
  StudentImportRowSchema
} from '../src/members/student-import.schema.js'
import { StudentImportService } from '../src/members/student-import.service.js'

interface PreviewResponse {
  batchId: string
  mode?: 'students' | 'contacts'
  questionFieldsDetected: string[]
  items: Array<{
    id: string
    action: 'create' | 'update' | 'unchanged' | 'invalid'
    status: string
    student?: { studentId: string; name: { th: string; en: string } }
    issues: Array<{ code: string; message?: string }>
    warnings?: Array<{ code: string; message: string }>
    changes: Array<{ field: string; before: unknown; after: unknown }>
  }>
}

describe('student import on an isolated MongoDB replica set', () => {
  let replicaSet: MongoMemoryReplSet
  let connection: Connection
  let service: StudentImportService
  let students: Model<StudentRecord>
  let schools: Model<SchoolRecord>
  let programs: Model<ProgramRecord>
  let courses: Model<CourseRecord>
  let terms: Model<AcademicTermRecord>
  let batches: Model<StudentImportBatchRecord>
  let rows: Model<StudentImportRowRecord>
  let commits: Model<StudentImportCommitRecord>
  let auditLogs: Model<AuditLogRecord>
  let auditService: AuditService
  let app: INestApplication
  let schoolId: string
  let programId: string
  const actor: AuthenticatedActor = {
    id: 'staff-1',
    email: 'staff@mfu.ac.th',
    displayName: 'Import Staff',
    roles: ['systemAdmin'],
    scope: { tenant: true, schoolIds: [], programIds: [] }
  }

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({
      binary: {
        ...(process.env.TEST_MONGODB_SYSTEM_BINARY
          ? { systemBinary: process.env.TEST_MONGODB_SYSTEM_BINARY }
          : {}),
        ...(process.platform === 'win32' && process.arch === 'arm64'
          ? { arch: 'x64' as const }
          : {}),
        version: process.env.TEST_MONGODB_VERSION ?? '8.0.28'
      },
      replSet: { count: 1, storageEngine: 'wiredTiger' }
    })
    connection = await createConnection(replicaSet.getUri()).asPromise()
    students = connection.model(StudentRecord.name, StudentSchema)
    schools = connection.model(SchoolRecord.name, SchoolSchema)
    programs = connection.model(ProgramRecord.name, ProgramSchema)
    courses = connection.model(CourseRecord.name, CourseSchema)
    terms = connection.model(AcademicTermRecord.name, AcademicTermSchema)
    batches = connection.model(
      StudentImportBatchRecord.name,
      StudentImportBatchSchema
    )
    rows = connection.model(StudentImportRowRecord.name, StudentImportRowSchema)
    commits = connection.model(
      StudentImportCommitRecord.name,
      StudentImportCommitSchema
    )
    auditLogs = connection.model(AuditLogRecord.name, AuditLogSchema)
    auditService = new AuditService(auditLogs)
    service = new StudentImportService(
      connection,
      students,
      schools,
      programs,
      courses,
      terms,
      batches,
      rows,
      commits,
      auditService
    )
    const moduleRef = await Test.createTestingModule({
      controllers: [MembersController],
      providers: [
        { provide: MembersService, useValue: {} },
        { provide: StudentImportService, useValue: service }
      ]
    }).compile()
    app = moduleRef.createNestApplication()
    app.setGlobalPrefix('api/v2')
    const injectTestActor: RequestHandler = (request, _response, next) => {
      Object.assign(request, {
        actor,
        requestId: 'student-import-http-test'
      } satisfies Pick<AuthenticatedRequest, 'actor' | 'requestId'>)
      next()
    }
    app.use(injectTestActor)
    await app.init()
    await Promise.all([
      students.init(),
      schools.init(),
      programs.init(),
      courses.init(),
      terms.init(),
      batches.init(),
      rows.init(),
      commits.init(),
      auditLogs.init()
    ])
  }, 180_000)

  afterAll(async () => {
    await app?.close()
    await connection?.close()
    await replicaSet?.stop()
  }, 30_000)

  beforeEach(async () => {
    await Promise.all([
      students.deleteMany({}),
      schools.deleteMany({}),
      programs.deleteMany({}),
      courses.deleteMany({}),
      terms.deleteMany({}),
      batches.deleteMany({}),
      rows.deleteMany({}),
      commits.deleteMany({}),
      auditLogs.deleteMany({})
    ])
    const school = await schools.create({
      schoolCode: 'ADT',
      name: {
        th: 'สำนักวิชาเทคโนโลยีดิจิทัล',
        en: 'School of Digital Technology'
      },
      status: 'active'
    })
    schoolId = school.id
    const program = await programs.create({
      schoolId,
      programCode: 'SE',
      name: { th: 'วิศวกรรมซอฟต์แวร์', en: 'Software Engineering' },
      status: 'active'
    })
    programId = program.id
    await courses.create({
      courseCode: 'SWE491',
      programIds: [programId],
      name: { th: 'สหกิจศึกษา', en: 'Cooperative Education' },
      status: 'active'
    })
    await terms.create({
      code: '1/2566',
      academicYear: 2566,
      semester: '1',
      startsAt: new Date('2023-06-01T00:00:00.000Z'),
      endsAt: new Date('2023-10-31T00:00:00.000Z'),
      status: 'closed'
    })
  })

  function workbookBuffer(
    records: readonly Record<string, unknown>[],
    sheetName = 'Students'
  ): Buffer {
    const workbook = XLSX.utils.book_new()
    const sheet = XLSX.utils.json_to_sheet([...records])
    XLSX.utils.book_append_sheet(workbook, sheet, sheetName)
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer
  }

  function sourceRow(
    studentId = '6631503001',
    overrides: Record<string, unknown> = {}
  ): Record<string, unknown> {
    return {
      'รหัสนักศึกษา (studentId)': studentId,
      'ชื่อ-นามสกุลไทย (nameTh)': 'นางสาวตัวอย่าง ระบบ',
      'ชื่อ-นามสกุลอังกฤษ (nameEn)': 'Example Student',
      'อีเมลนักศึกษา (email)': 'example.student@lamduan.mfu.ac.th',
      'รหัสสำนักวิชา (schoolCode)': 'ADT',
      'รหัสหลักสูตร (programCode)': 'SE',
      'รหัสวิชา (courseCode)': 'SWE491',
      'ภาคการศึกษา (semester)': '1/2566',
      'ปีการศึกษา (admissionYear)': 2566,
      'Hard Skill 1': 5,
      ...overrides
    }
  }

  it('does not propose updates for equivalent semester labels after a manual edit', async () => {
    const file = workbookBuffer([sourceRow()])
    const initial = (await service.preview(
      actor,
      'students.xlsx',
      file
    )) as PreviewResponse
    await service.commit(
      actor,
      initial.batchId,
      'create-semester-test',
      [{ rowId: initial.items[0]!.id, action: 'create' }],
      'qa-semester'
    )
    await students.updateOne(
      { studentId: '6631503001' },
      { $set: { semester: '1' } }
    )
    const repeat = (await service.preview(
      actor,
      'students.xlsx',
      file
    )) as PreviewResponse
    expect(repeat.items[0]).toMatchObject({
      action: 'unchanged',
      changes: [],
      issues: []
    })
    await students.updateOne(
      { studentId: '6631503001' },
      { $set: { semester: '2' } }
    )
    const changed = (await service.preview(
      actor,
      'students.xlsx',
      file
    )) as PreviewResponse
    expect(changed.items[0]).toMatchObject({ action: 'update' })
    expect(changed.items[0]?.changes).toContainEqual({
      field: 'semester',
      before: '2',
      after: 'ภาคการศึกษาต้น'
    })
  })

  it('keeps the workbook English name next to the Thai name and stays idempotent', async () => {
    const file = workbookBuffer([sourceRow('6631503002')])
    const initial = (await service.preview(
      actor,
      'students.xlsx',
      file
    )) as PreviewResponse
    await service.commit(
      actor,
      initial.batchId,
      'create-english-name',
      [{ rowId: initial.items[0]!.id, action: 'create' }],
      'qa-english-name'
    )
    const stored = await students.findOne({ studentId: '6631503002' }).lean()
    expect(stored?.name).toEqual({
      th: 'นางสาวตัวอย่าง ระบบ',
      en: 'Example Student'
    })
    const repeat = (await service.preview(
      actor,
      'students.xlsx',
      file
    )) as PreviewResponse
    expect(repeat.items[0]).toMatchObject({ action: 'unchanged', changes: [] })
  })

  it('does not erase a stored English name when a later workbook has none', async () => {
    const withEnglish = workbookBuffer([sourceRow('6631503003')])
    const first = (await service.preview(
      actor,
      'students.xlsx',
      withEnglish
    )) as PreviewResponse
    await service.commit(
      actor,
      first.batchId,
      'create-keep-english',
      [{ rowId: first.items[0]!.id, action: 'create' }],
      'qa-keep-english'
    )
    const withoutEnglish = workbookBuffer([
      sourceRow('6631503003', { 'ชื่อ-นามสกุลอังกฤษ (nameEn)': undefined })
    ])
    const second = (await service.preview(
      actor,
      'students.xlsx',
      withoutEnglish
    )) as PreviewResponse
    expect(second.items[0]).toMatchObject({ action: 'unchanged', changes: [] })
  })

  it('previews and commits evaluator name and legacy-spelled email columns without creating access or sending mail', async () => {
    const preview = (await service.preview(
      actor,
      'students.xlsx',
      workbookBuffer([
        sourceRow('6631503999', {
          evaluatorName: 'Workplace Evaluator',
          'Evaluter Email': 'Evaluator@Example.test'
        })
      ])
    )) as PreviewResponse
    expect(preview.items[0]).toMatchObject({ action: 'create', issues: [] })
    await service.commit(
      actor,
      preview.batchId,
      'import-evaluator-contacts',
      [{ rowId: preview.items[0]!.id, action: 'create' }],
      'qa-workbook'
    )
    await expect(
      students.findOne({ studentId: '6631503999' }).lean()
    ).resolves.toMatchObject({
      evaluatorName: 'Workplace Evaluator',
      evaluatorEmail: 'evaluator@example.test'
    })
    expect(await connection.collection('evaluators').countDocuments()).toBe(0)
    expect(
      await connection.collection('evaluationAssignments').countDocuments()
    ).toBe(0)
    expect(await connection.collection('invitations').countDocuments()).toBe(0)
    expect(await connection.collection('deliveries').countDocuments()).toBe(0)
  })

  it('matches contacts to an existing student in the chosen term without overwriting profile data or sending mail', async () => {
    const initial = (await service.preview(
      actor,
      'students.xlsx',
      workbookBuffer([sourceRow()])
    )) as PreviewResponse
    await service.commit(
      actor,
      initial.batchId,
      'seed-contact-student',
      [{ rowId: initial.items[0]!.id, action: 'create' }],
      'contacts-test'
    )
    const student = await students.findOne({ studentId: '6631503001' }).orFail()
    const contacts = workbookBuffer([
      {
        studentId: student.studentId,
        advisorName: 'University adviser',
        advisorEmail: 'academic@example.test',
        siteVisitAdvisorName: 'Site visitor',
        siteVisitAdvisorEmail: 'visit@example.test',
        evaluatorEmail: 'mentor@example.test'
      }
    ])
    const server = app.getHttpServer() as Parameters<typeof request>[0]
    const response = await request(server)
      .post(
        `/api/v2/students/import-preview?mode=contacts&academicTermId=${student.academicTermId}`
      )
      .attach('file', contacts, 'checklist.xlsx')
      .expect(201)
    const preview = response.body as PreviewResponse
    expect(preview.items[0]).toMatchObject({ action: 'update', issues: [] })
    const decision = [
      { rowId: preview.items[0]!.id, action: 'update' as const }
    ]
    await service.commit(
      actor,
      preview.batchId,
      'commit-contacts',
      decision,
      'contacts-test'
    )
    await service.commit(
      actor,
      preview.batchId,
      'commit-contacts',
      decision,
      'contacts-test'
    )
    const updated = await students.findById(student.id).orFail()
    expect(updated).toMatchObject({
      name: student.name,
      email: student.email,
      advisorName: 'University adviser',
      advisorEmail: 'academic@example.test',
      siteVisitAdvisorEmail: 'visit@example.test',
      evaluatorEmail: 'mentor@example.test'
    })
    expect(await students.countDocuments()).toBe(1)
    expect(await connection.collection('deliveries').countDocuments()).toBe(0)
    const repeat = (await service.preview(actor, 'checklist.xlsx', contacts, {
      mode: 'contacts',
      academicTermId: student.academicTermId
    })) as PreviewResponse
    expect(repeat.items[0]!.action).toBe('unchanged')
  })

  it('matches contacts directly by studentId without requiring academicTermId query parameter', async () => {
    const term = await terms.findOne().orFail()
    const student = await students.create({
      studentId: '6631503099',
      name: 'Direct Contact Match Student',
      email: 'direct-match@example.test',
      schoolId,
      programId,
      academicTermId: term.id,
      academicYear: term.academicYear,
      semester: term.semester
    })
    const contacts = workbookBuffer([
      {
        studentId: student.studentId,
        advisorName: 'Direct Advisor',
        advisorEmail: 'direct-advisor@example.test',
        evaluatorEmail: 'direct-evaluator@example.test'
      }
    ])
    const server = app.getHttpServer() as Parameters<typeof request>[0]
    const response = await request(server)
      .post('/api/v2/students/import-preview?mode=contacts')
      .attach('file', contacts, 'checklist.xlsx')
      .expect(201)
    const preview = response.body as PreviewResponse
    expect(preview.items[0]).toMatchObject({ action: 'update', issues: [] })
    expect(preview.items[0]!.student).toMatchObject({
      studentId: student.studentId
    })
  })

  it('rejects unknown, out-of-scope and wrong-term contact matches without leaking the stored profile', async () => {
    const term = await terms.findOne().orFail()
    const existing = await students.create({
      studentId: '6631503001',
      name: 'Private profile',
      email: 'private@example.test',
      schoolId,
      programId,
      academicTermId: term.id,
      academicYear: term.academicYear,
      semester: term.semester
    })
    const contacts = workbookBuffer([
      { studentId: existing.studentId, evaluatorEmail: 'mentor@example.test' },
      { studentId: '6631503999', evaluatorEmail: 'other@example.test' }
    ])
    const scopedActor: AuthenticatedActor = {
      ...actor,
      roles: ['internshipStaff'],
      scope: { tenant: false, schoolIds: ['another-school'], programIds: [] }
    }
    const outOfScope = (await service.preview(
      scopedActor,
      'checklist.xlsx',
      contacts,
      { mode: 'contacts', academicTermId: term.id }
    )) as PreviewResponse
    expect(outOfScope.items.every((row) => row.action === 'invalid')).toBe(true)
    expect(JSON.stringify(outOfScope)).not.toContain('Private profile')
    const wrongTerm = (await service.preview(
      actor,
      'checklist.xlsx',
      contacts,
      { mode: 'contacts', academicTermId: '000000000000000000000001' }
    )) as PreviewResponse
    expect(wrongTerm.items[0]!.issues).toContainEqual(
      expect.objectContaining({ code: 'CONTACT_TERM_MISMATCH' })
    )
    await expect(
      service.commit(
        actor,
        wrongTerm.batchId,
        'reject-contacts',
        [{ rowId: wrongTerm.items[0]!.id, action: 'update' }],
        'contacts-test'
      )
    ).rejects.toThrow()
    expect(
      (await students.findById(existing.id).orFail()).evaluatorEmail
    ).toBeUndefined()
  })

  it('preserves existing contacts when the Checklist has blank cells and detects a stale preview', async () => {
    const term = await terms.findOne().orFail()
    const student = await students.create({
      studentId: '6631503001',
      name: 'Example',
      email: 'student@example.test',
      schoolId,
      programId,
      academicTermId: term.id,
      academicYear: term.academicYear,
      semester: term.semester,
      advisorEmail: 'keep@example.test'
    })
    const contacts = workbookBuffer([
      {
        studentId: student.studentId,
        advisorEmail: '',
        evaluatorEmail: 'mentor@example.test'
      }
    ])
    const preview = (await service.preview(actor, 'checklist.xlsx', contacts, {
      mode: 'contacts',
      academicTermId: term.id
    })) as PreviewResponse
    expect(
      preview.items[0]!.changes.some(
        (change) => change.field === 'advisorEmail'
      )
    ).toBe(false)
    await students.updateOne(
      { _id: student.id },
      { $set: { advisorEmail: 'new@example.test' } }
    )
    await expect(
      service.commit(
        actor,
        preview.batchId,
        'stale-contacts',
        [{ rowId: preview.items[0]!.id, action: 'update' }],
        'contacts-test'
      )
    ).rejects.toThrow()
    expect((await students.findById(student.id).orFail()).advisorEmail).toBe(
      'new@example.test'
    )
  })

  it('runs preview, reload, and idempotent commit through the student import HTTP routes', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0]
    const workbook = workbookBuffer([sourceRow()])
    const previewResponse = await request(server)
      .post('/api/v2/students/import-preview')
      .attach('file', workbook, {
        filename: 'students.xlsx',
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      })
      .expect(201)
    const batch = previewResponse.body as PreviewResponse
    const rowId = batch.items[0]!.id

    expect(batch.items[0]).toMatchObject({
      action: 'create',
      status: 'pending',
      student: { studentId: '6631503001' }
    })
    await expect(students.countDocuments({})).resolves.toBe(0)

    const refreshed = await request(server)
      .get(`/api/v2/students/imports/${batch.batchId}`)
      .expect(200)
    const refreshedBatch = refreshed.body as PreviewResponse
    expect(refreshedBatch.items[0]).toMatchObject({
      id: rowId,
      action: 'create',
      status: 'pending'
    })

    const commitResponse = await request(server)
      .post(`/api/v2/students/imports/${batch.batchId}/commit`)
      .set('Idempotency-Key', 'http-import-commit-001')
      .send({ decisions: [{ rowId, action: 'create' }] })
      .expect(200)
    const replayResponse = await request(server)
      .post(`/api/v2/students/imports/${batch.batchId}/commit`)
      .set('Idempotency-Key', 'http-import-commit-001')
      .send({ decisions: [{ rowId, action: 'create' }] })
      .expect(200)

    const commit = commitResponse.body as { commitId: string }
    const replay = replayResponse.body as { commitId: string }
    expect(replay.commitId).toBe(commit.commitId)
    await expect(
      students.countDocuments({ studentId: '6631503001' })
    ).resolves.toBe(1)
    await expect(
      auditLogs.countDocuments({ action: 'students.import.created' })
    ).resolves.toBe(1)
  })

  async function preview(
    records: readonly Record<string, unknown>[]
  ): Promise<PreviewResponse> {
    return (await service.preview(
      actor,
      'students.xlsx',
      workbookBuffer(records)
    )) as PreviewResponse
  }

  it('previews resolved rows without writing students and records detected question columns', async () => {
    const batch = await preview([sourceRow()])

    expect(batch.items[0]).toMatchObject({
      action: 'create',
      status: 'pending',
      student: { studentId: '6631503001' },
      issues: []
    })
    expect(batch.questionFieldsDetected).toEqual(['Hard Skill 1'])
    await expect(students.countDocuments({})).resolves.toBe(0)
  })

  it('rejects duplicate row IDs even when ObjectId casing differs', async () => {
    const batch = await preview([sourceRow()])
    const rowId = batch.items[0]!.id
    const uppercaseRowId = rowId.toUpperCase()
    expect(uppercaseRowId).not.toBe(rowId)

    await expect(
      service.commit(
        actor,
        batch.batchId,
        'duplicate-cased-row-id',
        [
          { rowId, action: 'create' },
          { rowId: uppercaseRowId, action: 'create' }
        ],
        'duplicate-cased-row-id-request'
      )
    ).rejects.toMatchObject({
      status: 422,
      response: { code: 'IMPORT_ROW_DUPLICATED' }
    })

    await expect(students.countDocuments({})).resolves.toBe(0)
    await expect(commits.countDocuments({})).resolves.toBe(0)
  })

  it('rejects unsupported, malformed, and oversized workbooks before persisting a batch', async () => {
    await expect(
      service.preview(actor, 'students.xls', Buffer.from('PK\\x03\\x04'))
    ).rejects.toMatchObject({ status: 422 })
    await expect(
      service.preview(actor, 'students.xlsx', Buffer.from('not an xlsx file'))
    ).rejects.toMatchObject({ status: 422 })
    await expect(
      service.preview(actor, 'students.xlsx', Buffer.alloc(5 * 1024 * 1024 + 1))
    ).rejects.toMatchObject({ status: 413 })
    await expect(batches.countDocuments({})).resolves.toBe(0)
  })

  it('flags unresolved course and duplicate source IDs instead of guessing', async () => {
    const batch = await preview([
      sourceRow('6631503001', { 'รหัสวิชา (courseCode)': 'UNKNOWN' }),
      sourceRow('6631503001')
    ])

    expect(batch.items.map((item) => item.action)).toEqual([
      'invalid',
      'invalid'
    ])
    expect(batch.items[0]?.issues.map((item) => item.code)).toContain(
      'COURSE_NOT_FOUND'
    )
    expect(batch.items[0]?.issues.map((item) => item.code)).toContain(
      'DUPLICATE_SOURCE_ID'
    )
    expect(batch.items[0]?.issues.map((item) => item.code)).toContain(
      'DUPLICATE_SOURCE_EMAIL'
    )
    await expect(students.countDocuments({})).resolves.toBe(0)
  })

  it('rejects a primary email already owned by another student record', async () => {
    await students.create({
      studentId: '6631503999',
      name: { th: 'เจ้าของอีเมล', en: 'Email Owner' },
      email: 'example.student@lamduan.mfu.ac.th',
      schoolId,
      programId,
      status: 'active'
    })
    const batch = await preview([sourceRow('6631503001')])

    expect(batch.items[0]).toMatchObject({
      action: 'invalid',
      issues: [{ code: 'STUDENT_EMAIL_ALREADY_USED' }]
    })
    await expect(
      service.commit(
        actor,
        batch.batchId,
        'duplicate-email-create',
        [{ rowId: batch.items[0]!.id, action: 'create' }],
        'duplicate-email-request'
      )
    ).rejects.toMatchObject({ status: 409 })
    await expect(students.countDocuments({})).resolves.toBe(1)
  })

  it('rejects a row when its academic master reference changes after preview', async () => {
    const batch = await preview([sourceRow()])
    const rowId = batch.items[0]!.id
    await programs.updateOne(
      { _id: programId },
      { $set: { status: 'archived' } }
    )

    await expect(
      service.commit(
        actor,
        batch.batchId,
        'archived-program-after-preview',
        [{ rowId, action: 'create' }],
        'import-archived-program'
      )
    ).rejects.toMatchObject({ status: 409 })

    await expect(students.countDocuments({})).resolves.toBe(0)
    await expect(
      rows.findById(rowId).select('status').lean()
    ).resolves.toMatchObject({
      status: 'pending'
    })
    await expect(auditLogs.countDocuments({})).resolves.toBe(0)
  })

  it('rejects a row when its selected course is no longer linked to the program', async () => {
    const batch = await preview([sourceRow()])
    const rowId = batch.items[0]!.id
    await courses.updateOne(
      { courseCode: 'SWE491' },
      { $set: { programIds: [] } }
    )

    await expect(
      service.commit(
        actor,
        batch.batchId,
        'course-link-changed-after-preview',
        [{ rowId, action: 'create' }],
        'import-course-link-changed'
      )
    ).rejects.toMatchObject({ status: 409 })

    await expect(students.countDocuments({})).resolves.toBe(0)
    await expect(auditLogs.countDocuments({})).resolves.toBe(0)
  })

  it('rejects a row when its academic term is archived after preview', async () => {
    const batch = await preview([sourceRow()])
    const rowId = batch.items[0]!.id
    await terms.updateOne({ code: '1/2566' }, { $set: { status: 'archived' } })

    await expect(
      service.commit(
        actor,
        batch.batchId,
        'term-archived-after-preview',
        [{ rowId, action: 'create' }],
        'import-term-archived'
      )
    ).rejects.toMatchObject({ status: 409 })

    await expect(students.countDocuments({})).resolves.toBe(0)
    await expect(auditLogs.countDocuments({})).resolves.toBe(0)
  })

  it('requires explicit update confirmation, checks stale versions, and commits one row with its audit event atomically', async () => {
    const existing = await students.create({
      studentId: '6631503001',
      name: { th: 'ชื่อเดิม', en: 'Old Name' },
      email: 'old@lamduan.mfu.ac.th',
      schoolId,
      programId,
      status: 'active'
    })
    const batch = await preview([sourceRow()])
    const rowId = batch.items[0]!.id
    expect(batch.items[0]?.action).toBe('update')
    expect(batch.items[0]?.changes.map((change) => change.field)).toContain(
      'email'
    )

    await expect(
      service.commit(
        actor,
        batch.batchId,
        'update-confirmation-1',
        [{ rowId, action: 'create' }],
        'import-request-1'
      )
    ).rejects.toMatchObject({ status: 409 })
    expect((await students.findById(existing.id).exec())?.email).toBe(
      'old@lamduan.mfu.ac.th'
    )

    await students.updateOne(
      { _id: existing.id },
      { $set: { province: 'ค่าที่แก้ระหว่าง preview' } }
    )
    await expect(
      service.commit(
        actor,
        batch.batchId,
        'update-confirmation-2',
        [{ rowId, action: 'update' }],
        'import-request-2'
      )
    ).rejects.toMatchObject({ status: 409 })
    const unchangedByImport = await students.findById(existing.id).exec()
    expect(unchangedByImport?.email).toBe('old@lamduan.mfu.ac.th')
    expect(unchangedByImport?.province).toBe('ค่าที่แก้ระหว่าง preview')
    await expect(auditLogs.countDocuments({})).resolves.toBe(0)
  })

  it('commits new rows idempotently and persists the row audit in the same transaction', async () => {
    const batch = await preview([sourceRow()])
    const rowId = batch.items[0]!.id
    const decision = [{ rowId, action: 'create' as const }]
    const first = await service.commit(
      actor,
      batch.batchId,
      'import-create-idempotent',
      decision,
      'import-request-create'
    )
    const replay = await service.commit(
      actor,
      batch.batchId,
      'import-create-idempotent',
      decision,
      'import-request-replay'
    )

    expect(replay).toMatchObject({
      commitId: (first as { commitId: string }).commitId
    })
    await expect(
      students.countDocuments({ studentId: '6631503001' })
    ).resolves.toBe(1)
    const imported = await students
      .findOne({ studentId: '6631503001' })
      .select('evaluationStatus')
      .lean()
    expect(imported?.evaluationStatus).toBeUndefined()
    await expect(
      auditLogs.countDocuments({ action: 'students.import.created' })
    ).resolves.toBe(1)
    const refreshed = (await service.getPreview(
      actor,
      batch.batchId
    )) as PreviewResponse
    expect(refreshed.items[0]).toMatchObject({
      action: 'create',
      status: 'committed'
    })
  })

  it('updates only confirmed student fields without rewriting workflow state', async () => {
    const existing = await students.create({
      studentId: '6631503001',
      name: { th: 'ชื่อเดิม', en: 'Old Name' },
      email: 'old@lamduan.mfu.ac.th',
      schoolId,
      programId,
      evaluationStatus: 'submitted',
      status: 'active'
    })
    const batch = await preview([sourceRow()])
    expect(batch.items[0]?.action).toBe('update')

    const result = (await service.commit(
      actor,
      batch.batchId,
      'confirmed-update-once',
      [{ rowId: batch.items[0]!.id, action: 'update' }],
      'import-request-update'
    )) as { results: Array<{ outcome: string }> }
    const updated = await students.findById(existing.id).exec()

    expect(result.results[0]?.outcome).toBe('updated')
    expect(updated?.email).toBe('example.student@lamduan.mfu.ac.th')
    expect(updated?.evaluationStatus).toBe('submitted')
    await expect(
      auditLogs.countDocuments({ action: 'students.import.updated' })
    ).resolves.toBe(1)
  })

  it('rolls back the student write when its transactional audit write fails', async () => {
    const batch = await preview([sourceRow()])
    const auditWrite = vi
      .spyOn(auditService, 'record')
      .mockRejectedValueOnce(new Error('injected audit persistence failure'))

    await expect(
      service.commit(
        actor,
        batch.batchId,
        'import-audit-rollback',
        [{ rowId: batch.items[0]!.id, action: 'create' }],
        'import-request-rollback'
      )
    ).rejects.toThrow('injected audit persistence failure')
    auditWrite.mockRestore()

    await expect(students.countDocuments({})).resolves.toBe(0)
    await expect(
      rows.findById(batch.items[0]!.id).select('status').lean()
    ).resolves.toMatchObject({
      status: 'pending'
    })
    await expect(auditLogs.countDocuments({})).resolves.toBe(0)
  })

  it('does not expose or allow a staff member to import a student outside its assignment scope', async () => {
    const scopedActor: AuthenticatedActor = {
      ...actor,
      roles: ['internshipStaff'],
      scope: { tenant: false, schoolIds: [], programIds: [] },
      roleScopes: [
        {
          role: 'internshipStaff',
          tenant: false,
          schoolIds: ['another-school'],
          programIds: ['another-program']
        }
      ]
    }
    const batch = (await service.preview(
      scopedActor,
      'students.xlsx',
      workbookBuffer([sourceRow()])
    )) as PreviewResponse

    expect(batch.items[0]).toMatchObject({
      action: 'invalid',
      issues: [{ code: 'ROW_OUT_OF_SCOPE' }]
    })
    expect(batch.items[0]?.student?.studentId).toBe('6631503001')
    await expect(students.countDocuments({})).resolves.toBe(0)
  })

  it('ignores a revoked tenant staff scope during student import', async () => {
    const coordinatorActor: AuthenticatedActor = {
      ...actor,
      roles: ['coordinator'],
      scope: { tenant: true, schoolIds: [], programIds: [] },
      roleScopes: [
        {
          role: 'internshipStaff',
          tenant: true,
          schoolIds: [],
          programIds: []
        },
        {
          role: 'coordinator',
          tenant: false,
          schoolIds: [],
          programIds: []
        }
      ]
    }
    const batch = (await service.preview(
      coordinatorActor,
      'students.xlsx',
      workbookBuffer([sourceRow()])
    )) as PreviewResponse

    expect(batch.items[0]).toMatchObject({
      action: 'invalid',
      issues: [{ code: 'ROW_OUT_OF_SCOPE' }]
    })
    await expect(students.countDocuments({})).resolves.toBe(0)
  })

  it('rejects another actor reading the preview batch', async () => {
    const batch = await preview([sourceRow()])
    await expect(
      service.getPreview({ ...actor, id: 'other-staff' }, batch.batchId)
    ).rejects.toMatchObject({ status: 404 })
  })

  it('fuzzy-matches 1-3 char school/program typos with warnings while rejecting UNKNOWN and silent existing-student typos', async () => {
    await students.create({
      studentId: '6631503099',
      name: 'Existing Student',
      email: 'existing@lamduan.mfu.ac.th',
      schoolId,
      programId,
      academicYear: 2566,
      semester: '1'
    })

    const typoBatch = (await service.preview(
      actor,
      'typo.xlsx',
      workbookBuffer([
        sourceRow('6631503011', {
          'อีเมลนักศึกษา (email)': 's1@lamduan.mfu.ac.th',
          'รหัสสำนักวิชา (schoolCode)': 'สำนักวิชาเทคโนโลยีดิจิทล',
          'รหัสหลักสูตร (programCode)': 'วิศวกรรมซอฟตแวร์'
        }),
        sourceRow('6631503012', {
          'อีเมลนักศึกษา (email)': 's2@lamduan.mfu.ac.th',
          'รหัสสำนักวิชา (schoolCode)': 'UNKNOWN'
        }),
        sourceRow('6631503099', {
          'อีเมลนักศึกษา (email)': 'existing@lamduan.mfu.ac.th',
          'รหัสสำนักวิชา (schoolCode)': 'BADSCHOOL_XYZ'
        })
      ])
    )) as PreviewResponse

    expect(typoBatch.items[0]?.action).toBe('create')
    const wCodes = typoBatch.items[0]?.warnings?.map((w) => w.code) ?? []
    expect(wCodes).toContain('SCHOOL_FUZZY_MATCHED')
    expect(wCodes).toContain('PROGRAM_FUZZY_MATCHED')

    expect(typoBatch.items[1]?.action).toBe('invalid')
    expect(
      typoBatch.items[1]?.issues.find((i) => i.code === 'SCHOOL_NOT_FOUND')
        ?.message
    ).toContain('UNKNOWN')

    expect(typoBatch.items[2]?.action).toBe('invalid')
    expect(
      typoBatch.items[2]?.issues.find((i) => i.code === 'SCHOOL_NOT_FOUND')
        ?.message
    ).toContain('BADSCHOOL_XYZ')
  })

  it('auto-detects contacts Checklist mode over HTTP when mode query param is omitted', async () => {
    await students.create({
      studentId: '6631503001',
      name: 'Checklist Student',
      email: 'checklist@lamduan.mfu.ac.th',
      schoolId,
      programId,
      academicYear: 2566,
      semester: '1'
    })
    const contactsBuf = workbookBuffer([
      {
        studentId: '6631503001',
        evaluatorEmail: 'mentor@company.test'
      }
    ])
    const res = await request(
      app.getHttpServer() as Parameters<typeof request>[0]
    )
      .post('/api/v2/students/import-preview')
      .attach('file', contactsBuf, {
        filename: 'checklist.xlsx',
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      })
      .expect(201)

    const body = res.body as PreviewResponse
    expect(body.mode).toBe('contacts')
    expect(body.items[0]).toMatchObject({
      action: 'update',
      student: { studentId: '6631503001' }
    })

    const tabInferredContacts = workbookBuffer(
      [{ studentId: '6631503001', evaluatorEmail: 'mentor2@company.test' }],
      'SE'
    )
    const tabPreview = (await service.preview(
      actor,
      'checklist-se.xlsx',
      tabInferredContacts
    )) as PreviewResponse
    expect(tabPreview.mode).toBe('contacts')
    expect(tabPreview.items[0]?.action).toBe('update')
  })
})
