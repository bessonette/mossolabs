import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Download, Images } from 'lucide-react'
import { toast } from 'sonner'
import { ImageGrid, type ImageGridItem } from '@/components/builder/image-grid'
import { ImageHostForm } from '@/components/builder/image-host-form'
import { ImageUpload } from '@/components/builder/image-upload'
import { ImageUsage } from '@/components/builder/image-usage'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { EmptyState, ErrorAlert, PageLoader, Spinner } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAgency } from '@/hooks/useAgencies'
import { useAssets, useAssetUploads, useDeleteAsset, useDownloadAssets } from '@/hooks/useAssets'
import { useBlocks } from '@/hooks/useBlocks'
import { useStyles } from '@/hooks/useStyles'
import { useUpdateWorkspace, useWorkspace } from '@/hooks/useWorkspaces'
import { assetRef } from '@/lib/builder'
import { canManage } from '@/lib/constants'
import { errorMessage } from '@/lib/errors'
import { plural } from '@/lib/format'
import { referencedAssets } from '@/lib/mjml'

export const Route = createFileRoute('/a/$agency/w/$workspace/images')({
  component: ImagesPage,
})

function ImagesPage() {
  const { agency, workspace: slug } = Route.useParams()
  const { data: workspace } = useWorkspace(agency, slug) // loaded by the layout
  const { data: me } = useAgency(agency)
  const assets = useAssets(agency, slug)
  const blocks = useBlocks(agency, slug)
  const styles = useStyles(agency, slug)
  const uploads = useAssetUploads(agency, slug)
  const remove = useDeleteAsset(agency, slug)
  const zip = useDownloadAssets(agency, slug)
  const update = useUpdateWorkspace(agency, slug)
  const [deleting, setDeleting] = useState<ImageGridItem | null>(null)

  const used = useMemo(() => (assets.data ?? []).reduce((sum, a) => sum + a.size, 0), [assets.data])
  // What shows the image being deleted: blocks by their MJML, styles by their CSS. (Templates are
  // listed without their MJML, so they are not named here.)
  const usedBy = useMemo(() => {
    if (!deleting) return []
    const uses = (text: string | null | undefined) => !!text && referencedAssets(text).includes(deleting.name)
    return [
      ...(blocks.data ?? []).filter((b) => uses(b.mjml)).map((b) => `the block “${b.name}”`),
      ...(styles.data ?? []).filter((s) => uses(s.css)).map((s) => `the style “${s.name}”`),
    ]
  }, [deleting, blocks.data, styles.data])

  const downloadAll = () =>
    zip.mutate(undefined, { onError: (e) => toast.error(errorMessage(e) ?? 'Could not download the images.') })

  return (
    <div className="flex flex-col gap-8">
      <div>
        <SectionHeader
          title="Images"
          description={assets.data ? plural(assets.data.length, 'image') : undefined}
          actions={
            !!assets.data?.length && (
              <Button variant="outline" onClick={downloadAll} disabled={zip.isPending}>
                {zip.isPending ? <Spinner /> : <Download />}
                Download all (.zip)
              </Button>
            )
          }
        />
        <p className="mb-6 max-w-3xl text-sm text-muted-foreground">
          Images are kept here while this workspace’s emails are built, not for sending. MJML refers to one by name, as{' '}
          <code className="font-mono text-foreground">{assetRef('hero.jpg')}</code>: the editor shows it clean, while its public
          link and test sends carry a “preview image” band. Exports point it at the client’s own image host instead, where you
          upload the originals.
        </p>

        <ImageUpload
          className="mb-6"
          items={uploads.items}
          onFiles={uploads.add}
          onReplace={uploads.replace}
          onDismiss={uploads.dismiss}
          onClear={uploads.clearFinished}
        />

        {assets.isPending ? (
          <PageLoader />
        ) : assets.error ? (
          <ErrorAlert error={assets.error} />
        ) : (
          <>
            <ImageUsage used={used} className="mb-4" />
            {assets.data.length === 0 ? (
              <EmptyState
                icon={Images}
                title="No images yet"
                description="Upload the images your emails show. Refer to each by name in MJML, as asset:name."
              />
            ) : (
              <ImageGrid assets={assets.data} onDelete={setDeleting} />
            )}
          </>
        )}
      </div>

      {workspace && (
        <Card id="image-host" className="max-w-3xl scroll-mt-6">
          <CardHeader>
            <CardTitle>Image host</CardTitle>
            <CardDescription>Where the client hosts this workspace’s images for sending.</CardDescription>
          </CardHeader>
          <CardContent>
            <ImageHostForm
              key={workspace.image_base_url ?? ''}
              value={workspace.image_base_url}
              canEdit={canManage(me?.role)}
              exampleName={assets.data?.[0]?.name}
              error={update.error}
              isPending={update.isPending}
              onSubmit={(image_base_url) =>
                update.mutate(
                  { image_base_url },
                  { onSuccess: () => toast.success(image_base_url ? 'Image host saved' : 'Image host cleared') },
                )
              }
            />
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(null)
            remove.reset()
          }
        }}
        title={`Delete ${deleting?.name ?? 'this image'}?`}
        description={
          deleting
            ? `Emails that use ${assetRef(deleting.name)} will show a broken image and a warning until an image with that name is back.${
                usedBy.length ? ` It is used by ${usedBy.join(', ')}.` : ''
              } This can't be undone.`
            : undefined
        }
        confirmLabel="Delete image"
        variant="destructive"
        isPending={remove.isPending}
        error={remove.error}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success(`Deleted ${deleting.name}`)
              setDeleting(null)
            },
          })
        }
      />
    </div>
  )
}
