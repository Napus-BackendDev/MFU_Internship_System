import { scene, FILL } from './lib.mjs'
const s = scene({ fontSize: 19 })
const W = 220,
  H = 84
s.box('start', 0, 120, 230, H, 'เจ้าหน้าที่ส่งคำเชิญ\n(ระบบออกลิงก์และ PIN)', {
  fill: FILL.box
})
  .box('pending', 300, 120, W, H, 'pending\nรอการประเมิน', { fill: FILL.main })
  .box('err', 300, 330, W, H, 'email_error\nส่งอีเมลไม่สำเร็จ', {
    fill: FILL.data
  })
  .box('prog', 620, 120, W, H, 'inProgress\nบันทึกร่างแล้ว', {
    fill: FILL.main
  })
  .box('sub', 940, 120, 250, H, 'submitted\nส่งผลแล้ว (ล็อกคำตอบ)', {
    fill: FILL.main,
    strokeWidth: 3
  })
  .box('exp', 620, 330, W, H, 'expired\nเลยกำหนดส่ง', { fill: FILL.data })
  .box('reo', 940, 330, 250, H, 'reopened\nเปิดแก้ไข (นอกขอบเขต MVP)', {
    fill: FILL.ext,
    dashed: true
  })
  .arrow('start', 'right', 'pending', 'left')
  .arrow('pending', 'right', 'prog', 'left', { label: 'บันทึกร่าง' })
  .arrow('prog', 'right', 'sub', 'left', { label: 'ยืนยันส่ง' })
  .arrow('pending', 'top', 'sub', 'top', {
    via: [
      [410, 60],
      [1065, 60]
    ],
    label: 'ส่งโดยไม่บันทึกร่าง',
    labelAt: [730, 46]
  })
  .arrow('pending', 'bottom', 'err', 'top', {
    fromAt: 0.35,
    toAt: 0.35,
    label: 'อีเมลตีกลับ/ผิดพลาด',
    labelAt: [300, 268]
  })
  .arrow('err', 'top', 'pending', 'bottom', {
    fromAt: 0.7,
    toAt: 0.7,
    label: 'ส่งซ้ำ/ออก PIN ใหม่',
    labelAt: [530, 268]
  })
  .arrow('prog', 'bottom', 'exp', 'top', { label: 'เลยกำหนด' })
  .arrow('sub', 'bottom', 'reo', 'top', {
    dashed: true,
    label: 'ต้องมีสิทธิ์และเหตุผล'
  })
s.save('d3-assignment-states.excalidraw')
