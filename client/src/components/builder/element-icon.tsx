import {
  Blocks,
  Braces,
  Code,
  Columns2,
  Columns3,
  Image,
  MessageSquare,
  Minus,
  MousePointerClick,
  PanelTop,
  Rows3,
  Share2,
  SquareDashed,
  Tag,
  Type,
  UnfoldVertical,
  Link as LinkIcon,
  type LucideIcon,
} from 'lucide-react'
import type { TreeNode } from '@/lib/mjml'
import { cn } from '@/lib/utils'

const ICONS: Record<string, LucideIcon> = {
  'mj-section': Rows3,
  'mj-column': Columns2,
  'mj-group': Columns3,
  'mj-wrapper': SquareDashed,
  'mj-hero': PanelTop,
  'mj-text': Type,
  'mj-image': Image,
  'mj-button': MousePointerClick,
  'mj-divider': Minus,
  'mj-spacer': UnfoldVertical,
  'mj-social': Share2,
  'mj-social-element': LinkIcon,
  'mj-raw': Code,
  'mj-include': Blocks,
}

/** The icon for an element (by tag), a comment or other raw text; a tag for anything else. */
export function ElementIcon({ tag, raw, node, className }: { tag?: string; raw?: 'comment' | 'text'; node?: TreeNode; className?: string }) {
  const what = node?.kind === 'raw' ? node.what : raw
  const Icon =
    what ? (what === 'comment' ? MessageSquare : Braces)
    : ICONS[node?.kind === 'element' ? node.tag : (tag ?? '')] ?? Tag
  return <Icon className={cn('size-4 shrink-0', className)} aria-hidden />
}
