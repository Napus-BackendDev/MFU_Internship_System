interface InvitationActionFailure {
  readonly title: string
  readonly description: string
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function apiErrorCode(error: unknown): string | undefined {
  const data = record(record(error)?.data)
  const nestedError = record(data?.error)
  const code = nestedError?.code ?? data?.code
  return typeof code === 'string' ? code : undefined
}

const ENGLISH: Readonly<Record<string, InvitationActionFailure>> = {
  INVITATION_REISSUE_REQUIRED: {
    title: 'An invitation already exists',
    description:
      'Choose "Evaluation reminder" to reuse the invitation, or "Issue new invitation" if the old PIN must be revoked.'
  },
  ACTIVE_INVITATION_REQUIRED: {
    title: 'No active invitation found',
    description:
      'Check the delivery and invitation status before trying again. No reminder was sent.'
  },
  ASSIGNMENT_NOT_EDITABLE: {
    title: 'The assignment no longer accepts answers',
    description:
      'Check the internship cycle status and deadline. Nothing was changed.'
  },
  CYCLE_CLOSED: {
    title: 'The internship cycle is closed',
    description: 'Invitations and reminders cannot be queued for this cycle.'
  },
  default: {
    title: 'Could not queue the request',
    description:
      'Check the delivery status before trying again, so nothing is sent twice by mistake.'
  }
}

export function describeInvitationActionFailure(
  error: unknown,
  locale: 'th' | 'en' = 'th'
): InvitationActionFailure {
  if (locale === 'en') {
    const code = apiErrorCode(error)
    return (
      (code && ENGLISH[code]) || (ENGLISH.default as InvitationActionFailure)
    )
  }
  switch (apiErrorCode(error)) {
    case 'INVITATION_REISSUE_REQUIRED':
      return {
        title: 'มีคำเชิญเดิมอยู่แล้ว',
        description:
          'เลือก “แจ้งเตือนการประเมิน” เพื่อใช้ invitation เดิม หรือเลือก “ออกคำเชิญใหม่” เมื่อจำเป็นต้องเพิกถอน PIN เดิม'
      }
    case 'ACTIVE_INVITATION_REQUIRED':
      return {
        title: 'ไม่พบคำเชิญที่ยังใช้งานได้',
        description:
          'ตรวจสอบสถานะ Delivery และ invitation ก่อนส่งคำสั่งใหม่ ระบบไม่ได้ส่ง reminder ซ้ำ'
      }
    case 'ASSIGNMENT_NOT_EDITABLE':
      return {
        title: 'Assignment ปิดรับคำตอบแล้ว',
        description:
          'ตรวจสอบสถานะรอบฝึกงานและ deadline; ไม่มีการเปลี่ยนสถานะงาน'
      }
    case 'CYCLE_CLOSED':
      return {
        title: 'รอบฝึกงานปิดแล้ว',
        description: 'ไม่สามารถเข้าคิว invitation หรือ reminder สำหรับรอบนี้ได้'
      }
    default:
      return {
        title: 'เข้าคิวคำสั่งไม่สำเร็จ',
        description:
          'ตรวจสอบสถานะ Delivery ก่อนลองใหม่ เพื่อป้องกันการส่งซ้ำโดยไม่ทราบผล'
      }
  }
}
