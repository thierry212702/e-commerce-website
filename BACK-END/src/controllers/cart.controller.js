import User from "../models/user.model.js";
import Product from "../models/product.model.js";

export const addToCart = async (req, res) => {
    try {
        const { productId, quantity = 1 } = req.body;
        const userId = req.user._id;

        const product = await Product.findById(productId);
        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        if (product.stock < quantity) {
            return res.status(400).json({
                message: `Only ${product.stock} items available in stock`
            });
        }

        const user = await User.findById(userId);

        // Check if product already in cart
        const existingItemIndex = user.cart.findIndex(
            item => item.product.toString() === productId
        );

        if (existingItemIndex > -1) {
            // Update quantity
            const newQuantity = user.cart[existingItemIndex].quantity + quantity;

            if (product.stock < newQuantity) {
                return res.status(400).json({
                    message: `Cannot add more. Only ${product.stock} available total`
                });
            }

            user.cart[existingItemIndex].quantity = newQuantity;
        } else {
            // Add new item
            user.cart.push({
                product: productId,
                quantity,
                selected: true,
            });
        }

        await user.save();

        const populatedUser = await User.findById(userId)
            .populate("cart.product", "name price discountPrice images stock")
            .select("cart");

        res.status(200).json({
            message: "Product added to cart",
            cart: populatedUser.cart,
        });
    } catch (error) {
        console.log("Error in addToCart:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getCart = async (req, res) => {
    try {
        const userId = req.user._id;

        const user = await User.findById(userId)
            .populate("cart.product", "name price discountPrice images stock seller")
            .select("cart");

        // Calculate totals
        let subtotal = 0;
        let totalItems = 0;

        user.cart.forEach(item => {
            if (item.selected) {
                const price = item.product.discountPrice || item.product.price;
                subtotal += price * item.quantity;
                totalItems += item.quantity;
            }
        });

        res.status(200).json({
            cart: user.cart,
            subtotal: subtotal.toFixed(2),
            totalItems,
        });
    } catch (error) {
        console.log("Error in getCart:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const updateCartItem = async (req, res) => {
    try {
        const { itemId } = req.params;
        const { quantity, selected } = req.body;
        const userId = req.user._id;

        const user = await User.findById(userId);
        const cartItem = user.cart.id(itemId);

        if (!cartItem) {
            return res.status(404).json({ message: "Cart item not found" });
        }

        // Update quantity if provided
        if (quantity !== undefined) {
            const product = await Product.findById(cartItem.product);

            if (quantity > product.stock) {
                return res.status(400).json({
                    message: `Only ${product.stock} items available`
                });
            }

            cartItem.quantity = quantity;
        }

        // Update selected status if provided
        if (selected !== undefined) {
            cartItem.selected = selected;
        }

        await user.save();

        const populatedUser = await User.findById(userId)
            .populate("cart.product", "name price discountPrice images stock")
            .select("cart");

        res.status(200).json({
            message: "Cart updated",
            cart: populatedUser.cart,
        });
    } catch (error) {
        console.log("Error in updateCartItem:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const removeFromCart = async (req, res) => {
    try {
        const { itemId } = req.params;
        const userId = req.user._id;

        const user = await User.findById(userId);
        user.cart.pull(itemId);
        await user.save();

        const populatedUser = await User.findById(userId)
            .populate("cart.product", "name price discountPrice images stock")
            .select("cart");

        res.status(200).json({
            message: "Item removed from cart",
            cart: populatedUser.cart,
        });
    } catch (error) {
        console.log("Error in removeFromCart:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const clearCart = async (req, res) => {
    try {
        const userId = req.user._id;

        await User.findByIdAndUpdate(userId, { cart: [] });

        res.status(200).json({ message: "Cart cleared successfully" });
    } catch (error) {
        console.log("Error in clearCart:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};