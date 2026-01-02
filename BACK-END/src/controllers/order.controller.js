import Order from "../models/order.model.js";
import User from "../models/user.model.js";
import Product from "../models/product.model.js";
import Coupon from "../models/coupon.model.js";
import stripePackage from "stripe";
import nodemailer from "nodemailer";

const stripe = stripePackage(process.env.STRIPE_SECRET_KEY);
const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
    },
});

export const createOrder = async (req, res) => {
    try {
        const {
            shippingAddress,
            paymentMethod,
            couponCode,
            notes,
        } = req.body;

        const userId = req.user._id;
        const user = await User.findById(userId)
            .populate("cart.product", "name price discountPrice images stock seller");

        // Filter selected items
        const selectedItems = user.cart.filter(item => item.selected);

        if (selectedItems.length === 0) {
            return res.status(400).json({ message: "No items selected in cart" });
        }

        // Calculate prices
        let itemsPrice = 0;
        const orderItems = [];

        for (const item of selectedItems) {
            const product = item.product;
            const price = product.discountPrice || product.price;
            const total = price * item.quantity;

            // Check stock
            if (product.stock < item.quantity) {
                return res.status(400).json({
                    message: `${product.name} has only ${product.stock} items in stock`,
                });
            }

            itemsPrice += total;

            orderItems.push({
                product: product._id,
                name: product.name,
                price,
                quantity: item.quantity,
                image: product.images[0]?.url || "",
            });
        }

        // Apply coupon if provided
        let discountAmount = 0;
        if (couponCode) {
            const coupon = await Coupon.findOne({
                code: couponCode.toUpperCase(),
                isActive: true,
                startDate: { $lte: new Date() },
                endDate: { $gte: new Date() },
            });

            if (!coupon) {
                return res.status(400).json({ message: "Invalid or expired coupon" });
            }

            if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
                return res.status(400).json({ message: "Coupon usage limit reached" });
            }

            if (itemsPrice < coupon.minPurchase) {
                return res.status(400).json({
                    message: `Minimum purchase of $${coupon.minPurchase} required`,
                });
            }

            if (coupon.discountType === "percentage") {
                discountAmount = (itemsPrice * coupon.discountValue) / 100;
                if (coupon.maxDiscount && discountAmount > coupon.maxDiscount) {
                    discountAmount = coupon.maxDiscount;
                }
            } else {
                discountAmount = coupon.discountValue;
            }

            coupon.usedCount += 1;
            await coupon.save();
        }

        // Calculate shipping (simplified)
        const shippingPrice = itemsPrice > 100 ? 0 : 10;
        const taxPrice = itemsPrice * 0.1; // 10% tax

        const totalPrice = itemsPrice + taxPrice + shippingPrice - discountAmount;

        // Create order
        const order = new Order({
            user: userId,
            orderItems,
            shipping: {
                address: shippingAddress,
                fullName: req.user.fullName,
                phone: req.user.phone || "",
            },
            payment: {
                method: paymentMethod,
                status: paymentMethod === "cash_on_delivery" ? "pending" : "pending",
            },
            itemsPrice,
            taxPrice,
            shippingPrice,
            totalPrice,
            discountAmount,
            couponCode: couponCode || undefined,
            notes,
        });

        await order.save();

        // Update user's orders
        user.orders.push(order._id);

        // Remove purchased items from cart
        user.cart = user.cart.filter(item => !item.selected);
        await user.save();

        // Update product stock
        for (const item of selectedItems) {
            await Product.findByIdAndUpdate(item.product._id, {
                $inc: { stock: -item.quantity },
            });
        }

        // Send order confirmation email
        await sendOrderEmail(req.user.email, order);

        res.status(201).json({
            message: "Order created successfully",
            order,
        });
    } catch (error) {
        console.log("Error in createOrder:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const createPaymentIntent = async (req, res) => {
    try {
        const { orderId } = req.body;

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ message: "Order not found" });
        }

        if (order.user.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: "Not authorized" });
        }

        const paymentIntent = await stripe.paymentIntents.create({
            amount: Math.round(order.totalPrice * 100), // Convert to cents
            currency: "usd",
            metadata: {
                orderId: order._id.toString(),
                userId: req.user._id.toString(),
            },
        });

        res.status(200).json({
            clientSecret: paymentIntent.client_secret,
        });
    } catch (error) {
        console.log("Error in createPaymentIntent:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getOrders = async (req, res) => {
    try {
        const userId = req.user._id;
        const { status, page = 1, limit = 10 } = req.query;

        const query = { user: userId };
        if (status) query.orderStatus = status;

        const orders = await Order.find(query)
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(Number(limit))
            .populate("orderItems.product", "name images");

        const total = await Order.countDocuments(query);

        res.status(200).json({
            orders,
            totalPages: Math.ceil(total / limit),
            currentPage: Number(page),
            totalOrders: total,
        });
    } catch (error) {
        console.log("Error in getOrders:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getOrderById = async (req, res) => {
    try {
        const order = await Order.findById(req.params.id)
            .populate("user", "fullName email")
            .populate("orderItems.product", "name images seller");

        if (!order) {
            return res.status(404).json({ message: "Order not found" });
        }

        // Check authorization
        if (order.user._id.toString() !== req.user._id.toString() && req.user.role !== "admin") {
            return res.status(403).json({ message: "Not authorized" });
        }

        res.status(200).json(order);
    } catch (error) {
        console.log("Error in getOrderById:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const updateOrderStatus = async (req, res) => {
    try {
        const { status } = req.body;
        const orderId = req.params.id;

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ message: "Order not found" });
        }

        // Only admin or seller can update status
        if (req.user.role !== "admin") {
            const isSeller = order.orderItems.some(item =>
                item.product.seller.toString() === req.user._id.toString()
            );

            if (!isSeller) {
                return res.status(403).json({ message: "Not authorized" });
            }
        }

        order.orderStatus = status;

        if (status === "delivered") {
            order.deliveredAt = new Date();
            order.payment.status = "completed";
        } else if (status === "cancelled") {
            order.cancelledAt = new Date();

            // Restore stock
            for (const item of order.orderItems) {
                await Product.findByIdAndUpdate(item.product, {
                    $inc: { stock: item.quantity },
                });
            }
        }

        await order.save();

        // Send status update email
        await sendStatusUpdateEmail(order.user, order);

        res.status(200).json({
            message: "Order status updated",
            order,
        });
    } catch (error) {
        console.log("Error in updateOrderStatus:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const stripeWebhook = async (req, res) => {
    const sig = req.headers["stripe-signature"];
    let event;

    try {
        event = stripe.webhooks.constructEvent(
            req.body,
            sig,
            process.env.STRIPE_WEBHOOK_SECRET
        );
    } catch (err) {
        console.log("Webhook error:", err.message);
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    // Handle the event
    switch (event.type) {
        case "payment_intent.succeeded":
            const paymentIntent = event.data.object;
            await handlePaymentSuccess(paymentIntent);
            break;
        case "payment_intent.payment_failed":
            const failedPayment = event.data.object;
            await handlePaymentFailure(failedPayment);
            break;
        default:
            console.log(`Unhandled event type ${event.type}`);
    }

    res.status(200).json({ received: true });
};

// Helper functions
async function sendOrderEmail(userEmail, order) {
    try {
        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: userEmail,
            subject: `Order Confirmation - #${order._id.toString().slice(-6)}`,
            html: `
                <h2>Thank you for your order!</h2>
                <p>Your order has been received and is being processed.</p>
                <h3>Order Details:</h3>
                <p><strong>Order ID:</strong> #${order._id.toString().slice(-6)}</p>
                <p><strong>Total:</strong> $${order.totalPrice.toFixed(2)}</p>
                <p><strong>Status:</strong> ${order.orderStatus}</p>
                <h3>Items:</h3>
                <ul>
                    ${order.orderItems.map(item => `
                        <li>${item.name} x ${item.quantity} - $${(item.price * item.quantity).toFixed(2)}</li>
                    `).join("")}
                </ul>
            `,
        });
    } catch (error) {
        console.log("Error sending order email:", error.message);
    }
}

async function sendStatusUpdateEmail(userId, order) {
    try {
        const user = await User.findById(userId);

        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: user.email,
            subject: `Order Status Updated - #${order._id.toString().slice(-6)}`,
            html: `
                <h2>Order Status Update</h2>
                <p>Your order status has been updated.</p>
                <p><strong>Order ID:</strong> #${order._id.toString().slice(-6)}</p>
                <p><strong>New Status:</strong> ${order.orderStatus}</p>
                <p>Thank you for shopping with us!</p>
            `,
        });
    } catch (error) {
        console.log("Error sending status update email:", error.message);
    }
}

async function handlePaymentSuccess(paymentIntent) {
    const { orderId } = paymentIntent.metadata;

    try {
        const order = await Order.findById(orderId);
        if (order) {
            order.payment.status = "completed";
            order.payment.transactionId = paymentIntent.id;
            order.payment.paidAt = new Date();
            order.payment.amountPaid = paymentIntent.amount / 100;
            await order.save();
        }
    } catch (error) {
        console.log("Error handling payment success:", error.message);
    }
}

async function handlePaymentFailure(paymentIntent) {
    const { orderId } = paymentIntent.metadata;

    try {
        await Order.findByIdAndUpdate(orderId, {
            "payment.status": "failed",
        });
    } catch (error) {
        console.log("Error handling payment failure:", error.message);
    }
}