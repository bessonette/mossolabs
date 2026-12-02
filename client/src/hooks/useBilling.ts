import { useCallback } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, jsonBody } from '@/lib/api'
import type { Billing, BillingPlan, BillingStatus, BillingSummary, CheckoutBody, Redirect } from '@/lib/api-client/types'
import { agencyKeys } from './useAgencies'

export type { Billing, BillingPlan, BillingStatus, BillingSummary, CheckoutBody, Redirect }

const base = (agency: string) => `/agencies/${encodeURIComponent(agency)}/billing`

/** Under the agency, so invalidating `agencyKeys.detail(slug)` refreshes it too. */
export const billingKeys = {
  detail: (agency: string) => [...agencyKeys.detail(agency), 'billing'] as const,
}

/**
 * GET /agencies/{slug}/billing — owners only (403 for anyone else). `refetchInterval` lets the page
 * poll while Stripe's webhook catches up after a checkout.
 */
export const useBilling = (agency: string, options: { refetchInterval?: number | false } = {}) =>
  useQuery({
    queryKey: billingKeys.detail(agency),
    queryFn: () => apiFetch<Billing>(base(agency)),
    refetchInterval: options.refetchInterval,
  })

/**
 * POST /agencies/{slug}/billing/checkout {plan, interval} → `{url}` of a Stripe Checkout page; send
 * the browser there (`window.location.assign`). 422 on `plan`: already subscribed, too small, or
 * not for sale yet.
 */
export const useCheckout = (agency: string) =>
  useMutation({
    mutationFn: (body: CheckoutBody) => apiFetch<Redirect>(`${base(agency)}/checkout`, { method: 'POST', ...jsonBody(body) }),
  })

/** POST /agencies/{slug}/billing/portal → `{url}` of Stripe's portal (card, invoices, change or cancel). 422 before any checkout. */
export const usePortal = (agency: string) =>
  useMutation({
    mutationFn: () => apiFetch<Redirect>(`${base(agency)}/portal`, { method: 'POST' }),
  })

/** Refresh the agency's billing everywhere: its page, and the summary on the agency (the banner). */
export const useRefreshBilling = (agency: string) => {
  const queryClient = useQueryClient()
  return useCallback(() => queryClient.invalidateQueries({ queryKey: agencyKeys.detail(agency) }), [queryClient, agency])
}
