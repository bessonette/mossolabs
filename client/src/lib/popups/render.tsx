import { Render } from '@puckeditor/core/rsc'
import { renderToStaticMarkup } from 'react-dom/server'
import type { PopupKind } from '@/lib/api-client/types'
import { popupConfig } from './config'
import { fontsUsed } from './fonts'
import { popupCss } from './css'
import type { PopupDocument } from './document'
import { formSchema, type FormSchema } from './form-schema'

/**
 * A pop-up as published: its HTML (classes only, no inline style, no React), its stylesheet, and
 * its form's fields (forms.tsx).
 * Run on the server when a manager publishes (render/popup.ts → server/resources/render/popup.cjs,
 * PopupRenderer); the embed script puts the two in a Shadow root on the client's page.
 *
 * Not exported from the index: it brings react-dom/server, which the app does not need.
 */
export function renderPopup(doc: PopupDocument, kind: PopupKind): { html: string; css: string; form: FormSchema | null; problems: string[]; fonts: string[] } {
  // `as never`: the config's Data type is narrower than a stored document, which the components check value by value.
  const html = renderToStaticMarkup(<Render config={popupConfig()} data={doc as never} metadata={{ kind }} />)
  // The form's fields, for the server to hold sign-ups to, and what stops it from going live.
  const { form, problems } = formSchema(doc)
  return { html, css: popupCss(doc, kind), form, problems, fonts: fontsUsed(doc) }
}
