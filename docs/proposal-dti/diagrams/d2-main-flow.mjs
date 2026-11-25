import { scene, FILL } from './lib.mjs'
const W = 290,
  H = 96,
  X = (c) => 250 + c * 312,
  Y = (r) => 34 + r * 168
const s = scene({ fontSize: 26 })
const lanes = [
  'เจ้าหน้าที่\nฝึกงาน',
  'ระบบ\n(API และ Worker)',
  'พี่เลี้ยง\nสถานประกอบการ',
  'นักศึกษา'
]
lanes.forEach((l, i) => {
  s.zone(0, Y(i) - 34, X(6) + 10, 160, null, {
    dashed: false,
    fill: i % 2 ? '#ffffff' : '#f8f9fa'
  })
  s.box('lane' + i, 10, Y(i) - 14, 220, 124, l, { fill: '#e9ecef' })
})
s.box('a1', X(0), Y(0), W, H, '1. สร้างและเผยแพร่\nแบบประเมิน', {
  fill: FILL.main
})
  .box('a2', X(1), Y(0), W, H, '2. นำเข้านักศึกษา\nจาก Excel', {
    fill: FILL.main
  })
  .box('a3', X(2), Y(0), W, H, '3. เปิดรอบประเมิน\nและส่งคำเชิญกลุ่ม', {
    fill: FILL.main
  })
  .box('a6', X(4), Y(0), W, H, '6. ติดตามสถานะ\nส่งแจ้งเตือนซ้ำ', {
    fill: FILL.main
  })
  .box('s2', X(1), Y(1), W, H, 'ตรวจข้อมูลก่อนบันทึก\nแยกแถวถูก/ผิด')
  .box('s3', X(2), Y(1), W, H, 'ส่งอีเมล ลิงก์\nและ PIN 16 หลัก')
  .box('s5', X(4), Y(1), W, H, 'ล็อกคำตอบ คำนวณ\nHard / Soft Skill')
  .box('s7', X(5), Y(1), W, H, 'Worker สร้าง PDF\nจากแม่แบบ')
  .box('e4', X(3), Y(2), W, H, '4. เปิดลิงก์หรือกรอก PIN\nไม่ต้องสมัครบัญชี', {
    fill: FILL.main
  })
  .box('e5', X(4), Y(2), W, H, '5. ให้คะแนน บันทึกร่าง\nแล้วยืนยันส่ง', {
    fill: FILL.main
  })
  .box(
    'n7',
    X(5),
    Y(3),
    W,
    H,
    '7. ขอออกและดาวน์โหลด\nCertificate / Transcript',
    { fill: FILL.main }
  )
  .arrow('a1', 'right', 'a2', 'left')
  .arrow('a2', 'bottom', 's2', 'top')
  .arrow('a2', 'right', 'a3', 'left')
  .arrow('a3', 'bottom', 's3', 'top')
  .arrow('s3', 'right', 'e4', 'top', { via: [[X(3) + W / 2, Y(1) + H / 2]] })
  .arrow('e4', 'right', 'e5', 'left')
  .arrow('e5', 'top', 's5', 'bottom')
  .arrow('s5', 'top', 'a6', 'bottom')
  .arrow('n7', 'top', 's7', 'bottom')
  .arrow('s5', 'right', 's7', 'left', { dashed: true })
s.save('d2-main-flow.excalidraw')
