/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** API base INCLUDING /api, e.g. http://127.0.0.1:8000/api (client/.env) or https://api.mossolabs.example/api. */
  readonly VITE_API_URL?: string
  /** 'off' hides the TanStack devtools (set by the e2e stack). */
  readonly VITE_DEVTOOLS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
