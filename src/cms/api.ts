// Calls to the CMS API under /api/admin (session cookie).

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api/admin${path}`, {
    method: init.method ?? 'GET',
    headers: init.body === undefined ? undefined : { 'content-type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    credentials: 'same-origin',
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status})`)
  return data as T
}

export type MediaItem = { id: string; name: string; mime: string; size: number; createdAt: string; url: string }

const MAX_BYTES = 2 * 1024 * 1024

/** Uploads an image file to the media library. */
export async function uploadImage(file: File): Promise<MediaItem> {
  if (file.size > MAX_BYTES) throw new Error('Images can be up to 2 MB. Try a smaller file.')
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read that file.'))
    reader.readAsDataURL(file)
  })
  return api<MediaItem>('/media', { method: 'POST', body: { name: file.name, data } })
}
