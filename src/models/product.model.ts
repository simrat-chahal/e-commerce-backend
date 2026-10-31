import mongoose, { HydratedDocument, Schema, Types } from "mongoose";
import { mongooseLeanVirtuals } from "mongoose-lean-virtuals";

export type ProductType = "simple" | "variable";

export interface IVariantAttribute {
  name: string;
  value: string;
}

export interface IProductVariant {
  sku: string;
  price: number;
  compareAtPrice?: number;
  stock: number;
  attributes: IVariantAttribute[];
  images: string[];
  isActive: boolean;
}

export interface IProduct {
  name: string;
  slug: string;
  description: string;
  brand?: string;
  category: Types.ObjectId;
  productType: ProductType;
  images: string[];
  variants: IProductVariant[];
  tags: string[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const variantAttributeSchema = new Schema<IVariantAttribute>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },

    value: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false },
);

const variantSchema = new Schema<IProductVariant>(
  {
    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isFinite,
        message: "Price must be a finite number",
      },
    },

    compareAtPrice: {
      type: Number,
      min: 0,
      validate: {
        validator: function (value: number | undefined) {
          const doc = this as IProductVariant;
          return value == null || value > doc.price;
        },
        message: "Compare-at price must be greater than selling price",
      },
    },

    stock: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: "Stock must be a non-negative integer",
      },
    },

    attributes: {
      type: [variantAttributeSchema],
      default: [],
    },

    images: {
      type: [String],
      default: [],
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    _id: true,
  },
);

variantSchema.virtual("discountPercentage").get(function () {
  const { price, compareAtPrice } = this;

  if (compareAtPrice == null || compareAtPrice <= price) {
    return 0;
  }

  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
});

variantSchema.set("toJSON", { virtuals: true });
variantSchema.set("toObject", { virtuals: true });

const productSchema = new Schema<IProduct>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    brand: {
      type: String,
      trim: true,
    },

    category: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },

    productType: {
      type: String,
      enum: ["simple", "variable"],
      required: true,
    },

    images: {
      type: [String],
      default: [],
    },

    variants: {
      type: [variantSchema],
      required: true,
      default: undefined,
    },

    tags: {
      type: [String],
      default: [],
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
    },
    toObject: {
      virtuals: true,
    },
  },
);

productSchema.plugin(mongooseLeanVirtuals);

export type ProductDocument = HydratedDocument<IProduct>;

// Validate the relationship between product type and variants.
productSchema.pre("validate", function (this: ProductDocument) {
  const variants = this.variants ?? [];

  if (this.productType === "simple" && variants.length !== 1) {
    this.invalidate(
      "variants",
      "A simple product must have exactly one variant.",
    );
  }

  if (this.productType === "variable" && variants.length < 2) {
    this.invalidate(
      "variants",
      "A variable product must have at least two variants.",
    );
  }

  const skus = new Set<string>();
  const combinations = new Set<string>();

  for (const variant of variants) {
    const sku = variant.sku?.trim().toUpperCase();

    if (sku && skus.has(sku)) {
      this.invalidate(
        "variants",
        `Duplicate SKU "${sku}" within this product.`,
      );
    }

    if (sku) {
      skus.add(sku);
    }

    const attributeNames = variant.attributes.map((attribute) =>
      attribute.name.trim().toLowerCase(),
    );

    if (new Set(attributeNames).size !== attributeNames.length) {
      this.invalidate(
        "variants",
        `Variant "${sku}" has duplicate attribute names.`,
      );
    }

    if (attributeNames.length > 0) {
      const combination = JSON.stringify(
        variant.attributes
          .map((attribute) => ({
            name: attribute.name.trim().toLowerCase(),
            value: attribute.value.trim().toLowerCase(),
          }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );

      if (combinations.has(combination)) {
        this.invalidate(
          "variants",
          `Duplicate attribute combination in variant "${sku}".`,
        );
      }

      combinations.add(combination);
    }
  }

  for (const variant of variants) {
    if (
      variant.compareAtPrice != null &&
      variant.compareAtPrice < variant.price
    ) {
      this.invalidate(
        "variants",
        `Compare-at price must be greater than or equal to the selling price for SKU "${variant.sku}".`,
      );
    }
  }
});

// Indexes
productSchema.index({ slug: 1 }, { unique: true });

productSchema.index({
  category: 1,
  isActive: 1,
});

productSchema.index({
  brand: 1,
  isActive: 1,
});

// Enforce SKU uniqueness across different product documents.
// Duplicate SKUs within one product are checked by the hook above.
productSchema.index({ "variants.sku": 1 }, { unique: true });

productSchema.index({ tags: 1 });

const Product =
  mongoose.models.Product || mongoose.model<IProduct>("Product", productSchema);

export default Product;
