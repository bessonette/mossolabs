import { Building2 } from 'lucide-react'
import { ApiTokenCreated } from '@/components/settings/api-token-created'
import { ApiTokenForm } from '@/components/settings/api-token-form'
import { ApiTokensTable } from '@/components/settings/api-tokens-table'
import { EmptyState, ErrorAlert, PageLoader } from '@/components/query-state'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { Agency, ApiToken, StoreApiTokenBody } from '@/lib/api-client/types'

export interface ApiTokensSectionProps {
  /** The MCP server's URL (`MCP_URL` from lib/api). */
  mcpUrl: string
  /** My agencies (undefined while loading). */
  agencies?: readonly Pick<Agency, 'name' | 'slug'>[]
  /** My tokens (undefined while loading). */
  tokens?: readonly ApiToken[]
  /** Loading the agencies or the tokens failed. */
  loadError?: unknown
  /** The token just created, WITH its secret: shown once until `onDone`. */
  created?: ApiToken | null
  onCreate: (body: StoreApiTokenBody) => void
  createError?: unknown
  isCreating?: boolean
  onDone: () => void
  onRevoke: (token: ApiToken) => void
  /** "Now" for the table (fixed in stories). */
  now?: Date
}

/** Settings → API tokens: what they are, the create form (or the new secret), my tokens. */
export function ApiTokensSection({
  mcpUrl,
  agencies,
  tokens,
  loadError,
  created,
  onCreate,
  createError,
  isCreating,
  onDone,
  onRevoke,
  now,
}: ApiTokensSectionProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>API tokens</CardTitle>
        <CardDescription>
          A token lets an AI agent (Claude Code, Cursor and others) read a client&apos;s brand, blocks and emails,
          and write emails and blocks. Each token works in one agency and acts as you there, with your role. It works only with the MCP
          server at <code className="font-mono text-xs break-all text-foreground">{mcpUrl}</code>, not with this app.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {loadError ? (
          <ErrorAlert error={loadError} />
        ) : !agencies || !tokens ? (
          <PageLoader label="Loading tokens…" />
        ) : (
          <>
            {created?.token ? (
              <ApiTokenCreated
                name={created.name}
                agencyName={created.agency?.name}
                secret={created.token}
                mcpUrl={mcpUrl}
                onDone={onDone}
              />
            ) : agencies.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="No agency yet"
                description="A token works in one agency. Join or found an agency to create one."
              />
            ) : (
              <ApiTokenForm agencies={agencies} onSubmit={onCreate} error={createError} isPending={isCreating} />
            )}
            {tokens.length > 0 ? (
              <ApiTokensTable tokens={tokens} onRevoke={onRevoke} now={now} />
            ) : (
              agencies.length > 0 && <p className="text-sm text-muted-foreground">No tokens yet.</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
