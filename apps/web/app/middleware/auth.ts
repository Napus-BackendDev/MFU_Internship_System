import type { RoleKey } from '@internship/shared-types'
import { isSafeAppRedirect } from '~/utils/safe-invitation-path'

const ROUTE_ROLE_PERMISSIONS: Readonly<Record<string, readonly RoleKey[]>> = {
  '/app/users': ['systemAdmin', 'internshipStaff'],
  '/app/evaluations/forms': ['systemAdmin', 'internshipStaff'],
  '/app/audit': ['systemAdmin', 'auditor'],
  '/app/settings/smtp': ['systemAdmin'],
  '/app/settings/academic': ['systemAdmin', 'internshipStaff'],
  '/app/settings/email': ['systemAdmin', 'internshipStaff'],
  '/app/settings/general': ['systemAdmin', 'internshipStaff'],
  '/app/evaluations/cycles': ['systemAdmin', 'internshipStaff'],
  '/app/students': ['systemAdmin', 'internshipStaff', 'coordinator', 'auditor'],
  '/app/documents': [
    'systemAdmin',
    'internshipStaff',
    'coordinator',
    'auditor'
  ],
  '/app/evaluations': [
    'systemAdmin',
    'internshipStaff',
    'coordinator',
    'auditor',
    'evaluator'
  ]
}

function rememberSafeRedirect(fullPath: string): void {
  if (import.meta.client && isSafeAppRedirect(fullPath)) {
    sessionStorage.setItem('post_login_redirect', fullPath)
  }
}

export default defineNuxtRouteMiddleware(async (to) => {
  const auth = useAuthStore()
  const localePath = useLocalePath()
  if (!auth.loaded) {
    try {
      await auth.load()
    } catch {
      rememberSafeRedirect(to.fullPath)
      return navigateTo(localePath('/login'))
    }
  }
  if (!auth.actor) {
    rememberSafeRedirect(to.fullPath)
    return navigateTo(localePath('/login'))
  }

  if (import.meta.client) {
    const savedRedirect = sessionStorage.getItem('post_login_redirect')
    if (isSafeAppRedirect(savedRedirect) && savedRedirect !== to.fullPath) {
      sessionStorage.removeItem('post_login_redirect')
      return navigateTo(savedRedirect)
    }
    if (
      savedRedirect === to.fullPath ||
      (savedRedirect && !isSafeAppRedirect(savedRedirect))
    ) {
      sessionStorage.removeItem('post_login_redirect')
    }
  }

  const actorRoles = (auth.actor.roles ?? []) as RoleKey[]

  // Route role protection
  const targetPath = to.path.replace(/^\/en(?=\/|$)/, '')
  for (const [routePrefix, allowedRoles] of Object.entries(
    ROUTE_ROLE_PERMISSIONS
  )) {
    if (
      targetPath === routePrefix ||
      targetPath.startsWith(`${routePrefix}/`)
    ) {
      const hasPermission = allowedRoles.some((r) => actorRoles.includes(r))
      if (!hasPermission) {
        return navigateTo(localePath('/app'))
      }
      break
    }
  }
})
