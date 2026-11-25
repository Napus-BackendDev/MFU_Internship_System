import { readFileSync } from 'node:fs'
import { createConnection, Types, type Connection } from 'mongoose'

// Copies programs and academic terms from a source database (development) to a
// target (production) that already has the same schools and courses.
//
// Programs keep the ids the target's courses and students already reference:
// a source course and a target course with the same courseCode tell us which
// target program id stands for which source program. Schools are matched by
// English name. Academic terms are copied as they are. The demo students
// (6631509102-6631509121) are then linked like the development test students.
//
// Default is a dry run. Usage:
//   tsx src/scripts/sync-academic-reference-data.ts \
//     --source=<env file> --target=.env.production [--apply]
// Re-running is safe: existing programs and terms are left unchanged.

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

type Row = Record<string, unknown> & { _id?: unknown }

async function rows(connection: Connection, name: string): Promise<Row[]> {
  return await connection.collection(name).find({}).toArray()
}

function englishName(row: Row): string {
  const name = row.name as { en?: string } | string | undefined
  return (typeof name === 'string' ? name : (name?.en ?? '')).trim()
}

const DEMO_IDS = Array.from({ length: 20 }, (_, index) =>
  String(6631509102 + index)
)
const DEV_TEMPLATE_STUDENT = '6631509100'

async function main(): Promise<void> {
  const sourceFile = arg('source')
  const targetFile = arg('target')
  if (!sourceFile || !targetFile) throw new Error('SOURCE_AND_TARGET_REQUIRED')
  const apply = process.argv.includes('--apply')
  const sourceUri = readMongoUri(sourceFile)
  const targetUri = readMongoUri(targetFile)
  const source = createConnection(sourceUri)
  const destination = createConnection(targetUri)
  await Promise.all([source.asPromise(), destination.asPromise()])
  console.log(`source: ${target(sourceUri)}`)
  console.log(
    `target: ${target(targetUri)}  mode: ${apply ? 'APPLY' : 'dry-run'}`
  )
  try {
    const [srcSchools, dstSchools, srcPrograms, srcCourses, dstCourses] =
      await Promise.all([
        rows(source, 'schools'),
        rows(destination, 'schools'),
        rows(source, 'programs'),
        rows(source, 'courses'),
        rows(destination, 'courses')
      ])

    const schoolMap = new Map<string, string>()
    for (const school of srcSchools) {
      const match = dstSchools.find(
        (candidate) => englishName(candidate) === englishName(school)
      )
      if (match) schoolMap.set(String(school._id), String(match._id))
    }

    // source program id -> target program id, learned from shared course codes
    const programMap = new Map<string, string>()
    const courseMap = new Map<string, string>()
    for (const course of srcCourses) {
      const match = dstCourses.find(
        (candidate) => candidate.courseCode === course.courseCode
      )
      if (!match) continue
      courseMap.set(String(course._id), String(match._id))
      const from = (course.programIds as unknown[] | undefined) ?? []
      const to = (match.programIds as unknown[] | undefined) ?? []
      from.forEach((programId, index) => {
        const mapped = to[index]
        if (typeof mapped === 'string' || mapped instanceof Types.ObjectId) {
          programMap.set(String(programId), String(mapped))
        }
      })
    }

    const existingPrograms = new Set(
      (await rows(destination, 'programs')).map((row) => String(row._id))
    )
    const programs: Row[] = []
    const unmapped: string[] = []
    for (const program of srcPrograms) {
      const id = programMap.get(String(program._id))
      const schoolId = schoolMap.get(String(program.schoolId))
      if (!id || !schoolId) {
        unmapped.push(`${String(program.programCode)} ${englishName(program)}`)
        continue
      }
      if (existingPrograms.has(id)) continue
      programs.push({ ...program, _id: new Types.ObjectId(id), schoolId })
    }

    const existingTerms = await rows(destination, 'academicTerms')
    const existingTermKeys = new Set(
      existingTerms.map(
        (term) => `${String(term.academicYear)}-${String(term.semester)}`
      )
    )
    const terms = (await rows(source, 'academicTerms')).filter(
      (term) =>
        !existingTermKeys.has(
          `${String(term.academicYear)}-${String(term.semester)}`
        )
    )

    console.log(`schools matched: ${schoolMap.size}/${srcSchools.length}`)
    console.log(
      `programs to create: ${programs.length} (already there: ${existingPrograms.size})`
    )
    if (unmapped.length > 0) {
      console.log(
        `programs without a matching course in target: ${unmapped.join('; ')}`
      )
    }
    console.log(
      `academic terms to create: ${terms.length} (${terms.map((term) => String(term.code)).join(', ')})`
    )

    // Link the demo students the same way as the development test student.
    const template = await source
      .collection('students')
      .findOne({ studentId: DEV_TEMPLATE_STUDENT })
    const studentPatch: Record<string, unknown> = {}
    if (template) {
      const schoolId = schoolMap.get(String(template.schoolId))
      const programId = programMap.get(String(template.programId))
      const courseId = courseMap.get(String(template.courseId))
      if (schoolId) studentPatch.schoolId = schoolId
      if (programId) studentPatch.programId = programId
      if (courseId) studentPatch.courseId = courseId
      const term = await source
        .collection('academicTerms')
        .findOne({ _id: new Types.ObjectId(String(template.academicTermId)) })
      if (term) {
        const targetTerm =
          existingTerms.find(
            (candidate) =>
              candidate.academicYear === term.academicYear &&
              candidate.semester === term.semester
          ) ?? term
        studentPatch.academicTermId = String(targetTerm._id)
        studentPatch.semester = term.semester
        studentPatch.academicYear = term.academicYear
      }
    }
    const demoCount = await destination
      .collection('students')
      .countDocuments({ studentId: { $in: DEMO_IDS } })
    console.log(
      `demo students to link: ${demoCount} -> ${JSON.stringify(studentPatch)}`
    )

    if (!apply) {
      console.log('dry-run only; pass --apply to write')
      return
    }
    if (programs.length > 0) {
      await destination
        .collection('programs')
        .insertMany(programs as Record<string, unknown>[])
    }
    if (terms.length > 0) {
      await destination
        .collection('academicTerms')
        .insertMany(terms as Record<string, unknown>[])
    }
    for (const name of ['programs', 'academicTerms']) {
      const indexes = (await source.collection(name).indexes()).filter(
        (index) => index.name !== '_id_'
      )
      for (const index of indexes) {
        const { key, ...rest } = index as Record<string, unknown>
        const options = Object.fromEntries(
          Object.entries(rest).filter(
            ([field]) => field !== 'v' && field !== 'ns'
          )
        )
        await destination
          .collection(name)
          .createIndex(key as Record<string, 1 | -1>, options)
      }
    }
    if (demoCount > 0 && Object.keys(studentPatch).length > 0) {
      await destination
        .collection('students')
        .updateMany(
          { studentId: { $in: DEMO_IDS } },
          { $set: { ...studentPatch, updatedAt: new Date() } }
        )
    }
    console.log(
      `created ${programs.length} programs, ${terms.length} academic terms; linked ${demoCount} demo students`
    )
  } finally {
    await Promise.all([source.close(), destination.close()])
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
