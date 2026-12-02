import { Link, type LinkProps } from '@tanstack/react-router'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { StaffOverview } from '@/lib/api-client/types'
import { fmtNum } from '@/lib/format'

const TILES: { key: keyof StaffOverview; label: string; to?: LinkProps['to'] }[] = [
  { key: 'users', label: 'Users', to: '/staff/users' },
  { key: 'staff', label: 'Staff', to: '/staff/users' },
  { key: 'pending_invites', label: 'Pending invites', to: '/staff/invites' },
  { key: 'agencies', label: 'Agencies', to: '/staff/agencies' },
]

export interface CountTilesProps {
  /** Omit while loading: the tiles render skeletons. */
  overview?: StaffOverview
}

/** The staff overview: one tile per installation-wide count. */
export function CountTiles({ overview }: CountTilesProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {TILES.map(({ key, label, to }) => (
        <Card key={key} className="gap-2">
          <CardHeader>
            <CardDescription>
              {to ? (
                <Link to={to} className="underline-offset-4 hover:text-foreground hover:underline">
                  {label}
                </Link>
              ) : (
                label
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CardTitle className="text-3xl tabular-nums">
              {overview ? fmtNum(overview[key]) : <Skeleton className="h-9 w-16" aria-label="Loading" />}
            </CardTitle>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
