import { Render } from '@puckeditor/core/rsc'
import { renderToStaticMarkup } from 'react-dom/server'
import type { PopupKind } from '@/lib/api-client/types'
import { popupConfig } from './config'
import { popupCss } from './css'
import type { PopupDocument } from './document'

/**
 * A pop-up as published: its HTML (classes only, no inline style, no React) and its stylesheet.
 * Run on the server when a manager publishes (render/popup.ts → server/resources/render/popup.cjs,
 * PopupRenderer); the embed script puts the two in a Shadow root on the client's page.
 *
 * Not exported from the index: it brings react-dom/server, which the app does not need.
 */
export function renderPopup(doc: PopupDocument, kind: PopupKind): { html: string; css: string } {
  // `as never`: the config's Data type is narrower than a stored document, which the components check value by value.
  const html = renderToStaticMarkup(<Render config={popupConfig()} data={doc as never} metadata={{ kind }} />)
  return { html, css: popupCss(doc, kind) }
}
