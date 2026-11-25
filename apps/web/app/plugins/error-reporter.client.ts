// Catches errors no page handled (a crashed component, a rejected promise) and
// shows them as a red toast with a short code, so a bug is visible and can be
// reported instead of failing silently.
import { markReported, wasReported } from '../utils/action-feedback'

function errorName(error: unknown): string {
  if (error instanceof Error) return error.name || 'Error'
  return 'Error'
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  return ''
}

// Browser noise that is not a bug in this app.
function isIgnorable(error: unknown): boolean {
  const text = errorText(error)
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    /ResizeObserver loop|Loading chunk|Failed to fetch dynamically imported module/u.test(
      text
    )
  )
}

export default defineNuxtPlugin((nuxtApp) => {
  const english = (): boolean => nuxtApp.$i18n?.locale.value === 'en'
  let lastShown = ''

  function report(error: unknown, source: string): void {
    if (!error || wasReported(error) || isIgnorable(error)) return
    markReported(error)
    const message = errorText(error).slice(0, 300)
    const key = `${errorName(error)}:${message}`
    if (key === lastShown) return
    lastShown = key
    setTimeout(() => {
      if (lastShown === key) lastShown = ''
    }, 3000)
    void nuxtApp.runWithContext(() =>
      useToast().add({
        title: english()
          ? 'Unexpected error on this page'
          : 'เกิดข้อผิดพลาดที่ไม่คาดคิดในหน้านี้',
        description: [
          message ||
            (english()
              ? 'No details were provided.'
              : 'ไม่มีรายละเอียดเพิ่มเติม'),
          `Code: CLIENT_${source} · ${errorName(error)}`
        ].join('\n'),
        color: 'error',
        icon: 'i-lucide-bug',
        duration: 10000,
        ui: { description: 'whitespace-pre-line' }
      })
    )
    console.error(`[${source}]`, error)
  }

  nuxtApp.hook('vue:error', (error) => report(error, 'COMPONENT_ERROR'))
  window.addEventListener('unhandledrejection', (event) =>
    report(event.reason, 'UNHANDLED_REJECTION')
  )
  window.addEventListener('error', (event) =>
    report(event.error ?? event.message, 'SCRIPT_ERROR')
  )
})
