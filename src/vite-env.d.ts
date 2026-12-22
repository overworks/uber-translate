/// <reference types="vite/client" />

declare module 'virtual:ai-model-metadata' {
  const snapshot: {
    models: Record<string, Record<string, { name: string; supportsText: boolean; structuredOutput?: boolean }>>
    baseUrls: Record<string, string | null>
    generatedAt: string
  }
  export default snapshot
}
