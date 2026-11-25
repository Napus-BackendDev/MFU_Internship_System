import { readFileSync } from 'node:fs'
import { createConnection, type Connection } from 'mongoose'

// Adds 20 demo students (6631509102-6631509121) shaped like the existing test
// students 6631509100/6631509101. Every student's evaluator contact is the
// owner's mailbox, so no mail reaches third parties.
// Default is a dry run. Usage:
//   tsx src/scripts/seed-demo-students.ts --env=.env.production [--apply]
// Re-running is safe: students that already exist are skipped.

const EVALUATOR_EMAIL = 'napus.dev@gmail.com'
const FIRST_ID = 6631509102
const COUNT = 20

function arg(name: string): string | undefined {
  return process.argv
    .slice(2)
    .find((value) => value.startsWith(`--${name}=`))
    ?.slice(name.length + 3)
}

function readMongoUri(envFile: string): string {
  const line = readFileSync(envFile, 'utf8')
    .split(/\r?\n/u)
    .find((value) => value.startsWith('MONGODB_URI='))
  const uri = line?.slice('MONGODB_URI='.length).trim()
  if (!uri || /placeholder|<|CHANGE/iu.test(uri)) {
    throw new Error('MONGODB_URI_MISSING_OR_PLACEHOLDER')
  }
  return uri
}

function target(uri: string): string {
  const host = uri.replace(/^mongodb(\+srv)?:\/\/[^@]*@/u, '').split(/[/?]/u)[0]
  const database = uri.split('?')[0]?.split('/').at(-1) ?? ''
  return `${host}/${database}`
}

interface Reference {
  readonly _id: unknown
}

async function findByName(
  connection: Connection,
  collection: string,
  filter: Record<string, unknown>
): Promise<Reference | null> {
  return connection.collection(collection).findOne(filter, {
    projection: { _id: 1 }
  })
}

async function main(): Promise<void> {
  const envFile = arg('env') ?? '.env.development'
  const apply = process.argv.includes('--apply')
  const uri = readMongoUri(envFile)
  const connection = createConnection(uri)
  await connection.asPromise()
  console.log(`target: ${target(uri)}  mode: ${apply ? 'APPLY' : 'dry-run'}`)
  try {
    // Reuse the academic references of an existing test student when present
    // (development); otherwise look them up by the same names (production).
    const template = await connection
      .collection('students')
      .findOne({ studentId: '6631509100' })
    const names = await resolveReferences(connection, template)
    const existing = new Set(
      (
        await connection
          .collection('students')
          .find({
            studentId: {
              $in: Array.from({ length: COUNT }, (_, index) =>
                String(FIRST_ID + index)
              )
            }
          })
          .project({ studentId: 1 })
          .toArray()
      ).map((row) => String(row.studentId))
    )
    const documents = Array.from({ length: COUNT }, (_, index) => {
      const studentId = String(FIRST_ID + index)
      const now = new Date()
      return {
        studentId,
        name: `นายทดสอบ ส่งฟอร์ม ${String(index + 3).padStart(2, '0')}`,
        email: `${studentId}@lamduan.mfu.ac.th`,
        ...names,
        semester: '1',
        company: 'บริษัท ทดสอบระบบ จำกัด',
        province: 'เชียงราย',
        evaluatorName: 'พี่เลี้ยง ทดสอบ',
        evaluatorEmail: EVALUATOR_EMAIL,
        advisorName: 'อาจารย์ที่ปรึกษา ทดสอบ',
        advisorEmail: 'advisor@mfu.ac.th',
        admissionYear: 2566,
        academicYear: 2026,
        status: 'active',
        createdAt: now,
        updatedAt: now,
        __v: 0
      }
    })
    const fresh = documents.filter((row) => !existing.has(row.studentId))
    console.log(`already present: ${existing.size}, to create: ${fresh.length}`)
    if (!apply) {
      console.log('dry-run only; pass --apply to write')
      return
    }
    if (fresh.length > 0) {
      await connection.collection('students').insertMany(fresh)
    }
    console.log(`created ${fresh.length} students`)
  } finally {
    await connection.close()
  }
}

async function resolveReferences(
  connection: Connection,
  template: Record<string, unknown> | null
): Promise<Record<string, unknown>> {
  if (template) {
    return {
      schoolId: template.schoolId,
      programId: template.programId,
      courseId: template.courseId,
      academicTermId: template.academicTermId
    }
  }
  const school = await findByName(connection, 'schools', {
    $or: [
      { 'name.th': /ดิจิทัล/u },
      { 'name.en': /Applied Digital Technology/iu }
    ]
  })
  const program = await findByName(connection, 'programs', {
    $or: [
      { 'name.th': /วิศวกรรมซอฟต์แวร์/u },
      { 'name.en': /Software Engineering/iu }
    ]
  })
  const term = await findByName(connection, 'academicTerms', {
    academicYear: 2026,
    semester: '1'
  })
  if (!school || !program || !term) {
    throw new Error('PRODUCTION_ACADEMIC_REFERENCES_NOT_FOUND')
  }
  return {
    schoolId: String(school._id),
    programId: String(program._id),
    academicTermId: String(term._id)
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
