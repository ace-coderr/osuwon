/** Every failure a miner reports is one of these: a code, an HTTP status and whether retrying can help. */
export class MinerError extends Error {
  code: string;
  status: number;
  retryable: boolean;

  constructor(code: string, message: string, status: number, retryable = false) {
    super(message);
    this.name = "MinerError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

export const invalidInput = (message: string) => new MinerError("invalid_input", message, 400);
export const tooLarge = (message: string) => new MinerError("input_too_large", message, 413);
export const linkNotAllowed = (message: string) => new MinerError("link_not_allowed", message, 422);
export const upstreamError = (message: string) => new MinerError("upstream_error", message, 502, true);
export const upstreamTimeout = (message: string) => new MinerError("upstream_timeout", message, 504, true);
export const unavailable = (message: string) => new MinerError("unavailable", message, 503, true);
/** The caller's link answered, but with nothing this miner can use. A fault of the request, not of the miner. */
export const linkUnreadable = (message: string) => new MinerError("link_unreadable", message, 422);
