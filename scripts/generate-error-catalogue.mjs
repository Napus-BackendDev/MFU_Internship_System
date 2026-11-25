#!/usr/bin/env node
// Scans the API, worker and web source for error codes and writes
// docs/ERROR_CATALOGUE.md: every error the system can raise, where it comes
// from, its HTTP status and the message a person sees.
// Usage: node scripts/generate-error-catalogue.mjs [--check]
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const output = join(root, 'docs', 'ERROR_CATALOGUE.md')

const EXCEPTION_STATUS = {
  BadRequestException: 400,
  UnauthorizedException: 401,
  ForbiddenException: 403,
  NotFoundException: 404,
  ConflictException: 409,
  PayloadTooLargeException: 413,
  UnprocessableEntityException: 422,
  HttpException: '—',
  ServiceUnavailableException: 503,
  InternalServerErrorException: 500,
  BadGatewayException: 502
}

function walk(dir, files = []) {
  if (!existsSync(dir)) return files
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walk(full, files)
    else if (
      /\.(ts|vue|mjs)$/u.test(entry.name) &&
      !/\.test\.ts$/u.test(entry.name)
    ) {
      files.push(full)
    }
  }
  return files
}

function parseMessageMap(source, name) {
  const start = source.indexOf(`const ${name}`)
  if (start === -1) return {}
  const end = source.indexOf('\n}\n', start)
  const block = source.slice(start, end)
  const map = {}
  const pattern = /([A-Z][A-Z0-9_]+):\s*\n?\s*(['"])((?:\\.|(?!\2).)*)\2/gu
  for (const match of block.matchAll(pattern)) map[match[1]] = match[3]
  return map
}

const apiErrorSource = readFileSync(
  join(root, 'apps/web/app/utils/api-error.ts'),
  'utf8'
)
const messagesTh = parseMessageMap(apiErrorSource, 'CODE_MESSAGES:')
const messagesEn = parseMessageMap(apiErrorSource, 'CODE_MESSAGES_EN')
const statusTh = Object.fromEntries(
  [...apiErrorSource.matchAll(/\[(\d{3}),\s*'([^']+)'\]/gu)]
    .slice(0, 8)
    .map((match) => [match[1], match[2]])
)

const codes = new Map()
function add(code, info) {
  const entry = codes.get(code) ?? {
    code,
    status: new Set(),
    places: new Set(),
    area: info.area,
    layer: info.layer
  }
  if (info.status !== undefined) entry.status.add(String(info.status))
  entry.places.add(info.place)
  codes.set(code, entry)
}

const CODE = '([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)'
for (const [layer, dir] of [
  ['API', 'apps/api/src'],
  ['Worker', 'apps/worker/src'],
  ['Web', 'apps/web/app']
]) {
  for (const file of walk(join(root, dir))) {
    const rel = relative(root, file).split(sep).join('/')
    if (rel.endsWith('utils/api-error.ts')) continue
    const lines = readFileSync(file, 'utf8').split(/\r?\n/u)
    const area = rel.split('/')[3]?.replace(/\.(ts|vue)$/u, '') ?? layer
    lines.forEach((line, index) => {
      const patterns = [
        new RegExp(`\\bcode:\\s*'${CODE}'`, 'gu'),
        new RegExp(`new Error\\(\\s*'${CODE}'`, 'gu'),
        new RegExp(`Code: ${CODE}`, 'gu'),
        new RegExp(`'CLIENT_' \\+ '${CODE}'|CLIENT_\\$\\{source\\}`, 'gu')
      ]
      for (const pattern of patterns) {
        for (const match of line.matchAll(pattern)) {
          if (!match[1]) continue
          let status
          for (let back = index; back >= Math.max(0, index - 4); back -= 1) {
            const exception = lines[back].match(/new (\w+Exception)\(/u)
            if (exception) {
              status = EXCEPTION_STATUS[exception[1]] ?? '—'
              break
            }
          }
          if (status === undefined && /new Error\(/u.test(line)) {
            status = layer === 'Web' ? 'client' : 'internal'
          }
          if (status === undefined && layer === 'Web') status = 'client'
          add(match[1], { status, place: `${rel}:${index + 1}`, area, layer })
        }
      }
    })
  }
}
for (const source of [
  'COMPONENT_ERROR',
  'UNHANDLED_REJECTION',
  'SCRIPT_ERROR'
]) {
  add(`CLIENT_${source}`, {
    status: 'client',
    place: 'apps/web/app/plugins/error-reporter.client.ts',
    area: 'global',
    layer: 'Web'
  })
}

const CLIENT_MESSAGES = {
  UPLOAD_NOT_AN_IMAGE:
    'ไฟล์ที่เลือกไม่ใช่รูปภาพ (รองรับ PNG, JPG, WEBP, GIF, BMP, SVG)',
  UPLOAD_FILE_TOO_LARGE: 'ไฟล์ต้นฉบับใหญ่เกิน 20 MB กรุณาลดขนาดรูปก่อนอัปโหลด',
  CLIENT_COMPONENT_ERROR: 'หน้าเว็บส่วนหนึ่งทำงานผิดพลาด (บั๊กในหน้าเว็บ)',
  CLIENT_UNHANDLED_REJECTION: 'งานเบื้องหลังในหน้าเว็บล้มเหลวโดยไม่มีการจัดการ',
  CLIENT_SCRIPT_ERROR: 'สคริปต์ในหน้าเว็บเกิดข้อผิดพลาด'
}

function fallbackMessage(entry) {
  if (messagesTh[entry.code]) return messagesTh[entry.code]
  if (CLIENT_MESSAGES[entry.code]) return CLIENT_MESSAGES[entry.code]
  const status = [...entry.status].find((value) => /^\d{3}$/u.test(value))
  if (status && Number(status) >= 500)
    return 'ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง'
  if (status && statusTh[status])
    return `${statusTh[status]} (ข้อความทั่วไปตาม HTTP ${status})`
  return 'ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้)'
}

const sorted = [...codes.values()].sort(
  (a, b) =>
    a.layer.localeCompare(b.layer) ||
    a.area.localeCompare(b.area) ||
    a.code.localeCompare(b.code)
)
const byLayer = Object.groupBy
  ? Object.groupBy(sorted, (entry) => entry.layer)
  : sorted.reduce(
      (acc, entry) => ((acc[entry.layer] ??= []).push(entry), acc),
      {}
    )

const escape = (value) =>
  String(value).replaceAll('|', '\\|').replaceAll('\n', ' ')
const lines = [
  '# Error catalogue (auto-generated)',
  '',
  '> สร้างอัตโนมัติด้วย `node scripts/generate-error-catalogue.mjs` จากซอร์สโค้ด ห้ามแก้ไฟล์นี้ด้วยมือ',
  '> Generated from source code. Do not edit by hand; re-run the script after adding an error code.',
  '',
  'ทุกการกระทำที่เปลี่ยนข้อมูล (สร้าง / แก้ไข / ลบ / ส่ง) จะแสดงแจ้งเตือน: สีเขียวเมื่อสำเร็จ และ **สีแดง** เมื่อผิดพลาด',
  'แจ้งเตือนสีแดงจะบอก **ข้อความที่อ่านเข้าใจได้ + รหัสข้อผิดพลาด + HTTP status + Request ID** เพื่อใช้แจ้งปัญหาและค้นใน log ได้ทันที',
  '',
  `รวม **${sorted.length}** รหัส — API ${byLayer.API?.length ?? 0}, Worker ${byLayer.Worker?.length ?? 0}, Web ${byLayer.Web?.length ?? 0}`,
  '',
  '| ชั้น | สถานะ HTTP | ความหมาย |',
  '| --- | --- | --- |',
  '| API | 400/401/403/404/409/413/422/503 | ส่งกลับให้หน้าเว็บ แล้วแสดงเป็นแจ้งเตือนสีแดง |',
  '| Worker | internal | งานเบื้องหลัง (PDF, อีเมล, นำเข้า/ส่งออก) ล้มเหลว — แสดงเป็นสถานะ "ไม่สำเร็จ" ของงานนั้น |',
  '| Web | client | ตรวจพบในเบราว์เซอร์ก่อนส่งข้อมูล หรือบั๊กในหน้าเว็บที่ระบบจับได้อัตโนมัติ |',
  ''
]
for (const layer of ['API', 'Worker', 'Web']) {
  const entries = byLayer[layer] ?? []
  if (entries.length === 0) continue
  lines.push(`## ${layer} (${entries.length})`, '')
  lines.push(
    '| รหัส (Code) | HTTP | โมดูล | ข้อความที่ผู้ใช้เห็น | English | ตำแหน่งในโค้ด |'
  )
  lines.push('| --- | --- | --- | --- | --- | --- |')
  for (const entry of entries) {
    const places = [...entry.places]
    lines.push(
      `| \`${entry.code}\` | ${[...entry.status].join(', ') || '—'} | ${escape(entry.area)} | ${escape(fallbackMessage(entry))} | ${escape(messagesEn[entry.code] ?? '')} | ${places
        .slice(0, 2)
        .map((place) => `\`${place}\``)
        .join('<br>')}${places.length > 2 ? ` +${places.length - 2}` : ''} |`
    )
  }
  lines.push('')
}
const markdown = `${lines.join('\n')}`

if (process.argv.includes('--check')) {
  const current = existsSync(output) ? readFileSync(output, 'utf8') : ''
  if (current !== markdown) {
    console.error(
      'docs/ERROR_CATALOGUE.md is out of date. Run: node scripts/generate-error-catalogue.mjs'
    )
    process.exit(1)
  }
  console.log('Error catalogue is up to date.')
} else {
  writeFileSync(output, markdown)
  console.log(
    `Wrote ${relative(root, output)} with ${sorted.length} error codes.`
  )
}
