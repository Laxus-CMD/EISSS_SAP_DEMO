import { useSyncExternalStore } from 'react';
import { ZodError } from 'zod';
import type { Connection, ConnectionId, HubState, IntegrationTransaction } from '@/types/erp';
import { hubStateSchema } from '@/types/schemas';
import { createSeedState } from './seed';

/**
 * Stands in for the hub's database. Services are the only writers; components
 * read through `useHub` and never mutate state directly.
 */
const STORAGE_KEY = 'eisss.hub.v1';
const storage = typeof localStorage === 'undefined' ? null : localStorage;

/** A reload can interrupt a post mid-flight; surface it as retryable instead of stuck. */
function recoverInterrupted(tx: IntegrationTransaction): IntegrationTransaction {
  if (tx.pendingReason !== 'in-flight') return tx;
  const at = new Date().toISOString();
  return {
    ...tx,
    status: 'failed',
    pendingReason: null,
    updatedAt: at,
    attempts: [
      ...tx.attempts,
      { at, outcome: 'failed', code: 'INTERRUPTED', message: 'The hub restarted before SAP confirmed this post. Retrying is safe.' },
    ],
  };
}

function load(): HubState {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = hubStateSchema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        return { ...parsed.data, transactions: parsed.data.transactions.map(recoverInterrupted) };
      }
      console.warn('Stored hub state did not match the schema; using sample data.', parsed.error);
    }
  } catch (error) {
    console.warn('Stored hub state could not be read; using sample data.', error);
  }
  return createSeedState();
}

let state = load();
const listeners = new Set<() => void>();

function commit(next: HubState) {
  state = next;
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('Hub state could not be saved.', error);
  }
  for (const listener of listeners) listener();
}

export const store = {
  get: () => state,
  update: (recipe: (current: HubState) => Partial<HubState>) => commit({ ...state, ...recipe(state) }),
  reset: () => commit(createSeedState()),
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/** The selector must return a stable reference (a slice, not a new object). */
export function useHub<T>(selector: (current: HubState) => T): T {
  return useSyncExternalStore(store.subscribe, () => selector(state));
}

export function getConnection(id: ConnectionId): Connection {
  const connection = state.connections.find((item) => item.id === id);
  if (!connection) throw new Error(`Unknown connection: ${id}`);
  return connection;
}

export const wait = (min = 250, max = 650) =>
  new Promise<void>((resolve) => setTimeout(resolve, min + Math.random() * (max - min)));

export class ServiceError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'ServiceError';
    this.code = code;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof ZodError) return error.issues[0]?.message ?? 'That value is not valid.';
  return error instanceof Error ? error.message : 'Something went wrong.';
}
