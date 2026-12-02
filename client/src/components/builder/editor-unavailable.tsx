import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { ErrorAlert, PageLoader } from '@/components/query-state'
import { isApiError } from '@/lib/api'

export interface EditorUnavailableProps {
  /** What the editor edits, capitalised: "Template", "Block", "Style". */
  what: string
  /** A link back to the list. */
  back: React.ReactNode
  /** The failed query's error; omit while loading. */
  error?: unknown
}

/** An editor page before its record is there: loading, or not found (deleted, or a workspace you can't open). */
export function EditorUnavailable({ what, back, error }: EditorUnavailableProps) {
  if (!error) {
    return (
      <PageContainer width="wide">
        <PageLoader label={`Loading the ${what.toLowerCase()}…`} />
      </PageContainer>
    )
  }
  const missing = isApiError(error) && error.status === 404
  return (
    <PageContainer width="wide">
      <PageHeader eyebrow={back} title={missing ? `${what} not found` : what} />
      <ErrorAlert error={error}>
        {missing ? 'It may have been deleted, or you are not assigned to its workspace.' : undefined}
      </ErrorAlert>
    </PageContainer>
  )
}
