import { scene, FILL } from './lib.mjs'
const s = scene({ fontSize: 17 })
const W = 250,
  H = 92,
  X = (c) => c * 300,
  Y = (r) => r * 150
const E = (k, c, r, name, fields, fill = FILL.main) =>
  s.box(k, X(c), Y(r), W, H, `${name}\n${fields}`, { fill })
E('sch', 0, 0, 'schools', 'schoolCode, name', FILL.box)
E('prg', 0, 1, 'programs', 'programCode, schoolId', FILL.box)
E('crs', 0, 2, 'courses', 'courseCode, programIds', FILL.box)
E('trm', 0, 3, 'academicTerms', 'year, semester, status', FILL.box)
E('aud', 0, 4, 'auditLogs', 'requestId, actor, action', FILL.data)
E('usr', 1, 0, 'users / sessions', 'oidcSubject, roleAssignments', FILL.data)
E('stu', 1, 1, 'students', 'studentId, name, email\nschoolId, programId')
E(
  'plc',
  1,
  2,
  'placements',
  'studentId, organizationId\nacademicTermId, status'
)
E('org', 1, 3, 'organizations', 'name, address')
E('evr', 1, 4, 'evaluators', 'name, email, organizationId')
E('cset', 2, 0, 'competencySetVersions', 'sections, scale, status', FILL.box)
E('cyc', 2, 1, 'evaluationCycles', 'termId, opens/closesAt, status')
E(
  'asg',
  2,
  2,
  'evaluationAssignments',
  'cycleId, placementId\nevaluatorId, status'
)
E(
  'dtv',
  3,
  0,
  'documentTemplateVersions',
  'documentType, canonicalJson',
  FILL.box
)
E(
  'gdoc',
  3,
  1,
  'generatedDocuments',
  'documentNumber, objectKey\nsha256, status'
)
E('evl', 3, 2, 'evaluations', 'answers, categoryScores\nversion, submittedAt')
E('inv', 3, 3, 'invitations', 'assignmentId, tokenHash\nexpiresAt, status')
E('dlv', 3, 4, 'campaigns / deliveries', 'recipientEmail, status, attempts')
s.arrow('sch', 'bottom', 'prg', 'top')
  .arrow('prg', 'bottom', 'crs', 'top')
  .arrow('prg', 'right', 'stu', 'left')
  .arrow('stu', 'bottom', 'plc', 'top')
  .arrow('org', 'top', 'plc', 'bottom')
  .arrow('org', 'bottom', 'evr', 'top')
  .arrow('trm', 'right', 'plc', 'left', {
    via: [
      [275, Y(3) + H / 2],
      [275, Y(2) + H * 0.7]
    ],
    toAt: 0.7
  })
  .arrow('cset', 'bottom', 'cyc', 'top')
  .arrow('cyc', 'bottom', 'asg', 'top')
  .arrow('plc', 'right', 'asg', 'left', { fromAt: 0.35, toAt: 0.35 })
  .arrow('evr', 'right', 'asg', 'left', {
    via: [
      [575, Y(4) + H / 2],
      [575, Y(2) + H * 0.75]
    ],
    toAt: 0.75
  })
  .arrow('asg', 'right', 'evl', 'left')
  .arrow('asg', 'bottom', 'inv', 'left', {
    via: [[X(2) + W / 2, Y(3) + H / 2]]
  })
  .arrow('inv', 'bottom', 'dlv', 'top')
  .arrow('dtv', 'bottom', 'gdoc', 'top')
  .arrow('evl', 'top', 'gdoc', 'bottom')
s.save('d4-data-model.excalidraw')
