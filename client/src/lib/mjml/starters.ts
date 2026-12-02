/** What a new template and a new block start as. */
export const STARTER_TEMPLATE = `<mjml>
  <mj-body>
    <mj-section mj-class="surface" padding="32px 0">
      <mj-column>
        <mj-text mj-class="h1">A headline</mj-text>
        <mj-text>Write the email here. Colours, fonts and sizes come from the workspace's brand style: change them there, or with <code>var(--color-primary)</code> in an attribute.</mj-text>
        <mj-button href="https://example.com">Call to action</mj-button>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`

export const STARTER_BLOCK = `<mj-section mj-class="surface">
  <mj-column>
    <mj-text>A reusable block.</mj-text>
  </mj-column>
</mj-section>
`

/** Shown when editing a style: one of everything the settings touch. */
export const STYLE_SAMPLE = `<mjml>
  <mj-body>
    <mj-section mj-class="surface" padding="32px 0 16px">
      <mj-column>
        <mj-text mj-class="h1">Heading one</mj-text>
        <mj-text mj-class="h2">Heading two</mj-text>
        <mj-text mj-class="h3">Heading three</mj-text>
        <mj-text>Body text with <a href="https://example.com">a link</a>. The quick brown fox jumps over the lazy dog, twice, to show how a paragraph wraps at this size and line height.</mj-text>
        <mj-text mj-class="muted">Muted text for captions and legal lines.</mj-text>
        <mj-button href="https://example.com">Button</mj-button>
        <mj-divider />
      </mj-column>
    </mj-section>
    <mj-section mj-class="primary" padding="16px 0">
      <mj-column>
        <mj-text mj-class="primary">Text on the primary colour.</mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`
