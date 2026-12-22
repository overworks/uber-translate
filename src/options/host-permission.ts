/** 버튼 또는 폼 제출 핸들러에서 호출한다. */
export async function ensureHostPermission(baseUrl: string): Promise<void> {
  const origins = [new URL(baseUrl).origin + '/*']
  if (!await chrome.permissions.request({ origins })) {
    throw new Error('번역 서버의 호스트 권한을 허용해 주세요.')
  }
}
