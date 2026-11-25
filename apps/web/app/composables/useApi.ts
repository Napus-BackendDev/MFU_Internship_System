import {
  isUserAction,
  markReported,
  reportActionError,
  reportActionSuccess,
  type MutationMethod
} from '../utils/action-feedback'
import { friendlyApiMessage, type MessageLocale } from '../utils/api-error'
import { isSafeAppRedirect } from '../utils/safe-invitation-path'

interface ApiRequestOptions {
  readonly method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  readonly body?: Readonly<Record<string, unknown>> | FormData
  readonly headers?: Readonly<Record<string, string>>
  readonly query?: Readonly<
    Record<string, string | number | boolean | undefined>
  >
  /** false skips the automatic success/error toast for this request. */
  readonly feedback?: boolean
}

let refreshPromise: Promise<boolean> | null = null

export async function retryAfterSessionRefresh<T>(
  originalError: unknown,
  refresh: () => Promise<boolean>,
  retryRequest: () => Promise<T>
): Promise<T> {
  const refreshed = await refresh()
  if (!refreshed) {
    throw originalError
  }
  return retryRequest()
}

export function useApi() {
  const config = useRuntimeConfig()
  const localePath = useLocalePath()
  const nuxtApp = useNuxtApp()
  const currentLocale = (): MessageLocale =>
    nuxtApp.$i18n?.locale.value === 'en' ? 'en' : 'th'
  const toastApi = (): ReturnType<typeof useToast> =>
    nuxtApp.runWithContext(() => useToast()) as ReturnType<typeof useToast>
  const forwardedHeaders = import.meta.server
    ? useRequestHeaders(['cookie', 'x-request-id'])
    : undefined
  const baseURL = import.meta.server
    ? config.apiInternalBaseUrl || 'http://127.0.0.1:8081/api/v2'
    : config.public.apiBaseUrl

  async function request<T>(
    path: string,
    options: ApiRequestOptions
  ): Promise<T> {
    const execute = (): Promise<T> =>
      $fetch<T>(path, {
        baseURL,
        body: options.body,
        credentials: 'include',
        headers: {
          accept: 'application/json',
          'x-requested-with': 'XMLHttpRequest',
          ...forwardedHeaders,
          ...options.headers
        },
        method: options.method,
        query: options.query
      })

    try {
      return await execute()
    } catch (err: unknown) {
      const fetchError = err as { status?: number; statusCode?: number }
      const is401 = fetchError?.status === 401 || fetchError?.statusCode === 401
      const isAuthEndpoint =
        path === '/auth/me' ||
        path.startsWith('/auth/refresh') ||
        path.startsWith('/auth/logout') ||
        path.startsWith('/auth/dev/login') ||
        path.startsWith('/public/')

      if (import.meta.client && is401 && !isAuthEndpoint) {
        if (!refreshPromise) {
          refreshPromise = $fetch('/auth/refresh', {
            baseURL,
            method: 'POST',
            credentials: 'include',
            headers: {
              accept: 'application/json',
              'x-requested-with': 'XMLHttpRequest'
            }
          })
            .then(() => true)
            .catch(() => {
              const currentPath = window.location.pathname.replace(
                /^\/en(?=\/|$)/,
                ''
              )
              if (
                currentPath !== '/login' &&
                !currentPath.startsWith('/evaluate')
              ) {
                const currentFull = `${window.location.pathname}${window.location.search}`
                if (isSafeAppRedirect(currentFull)) {
                  sessionStorage.setItem('post_login_redirect', currentFull)
                }
                window.location.href = localePath('/login')
              }
              return false
            })
            .finally(() => {
              refreshPromise = null
            })
        }

        return retryAfterSessionRefresh(
          err,
          () => refreshPromise ?? Promise.resolve(false),
          execute
        )
      }

      // Callers show err.message to people; keep the technical text on the error object.
      const friendly = friendlyApiMessage(err, currentLocale())
      if (friendly && err instanceof Error) {
        Object.defineProperty(err, 'rawMessage', {
          value: err.message,
          enumerable: false
        })
        err.message = friendly
      }
      throw err
    }
  }

  return async function api<T>(
    path: string,
    options: ApiRequestOptions = {}
  ): Promise<T> {
    const notify =
      import.meta.client &&
      options.feedback !== false &&
      isUserAction(options.method, path)
    try {
      const result = await request<T>(path, options)
      if (notify) {
        reportActionSuccess(
          toastApi(),
          options.method as MutationMethod,
          currentLocale()
        )
      }
      return result
    } catch (err: unknown) {
      if (notify) {
        markReported(err)
        reportActionError(
          toastApi(),
          err,
          err instanceof Error ? err.message : undefined,
          currentLocale()
        )
      }
      throw err
    }
  }
}
