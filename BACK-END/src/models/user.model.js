import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
    {
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
        },
        fullName: {
            type: String,
            required: true,
            trim: true,
        },
        password: {
            type: String,
            required: true,
            minlength: 8,
        },
        profilePic: {
            type: String,
            default: "",
        },
        phone: {
            type: String,
            default: "",
        },
        address: {
            street: String,
            city: String,
            state: String,
            country: String,
            zipCode: String,
        },
        role: {
            type: String,
            enum: ["user", "admin", "seller"],
            default: "user",
        },
        wishlist: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
        }],
        cart: [{
            product: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Product",
            },
            quantity: {
                type: Number,
                default: 1,
                min: 1,
            },
            selected: {
                type: Boolean,
                default: true,
            }
        }],
        orders: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: "Order",
        }],
        isVerified: {
            type: Boolean,
            default: false,
        },
        verificationToken: String,
        resetPasswordToken: String,
        resetPasswordExpires: Date,
    },
    { timestamps: true }
);

const User = mongoose.model("User", userSchema);

export default User;