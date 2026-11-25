// Shows a toast for every user action that changes data: green when it worked,
// red with the error code and request ID when it failed. Pages that already show
// their own toast keep theirs; an error toast from a page is turned red and gets
// the technical details appended, so one action never shows two toasts.
import type { MessageLocale } from './api-error'

export type MutationMethod = 'POST' | 'PUT' | 'PATCH' | 'DELETE'

interface ToastLike {
  readonly id?: string | number
  readonly color?: string
  readonly title?: unknown
  readonly description?: unknown
}

interface ToastApi {
  readonly toasts: { value: ToastLike[] }
  add(toast: Record<string, unknown>): unknown
  update(id: string | number, toast: Record<string, unknown>): void
}

// Requests that are not something the user did on purpose.
const SILENT_PATHS: readonly RegExp[] = [
  /^\/auth\//u,
  /^\/public\/invitations\/exchange/u
]

export function isUserAction(
  method: string | undefined,
  path: string
): boolean {
  if (!method || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    return false
  }
  return !SILENT_PATHS.some((pattern) => pattern.test(path))
}

const SUCCESS_TEXT: Record<MessageLocale, Record<MutationMethod, string>> = {
  th: {
    POST: 'ดำเนินการสำเร็จ',
    PUT: 'บันทึกการเปลี่ยนแปลงแล้ว',
    PATCH: 'บันทึกการเปลี่ยนแปลงแล้ว',
    DELETE: 'ลบเรียบร้อยแล้ว'
  },
  en: {
    POST: 'Done',
    PUT: 'Changes saved',
    PATCH: 'Changes saved',
    DELETE: 'Deleted'
  }
}

export interface ApiErrorDetails {
  readonly status?: number
  readonly code?: string
  readonly requestId?: string
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

export function apiErrorDetails(error: unknown): ApiErrorDetails {
  const source = asRecord(error)
  const status = Number(source?.status ?? source?.statusCode)
  const data = asRecord(source?.data)
  const body = asRecord(data?.error) ?? data
  return {
    ...(Number.isFinite(status) && status > 0 ? { status } : {}),
    ...(typeof body?.code === 'string' ? { code: body.code } : {}),
    ...(typeof body?.requestId === 'string'
      ? { requestId: body.requestId }
      : typeof data?.requestId === 'string'
        ? { requestId: data.requestId }
        : {})
  }
}

export function errorDetailLine(
  details: ApiErrorDetails,
  locale: MessageLocale
): string {
  const parts: string[] = []
  if (details.code) {
    parts.push(
      `${locale === 'en' ? 'Error code' : 'รหัสข้อผิดพลาด'}: ${details.code}`
    )
  }
  if (details.status) parts.push(`HTTP ${details.status}`)
  if (details.requestId) parts.push(`Request ID: ${details.requestId}`)
  if (parts.length === 0) {
    parts.push(
      locale === 'en' ? 'Could not reach the server' : 'ติดต่อเซิร์ฟเวอร์ไม่ได้'
    )
  }
  return parts.join(' · ')
}

// Gives the page a moment to show its own toast before deciding.
const SETTLE_MS = 350

function newToasts(toast: ToastApi, before: ReadonlySet<unknown>): ToastLike[] {
  return toast.toasts.value.filter((item) => !before.has(item.id))
}

export function reportActionSuccess(
  toast: ToastApi,
  method: MutationMethod,
  locale: MessageLocale
): void {
  const before = new Set(toast.toasts.value.map((item) => item.id))
  setTimeout(() => {
    if (newToasts(toast, before).length > 0) return
    toast.add({
      title: SUCCESS_TEXT[locale][method],
      color: 'success',
      icon: 'i-lucide-circle-check'
    })
  }, SETTLE_MS)
}

export function reportActionError(
  toast: ToastApi,
  error: unknown,
  friendlyMessage: string | undefined,
  locale: MessageLocale
): void {
  const before = new Set(toast.toasts.value.map((item) => item.id))
  const details = apiErrorDetails(error)
  const detailLine = errorDetailLine(details, locale)
  setTimeout(() => {
    const fromPage = newToasts(toast, before).find(
      (item) => item.color === 'error' || item.color === 'warning'
    )
    if (fromPage && fromPage.id !== undefined) {
      const description =
        typeof fromPage.description === 'string' && fromPage.description
          ? `${fromPage.description}\n${detailLine}`
          : detailLine
      toast.update(fromPage.id, {
        color: 'error',
        ui: { description: 'whitespace-pre-line' },
        icon: 'i-lucide-bug',
        description
      })
      return
    }
    if (newToasts(toast, before).length > 0) return
    toast.add({
      title: locale === 'en' ? 'Something went wrong' : 'เกิดข้อผิดพลาด',
      description: `${friendlyMessage ?? (locale === 'en' ? 'The action could not be completed.' : 'ทำรายการไม่สำเร็จ')}\n${detailLine}`,
      color: 'error',
      icon: 'i-lucide-bug',
      duration: 8000,
      ui: { description: 'whitespace-pre-line' }
    })
  }, SETTLE_MS)
}

const REPORTED = '__reportedToUser'

/** Flags an error that already produced a toast, so the global handler skips it. */
export function markReported(error: unknown): void {
  if (typeof error === 'object' && error !== null && !(REPORTED in error)) {
    Object.defineProperty(error, REPORTED, { value: true })
  }
}

export function wasReported(error: unknown): boolean {
  return typeof error === 'object' && error !== null && REPORTED in error
}
