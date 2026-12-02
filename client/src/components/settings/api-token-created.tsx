import { KeyRound } from 'lucide-react'
import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/** The server name agents know Mosso Labs by in their MCP configuration. */
const MCP_SERVER_NAME = 'mosso-labs'

/** `claude mcp add …` for Claude Code. */
const claudeCodeCommand = (mcpUrl: string, secret: string) =>
  `claude mcp add --transport http ${MCP_SERVER_NAME} ${mcpUrl} --header "Authorization: Bearer ${secret}"`

/** The `mcpServers` JSON most other agents (Cursor, …) read. */
const mcpJsonConfig = (mcpUrl: string, secret: string) =>
  JSON.stringify(
    { mcpServers: { [MCP_SERVER_NAME]: { type: 'http', url: mcpUrl, headers: { Authorization: `Bearer ${secret}` } } } },
    null,
    2,
  )

export interface ApiTokenCreatedProps extends React.HTMLAttributes<HTMLElement> {
  /** The new token's name and agency, for the heading. */
  name: string
  agencyName?: string | null
  /** The secret, as POST /user/tokens returned it. Shown here once and never again. */
  secret: string
  /** The MCP server's URL (`MCP_URL` from lib/api). */
  mcpUrl: string
  /** Forget the secret and go back to the form. */
  onDone: () => void
}

/**
 * The secret of a token just created, shown this once, with ready-to-paste setup for Claude Code
 * and for agents that read an `mcpServers` JSON config.
 */
export function ApiTokenCreated({ name, agencyName, secret, mcpUrl, onDone, className, ...props }: ApiTokenCreatedProps) {
  const command = claudeCodeCommand(mcpUrl, secret)
  const json = mcpJsonConfig(mcpUrl, secret)
  return (
    <section
      aria-labelledby="api-token-created-title"
      className={cn('flex flex-col gap-5 border border-foreground p-4', className)}
      {...props}
    >
      <div>
        <h3 id="api-token-created-title" className="flex items-center gap-2 font-medium">
          <KeyRound className="size-4" aria-hidden />
          Token created: {name}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {agencyName ? `It works in ${agencyName}. ` : ''}Copy it now. It will not be shown again.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="api-token-secret" className="font-mono text-[11px] font-medium tracking-wider uppercase">
          Token
        </label>
        <div className="flex gap-2">
          <Input
            id="api-token-secret"
            readOnly
            value={secret}
            onFocus={(e) => e.currentTarget.select()}
            className="font-mono text-xs"
          />
          <CopyButton value={secret} label="Copy" />
        </div>
      </div>

      <Snippet id="api-token-claude-code" label="Claude Code" hint="Run this in a terminal." value={command} />
      <Snippet
        id="api-token-json"
        label="Other agents"
        hint="Add this to the agent's MCP configuration (Cursor: .cursor/mcp.json)."
        value={json}
      />

      <div>
        <Button onClick={onDone}>Done</Button>
      </div>
    </section>
  )
}

function Snippet({ id, label, hint, value }: { id: string; label: string; hint: string; value: string }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-end justify-between gap-2">
        <div>
          <p id={`${id}-label`} className="font-mono text-[11px] font-medium tracking-wider uppercase">
            {label}
          </p>
          <p className="text-sm text-muted-foreground">{hint}</p>
        </div>
        <CopyButton value={value} srLabel={`Copy the ${label} setup`} />
      </div>
      <pre
        aria-labelledby={`${id}-label`}
        tabIndex={0}
        className="overflow-x-auto border bg-muted px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all"
      >
        <code>{value}</code>
      </pre>
    </div>
  )
}
