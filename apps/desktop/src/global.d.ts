export {}

declare global {
  interface Window {
    iw?: {
      platform: string
      versions: Record<string, string>
      openExternal: (url: string) => Promise<void>
      checkUpdates: () => Promise<{ status: string; available: boolean; version: string; message: string }>
      installUpdate: () => Promise<{ ok: boolean; message: string }>
    }
  }
}
