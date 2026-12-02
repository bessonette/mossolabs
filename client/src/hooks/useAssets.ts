import { useCallback, useRef, useState } from 'react'
import { replaceEqualDeep, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiBlob, apiFetch, apiUpload, isApiError } from '@/lib/api'
import type { Asset } from '@/lib/api-client/types'
import { downloadFile, keepFreshUrls } from '@/lib/builder'
import { ASSET_MAX_BYTES, ASSET_TYPE_LABEL, ASSET_TYPES } from '@/lib/constants'
import { errorMessage } from '@/lib/errors'
import { fmtBytes } from '@/lib/format'
import { invalidateOwned, workspaceKeys, workspacePath } from './useWorkspaces'

export type { Asset }

const base = (agency: string, workspace: string) => `${workspacePath(agency, workspace)}/assets`

/** `['agencies', agency, 'workspaces', workspace, 'assets', …]`. */
export const assetKeys = {
  list: (agency: string, workspace: string) => [...workspaceKeys.owned(agency, workspace), 'assets', 'list'] as const,
}

// Each image's clean `url` is signed for an hour. Refetch well before that, so a long editing
// session never shows a broken image: stale after 20 minutes (refetched on focus or remount), and
// refetched every 40 minutes regardless. Links with 30+ minutes left are kept (keepFreshUrls), so a
// refetch does not re-render every preview.
const STALE_MS = 20 * 60_000
const REFETCH_MS = 40 * 60_000

/** GET …/assets — the workspace's images, by name. */
export const useAssets = (agency: string, workspace: string) =>
  useQuery({
    queryKey: assetKeys.list(agency, workspace),
    queryFn: () => apiFetch<Asset[]>(base(agency, workspace)),
    staleTime: STALE_MS,
    refetchInterval: REFETCH_MS,
    refetchIntervalInBackground: true,
    structuralSharing: (prev, next) =>
      replaceEqualDeep(prev, keepFreshUrls(prev as Asset[] | undefined, next as Asset[])),
  })

export type UploadAssetBody = { file: File; name?: string; replace?: boolean }

/** POST …/assets (multipart) — a name in use is a 422 on `name` unless `replace`; a full workspace a 422 on `file`. */
export const useUploadAsset = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ file, name, replace }: UploadAssetBody) =>
      apiUpload<Asset>(base(agency, workspace), {
        file,
        ...(name ? { name } : {}),
        ...(replace ? { replace: '1' } : {}),
      }),
    onSuccess: () => invalidateOwned(queryClient, agency, workspace),
  })
}

/** DELETE …/assets/{id} — 204. Emails that use it then show a broken image and a warning. */
export const useDeleteAsset = (agency: string, workspace: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`${base(agency, workspace)}/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateOwned(queryClient, agency, workspace),
  })
}

/** GET …/assets/zip — every clean original, saved as `{workspace}-images.zip`. 404 when there are none. */
export const useDownloadAssets = (agency: string, workspace: string) =>
  useMutation({
    mutationFn: async () => {
      const { blob, filename } = await apiBlob(`${base(agency, workspace)}/zip`)
      downloadFile(filename ?? `${workspace}-images.zip`, blob)
    },
  })

// ---- Uploading several files ----------------------------------------------------------------

export type UploadStatus = 'queued' | 'uploading' | 'done' | 'exists' | 'failed'

/** One file of an upload, as the upload list shows it. */
export type UploadItem = {
  key: string
  file: File
  status: UploadStatus
  /** Why it failed (the server's 422, or the client's quick check). */
  message?: string
  /** The image it became. */
  asset?: Asset
}

/** The quick client-side check: the type and the size. The server checks again (and the dimensions). */
export function checkImageFile(file: Pick<File, 'type' | 'size'>): string | undefined {
  if (!(ASSET_TYPES as readonly string[]).includes(file.type)) return `Upload a ${ASSET_TYPE_LABEL} image.`
  if (file.size > ASSET_MAX_BYTES) return `The image is ${fmtBytes(file.size)}. Keep it under ${fmtBytes(ASSET_MAX_BYTES)}.`
  return undefined
}

let nextKey = 0

/**
 * Upload files one after another (the server takes one upload at a time per workspace anyway),
 * with a result per file. A name already in use stops at `exists`: `replace(key)` uploads it again
 * over the old image.
 */
export function useAssetUploads(agency: string, workspace: string) {
  const { mutateAsync } = useUploadAsset(agency, workspace)
  const [items, setItems] = useState<UploadItem[]>([])
  const queue = useRef(Promise.resolve())

  const patch = (key: string, change: Partial<UploadItem>) =>
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...change } : i)))

  const run = useCallback(
    (key: string, file: File, replace: boolean) => {
      queue.current = queue.current.then(async () => {
        patch(key, { status: 'uploading', message: undefined })
        try {
          const asset = await mutateAsync({ file, replace })
          patch(key, { status: 'done', asset })
        } catch (e) {
          const name = isApiError(e) ? e.fieldError('name') : undefined
          const message = (isApiError(e) && (e.fieldError('file') ?? name)) || errorMessage(e) || 'The upload failed.'
          patch(key, { status: name && !replace ? 'exists' : 'failed', message })
        }
      })
    },
    [mutateAsync],
  )

  const add = useCallback(
    (files: Iterable<File>) => {
      for (const file of files) {
        const key = `upload-${nextKey++}`
        const problem = checkImageFile(file)
        setItems((list) => [...list, { key, file, status: problem ? 'failed' : 'queued', message: problem }])
        if (!problem) run(key, file, false)
      }
    },
    [run],
  )

  const replace = useCallback(
    (key: string) => {
      const item = items.find((i) => i.key === key)
      if (item) run(key, item.file, true)
    },
    [items, run],
  )

  const dismiss = useCallback((key: string) => setItems((list) => list.filter((i) => i.key !== key)), [])
  const clearFinished = useCallback(() => setItems((list) => list.filter((i) => i.status === 'queued' || i.status === 'uploading')), [])

  return { items, add, replace, dismiss, clearFinished }
}
