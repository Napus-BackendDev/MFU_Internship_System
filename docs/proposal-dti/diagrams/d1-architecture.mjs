import { scene, FILL } from './lib.mjs'
const s = scene({ fontSize: 21 })
s.box('u1', 0, 0, 240, 74, 'ผู้ดูแลระบบและ\nเจ้าหน้าที่ฝึกงาน')
  .box('u2', 262, 0, 240, 74, 'อาจารย์ผู้ประสานงาน\nและผู้ตรวจสอบ')
  .box('u3', 524, 0, 240, 74, 'นักศึกษา')
  .box('u4', 786, 0, 244, 74, 'พี่เลี้ยงสถานประกอบการ\n(ลิงก์อีเมลหรือ PIN)')
  .box(
    'web',
    0,
    150,
    1030,
    84,
    'ส่วนติดต่อผู้ใช้ (Nuxt 4, Vue 3, Nuxt UI)\nแสดงผลฝั่งเซิร์ฟเวอร์ และส่งต่อคำขอ /api/v2 ไปยังส่วนบริการ API',
    { fill: FILL.main }
  )
  .box(
    'api',
    0,
    320,
    1030,
    84,
    'ส่วนบริการ API (NestJS 11)\nตรวจสิทธิ์ตามบทบาท ป้องกัน CSRF จำกัดจำนวนครั้ง และบันทึก Audit Log',
    { fill: FILL.main }
  )
  .box('db', 0, 500, 300, 84, 'MongoDB\nข้อมูลหลักและ Audit Log', {
    fill: FILL.data
  })
  .box(
    'rds',
    365,
    500,
    300,
    84,
    'Redis (BullMQ)\nคิวงานและการจำกัดจำนวนครั้ง',
    { fill: FILL.data }
  )
  .box('wk', 730, 500, 300, 84, 'Worker\nอีเมล สร้าง PDF ส่งออก Excel', {
    fill: FILL.main
  })
  .box(
    's3',
    730,
    670,
    300,
    84,
    'Object Storage (S3)\nไฟล์ PDF Excel และแม่แบบ',
    { fill: FILL.data }
  )
  .box(
    'sso',
    1110,
    150,
    320,
    84,
    'MFU SSO (OIDC)\nยืนยันตัวตนบุคลากร/นักศึกษา',
    { fill: FILL.ext, dashed: true }
  )
  .box('smtp', 1110, 500, 320, 84, 'บริการอีเมล (SMTP)\nคำเชิญและแจ้งเตือน', {
    fill: FILL.ext
  })
  .box(
    'ai',
    1110,
    320,
    320,
    84,
    'Gemini API (เลือกเปิดได้)\nสรุปความเห็นผู้ประเมิน',
    { fill: FILL.ext, dashed: true }
  )
for (const u of ['u1', 'u2', 'u3', 'u4'])
  s.arrow(u, 'bottom', 'web', 'top', {
    toAt: { u1: 0.1165, u2: 0.371, u3: 0.6253, u4: 0.881 }[u]
  })
s.arrow('web', 'bottom', 'api', 'top')
  .arrow('api', 'bottom', 'db', 'top', { fromAt: 0.146 })
  .arrow('api', 'bottom', 'rds', 'top', { fromAt: 0.5 })
  .arrow('rds', 'right', 'wk', 'left')
  .arrow('wk', 'bottom', 's3', 'top')
  .arrow('api', 'right', 'sso', 'left', { fromAt: 0.3, dashed: true })
  .arrow('api', 'right', 'ai', 'left', { fromAt: 0.7, dashed: true })
  .arrow('wk', 'right', 'smtp', 'left')
s.save('d1-architecture.excalidraw')
