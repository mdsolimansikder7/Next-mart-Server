import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { CategoryModel } from '../categories/category.model.js';
import { ProductModel } from '../products/product.model.js';
const AI_TIMEOUT_MS = 25000;
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_GEMINI_MODEL = 'gemini-3.8-flash';
export function detectProvider() {
    if (env.AI_PROVIDER === 'gemini' || env.AI_PROVIDER === 'openai') {
        return env.AI_PROVIDER;
    }
    return env.AI_API_KEY.startsWith('sk-') ? 'openai' : 'gemini';
}
export function getAiStatus() {
    const provider = detectProvider();
    const model = env.AI_MODEL || (provider === 'openai' ? 'gpt-4o-mini' : DEFAULT_GEMINI_MODEL);
    return {
        configured: Boolean(env.AI_API_KEY),
        provider,
        model,
    };
}
async function fetchRelevantApprovedProducts(query) {
    let products = [];
    if (query && query.trim().length >= 2) {
        try {
            products = await ProductModel.find({ status: 'approved', $text: { $search: query } }, { score: { $meta: 'textScore' } })
                .select('name slug description shortDescription price tags fileType averageRating reviewCount totalSales category previewImages sellerId')
                .populate('category', 'name slug')
                .populate('sellerId', 'name avatar sellerApplication.storeName')
                .sort({ score: { $meta: 'textScore' }, totalSales: -1 })
                .limit(15)
                .lean();
        }
        catch {
            products = [];
        }
    }
    // Supplement with top-selling / newest approved products if fewer than 12 matches
    if (products.length < 12) {
        const existingIds = products.map((p) => p._id);
        const fallback = await ProductModel.find({
            status: 'approved',
            _id: { $nin: existingIds },
        })
            .select('name slug description shortDescription price tags fileType averageRating reviewCount totalSales category previewImages sellerId')
            .populate('category', 'name slug')
            .populate('sellerId', 'name avatar sellerApplication.storeName')
            .sort({ totalSales: -1, averageRating: -1, createdAt: -1 })
            .limit(15 - products.length)
            .lean();
        products = [...products, ...fallback];
    }
    return products.map((p) => {
        const cat = p.category;
        const seller = p.sellerId;
        return {
            _id: p._id.toString(),
            id: p._id.toString(),
            name: p.name,
            slug: p.slug,
            description: p.description.slice(0, 300),
            shortDescription: p.shortDescription,
            price: p.price,
            tags: p.tags || [],
            fileType: p.fileType,
            averageRating: p.averageRating || 0,
            reviewCount: p.reviewCount || 0,
            totalSales: p.totalSales || 0,
            category: cat ? { _id: cat._id?.toString(), name: cat.name, slug: cat.slug } : undefined,
            categoryName: cat?.name || 'General',
            sellerId: seller,
            previewImages: p.previewImages || [],
        };
    });
}
function buildStrictRecommendPrompt(query, candidates) {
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
function buildChatSystemInstruction(candidates, categories) {
    const catalogJson = JSON.stringify(candidates.map((c) => ({
        productId: c._id,
        name: c.name,
        slug: c.slug,
        category: c.categoryName,
        price: c.price,
        fileType: c.fileType,
        rating: c.averageRating,
        sales: c.totalSales,
        summary: c.shortDescription || c.description,
    })));
    const categoryNames = categories.map((c) => c.name).join(', ');
    return [
        'You are Nextmart AI Assistant, a friendly, concise helper for the Nextmart multi-vendor digital product marketplace (UI kits, website templates, Notion workspaces, source code, illustrations, e-books).',
        'Reply in the same language/style the user uses (English, Bengali, or Banglish). Keep replies helpful, concise (2-4 sentences), and accurate.',
        'You can help users discover products, compare options, answer questions about buying, instant digital downloads, or becoming a seller on Nextmart.',
        'STRICT OUTPUT FORMAT: Return ONLY valid JSON (no markdown fences) with this exact shape:',
        '{"reply":"<helpful conversational reply>","recommendedProductIds":["<exact productId from catalog, 0 to 3 items>"],"followUpSuggestions":["<short follow-up question, 2 to 3 items>"]}',
        'RULES:',
        '1. Never invent product IDs, names, or prices. Only reference products from the CATALOG below.',
        '2. If the user is just greeting or asking general marketplace questions, recommendedProductIds can be [].',
        `AVAILABLE CATEGORIES: ${categoryNames || 'UI Kits, Web Templates, Source Code, E-books, Graphics'}`,
        `CATALOG: ${catalogJson}`,
    ].join('\n');
}
function cleanJsonText(rawText) {
    return rawText
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
}
function parseAiRecommendJson(rawText) {
    const parsed = JSON.parse(cleanJsonText(rawText));
    if (!parsed || !Array.isArray(parsed.recommendations)) {
        throw new Error('AI response missing recommendations array');
    }
    return parsed.recommendations.filter((item) => typeof item === 'object' &&
        item !== null &&
        typeof item.productId === 'string' &&
        typeof item.reason === 'string');
}
function parseAiChatJson(rawText) {
    const cleaned = cleanJsonText(rawText);
    try {
        const parsed = JSON.parse(cleaned);
        if (parsed && typeof parsed.reply === 'string') {
            return {
                reply: parsed.reply.trim(),
                recommendedProductIds: Array.isArray(parsed.recommendedProductIds)
                    ? parsed.recommendedProductIds.filter((id) => typeof id === 'string')
                    : [],
                followUpSuggestions: Array.isArray(parsed.followUpSuggestions)
                    ? parsed.followUpSuggestions.filter((s) => typeof s === 'string').slice(0, 4)
                    : [],
            };
        }
    }
    catch {
        // Fallback if model returned plain text
    }
    return {
        reply: cleaned || 'How can I help you find digital tools on Nextmart today?',
        recommendedProductIds: [],
        followUpSuggestions: [],
    };
}
async function requestGemini({ model, contents, systemInstruction, temperature = 0.2, jsonMode = true, signal }) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.AI_API_KEY)}`;
    const body = {
        contents,
        generationConfig: {
            temperature,
            ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
    };
    if (systemInstruction) {
        body.systemInstruction = {
            parts: [{ text: systemInstruction }],
        };
    }
    return fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal,
    });
}
async function callGemini({ contents, systemInstruction, temperature = 0.2, jsonMode = true, signal }) {
    const primaryModel = env.AI_MODEL || DEFAULT_GEMINI_MODEL;
    const candidateModels = primaryModel === FALLBACK_GEMINI_MODEL
        ? [primaryModel]
        : [primaryModel, FALLBACK_GEMINI_MODEL];
    let lastStatus = 502;
    let lastErrText = '';
    for (const model of candidateModels) {
        const response = await requestGemini({
            model,
            contents,
            systemInstruction,
            temperature,
            jsonMode,
            signal,
        });
        if (response.ok) {
            const data = await response.json();
            const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
            if (!text) {
                throw new AppError('AI service returned an empty response', 502, { code: 'AI_EMPTY_RESPONSE' });
            }
            return { text, model };
        }
        lastStatus = response.status;
        lastErrText = await response.text().catch(() => '');
        // Try fallback model on deprecated (404), rate-limited (429), or temporary high-demand (503)
        if (![404, 429, 503].includes(response.status)) {
            break;
        }
    }
    throw new AppError(`AI service error (${lastStatus}): ${lastErrText.slice(0, 200)}`, 502, {
        code: 'AI_PROVIDER_ERROR',
    });
}
async function callOpenAI({ messages, temperature = 0.2, jsonMode = true, signal }) {
    const model = env.AI_MODEL || 'gpt-4o-mini';
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.AI_API_KEY}`,
        },
        body: JSON.stringify({
            model,
            temperature,
            ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
            messages,
        }),
        signal,
    });
    if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new AppError(`AI service error (${response.status}): ${errText.slice(0, 200)}`, 502, {
            code: 'AI_PROVIDER_ERROR',
        });
    }
    const data = await response.json();
    const text = data.choices?.[0]?.message?.content;
    if (!text) {
        throw new AppError('AI service returned an empty response', 502, { code: 'AI_EMPTY_RESPONSE' });
    }
    return { text, model };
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
    const prompt = buildStrictRecommendPrompt(query, candidates);
    const provider = detectProvider();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
    try {
        const { text: rawText, model } = provider === 'openai'
            ? await callOpenAI({
                messages: [
                    { role: 'system', content: 'Return strict JSON only.' },
                    { role: 'user', content: prompt },
                ],
                temperature: 0.2,
                jsonMode: true,
                signal: controller.signal,
            })
            : await callGemini({
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                temperature: 0.2,
                jsonMode: true,
                signal: controller.signal,
            });
        const parsed = parseAiRecommendJson(rawText);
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
            model,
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
export async function chatWithAi({ message, history = [] }) {
    if (!env.AI_API_KEY) {
        throw new AppError('AI chatbot service is not configured', 503, {
            code: 'AI_NOT_CONFIGURED',
        });
    }
    const [candidates, categories] = await Promise.all([
        fetchRelevantApprovedProducts(message),
        CategoryModel.find({ isActive: true }).select('name slug').lean(),
    ]);
    const candidateMap = new Map(candidates.map((c) => [c._id, c]));
    const systemInstruction = buildChatSystemInstruction(candidates, categories);
    const recentHistory = history.slice(-10);
    const provider = detectProvider();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
    try {
        let aiResult;
        if (provider === 'openai') {
            const messages = [
                { role: 'system', content: systemInstruction },
                ...recentHistory.map((turn) => ({
                    role: turn.role === 'user' ? 'user' : 'assistant',
                    content: turn.content,
                })),
                { role: 'user', content: message },
            ];
            aiResult = await callOpenAI({
                messages,
                temperature: 0.4,
                jsonMode: true,
                signal: controller.signal,
            });
        }
        else {
            const contents = [
                ...recentHistory.map((turn) => ({
                    role: turn.role === 'user' ? 'user' : 'model',
                    parts: [{ text: turn.content }],
                })),
                { role: 'user', parts: [{ text: message }] },
            ];
            aiResult = await callGemini({
                contents,
                systemInstruction,
                temperature: 0.4,
                jsonMode: true,
                signal: controller.signal,
            });
        }
        const parsed = parseAiChatJson(aiResult.text);
        const seen = new Set();
        const products = parsed.recommendedProductIds
            .filter((id) => {
            if (!candidateMap.has(id) || seen.has(id))
                return false;
            seen.add(id);
            return true;
        })
            .slice(0, 3)
            .map((id) => candidateMap.get(id));
        return {
            reply: parsed.reply,
            products,
            suggestions: parsed.followUpSuggestions,
            provider,
            model: aiResult.model,
        };
    }
    catch (error) {
        if (error instanceof AppError) {
            throw error;
        }
        if (error instanceof Error && error.name === 'AbortError') {
            throw new AppError('AI chatbot request timed out. Please try again.', 504, {
                code: 'AI_TIMEOUT',
            });
        }
        throw new AppError('Failed to generate AI chat response. Please try again later.', 502, {
            code: 'AI_CHAT_FAILED',
        });
    }
    finally {
        clearTimeout(timeout);
    }
}
