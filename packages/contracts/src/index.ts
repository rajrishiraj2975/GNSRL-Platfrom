/** Stable primitives shared by the Website, Admin Panel and Backend. */
export type EntityId = string;
export type IsoDateString = string;
export type IsoDateTimeString = string;

export type JsonPrimitive = boolean | number | string | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export interface ApiError {
  code: string;
  message: string;
  fieldErrors?: Readonly<Record<string, readonly string[]>>;
  requestId?: string;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  error: ApiError;
}

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

export interface PageMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface Page<T> {
  items: readonly T[];
  meta: PageMeta;
}

export function isApiSuccess<T>(result: ApiResult<T>): result is ApiSuccess<T> {
  return result.ok;
}

export function isApiFailure<T>(result: ApiResult<T>): result is ApiFailure {
  return !result.ok;
}

export * from "./rich-text.ts";
