import crypto from 'crypto';
import { env } from '../../config/env.js';
import { stripe } from '../../config/stripe.js';
import { AppError } from '../../utils/AppError.js';
import { OrderModel } from '../orders/order.model.js';
import { ProductModel } from '../products/product.model.js';
import { UserModel } from '../users/user.model.js';
import { PaymentModel } from './payment.model.js';
const PLATFORM_COMMISSION_RATE = 0.1; // 10% platform commission, 90% seller net
function roundCurrency(amount) {
    return Math.round(amount * 100) / 100;
}
function generateOrderNumber() {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `NM-${datePart}-${randomPart}`;
}
export async function validateCouponForUser(couponCode, userId, subtotal) {
    const normalizedCode = couponCode.toUpperCase().trim();
    const adminWithCoupon = await UserModel.findOne({
        'managedCoupons.code': normalizedCode,
    })
        .select('managedCoupons')
        .lean();
    const coupon = adminWithCoupon?.managedCoupons.find((c) => c.code === normalizedCode);
    if (!coupon) {
        throw new AppError('Invalid coupon code', 400, { code: 'INVALID_COUPON' });
    }
    if (!coupon.isActive) {
        throw new AppError('This coupon is no longer active', 400, { code: 'COUPON_INACTIVE' });
    }
    if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) {
        throw new AppError('This coupon has expired', 400, { code: 'COUPON_EXPIRED' });
    }
    if (coupon.usageLimit !== undefined && coupon.usedCount >= coupon.usageLimit) {
        throw new AppError('This coupon has reached its usage limit', 400, {
            code: 'COUPON_LIMIT_REACHED',
        });
    }
    if (subtotal < coupon.minOrderAmount) {
        throw new AppError(`Minimum order amount of $${coupon.minOrderAmount.toFixed(2)} required for this coupon`, 400, { code: 'COUPON_MIN_AMOUNT_NOT_MET' });
    }
    const buyer = await UserModel.findById(userId).select('usedCoupons').lean();
    const alreadyUsed = buyer?.usedCoupons?.some((uc) => uc.code === normalizedCode);
    if (alreadyUsed) {
        throw new AppError('You have already used this coupon', 400, { code: 'COUPON_ALREADY_USED' });
    }
    let discountAmount = 0;
    if (coupon.discountType === 'percentage') {
        discountAmount = roundCurrency((subtotal * coupon.discountValue) / 100);
        if (coupon.maxDiscountAmount !== undefined) {
            discountAmount = Math.min(discountAmount, coupon.maxDiscountAmount);
        }
    }
    else {
        discountAmount = roundCurrency(coupon.discountValue);
    }
    // Ensure Stripe minimum charge of $0.50 USD if discount is huge
    discountAmount = Math.min(discountAmount, Math.max(0, roundCurrency(subtotal - 0.5)));
    return { coupon, discountAmount };
}
export async function calculateCartSummary(buyer, items, couponCode) {
    const uniqueIds = Array.from(new Set(items.map((item) => item.productId)));
    const products = await ProductModel.find({
        _id: { $in: uniqueIds },
        status: 'approved',
    })
        .select('+fileKey')
        .lean();
    if (products.length !== uniqueIds.length) {
        throw new AppError('One or more products are unavailable or not approved', 400, {
            code: 'PRODUCT_UNAVAILABLE',
        });
    }
    // Prevent buying own product
    for (const product of products) {
        if (product.sellerId.toString() === buyer.id) {
            throw new AppError(`You cannot purchase your own product: "${product.name}"`, 400, {
                code: 'SELF_PURCHASE_FORBIDDEN',
            });
        }
    }
    const subtotal = roundCurrency(products.reduce((sum, p) => sum + p.price, 0));
    let discountAmount = 0;
    let validatedCouponCode;
    if (couponCode) {
        const { coupon, discountAmount: computedDiscount } = await validateCouponForUser(couponCode, buyer._id, subtotal);
        discountAmount = computedDiscount;
        validatedCouponCode = coupon.code;
    }
    const totalAmount = roundCurrency(Math.max(0.5, subtotal - discountAmount));
    const discountRatio = subtotal > 0 ? totalAmount / subtotal : 1;
    const orderItems = products.map((product) => {
        const effectivePrice = roundCurrency(product.price * discountRatio);
        const commissionAmount = roundCurrency(effectivePrice * PLATFORM_COMMISSION_RATE);
        const sellerNetAmount = roundCurrency(effectivePrice - commissionAmount);
        return {
            productId: product._id,
            sellerId: product.sellerId,
            name: product.name,
            price: product.price,
            commissionAmount,
            sellerNetAmount,
            fileType: product.fileType,
            fileKey: product.fileKey,
        };
    });
    return {
        products,
        orderItems,
        subtotal,
        discountAmount,
        totalAmount,
        couponCode: validatedCouponCode,
    };
}
export async function createCheckoutSession(buyer, input) {
    // Always recalculate prices from DB — never trust client amounts
    const summary = await calculateCartSummary(buyer, input.items, input.couponCode);
    const order = await OrderModel.create({
        orderNumber: generateOrderNumber(),
        buyerId: buyer._id,
        buyerEmail: buyer.email,
        items: summary.orderItems,
        subtotal: summary.subtotal,
        discountAmount: summary.discountAmount,
        couponCode: summary.couponCode,
        totalAmount: summary.totalAmount,
        currency: 'usd',
        status: 'pending',
        downloadAccessGranted: false,
    });
    const discountRatio = summary.subtotal > 0 ? summary.totalAmount / summary.subtotal : 1;
    const lineItems = summary.products.map((product) => {
        const discountedUnitAmount = Math.max(50, Math.round(product.price * discountRatio * 100));
        return {
            price_data: {
                currency: 'usd',
                product_data: {
                    name: product.name,
                    description: product.shortDescription || `Digital product (${product.fileType.toUpperCase()})`,
                    ...(product.previewImages?.[0] ? { images: [product.previewImages[0]] } : {}),
                },
                unit_amount: discountedUnitAmount,
            },
            quantity: 1,
        };
    });
    const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        customer_email: buyer.email,
        line_items: lineItems,
        success_url: `${env.CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}&order_id=${order._id.toString()}`,
        cancel_url: `${env.CLIENT_URL}/payment/cancelled?order_id=${order._id.toString()}`,
        metadata: {
            orderId: order._id.toString(),
            orderNumber: order.orderNumber,
            buyerId: buyer.id,
            couponCode: summary.couponCode || '',
        },
        payment_intent_data: {
            metadata: {
                orderId: order._id.toString(),
                buyerId: buyer.id,
            },
        },
    });
    order.stripeSessionId = session.id;
    await order.save();
    return {
        url: session.url,
        sessionId: session.id,
        orderId: order._id.toString(),
        orderNumber: order.orderNumber,
        subtotal: order.subtotal,
        discountAmount: order.discountAmount,
        totalAmount: order.totalAmount,
        couponCode: order.couponCode,
    };
}
/**
 * Verifies a Stripe Checkout Session directly with Stripe and idempotently fulfills the order
 * if payment_status === 'paid'. Returns safe receipt data for the Payment Success page.
 */
export async function verifyCheckoutSession(sessionId, requester) {
    let session;
    try {
        session = await stripe.checkout.sessions.retrieve(sessionId);
    }
    catch {
        throw new AppError('Invalid or unknown checkout session', 400, {
            code: 'INVALID_CHECKOUT_SESSION',
        });
    }
    if (session.payment_status === 'paid') {
        await fulfillCompletedCheckoutSession(session);
    }
    const orderId = session.metadata?.orderId;
    const order = orderId
        ? await OrderModel.findById(orderId).select('-items.fileKey').lean()
        : await OrderModel.findOne({ stripeSessionId: session.id }).select('-items.fileKey').lean();
    if (!order) {
        throw new AppError('Order associated with this checkout session was not found', 404, {
            code: 'ORDER_NOT_FOUND',
        });
    }
    if (requester && requester.role !== 'admin' && order.buyerId.toString() !== requester.id) {
        throw new AppError('Forbidden: you do not own this order', 403, {
            code: 'FORBIDDEN_OWNERSHIP',
        });
    }
    return {
        status: order.status,
        paid: order.status === 'paid',
        order: {
            id: order._id.toString(),
            _id: order._id.toString(),
            orderNumber: order.orderNumber,
            status: order.status,
            buyerEmail: order.buyerEmail,
            subtotal: order.subtotal,
            discountAmount: order.discountAmount,
            couponCode: order.couponCode,
            totalAmount: order.totalAmount,
            currency: order.currency,
            downloadAccessGranted: order.downloadAccessGranted,
            paidAt: order.paidAt,
            createdAt: order.createdAt,
            items: (order.items || []).map((item) => ({
                productId: item.productId.toString(),
                name: item.name,
                price: item.price,
                fileType: item.fileType,
            })),
        },
    };
}
/**
 * Handles Stripe Webhook events with signature verification and strict idempotency.
 */
export async function handleStripeWebhookEvent(rawBody, signature) {
    let event;
    try {
        event = stripe.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Invalid Stripe signature';
        throw new AppError(`Webhook signature verification failed: ${message}`, 400, {
            code: 'INVALID_WEBHOOK_SIGNATURE',
        });
    }
    switch (event.type) {
        case 'checkout.session.completed': {
            const session = event.data.object;
            await fulfillCompletedCheckoutSession(session);
            break;
        }
        case 'checkout.session.expired': {
            const session = event.data.object;
            await markCheckoutSessionFailedOrExpired(session, 'expired', 'Checkout session expired');
            break;
        }
        case 'checkout.session.async_payment_failed': {
            const session = event.data.object;
            await markCheckoutSessionFailedOrExpired(session, 'failed', 'Async payment failed');
            break;
        }
        case 'payment_intent.payment_failed': {
            const paymentIntent = event.data.object;
            await markPaymentIntentFailed(paymentIntent);
            break;
        }
        default:
            // Acknowledge unhandled event types cleanly
            break;
    }
    return { received: true, eventType: event.type };
}
async function fulfillCompletedCheckoutSession(session) {
    const orderId = session.metadata?.orderId;
    if (!orderId)
        return;
    const transactionId = typeof session.payment_intent === 'string'
        ? session.payment_intent
        : session.payment_intent?.id || session.id;
    // Idempotency check: atomically transition pending -> paid only once
    const order = await OrderModel.findOneAndUpdate({ _id: orderId, status: { $ne: 'paid' } }, {
        $set: {
            status: 'paid',
            downloadAccessGranted: true,
            paidAt: new Date(),
            stripeSessionId: session.id,
        },
    }, { new: true });
    // Already processed previously — idempotent no-op
    if (!order) {
        return;
    }
    const amountPaid = typeof session.amount_total === 'number'
        ? roundCurrency(session.amount_total / 100)
        : order.totalAmount;
    // Record safe payment data only (never store sensitive card/webhook payloads)
    await PaymentModel.findOneAndUpdate({ transactionId }, {
        $setOnInsert: {
            orderId: order._id,
            buyerId: order.buyerId,
            transactionId,
            stripeSessionId: session.id,
            amount: amountPaid,
            currency: (session.currency || order.currency || 'usd').toLowerCase(),
            status: 'succeeded',
            provider: 'stripe',
            paymentMethodType: session.payment_method_types?.[0] || 'card',
            paidAt: new Date(),
        },
    }, { upsert: true, new: true });
    // Increment totalSales on each purchased product
    const productIds = order.items.map((item) => item.productId);
    await ProductModel.updateMany({ _id: { $in: productIds } }, { $inc: { totalSales: 1 } });
    // Record coupon usage on buyer & increment admin coupon usedCount
    if (order.couponCode) {
        await Promise.all([
            UserModel.findByIdAndUpdate(order.buyerId, {
                $push: {
                    usedCoupons: {
                        code: order.couponCode,
                        orderId: order._id,
                        usedAt: new Date(),
                    },
                },
            }),
            UserModel.updateOne({ 'managedCoupons.code': order.couponCode }, { $inc: { 'managedCoupons.$.usedCount': 1 } }),
        ]);
    }
}
async function markCheckoutSessionFailedOrExpired(session, status, reason) {
    const orderId = session.metadata?.orderId;
    if (!orderId)
        return;
    const order = await OrderModel.findOneAndUpdate({ _id: orderId, status: 'pending' }, { $set: { status, downloadAccessGranted: false } }, { new: true });
    if (!order)
        return;
    const transactionId = typeof session.payment_intent === 'string'
        ? session.payment_intent
        : session.payment_intent?.id || session.id;
    await PaymentModel.findOneAndUpdate({ transactionId }, {
        $setOnInsert: {
            orderId: order._id,
            buyerId: order.buyerId,
            transactionId,
            stripeSessionId: session.id,
            amount: order.totalAmount,
            currency: order.currency,
            status,
            provider: 'stripe',
            failureReason: reason,
        },
    }, { upsert: true });
}
async function markPaymentIntentFailed(paymentIntent) {
    const orderId = paymentIntent.metadata?.orderId;
    if (!orderId)
        return;
    const order = await OrderModel.findOneAndUpdate({ _id: orderId, status: 'pending' }, { $set: { status: 'failed', downloadAccessGranted: false } }, { new: true });
    if (!order)
        return;
    const failureReason = paymentIntent.last_payment_error?.message || 'Payment failed';
    await PaymentModel.findOneAndUpdate({ transactionId: paymentIntent.id }, {
        $setOnInsert: {
            orderId: order._id,
            buyerId: order.buyerId,
            transactionId: paymentIntent.id,
            amount: roundCurrency(paymentIntent.amount / 100),
            currency: (paymentIntent.currency || 'usd').toLowerCase(),
            status: 'failed',
            provider: 'stripe',
            paymentMethodType: paymentIntent.payment_method_types?.[0] || 'card',
            failureReason,
        },
    }, { upsert: true });
}
