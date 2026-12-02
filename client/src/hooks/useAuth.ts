import { useSyncExternalStore } from 'react'
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { apiFetch, getAuthToken, isApiError, jsonBody, removeAuthToken, setAuthToken, subscribeAuthToken } from '@/lib/api'
import { consumeNextParam } from '@/lib/route-guards'
import type {
  ApiMessage,
  AuthToken,
  ForgotPasswordBody,
  LoginBody,
  RegisterBody,
  ResetPasswordBody,
  UpdatePasswordBody,
  UpdateProfileBody,
  User,
} from '@/lib/api-client/types'

export type {
  ApiMessage,
  AuthToken,
  ForgotPasswordBody,
  LoginBody,
  RegisterBody,
  ResetPasswordBody,
  UpdatePasswordBody,
  UpdateProfileBody,
  User,
}

/** Where a logged-in user lands by default (after login, sign-up, or visiting `/`). */
export const HOME_PATH = '/agencies'

/**
 * The signed-in user (`GET /user`), key `['user']`. Shared by `useUser()` and route guards
 * (`context.queryClient.ensureQueryData(userQueryOptions)` in `requireStaff`).
 */
export const userQueryOptions = queryOptions({
  queryKey: ['user'] as const,
  queryFn: () => apiFetch<User>('/user'),
  staleTime: 60_000,
})

/** The stored bearer token (or null), re-rendering on login / logout / a 401 / another tab. */
export const useAuthToken = (): string | null => useSyncExternalStore(subscribeAuthToken, getAuthToken, () => null)

/** Whether a token is stored (the API still decides whether it is valid). */
export const useIsLoggedIn = (): boolean => useAuthToken() !== null

/**
 * The signed-in user, or `undefined` for a guest (the query only runs while a token is stored).
 * Login / sign-up put the user straight into the cache and logout clears it.
 */
export const useUser = () => {
  const token = useAuthToken()
  return useQuery({ ...userQueryOptions, enabled: !!token })
}

/** Global staff flag (`users.is_staff`). */
export const useIsStaff = (): boolean => useUser().data?.is_staff === true

/** Store the token, start a clean cache with the new user in it, go to `?next=` or home. */
const useStartSession = () => {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return async ({ access_token, user }: AuthToken) => {
    // Nothing cached for a previous user may leak into this session. Cache first, token last:
    // storing the token re-renders `useUser()`, which should then find the user already cached.
    queryClient.clear()
    queryClient.setQueryData(userQueryOptions.queryKey, user)
    setAuthToken(access_token)
    await navigate({ href: consumeNextParam() ?? HOME_PATH, replace: true })
  }
}

/** POST /login. Wrong credentials: 422 on `email`; too many attempts: 429. */
export const useLogin = () => {
  const start = useStartSession()
  return useMutation({
    mutationFn: (body: LoginBody) => apiFetch<AuthToken>('/login', { method: 'POST', ...jsonBody(body) }),
    onSuccess: start,
  })
}

/**
 * POST /register with an invite token (sign-up is invite-only). A staff invite also needs
 * `agency_name` (the new user founds and owns that agency). 422s land on `invite_token`
 * (unknown / expired / revoked / used up), `email` (taken, or not the one the invite names) and
 * `password`. Success logs the new user in.
 */
export const useRegister = () => {
  const start = useStartSession()
  return useMutation({
    mutationFn: (body: RegisterBody) => apiFetch<AuthToken>('/register', { method: 'POST', ...jsonBody(body) }),
    onSuccess: start,
  })
}

/** POST /logout (revokes the token), then drop the token and every cached query and go to /login. */
export const useLogout = () => {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: () => apiFetch<ApiMessage>('/logout', { method: 'POST' }),
    // Even if the API call fails (token already gone, offline), the local session ends.
    onSettled: async () => {
      await queryClient.cancelQueries()
      queryClient.clear()
      removeAuthToken()
      await navigate({ to: '/login', replace: true })
    },
  })
}

/**
 * POST /forgot-password. Every well-formed email gets the same neutral 200 (the API never says
 * whether an account exists); only a malformed email is a 422 and a burst a 429.
 */
export const useForgotPassword = () =>
  useMutation({
    mutationFn: (body: ForgotPasswordBody) => apiFetch<ApiMessage>('/forgot-password', { method: 'POST', ...jsonBody(body) }),
  })

/** POST /reset-password with the link's `token` + `email`. A bad / expired link: 422 on `email` or `token`. */
export const useResetPassword = () =>
  useMutation({
    mutationFn: (body: ResetPasswordBody) => apiFetch<ApiMessage>('/reset-password', { method: 'POST', ...jsonBody(body) }),
  })

/** The reset link itself was refused (unknown / used / expired token, or an email it wasn't issued for). */
export const isResetLinkRejected = (error: unknown): boolean =>
  isApiError(error) && error.status === 422 && !!(error.errors.token || error.errors.email)

/** PUT /user: name + email. Writes the returned user into the cache. */
export const useUpdateProfile = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateProfileBody) => apiFetch<User>('/user', { method: 'PUT', ...jsonBody(body) }),
    onSuccess: (user) => queryClient.setQueryData(userQueryOptions.queryKey, user),
  })
}

/** PUT /user/password. Wrong current password: 422 on `current_password`. */
export const useUpdatePassword = () =>
  useMutation({
    mutationFn: (body: UpdatePasswordBody) => apiFetch<ApiMessage>('/user/password', { method: 'PUT', ...jsonBody(body) }),
  })
