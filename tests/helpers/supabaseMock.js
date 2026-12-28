import { vi } from 'vitest'

/**
 * Crea un query builder encadenable de Supabase para pruebas unitarias y de integración.
 */
export function createQueryMock(result = { data: [], error: null }) {
  const calls = {
    select: [],
    insert: [],
    update: [],
    delete: [],
    upsert: [],
    eq: [],
    gte: [],
    lte: [],
    order: [],
    range: [],
  }

  const resolvedPromise = () =>
    typeof result === 'function' ? Promise.resolve(result(calls)) : Promise.resolve(result)

  const builder = {
    calls,
    select: vi.fn((...args) => {
      calls.select.push(args)
      return builder
    }),
    insert: vi.fn((...args) => {
      calls.insert.push(args)
      return builder
    }),
    update: vi.fn((...args) => {
      calls.update.push(args)
      return builder
    }),
    delete: vi.fn((...args) => {
      calls.delete.push(args)
      return builder
    }),
    upsert: vi.fn((...args) => {
      calls.upsert.push(args)
      return builder
    }),
    eq: vi.fn((...args) => {
      calls.eq.push(args)
      return builder
    }),
    gte: vi.fn((...args) => {
      calls.gte.push(args)
      return builder
    }),
    lte: vi.fn((...args) => {
      calls.lte.push(args)
      return builder
    }),
    order: vi.fn((...args) => {
      calls.order.push(args)
      return builder
    }),
    range: vi.fn((...args) => {
      calls.range.push(args)
      return builder
    }),
    single: vi.fn(() => resolvedPromise()),
    maybeSingle: vi.fn(() => resolvedPromise()),
    // Permite `await supabase.from(...).select(...)...`
    // biome-ignore lint/suspicious/noThenProperty: Supabase PostgrestBuilder es thenable
    then(onFulfilled, onRejected) {
      return resolvedPromise().then(onFulfilled, onRejected)
    },
  }

  return builder
}
