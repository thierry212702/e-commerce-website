import mongoose from "mongoose";

const orderItemSchema = new mongoose.Schema({
    product: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: true,
    },
    name: String,
    price: Number,
    quantity: {
        type: Number,
        required: true,
        min: 1,
    },
    image: String,
});

const shippingSchema = new mongoose.Schema({
    address: {
        street: String,
        city: String,
        state: String,
        country: String,
        zipCode: String,
    },
    fullName: String,
    phone: String,
});

const paymentSchema = new mongoose.Schema({
    method: {
        type: String,
        enum: ["stripe", "paypal", "cash_on_delivery"],
        required: true,
    },
    status: {
        type: String,
        enum: ["pending", "completed", "failed", "refunded"],
        default: "pending",
    },
    transactionId: String,
    amountPaid: Number,
    paidAt: Date,
});

const orderSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        orderItems: [orderItemSchema],
        shipping: shippingSchema,
        payment: paymentSchema,
        itemsPrice: {
            type: Number,
            required: true,
            default: 0.0,
        },
        taxPrice: {
            type: Number,
            required: true,
            default: 0.0,
        },
        shippingPrice: {
            type: Number,
            required: true,
            default: 0.0,
        },
        totalPrice: {
            type: Number,
            required: true,
            default: 0.0,
        },
        orderStatus: {
            type: String,
            enum: ["pending", "processing", "shipped", "delivered", "cancelled", "refunded"],
            default: "pending",
        },
        deliveredAt: Date,
        cancelledAt: Date,
        notes: String,
        trackingNumber: String,
        couponCode: String,
        discountAmount: {
            type: Number,
            default: 0,
        },
    },
    { timestamps: true }
);

const Order = mongoose.model("Order", orderSchema);

export default Order;