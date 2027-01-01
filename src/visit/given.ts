/** What a worker has calculated before it was needed, see ahead.ts. Where something is missing, the page calculates it itself. */
export const given: { noise?: Uint8Array; leaves?: Uint8Array } = {}
