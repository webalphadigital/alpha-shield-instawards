export class V2AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "V2AppError";
  }
}

/**
 * RPC error contract: every upstream RPC problem returns HTTP 503 and never a partial or invented result.
 * - RPC_UNAVAILABLE: the RPC did not respond or returned no usable data (retry later).
 * - NETWORK_MISMATCH: the configured RPC serves a different chain than the selected network.
 * - NETWORK_UNAVAILABLE: no RPC is configured for the selected network.
 */
export const RPC_ERROR_STATUS = 503;
export type RpcErrorCode = "RPC_UNAVAILABLE" | "NETWORK_MISMATCH" | "NETWORK_UNAVAILABLE";
export const rpcError = (code: RpcErrorCode, message: string) => new V2AppError(RPC_ERROR_STATUS, code, message);

export const badRequest = (message: string, details?: unknown) =>
  new V2AppError(400, "BAD_REQUEST", message, details);

export const unauthorized = (message = "Authentication required") =>
  new V2AppError(401, "UNAUTHORIZED", message);
