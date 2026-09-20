const KEY = 'hiddenSelectionSites'

export async function getHiddenSelectionSites(): Promise<string[]> {
  const stored = (await chrome.storage.local.get(KEY))[KEY]
  return Array.isArray(stored) ? stored.filter((v): v is string => typeof v === 'string') : []
}

export async function saveHiddenSelectionSites(sites: string[]): Promise<void> {
  await chrome.storage.local.set({ [KEY]: [...new Set(sites.map((s) => s.trim().toLowerCase()).filter(Boolean))] })
}

export async function setSelectionHidden(host: string, hidden: boolean): Promise<void> {
  const sites = (await getHiddenSelectionSites()).filter((s) => s !== host)
  if (hidden) sites.push(host)
  await saveHiddenSelectionSites(sites)
}

export function onHiddenSelectionSitesChanged(cb: (sites: string[]) => void): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[KEY]) {
      void getHiddenSelectionSites().then(cb)
    }
  })
}
