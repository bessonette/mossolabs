import { useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

export interface CopyButtonProps extends Omit<React.ComponentProps<typeof Button>, 'onClick' | 'value'> {
  /** The text to copy. */
  value: string
  /** Visible label; omit for an icon-only button (then `aria-label` comes from `srLabel`). */
  label?: string
  srLabel?: string
}

/** Copies `value` to the clipboard, shows a check for 2s and a toast. Falls back to a toast with the text. */
export function CopyButton({ value, label, srLabel = 'Copy', variant = 'outline', size, ...props }: CopyButtonProps) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(t)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      toast.success('Copied to the clipboard')
    } catch {
      toast.error('Could not copy. Select the text and copy it by hand.', { description: value })
    }
  }

  const Icon = copied ? Check : Copy
  return (
    <Button
      type="button"
      variant={variant}
      size={size ?? (label ? 'sm' : 'icon-sm')}
      onClick={copy}
      aria-label={label ? undefined : srLabel}
      title={label ? undefined : srLabel}
      {...props}
    >
      <Icon />
      {label && (copied ? 'Copied' : label)}
    </Button>
  )
}
