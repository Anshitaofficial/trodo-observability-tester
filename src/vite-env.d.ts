/// <reference types="vite/client" />

declare module '*?raw' {
  const content: string
  export default content
}

interface ImportMetaEnv {
  readonly VITE_TRODO_TEAM_ID?: string
  readonly VITE_TRODO_ACCOUNT?: string
  readonly VITE_LOCAL_MODE?: string
  readonly VITE_TRODO_API_URL?: string
  readonly VITE_TRODO_INGEST_DISPLAY?: string
  readonly VITE_LOCAL_EMBED_WAIT_MS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
