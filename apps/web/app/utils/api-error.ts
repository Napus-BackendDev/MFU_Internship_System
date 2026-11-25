// Turns an API failure into a message a person can act on, instead of the raw
// `[POST] "/api/v2/users": 409 Conflict` text that $fetch puts in Error.message.
export type MessageLocale = 'th' | 'en'

const CODE_MESSAGES: Readonly<Record<string, string>> = {
  USER_EMAIL_EXISTS: 'อีเมลนี้มีผู้ใช้งานอยู่แล้ว กรุณาใช้อีเมลอื่น',
  COMPETENCY_HARD_SKILL_REQUIRED:
    'แบบฟอร์มต้องมีข้อประเมิน Hard Skill (หมวดเฉพาะสำนักวิชา) แบบให้คะแนนอย่างน้อย 1 ข้อ',
  COMPETENCY_SOFT_SKILL_REQUIRED:
    'แบบฟอร์มต้องมีข้อประเมิน Soft Skill (หมวดทั่วไป) แบบให้คะแนนอย่างน้อย 1 ข้อ',
  COMPETENCY_QUESTION_NOT_REQUIRED:
    'ทุกข้อในแบบฟอร์มต้องบังคับตอบ กรุณาบันทึกแบบฟอร์มใหม่อีกครั้ง',
  COMPETENCY_HARD_SKILL_NOT_APPLICABLE:
    'แบบฟอร์มนี้ไม่มีข้อประเมิน Hard Skill สำหรับสำนักวิชาหรือหลักสูตรของนักศึกษา กรุณาเพิ่มหมวดเฉพาะสำนักวิชาในแบบฟอร์มก่อนส่ง',
  PERMISSION_DENIED: 'คุณไม่มีสิทธิ์ดำเนินการนี้',
  RESOURCE_NOT_FOUND: 'ไม่พบข้อมูลที่ต้องการ อาจถูกลบหรือย้ายไปแล้ว',
  VERSION_CONFLICT:
    'ข้อมูลถูกแก้ไขโดยผู้อื่นก่อนหน้านี้ กรุณารีเฟรชแล้วลองใหม่',
  IDEMPOTENCY_KEY_REUSED: 'คำขอนี้ถูกใช้ไปแล้วด้วยข้อมูลอื่น กรุณาลองใหม่',
  TEMPLATE_CODE_ALREADY_EXISTS: 'รหัสแม่แบบนี้มีอยู่แล้ว กรุณาใช้รหัสอื่น',
  PUBLISHED_VERSION_IMMUTABLE:
    'ฉบับที่เผยแพร่แล้วแก้ไขไม่ได้ กรุณาโหลดแม่แบบใหม่แล้วบันทึกเป็น Draft',
  PUBLISHED_VERSION_REQUIRED:
    'แม่แบบนี้ยังไม่มีฉบับที่เผยแพร่ กรุณาบันทึกและเผยแพร่ก่อนเปิดใช้งาน',
  DOCUMENT_TEMPLATE_INVALID:
    'แม่แบบมีองค์ประกอบที่ระบบไม่รองรับ เช่น ตัวแปรที่ไม่รู้จักหรือองค์ประกอบหลุดขอบกระดาษ กรุณาตรวจแล้วบันทึกใหม่',
  DOCUMENT_FONT_MAPPING_UNSUPPORTED:
    'แม่แบบใช้ฟอนต์ได้เพียงแบบเดียว กรุณาเลือกฟอนต์เอกสารใหม่แล้วบันทึกอีกครั้ง',
  DOCUMENT_FONT_ASSET_NOT_REGISTERED:
    'ยังไม่ได้เลือกฟอนต์เอกสารที่ลงทะเบียนแล้ว กรุณาเลือกฟอนต์ก่อนเผยแพร่',
  FONT_ASSET_NOT_FOUND: 'ไม่พบไฟล์ฟอนต์ในพื้นที่จัดเก็บ กรุณาอัปโหลดฟอนต์ใหม่',
  DOCUMENT_PLACEHOLDER_SOURCE_UNAVAILABLE:
    'แม่แบบใช้ตัวแปรที่ระบบยังไม่มีข้อมูล เช่น จำนวนชั่วโมงรวม กรุณาลบตัวแปรนั้นก่อนเผยแพร่',
  DOCUMENT_IMAGE_ASSET_REQUIRED:
    'มีตราหรือลายเซ็นที่ยังไม่ได้เลือกรูป กรุณาเลือกรูปหรือลบองค์ประกอบนั้น',
  DOCUMENT_IMAGE_ASSET_NOT_REGISTERED:
    'รูปที่เลือกไม่อยู่ในคลังแล้ว กรุณาอัปโหลดรูปใหม่',
  DOCUMENT_IMAGE_ASSET_TYPE_MISMATCH:
    'รูปที่เลือกไม่ตรงประเภทการใช้งาน กรุณาเลือกรูปใหม่',
  DOCUMENT_IMAGE_ASSET_NOT_FOUND:
    'ไม่พบไฟล์รูปในพื้นที่จัดเก็บ กรุณาอัปโหลดรูปใหม่',
  DOCUMENT_BACKGROUND_ASSET_REQUIRED:
    'ยังไม่ได้อัปโหลดภาพพื้นหลัง กรุณาอัปโหลดภาพหรือเลือกพื้นหลังแบบอื่น',
  DOCUMENT_BACKGROUND_RENDERER_UNSUPPORTED:
    'ระบบยังไม่รองรับพื้นหลังแบบนี้ กรุณาเลือกพื้นหลังแบบอื่น',
  DOCUMENT_ASSET_CONTENT_INVALID:
    'ไฟล์รูปไม่ถูกต้อง รองรับรูปขนาดไม่เกิน 4096 × 4096 พิกเซล',
  DOCUMENT_ASSET_SIZE_INVALID: 'ไฟล์ต้องมีขนาดไม่เกิน 8 MB',
  DOCUMENT_ASSET_STORAGE_UNAVAILABLE:
    'พื้นที่จัดเก็บไฟล์ไม่พร้อมใช้งาน กรุณาลองใหม่อีกครั้ง'
}

const CODE_MESSAGES_EN: Readonly<Record<string, string>> = {
  USER_EMAIL_EXISTS:
    'This email already belongs to a user. Please use another email.',
  COMPETENCY_HARD_SKILL_REQUIRED:
    'The form needs at least one rated Hard Skill question (school-specific section).',
  COMPETENCY_SOFT_SKILL_REQUIRED:
    'The form needs at least one rated Soft Skill question (general section).',
  COMPETENCY_QUESTION_NOT_REQUIRED:
    'Every question must be required. Please save the form again.',
  COMPETENCY_HARD_SKILL_NOT_APPLICABLE:
    "This form has no Hard Skill question for the student's school or program. Add a school-specific section before sending.",
  PERMISSION_DENIED: 'You do not have permission to do this.',
  RESOURCE_NOT_FOUND:
    'The item was not found. It may have been deleted or moved.',
  VERSION_CONFLICT:
    'Someone else changed this data. Please refresh and try again.',
  IDEMPOTENCY_KEY_REUSED:
    'This request was already used with different data. Please try again.',
  TEMPLATE_CODE_ALREADY_EXISTS:
    'This template code already exists. Please use another code.',
  PUBLISHED_VERSION_IMMUTABLE:
    'A published version cannot be edited. Reload the template and save it as a draft.',
  PUBLISHED_VERSION_REQUIRED:
    'This template has no published version yet. Save and publish it before activating.',
  DOCUMENT_TEMPLATE_INVALID:
    'The template has unsupported elements, such as an unknown variable or an element outside the page. Please check and save again.',
  DOCUMENT_FONT_MAPPING_UNSUPPORTED:
    'A template can use only one font. Choose the document font again and save.',
  DOCUMENT_FONT_ASSET_NOT_REGISTERED:
    'No registered document font is selected. Choose a font before publishing.',
  FONT_ASSET_NOT_FOUND:
    'The font file is missing from storage. Please upload the font again.',
  DOCUMENT_PLACEHOLDER_SOURCE_UNAVAILABLE:
    'The template uses a variable the system has no data for, such as total hours. Remove it before publishing.',
  DOCUMENT_IMAGE_ASSET_REQUIRED:
    'An emblem or signature has no image. Choose an image or remove the element.',
  DOCUMENT_IMAGE_ASSET_NOT_REGISTERED:
    'The selected image is no longer in the library. Please upload it again.',
  DOCUMENT_IMAGE_ASSET_TYPE_MISMATCH:
    'The selected image is the wrong type for this use. Please choose another image.',
  DOCUMENT_IMAGE_ASSET_NOT_FOUND:
    'The image file is missing from storage. Please upload it again.',
  DOCUMENT_BACKGROUND_ASSET_REQUIRED:
    'No background image is uploaded. Upload one or choose another background.',
  DOCUMENT_BACKGROUND_RENDERER_UNSUPPORTED:
    'This background type is not supported yet. Please choose another background.',
  DOCUMENT_ASSET_CONTENT_INVALID:
    'The image file is invalid. Images up to 4096 × 4096 pixels are supported.',
  DOCUMENT_ASSET_SIZE_INVALID: 'Files must be 8 MB or smaller.',
  DOCUMENT_ASSET_STORAGE_UNAVAILABLE:
    'File storage is unavailable. Please try again.'
}

const STATUS_MESSAGES: ReadonlyArray<readonly [number, string]> = [
  [400, 'ข้อมูลที่ส่งไม่ถูกต้อง กรุณาตรวจสอบแล้วลองใหม่'],
  [401, 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่'],
  [403, 'คุณไม่มีสิทธิ์ดำเนินการนี้'],
  [404, 'ไม่พบข้อมูลที่ต้องการ'],
  [409, 'ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่'],
  [413, 'ข้อมูลที่ส่งมีขนาดใหญ่เกินไป กรุณาลดขนาดไฟล์หรือเนื้อหาแล้วลองใหม่'],
  [422, 'ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่'],
  [429, 'ทำรายการบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่']
]

const STATUS_MESSAGES_EN: ReadonlyArray<readonly [number, string]> = [
  [400, 'The submitted data is invalid. Please check and try again.'],
  [401, 'Your session has expired. Please sign in again.'],
  [403, 'You do not have permission to do this.'],
  [404, 'The item was not found.'],
  [409, 'This conflicts with existing data. Please check and try again.'],
  [
    413,
    'The submitted data is too large. Please reduce the file or content and try again.'
  ],
  [422, 'The data did not pass validation. Please fix it and try again.'],
  [429, 'Too many requests. Please wait a moment and try again.']
]

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

// `locale` follows the selected UI language; Thai is the default.
export function friendlyApiMessage(
  error: unknown,
  locale: MessageLocale = 'th'
): string | undefined {
  const english = locale === 'en'
  const source = record(error)
  if (!source) return undefined
  const status = Number(source.status ?? source.statusCode)
  const data = record(source.data)
  const body = record(data?.error) ?? data
  const code = typeof body?.code === 'string' ? body.code : undefined
  const serverMessage =
    typeof body?.message === 'string' ? body.message : undefined

  const codeMessages = english ? CODE_MESSAGES_EN : CODE_MESSAGES
  if (code && codeMessages[code]) return codeMessages[code]
  // The API already localises some messages (rate limits, validation) in
  // Thai; keep those in Thai mode only.
  if (!english && serverMessage && /[฀-๿]/u.test(serverMessage)) {
    return serverMessage
  }
  if (!Number.isFinite(status) || status <= 0) return undefined
  if (status >= 500) {
    return english
      ? 'The system is temporarily unavailable. Please try again.'
      : 'ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง'
  }
  const statusMessages = english ? STATUS_MESSAGES_EN : STATUS_MESSAGES
  return statusMessages.find(([value]) => value === status)?.[1]
}
