import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'

import {
  parseInternshipPeriod,
  parseStudentWorkbook
} from '../src/members/student-import.parser.js'

function workbookBuffer(
  sheets: ReadonlyArray<{ name: string; rows: readonly unknown[][] }>
): Buffer {
  const workbook = XLSX.utils.book_new()
  for (const sheet of sheets) {
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet(sheet.rows.map((row) => [...row])),
      sheet.name
    )
  }
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer
}

describe('student import workbook parser', () => {
  it('keeps evaluator names out of the student Thai name in the downloaded template', () => {
    const parsed = parseStudentWorkbook(
      workbookBuffer([
        {
          name: 'Students',
          rows: [
            [
              'studentId',
              'ชื่อ-นามสกุล (name)',
              'email',
              'schoolCode',
              'programCode',
              'ชื่อผู้ประเมิน (evaluatorName)'
            ],
            [
              '6631503991',
              'QA Student',
              'student@example.test',
              'IT',
              'SE',
              'QA Evaluator'
            ]
          ]
        }
      ])
    )
    expect(parsed.rows[0]).toMatchObject({
      name: 'QA Student',
      nameTh: 'QA Student',
      evaluatorName: 'QA Evaluator'
    })
  })

  it('maps advisor and site-visit advisor name/email columns of the downloaded template', () => {
    const parsed = parseStudentWorkbook(
      workbookBuffer([
        {
          name: 'Student_Template',
          rows: [
            [
              'รหัสนักศึกษา (studentId)',
              'ชื่อ-นามสกุล (name)',
              'อีเมลนักศึกษา (email)',
              'รหัสสำนักวิชา (schoolCode)',
              'รหัสหลักสูตร (programCode)',
              'ชื่ออาจารย์ผู้ประสานงาน (advisorName)',
              'อีเมลอาจารย์ผู้ประสานงาน (advisorEmail)',
              'ชื่ออาจารย์นิเทศ (siteVisitAdvisorName)',
              'อีเมลอาจารย์นิเทศ (siteVisitAdvisorEmail)'
            ],
            [
              '6631503992',
              'QA Student',
              'student@example.test',
              'IT',
              'SE',
              'QA Advisor',
              'advisor@example.test',
              'QA Site Visitor',
              'visitor@example.test'
            ]
          ]
        }
      ])
    )
    expect(parsed.rows[0]).toMatchObject({
      advisorName: 'QA Advisor',
      advisorEmail: 'advisor@example.test',
      siteVisitAdvisorName: 'QA Site Visitor',
      siteVisitAdvisorEmail: 'visitor@example.test'
    })
  })

  it.each(['', 'invalid-email'])(
    'never replaces invalid student email %s with an evaluator email',
    (email) => {
      const parsed = parseStudentWorkbook(
        workbookBuffer([
          {
            name: 'Students',
            rows: [
              [
                'studentId',
                'name',
                'email',
                'schoolCode',
                'programCode',
                'evaluatorEmail'
              ],
              [
                '6631503991',
                'QA Student',
                email,
                'IT',
                'SE',
                'evaluator@example.test'
              ]
            ]
          }
        ])
      )
      expect(parsed.rows[0]?.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ code: 'INVALID_EMAIL' })
        ])
      )
      expect(parsed.rows[0]?.email).not.toBe('evaluator@example.test')
    }
  )
  it.each([0, 3])(
    'reports actual Excel row numbers with %s leading empty rows',
    (leadingRows) => {
      const parsed = parseStudentWorkbook(
        workbookBuffer([
          {
            name: 'Students',
            rows: [
              ...Array.from({ length: leadingRows }, () => []),
              ['studentId', 'name', 'email', 'schoolCode', 'programCode'],
              ['6631503991', 'QA A', 'qa.a@example.test', 'IT', 'SE'],
              [],
              ['6631503992', 'QA B', 'qa.b@example.test', 'IT', 'SE']
            ]
          }
        ])
      )
      expect(parsed.rows.map((row) => row.rowNumber)).toEqual([
        leadingRows + 2,
        leadingRows + 4
      ])
      expect(parsed.rows.map((row) => row.key)).toEqual([
        `Students:${leadingRows + 2}`,
        `Students:${leadingRows + 4}`
      ])
    }
  )
  it.each([false, true])(
    'uses corrected evaluator email regardless of column order (reversed: %s)',
    (reverse) => {
      const contacts = reverse
        ? {
            'Edit Evaluator Email': 'CORRECTED@example.test',
            'Evaluator Email': 'old@example.test'
          }
        : {
            'Evaluator Email': 'old@example.test',
            'Edit Evaluator Email': 'CORRECTED@example.test'
          }
      const sheet = XLSX.utils.json_to_sheet([
        {
          studentId: '6631503999',
          name: 'Example',
          email: 'student@example.test',
          schoolCode: 'ADT',
          programCode: 'SE',
          ...contacts
        }
      ])
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, sheet, 'Students')
      expect(
        parseStudentWorkbook(
          XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer
        ).rows[0]?.evaluatorEmail
      ).toBe('corrected@example.test')
    }
  )
  it.each([
    'evaluatorEmail',
    'Evaluter Email',
    'อีเมลผู้ประเมิน (evaluatorEmail)'
  ])('preserves evaluator contacts from %s', (header) => {
    const parsed = parseStudentWorkbook(
      workbookBuffer([
        {
          name: 'Students',
          rows: [
            [
              'studentId',
              'name',
              'email',
              'schoolCode',
              'programCode',
              'evaluatorName',
              header
            ],
            [
              '6631503999',
              'Example',
              'student@example.test',
              'ADT',
              'SE',
              'Workplace Evaluator',
              'Evaluator@Example.test'
            ]
          ]
        }
      ])
    )
    expect(parsed.rows[0]).toMatchObject({
      evaluatorName: 'Workplace Evaluator',
      evaluatorEmail: 'evaluator@example.test',
      issues: []
    })
  })
  it('reports malformed evaluator emails instead of silently dropping them', () => {
    const parsed = parseStudentWorkbook(
      workbookBuffer([
        {
          name: 'Students',
          rows: [
            [
              'studentId',
              'name',
              'email',
              'schoolCode',
              'programCode',
              'Evaluter Email'
            ],
            [
              '6631503999',
              'Example',
              'student@example.test',
              'ADT',
              'SE',
              'invalid-email'
            ]
          ]
        }
      ])
    )
    expect(parsed.rows[0]?.issues).toContainEqual(
      expect.objectContaining({
        code: 'INVALID_EVALUATOR_EMAIL',
        field: 'evaluatorEmail'
      })
    )
  })
  it('parses CSV and reports question columns without mapping scores to evaluations', () => {
    const csv = [
      'studentId,nameTh,nameEn,email,schoolCode,programCode,courseCode,semester,academicYear,Hard Skill 1',
      '1234567,Example Thai,Example,student@example.test,ADT,SE,SWE491,1/2026,2026,5'
    ].join('\n')

    const parsed = parseStudentWorkbook(Buffer.from(csv, 'utf8'))

    expect(parsed.rows).toMatchObject([
      {
        studentId: '1234567',
        email: 'student@example.test',
        questionFields: ['Hard Skill 1']
      }
    ])
    expect(parsed.questionFields).toEqual(['Hard Skill 1'])
  })

  it('rejects workbooks with more than 20 sheets', () => {
    const workbook = workbookBuffer(
      Array.from({ length: 21 }, (_, index) => ({
        name: `Sheet${index + 1}`,
        rows: [['studentId']]
      }))
    )

    expect(() => parseStudentWorkbook(workbook)).toThrow(
      'WORKBOOK_SHEET_LIMIT_EXCEEDED'
    )
  })

  it('rejects sheets with more than 200 columns', () => {
    const workbook = workbookBuffer([
      {
        name: 'Students',
        rows: [Array.from({ length: 201 }, (_, index) => `Column${index + 1}`)]
      }
    ])

    expect(() => parseStudentWorkbook(workbook)).toThrow(
      'WORKBOOK_COLUMN_LIMIT_EXCEEDED'
    )
  })

  it('rejects more than 1,000 student rows', () => {
    const workbook = workbookBuffer([
      {
        name: 'Students',
        rows: [
          [
            'studentId',
            'nameTh',
            'nameEn',
            'email',
            'schoolCode',
            'programCode'
          ],
          ...Array.from({ length: 1_001 }, (_, index) => [
            String(1_000_000 + index),
            'ชื่อนักศึกษา',
            'Example Student',
            `student${index}@example.test`,
            'ADT',
            'SE'
          ])
        ]
      }
    ])

    expect(() => parseStudentWorkbook(workbook)).toThrow(
      'WORKBOOK_ROW_LIMIT_EXCEEDED'
    )
  })

  it('correctly handles shifted column headers where English name is in Email and email in Program', () => {
    const csv = [
      'NO.,ID,Name-Surname,Email,Programe,School,Semmester,Year,ภาคการศึกษา,ปีการศึกษา,PDF URL,PDF URL,Email Sent',
      '79,6431205183,MISS NAN SHAN HOM,Miss Nan Shan Hom,pannipa.man@mfu.ac.th,Tourism Business and Events,JW Marriott Phuket Resort & Spa,First, ,15,5,,EMAIL_SENT'
    ].join('\n')

    const parsed = parseStudentWorkbook(Buffer.from(csv, 'utf8'))
    expect(parsed.rows).toHaveLength(1)
    const row = parsed.rows[0]!
    expect(row.studentId).toBe('6431205183')
    expect(row.name).toBe('MISS NAN SHAN HOM')
    expect(row.nameEn).toBe('Miss Nan Shan Hom')
    expect(row.email).toBe('pannipa.man@mfu.ac.th')
    expect(row.programReference).toBe('Tourism Business and Events')
    expect(row.company).toBe('JW Marriott Phuket Resort & Spa')
    expect(row.semester).toBe('First')
    expect(row.issues.filter((i) => i.code === 'INVALID_EMAIL')).toHaveLength(0)
    expect(
      row.issues.filter((i) => i.code === 'INVALID_ACADEMIC_YEAR')
    ).toHaveLength(0)
  })

  it('parses real university workbook without parser issues or duplicate conflicts', async () => {
    const fs = await import('node:fs')
    const filePath =
      'C:/Users/asus/.gemini/antigravity/brain/d4a93c97-1826-483a-bc2b-956815ecf340/.user_uploaded/media_1791100403482.xlsx'
    if (!fs.existsSync(filePath)) return
    const buffer = fs.readFileSync(filePath)
    const parsed = parseStudentWorkbook(buffer)
    expect(parsed.rows.length).toBe(96)
    const issues = parsed.rows.flatMap((r) => r.issues)
    expect(issues).toHaveLength(0)
  })
})

describe('internship period parsing', () => {
  it.each([
    [
      '4 ส.ค - 21 พ.ย 68',
      '2025-08-03T17:00:00.000Z',
      '2025-11-21T16:59:59.000Z'
    ],
    [
      '4 ส.ค.-21 พ.ย.2568',
      '2025-08-03T17:00:00.000Z',
      '2025-11-21T16:59:59.000Z'
    ],
    [
      '4 AUG-4 DEC 2025',
      '2025-08-03T17:00:00.000Z',
      '2025-12-04T16:59:59.000Z'
    ],
    [
      '15 ก.ย - 2 ม.ค  69',
      '2025-09-14T17:00:00.000Z',
      '2026-01-02T16:59:59.000Z'
    ]
  ])('reads %s as Bangkok day bounds', (text, startsAt, endsAt) => {
    expect(parseInternshipPeriod(text)).toEqual({
      internshipStartsAt: startsAt,
      internshipEndsAt: endsAt
    })
  })

  it.each(['', 'TBD', '31 ก.พ - 5 มี.ค 68', '4 ส.ค 68'])(
    'ignores unusable period %j instead of guessing',
    (text) => {
      expect(parseInternshipPeriod(text)).toBeNull()
    }
  )

  it('keeps the period from a Checklist-style header', () => {
    const buffer = workbookBuffer([
      {
        name: 'DTBI',
        rows: [
          [
            'รหัสประจำตัว\nStudent ID',
            'ชื่อ-สกุล\nName-Surname',
            'อีเมลนักศึกษา\nStudent Email',
            'ระยะเวลาการฝึกงาน\nInternship Period'
          ],
          [
            6531301160,
            'นาย ทดสอบ',
            '6531301160@lamduan.mfu.ac.th',
            '4 ส.ค - 21 พ.ย 68'
          ]
        ]
      }
    ])
    const row = parseStudentWorkbook(buffer).rows[0]
    expect(row?.internshipStartsAt).toBe('2025-08-03T17:00:00.000Z')
    expect(row?.internshipEndsAt).toBe('2025-11-21T16:59:59.000Z')
  })

  it('reads upper row on 2-row merged headers and keeps duplicate advisor email columns separate', () => {
    const buffer = workbookBuffer([
      {
        name: 'SE',
        rows: [
          [
            'รหัสนักศึกษา\nStudent ID',
            'ชื่อ-สกุล\nName-Surname',
            'อีเมลนักศึกษา\nStudent Email',
            'อีเมลอาจารย์\nAdvisor Email',
            'อีเมลอาจารย์\nAdvisor Email'
          ],
          ['', '', '', '', ''],
          [
            '6631503088',
            'นาย ทดสอบ สองแถว',
            '6631503088@lamduan.mfu.ac.th',
            'coord@mfu.ac.th',
            'visit@mfu.ac.th'
          ]
        ]
      }
    ])
    const row = parseStudentWorkbook(buffer).rows[0]
    expect(row?.advisorEmail).toBe('coord@mfu.ac.th')
    expect(row?.siteVisitAdvisorEmail).toBe('visit@mfu.ac.th')
  })
})
