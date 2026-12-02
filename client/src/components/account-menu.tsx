import { Link } from '@tanstack/react-router'
import { ChevronDown, LogOut, Settings, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { User } from '@/lib/api-client/types'

/** "Ada Lovelace" → "AL". */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?'

export interface AccountMenuProps {
  user: Pick<User, 'name' | 'email' | 'is_staff'>
  onLogout: () => void
  isLoggingOut?: boolean
}

/** The top bar's account slot for a signed-in user: name/email, Settings, Staff (staff only), Log out. */
export function AccountMenu({ user, onLogout, isLoggingOut }: AccountMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="gap-2 px-2" aria-label={`Account menu for ${user.name}`}>
          <span aria-hidden className="flex size-7 items-center justify-center rounded-full bg-muted text-xs font-medium">
            {initials(user.name)}
          </span>
          <span className="hidden max-w-40 truncate sm:inline">{user.name}</span>
          <ChevronDown className="text-muted-foreground" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/settings">
            <Settings />
            Settings
          </Link>
        </DropdownMenuItem>
        {user.is_staff && (
          <DropdownMenuItem asChild>
            <Link to="/staff">
              <ShieldCheck />
              Staff
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onLogout} disabled={isLoggingOut}>
          <LogOut />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
