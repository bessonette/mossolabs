import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus, Type } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { FontTable } from '@/components/fonts/font-table'
import { FontUploadDialog } from '@/components/fonts/font-upload-dialog'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Button } from '@/components/ui/button'
import { useAgency, useCanWrite } from '@/hooks/useAgencies'
import { useDeleteFont, useFonts, useUploadFont, type Font } from '@/hooks/useFonts'
import { canManage } from '@/lib/constants'
import { plural } from '@/lib/format'

export const Route = createFileRoute('/a/$agency/w/$workspace/fonts')({
  component: FontsPage,
})

function FontsPage() {
  const { agency, workspace } = Route.useParams()
  const fonts = useFonts(agency, workspace)
  const upload = useUploadFont(agency, workspace)
  const remove = useDeleteFont(agency, workspace)
  const canWrite = useCanWrite(agency)
  // Owners and admins add and delete fonts (they confirm the licence); the API enforces it.
  const manager = canManage(useAgency(agency).data?.role)
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<Font | null>(null)

  return (
    <>
      <SectionHeader
        title="Fonts"
        description={fonts.data ? plural(fonts.data.length, 'font') : 'The client’s own fonts, for its pop-ups and email images.'}
        actions={
          manager && (
            <Button variant="brand" onClick={() => setAdding(true)} disabled={!canWrite}>
              <Plus />
              Add font
            </Button>
          )
        }
      />
      <p className="-mt-2 mb-4 max-w-2xl text-sm text-muted-foreground">
        Pop-ups load these on the client’s website, and countdown and goal images are drawn in them. Nine open-licence fonts come with every client; add the client’s
        brand fonts here once the agency holds a licence for them.
      </p>
      {fonts.isPending ? (
        <PageLoader />
      ) : fonts.error ? (
        <ErrorAlert error={fonts.error} />
      ) : fonts.data.length === 0 ? (
        <EmptyState
          icon={Type}
          title="No fonts of the client’s yet"
          description={manager ? 'Add a TTF or OTF file. Until then, pop-ups and images use the bundled fonts or the site’s own.' : 'Owners and admins add the client’s fonts.'}
        />
      ) : (
        <FontTable fonts={fonts.data} onDelete={manager && canWrite ? setDeleting : undefined} />
      )}

      <FontUploadDialog
        open={adding}
        onOpenChange={(open) => {
          setAdding(open)
          if (!open) upload.reset()
        }}
        error={upload.error}
        isPending={upload.isPending}
        onUpload={(body) =>
          upload.mutate(body, {
            onSuccess: (f) => {
              toast.success(`Added “${f.name}”`)
              setAdding(false)
            },
          })
        }
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(null)
            remove.reset()
          }
        }}
        title="Delete this font?"
        description={deleting ? `Pop-ups and images that use “${deleting.name}” will show their other fonts instead. This can't be undone.` : undefined}
        confirmLabel="Delete font"
        variant="destructive"
        isPending={remove.isPending}
        error={remove.error}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success(`Deleted “${deleting.name}”`)
              setDeleting(null)
            },
          })
        }
      />
    </>
  )
}
