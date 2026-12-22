export interface ModelMetadataSnapshot {
  models: Record<string, Record<string, { name: string; supportsText: boolean; structuredOutput?: boolean }>>
  baseUrls: Record<string, string | null>
  generatedAt: string
}
