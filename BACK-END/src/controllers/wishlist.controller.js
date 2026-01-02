import User from "../models/user.model.js";
import Product from "../models/product.model.js";

export const addToWishlist = async (req, res) => {
    try {
        const { productId } = req.body;
        const userId = req.user._id;

        const product = await Product.findById(productId);
        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        const user = await User.findById(userId);

        // Check if already in wishlist
        if (user.wishlist.includes(productId)) {
            return res.status(400).json({ message: "Product already in wishlist" });
        }

        user.wishlist.push(productId);
        await user.save();

        const populatedUser = await User.findById(userId)
            .populate("wishlist", "name price discountPrice images")
            .select("wishlist");

        res.status(200).json({
            message: "Added to wishlist",
            wishlist: populatedUser.wishlist,
        });
    } catch (error) {
        console.log("Error in addToWishlist:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getWishlist = async (req, res) => {
    try {
        const userId = req.user._id;

        const user = await User.findById(userId)
            .populate("wishlist", "name price discountPrice images category stock")
            .select("wishlist");

        res.status(200).json(user.wishlist);
    } catch (error) {
        console.log("Error in getWishlist:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const removeFromWishlist = async (req, res) => {
    try {
        const { productId } = req.params;
        const userId = req.user._id;

        await User.findByIdAndUpdate(
            userId,
            { $pull: { wishlist: productId } }
        );

        const user = await User.findById(userId)
            .populate("wishlist", "name price discountPrice images")
            .select("wishlist");

        res.status(200).json({
            message: "Removed from wishlist",
            wishlist: user.wishlist,
        });
    } catch (error) {
        console.log("Error in removeFromWishlist:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const moveToCart = async (req, res) => {
    try {
        const { productId } = req.body;
        const userId = req.user._id;

        const user = await User.findById(userId);

        // Remove from wishlist
        user.wishlist.pull(productId);

        // Add to cart
        const existingCartItem = user.cart.find(item =>
            item.product.toString() === productId
        );

        if (existingCartItem) {
            existingCartItem.quantity += 1;
        } else {
            user.cart.push({
                product: productId,
                quantity: 1,
                selected: true,
            });
        }

        await user.save();

        const populatedUser = await User.findById(userId)
            .populate("wishlist", "name price discountPrice images")
            .populate("cart.product", "name price discountPrice images stock")
            .select("wishlist cart");

        res.status(200).json({
            message: "Moved to cart",
            wishlist: populatedUser.wishlist,
            cart: populatedUser.cart,
        });
    } catch (error) {
        console.log("Error in moveToCart:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};