export function sendSuccess(res, data, options) {
    const payload = {
        success: true,
        ...(options?.message ? { message: options.message } : {}),
        data,
        ...(options?.meta ? { meta: options.meta } : {}),
    };
    return res.status(options?.statusCode ?? 200).json(payload);
}
export function sendPaginated(res, result, message) {
    return res.status(200).json({
        success: true,
        ...(message ? { message } : {}),
        data: result.data,
        total: result.total,
        page: result.page,
        totalPages: result.totalPages,
        limit: result.limit,
        pageSize: result.limit,
    });
}
export function parsePagination(query, defaults) {
    const maxLimit = defaults?.maxLimit ?? 100;
    const rawPage = Number(query.page);
    const rawLimit = Number(query.limit);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : (defaults?.page ?? 1);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0
        ? Math.min(Math.floor(rawLimit), maxLimit)
        : (defaults?.limit ?? 12);
    return { page, limit, skip: (page - 1) * limit };
}
