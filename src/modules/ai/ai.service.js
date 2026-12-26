import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { ProductModel } from '../products/product.model.js';
const AI_TIMEOUT_MS = 15000;
function detectProvider() {
    if (env.AI_PROVIDER === 'gemini' || env.AI_PROVIDER === 'openai') {
        return env.AI_PROVIDER;
    }
    return env.AI_API_KEY.startsWith('sk-') ? 'openai' : 'gemini';
}
async function fetchRelevantApprovedProducts(query) {
    // 1) Try text index search first
    let products = await ProductModel.find({ status: 'approved', $text: { $search: query } }, { score: { $meta: 'textScore' } })
        .select('name slug description shortDescription price tags fileType averageRating totalSales category previewImages')
        .populate('category', 'name')
        .sort({ score: { $meta: 'textScore' }, totalSales: -1 })
        .limit(15)
        .lean();
    // 2) Supplement with top-selling / top-rated approved products if fewer than 10 matches
    if (products.length < 10) {
        const existingIds = products.map((p) => p._id);
        const fallback = await ProductModel.find({
            status: 'approved',
            _id: { $nin: existingIds },
        })
            .select('name slug description shortDescription price tags fileType averageRating totalSales category previewImages')
            .populate('category', 'name')
            .sort({ totalSales: -1, averageRating: -1, createdAt: -1 })
            .limit(15 - products.length)
            .lean();
        products = [...products, ...fallback];
    }
    return products.map((p) => {
        const cat = p.category;
        return {
            _id: p._id.toString(),
            name: p.name,
            slug: p.slug,
            description: p.description.slice(0, 300),
            shortDescription: p.shortDescription,
            price: p.price,
            tags: p.tags || [],
            fileType: p.fileType,
            averageRating: p.averageRating || 0,
            totalSales: p.totalSales || 0,
            categoryName: cat?.name || 'General',
            previewImages: p.previewImages || [],
        };
    });
}
function buildStrictPrompt(query, candidates) {
    const catalogJson = JSON.stringify(candidates.map((c) => ({
        productId: c._id,
        name: c.name,
        category: c.categoryName,
        price: c.price,
        fileType: c.fileType,
        tags: c.tags,
        rating: c.averageRating,
        sales: c.totalSales,
        summary: c.shortDescription || c.description,
    })));
    return [
        'You are the Nextmart digital product recommendation engine.',
        'Select up to 5 of the most relevant products ONLY from the provided catalog for the user query.',
        'STRICT RULES:',
        '1. Return ONLY valid JSON with no markdown fences, no commentary, and no extra text.',
        '2. Output format: {"recommendations":[{"productId":"<exact productId from catalog>","reason":"<short 1-sentence reason under 160 chars>"}]}',
        '3. Never invent product IDs. Every productId MUST match one from the catalog.',
        '4. If nothing matches well, pick the closest 1-3 items and explain why honestly.',
        `USER QUERY: ${JSON.stringify(query)}`,
        `CATALOG: ${catalogJson}`,
    ].join('\n');
}
function parseAiJsonResponse(rawText) {
    const cleaned = rawText
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
    const parsed = JSON.parse(cleaned);
    if (!parsed || !Array.isArray(parsed.recommendations)) {
        throw new Error('AI response missing recommendations array');
    }
    return parsed.recommendations.filter((item) => typeof item === 'object' &&
        item !== null &&
        typeof item.productId === 'string' &&
        typeof item.reason === 'string');
}
async function callGemini(prompt, signal) {
    const model = env.AI_MODEL || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.AI_API_KEY)}`;
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
                temperature: 0.2,
                responseMimeType: 'application/json',
            },
        }),
        signal,
    });
    if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new AppError(`AI service error (${response.status}): ${errText.slice(0, 200)}`, 502, {
            code: 'AI_PROVIDER_ERROR',
        });
    }
    const data = (await response.json());
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
        throw new AppError('AI service returned an empty response', 502, { code: 'AI_EMPTY_RESPONSE' });
    }
    return text;
}
async function callOpenAI(prompt, signal) {
    const model = env.AI_MODEL || 'gpt-4o-mini';
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.AI_API_KEY}`,
        },
        body: JSON.stringify({
            model,
            temperature: 0.2,
            response_format: { type: 'json_object' },
            messages: [
                { role: 'system', content: 'Return strict JSON only.' },
                { role: 'user', content: prompt },
            ],
        }),
        signal,
    });
    if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new AppError(`AI service error (${response.status}): ${errText.slice(0, 200)}`, 502, {
            code: 'AI_PROVIDER_ERROR',
        });
    }
    const data = (await response.json());
    const text = data.choices?.[0]?.message?.content;
    if (!text) {
        throw new AppError('AI service returned an empty response', 502, { code: 'AI_EMPTY_RESPONSE' });
    }
    return text;
}
export async function recommendProductsWithAi(query) {
    if (!env.AI_API_KEY) {
        throw new AppError('AI recommendation service is not configured', 503, {
            code: 'AI_NOT_CONFIGURED',
        });
    }
    const candidates = await fetchRelevantApprovedProducts(query);
    if (candidates.length === 0) {
        return {
            query,
            recommendations: [],
        };
    }
    const candidateMap = new Map(candidates.map((c) => [c._id, c]));
    const prompt = buildStrictPrompt(query, candidates);
    const provider = detectProvider();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
    try {
        const rawText = provider === 'openai'
            ? await callOpenAI(prompt, controller.signal)
            : await callGemini(prompt, controller.signal);
        const parsed = parseAiJsonResponse(rawText);
        // Strictly verify that returned productIds exist in the DB candidate set
        const seen = new Set();
        const verified = parsed
            .filter((item) => {
            if (!candidateMap.has(item.productId) || seen.has(item.productId)) {
                return false;
            }
            seen.add(item.productId);
            return true;
        })
            .slice(0, 5)
            .map((item) => ({
            productId: item.productId,
            reason: item.reason.trim().slice(0, 200),
            product: candidateMap.get(item.productId),
        }));
        return {
            query,
            provider,
            recommendations: verified,
        };
    }
    catch (error) {
        if (error instanceof AppError) {
            throw error;
        }
        if (error instanceof Error && error.name === 'AbortError') {
            throw new AppError('AI recommendation request timed out. Please try again.', 504, {
                code: 'AI_TIMEOUT',
            });
        }
        throw new AppError('Failed to generate AI recommendations. Please try again later.', 502, {
            code: 'AI_RECOMMENDATION_FAILED',
        });
    }
    finally {
        clearTimeout(timeout);
    }
}
