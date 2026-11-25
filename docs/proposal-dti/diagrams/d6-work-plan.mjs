import { scene, FILL } from './lib.mjs'
const s = scene({ fontSize: 19 })
const L = 430,
  CW = 62,
  RH = 58,
  TOP = 50,
  WEEKS = 12
const tasks = [
  ['1. ยื่นคำขอผ่าน e-Office และหารือกับศูนย์ฯ', 1, 2],
  ['2. ปรับปรุงระบบตามรายการก่อนเปิดใช้งาน', 1, 5],
  ['3. เชื่อมต่อ MFU SSO และทดสอบสิทธิ์', 3, 6],
  ['4. ติดตั้งบนเซิร์ฟเวอร์และตั้งค่าสำรองข้อมูล', 5, 7],
  ['5. ตรวจความมั่นคงปลอดภัยและแก้ไข', 7, 9],
  ['6. นำเข้าข้อมูลเริ่มต้นและทดสอบกับผู้ใช้ (UAT)', 8, 10],
  ['7. เปิดใช้งานจริงและติดตามผล', 11, 12]
]
for (let w = 1; w <= WEEKS; w++) {
  s.text(L + (w - 1) * CW + CW / 2 - 6 * String(w).length, 12, String(w), {
    fontSize: 18
  })
  s.line(L + (w - 1) * CW, TOP - 6, L + (w - 1) * CW, TOP + tasks.length * RH, {
    dashed: true
  })
}
s.line(L + WEEKS * CW, TOP - 6, L + WEEKS * CW, TOP + tasks.length * RH, {
  dashed: true
})
tasks.forEach(([name, a, b], i) => {
  const y = TOP + i * RH
  s.text(0, y + 15, name, { fontSize: 19 })
  s.line(0, y + RH, L + WEEKS * CW, y + RH, { color: '#dee2e6' })
  s.box(
    't' + i,
    L + (a - 1) * CW + 4,
    y + 12,
    (b - a + 1) * CW - 8,
    RH - 24,
    '',
    { fill: i === 6 ? '#495057' : '#adb5bd', strokeWidth: 1 }
  )
})
s.save('d6-work-plan.excalidraw')
