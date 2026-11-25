import { scene, FILL } from './lib.mjs'
const s = scene({ fontSize: 19 })
// left: current beta/test environment
s.zone(0, 0, 400, 560, 'สภาพแวดล้อมทดสอบ (Beta ปัจจุบัน)', {
  dashed: false,
  fill: '#f8f9fa',
  fontSize: 16
})
s.box('vw', 30, 50, 340, 70, 'Vercel\nส่วนติดต่อผู้ใช้ (Nuxt)')
  .box(
    'rn',
    30,
    170,
    340,
    80,
    'Render (แพ็กเกจฟรี)\nAPI + Worker แบบฝังในตัวเดียว'
  )
  .box('rr', 30, 300, 160, 70, 'Redis\n(Render)', { fill: FILL.data })
  .box('at', 210, 300, 160, 70, 'MongoDB\nAtlas', { fill: FILL.data })
  .box('gm', 30, 420, 340, 70, 'อีเมลทดสอบ (โหมดจำลอง)\nไม่ส่งถึงผู้รับจริง', {
    fill: FILL.ext
  })
  .arrow('vw', 'bottom', 'rn', 'top')
  .arrow('rn', 'bottom', 'rr', 'top', { fromAt: 0.26 })
  .arrow('rn', 'bottom', 'at', 'top', { fromAt: 0.74 })
// right: proposed MFU server
s.zone(
  470,
  0,
  820,
  700,
  'สภาพแวดล้อมใช้งานจริงบนเซิร์ฟเวอร์มหาวิทยาลัย (MFU Server)',
  { dashed: false, fill: '#ffffff', fontSize: 16 }
)
s.box(
  'usr',
  700,
  50,
  360,
  64,
  'ผู้ใช้งาน (HTTPS 443)\nชื่อโดเมนที่โครงการจัดหา'
)
  .box(
    'rp',
    700,
    160,
    360,
    70,
    'Reverse Proxy + ใบรับรอง HTTPS\n(ตามมาตรฐานของศูนย์ฯ)',
    { dashed: true, fill: FILL.ext }
  )
  .box('cw', 500, 290, 230, 76, 'คอนเทนเนอร์ web\nNuxt (node-server)', {
    fill: FILL.main
  })
  .box('ca', 765, 290, 230, 76, 'คอนเทนเนอร์ api\nNestJS', { fill: FILL.main })
  .box('cwk', 1030, 290, 230, 76, 'คอนเทนเนอร์ worker\nอีเมล PDF Excel', {
    fill: FILL.main
  })
  .box('mdb', 500, 440, 230, 76, 'MongoDB\n(Replica Set + TLS)', {
    fill: FILL.data
  })
  .box('red', 765, 440, 230, 76, 'Redis\n(TLS)', { fill: FILL.data })
  .box('obj', 1030, 440, 230, 76, 'Object Storage\nแบบ S3 (HTTPS)', {
    fill: FILL.data
  })
  .box('bk', 500, 590, 360, 70, 'สำรองข้อมูลนอกเครื่อง\nและทดสอบกู้คืน', {
    dashed: true,
    fill: FILL.ext
  })
  .box('ssoP', 900, 590, 360, 70, 'MFU SSO (OIDC)\nและ SMTP ของมหาวิทยาลัย', {
    dashed: true,
    fill: FILL.ext
  })
  .arrow('usr', 'bottom', 'rp', 'top')
  .arrow('rp', 'bottom', 'cw', 'top', { fromAt: 0.2 })
  .arrow('cw', 'right', 'ca', 'left')
  .arrow('ca', 'right', 'cwk', 'left', { dashed: true })
  .arrow('ca', 'bottom', 'mdb', 'top', {
    fromAt: 0.3,
    via: [
      [834, 400],
      [615, 400]
    ]
  })
  .arrow('ca', 'bottom', 'red', 'top', { fromAt: 0.6, toAt: 0.6 })
  .arrow('cwk', 'bottom', 'obj', 'top')
  .arrow('mdb', 'bottom', 'bk', 'top', { fromAt: 0.5, toAt: 0.32 })
s.save('d5-deployment.excalidraw')
