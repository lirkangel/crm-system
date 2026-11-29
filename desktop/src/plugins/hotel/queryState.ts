/** The parts of a react-query result the notices need. */
export interface QueryLike {
  error: unknown;
  data: unknown;
  refetch: () => unknown;
}

/** True when a read failed and there is nothing loaded to show instead: the only case for a full error. */
export function failedWithoutData(query: QueryLike): boolean {
  return query.error != null && query.data === undefined;
}
