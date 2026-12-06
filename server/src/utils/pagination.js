/**
 * Reads `page` and `limit` from a request query. Both are clamped so a caller
 * can never request page zero or an unbounded page size.
 */
export function parsePagination(query = {}, { defaultLimit = 20, maxLimit = 50 } = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(
    maxLimit,
    Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit)
  );

  return { page, limit, skip: (page - 1) * limit };
}
