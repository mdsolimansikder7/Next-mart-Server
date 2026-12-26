import { Response } from 'express';

export interface ApiSuccessPayload<T = unknown> {
  success: true;
  message?: string;
  data: T;
  meta?: Record<string, unknown>;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  options?: { statusCode?: number; message?: string; meta?: Record<string, unknown> }
): Response {
  const payload: ApiSuccessPayload<T> = {
    success: true,
    ...(options?.message ? { message: options.message } : {}),
    data,
    ...(options?.meta ? { meta: options.meta } : {}),
  };

  return res.status(options?.statusCode ?? 200).json(payload);
}

export function sendPaginated<T>(
  res: Response,
  result: { data: T[]; total: number; page: number; totalPages: number; limit: number },
  message?: string
): Response {
  return res.status(200).json({
    success: true,
    ...(message ? { message } : {}),
    data: result.data,
    total: result.total,
    page: result.page,
    totalPages: result.totalPages,
    limit: result.limit,
  });
}

export function parsePagination(
  query: Record<string, unknown>,
  defaults?: { page?: number; limit?: number; maxLimit?: number }
): { page: number; limit: number; skip: number } {
  const maxLimit = defaults?.maxLimit ?? 100;
  const rawPage = Number(query.page);
  const rawLimit = Number(query.limit);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : (defaults?.page ?? 1);
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(Math.floor(rawLimit), maxLimit)
      : (defaults?.limit ?? 12);
  return { page, limit, skip: (page - 1) * limit };
}
