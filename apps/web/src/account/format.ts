import { ApiError } from '../api.js';

export const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : '—');
export const message = (caught: unknown) =>
  caught instanceof ApiError ? caught.message : 'The server could not be reached.';
