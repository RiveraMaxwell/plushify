/** Shared error shape. Codes are the API catalogue in docs/CLOUD_SAVE_DESIGN.md §11.2. */
export const STATUS: Record<string, number> = {
  invalid_body: 400,
  needs_invite: 403,
  not_found: 404,
  too_large: 413,
  wrong_type: 415,
  not_riverify: 415,
  corrupt: 422,
  bad_checksum: 422,
  zip_bomb: 422,
  bad_entry: 422,
  rate_limited: 429,
  upstream: 503,
  internal: 500,
}

export interface ApiError extends Error {
  code: string
  limit?: number
}

export function fail(code: string, message: string, limit?: number): never {
  throw Object.assign(new Error(message), limit === undefined ? { code } : { code, limit })
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof Error && typeof (error as ApiError).code === 'string'
}
