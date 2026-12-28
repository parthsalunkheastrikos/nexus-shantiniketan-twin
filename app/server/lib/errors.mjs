/** An expected failure with an HTTP status and a stable machine-readable code. */
export class ApiError extends Error {
  /** @param {number} status @param {string} code @param {string} message @param {object} [details] */
  constructor(status, code, message, details) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

export const badRequest = (message, details) => new ApiError(400, 'bad_request', message, details)
export const forbidden = (message) => new ApiError(403, 'forbidden', message)
export const notFound = (message) => new ApiError(404, 'not_found', message)
export const conflict = (message, details) => new ApiError(409, 'conflict', message, details)
