import mongoose, { HydratedDocument, Schema, Types } from "mongoose";

export interface ICartItem {
  product: Types.ObjectId;
  variant: Types.ObjectId;
  quantity: number;
}

export interface ICart {
  user?: Types.ObjectId;
  guestTokenHash?: string;
  items: ICartItem[];
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const cartItemSchema = new Schema<ICartItem>(
  {
    product: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    variant: {
      type: Schema.Types.ObjectId,
      required: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: "Quantity must be a positive integer.",
      },
    },
  },
  {
    _id: true,
  },
);

const cartSchema = new Schema<ICart>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },

    guestTokenHash: {
      type: String,
      select: false,
    },

    items: {
      type: [cartItemSchema],
      default: [],
    },

    expiresAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  },
);

// A cart must belong to exactly one owner.
cartSchema.pre("validate", function () {
  const hasUser = this.user != null;
  const hasGuestToken = !!this.guestTokenHash;

  if (hasUser === hasGuestToken) {
    this.invalidate("user", "A cart must belong to either a user or a guest.");
  }

  if (hasGuestToken && !this.expiresAt) {
    this.invalidate("expiresAt", "Guest carts must have an expiration date.");
  }

  if (hasUser && this.expiresAt) {
    this.invalidate(
      "expiresAt",
      "Authenticated carts must not expire automatically.",
    );
  }
});

// One cart per authenticated user.
cartSchema.index(
  { user: 1 },
  {
    unique: true,
    partialFilterExpression: {
      user: { $type: "objectId" },
    },
  },
);

// One cart per guest token.
cartSchema.index(
  { guestTokenHash: 1 },
  {
    unique: true,
    partialFilterExpression: {
      guestTokenHash: { $type: "string" },
    },
  },
);

// Automatically delete expired guest carts.
cartSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type CartDocument = HydratedDocument<ICart>;

const Cart = mongoose.models.Cart || mongoose.model<ICart>("Cart", cartSchema);

export default Cart;
