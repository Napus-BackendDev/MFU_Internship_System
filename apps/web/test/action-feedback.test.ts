import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  apiErrorDetails,
  errorDetailLine,
  isUserAction,
  reportActionError,
  reportActionSuccess
} from '../app/utils/action-feedback'

interface FakeToast {
  id: string
  color?: string
  title?: string
  description?: string
  icon?: string
}

function fakeToastApi() {
  const toasts = { value: [] as FakeToast[] }
  let next = 0
  return {
    toasts,
    add(toast: Record<string, unknown>) {
      const item = { id: `t${next++}`, ...toast } as FakeToast
      toasts.value = [...toasts.value, item]
      return item
    },
    update(id: string | number, patch: Record<string, unknown>) {
      toasts.value = toasts.value.map((item) =>
        item.id === id ? ({ ...item, ...patch } as FakeToast) : item
      )
    }
  }
}

const apiError = Object.assign(new Error('ไฟล์ต้องมีขนาดไม่เกิน 8 MB'), {
  status: 422,
  data: {
    error: {
      code: 'DOCUMENT_ASSET_SIZE_INVALID',
      requestId: 'req-123'
    }
  }
})

describe('action feedback', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('treats only data-changing requests as user actions', () => {
    expect(isUserAction('POST', '/students')).toBe(true)
    expect(isUserAction('DELETE', '/users/1')).toBe(true)
    expect(isUserAction('GET', '/students')).toBe(false)
    expect(isUserAction(undefined, '/students')).toBe(false)
    expect(isUserAction('POST', '/auth/refresh')).toBe(false)
    expect(isUserAction('POST', '/public/invitations/exchange')).toBe(false)
  })

  it('reads code, status and request ID from an API error', () => {
    expect(apiErrorDetails(apiError)).toEqual({
      status: 422,
      code: 'DOCUMENT_ASSET_SIZE_INVALID',
      requestId: 'req-123'
    })
    expect(errorDetailLine(apiErrorDetails(apiError), 'th')).toBe(
      'รหัสข้อผิดพลาด: DOCUMENT_ASSET_SIZE_INVALID · HTTP 422 · Request ID: req-123'
    )
    expect(errorDetailLine({}, 'en')).toBe('Could not reach the server')
  })

  it('shows a green toast when the page shows none', () => {
    const toast = fakeToastApi()
    reportActionSuccess(toast, 'POST', 'th')
    vi.runAllTimers()
    expect(toast.toasts.value).toEqual([
      expect.objectContaining({ color: 'success', title: 'ดำเนินการสำเร็จ' })
    ])
  })

  it('does not add a second toast when the page already confirmed success', () => {
    const toast = fakeToastApi()
    reportActionSuccess(toast, 'PUT', 'th')
    toast.add({ title: 'บันทึกนักศึกษาแล้ว', color: 'success' })
    vi.runAllTimers()
    expect(toast.toasts.value).toHaveLength(1)
    expect(toast.toasts.value[0]?.title).toBe('บันทึกนักศึกษาแล้ว')
  })

  it('shows a red toast with the error code when the page shows none', () => {
    const toast = fakeToastApi()
    reportActionError(toast, apiError, apiError.message, 'th')
    vi.runAllTimers()
    expect(toast.toasts.value).toHaveLength(1)
    const [shown] = toast.toasts.value
    expect(shown?.color).toBe('error')
    expect(shown?.title).toBe('เกิดข้อผิดพลาด')
    expect(shown?.description).toContain('ไฟล์ต้องมีขนาดไม่เกิน 8 MB')
    expect(shown?.description).toContain('DOCUMENT_ASSET_SIZE_INVALID')
    expect(shown?.description).toContain('req-123')
  })

  it('turns the page error toast red and appends details instead of duplicating', () => {
    const toast = fakeToastApi()
    reportActionError(toast, apiError, apiError.message, 'th')
    toast.add({
      title: 'อัปโหลดไม่สำเร็จ',
      description: apiError.message,
      color: 'warning'
    })
    vi.runAllTimers()
    expect(toast.toasts.value).toHaveLength(1)
    const [shown] = toast.toasts.value
    expect(shown?.color).toBe('error')
    expect(shown?.title).toBe('อัปโหลดไม่สำเร็จ')
    expect(shown?.description).toContain('DOCUMENT_ASSET_SIZE_INVALID')
  })
})
