import { Request, Response } from "express";
import mongoose from "mongoose";
import { Category } from "../models/category.model";
import Product from "../models/product.model";

export const getProducts = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const products = await Product.find()
      .populate("category", "name slug")
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({
      success: true,
      count: products.length,
      data: products,
    });
  } catch (error) {
    console.error("Failed to fetch products:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch products",
    });
  }
};

export const getProductById = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const id = req.params.id;
    const product = await Product.findById(id)
      .populate("category", "name slug")
      .sort({ createdAt: -1 })
      .lean({ virtuals: true });

    if (!product) {
      res.status(404).json({
        success: false,
        message: "Product not found",
      });
      return;
    }

    res.status(200).json({
      data: product,
    });
  } catch (error) {
    console.error("Failed to fetch product:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch product",
    });
  }
};

export const createProduct = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const {
      name,
      slug,
      description,
      brand,
      category,
      productType,
      images,
      variants,
      tags,
      isActive,
    } = req.body;

    // 1. Validate required fields
    if (
      !name?.trim() ||
      !slug?.trim() ||
      !description?.trim() ||
      !category ||
      !productType
    ) {
      res.status(400).json({
        success: false,
        message:
          "Name, slug, description, category and productType are required",
      });
      return;
    }

    // 2. Validate category ID
    if (typeof category !== "string" || !mongoose.isValidObjectId(category)) {
      res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });
      return;
    }

    // 3. Validate product type
    if (!["simple", "variable"].includes(productType)) {
      res.status(400).json({
        success: false,
        message: "productType must be simple or variable",
      });
      return;
    }

    // 4. Validate variants
    if (!Array.isArray(variants)) {
      res.status(400).json({
        success: false,
        message: "Variants must be an array",
      });
      return;
    }

    if (productType === "simple" && variants.length !== 1) {
      res.status(400).json({
        success: false,
        message: "A simple product must have exactly one variant",
      });
      return;
    }

    if (productType === "variable" && variants.length < 2) {
      res.status(400).json({
        success: false,
        message: "A variable product must have at least two variants",
      });
      return;
    }

    // 5. Verify that the category exists and is active
    const existingCategory = await Category.findOne({
      _id: category,
      isActive: true,
    })
      .select("_id")
      .lean();

    if (!existingCategory) {
      res.status(400).json({
        success: false,
        message: "Category not found or inactive",
      });
      return;
    }

    // 6. Create product
    const product = await Product.create({
      name,
      slug,
      description,
      brand,
      category,
      productType,
      images,
      variants,
      tags,
      isActive,
    });

    res.status(201).json({
      success: true,
      message: "Product created successfully",
      data: product,
    });
  } catch (error: unknown) {
    // Duplicate slug or SKU
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      res.status(409).json({
        success: false,
        message: "A product slug or SKU already exists",
      });
      return;
    }

    // Mongoose schema validation errors
    if (error instanceof mongoose.Error.ValidationError) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
      return;
    }

    console.error("Failed to create product:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create product",
    });
  }
};

export const updateProduct = async (
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> => {
  try {
    const { id } = req.params;

    // 1. Validate product ID
    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
      return;
    }

    // 2. Find existing product
    const product = await Product.findById(id);

    if (!product) {
      res.status(404).json({
        success: false,
        message: "Product not found",
      });
      return;
    }

    // 3. Validate request body
    const allowedFields = [
      "name",
      "slug",
      "description",
      "brand",
      "category",
      "productType",
      "images",
      "variants",
      "tags",
      "isActive",
    ];

    const updates = Object.keys(req.body);

    if (updates.length === 0) {
      res.status(400).json({
        success: false,
        message: "Provide at least one field to update",
      });
      return;
    }

    const invalidFields = updates.filter(
      (field) => !allowedFields.includes(field),
    );

    if (invalidFields.length > 0) {
      res.status(400).json({
        success: false,
        message: `Invalid fields: ${invalidFields.join(", ")}`,
      });
      return;
    }

    // 4. Validate product type
    const productType = req.body.productType ?? product.productType;

    if (!["simple", "variable"].includes(productType)) {
      res.status(400).json({
        success: false,
        message: "productType must be simple or variable",
      });
      return;
    }

    // 5. Determine the final variants
    const variants =
      req.body.variants !== undefined ? req.body.variants : product.variants;

    if (!Array.isArray(variants)) {
      res.status(400).json({
        success: false,
        message: "Variants must be an array",
      });
      return;
    }

    if (productType === "simple" && variants.length !== 1) {
      res.status(400).json({
        success: false,
        message: "A simple product must have exactly one variant",
      });
      return;
    }

    if (productType === "variable" && variants.length < 2) {
      res.status(400).json({
        success: false,
        message: "A variable product must have at least two variants",
      });
      return;
    }

    // 6. Validate category if provided
    if (req.body.category !== undefined) {
      if (
        typeof req.body.category !== "string" ||
        !mongoose.isValidObjectId(req.body.category)
      ) {
        res.status(400).json({
          success: false,
          message: "Invalid category ID",
        });
        return;
      }

      const categoryExists = await Category.exists({
        _id: req.body.category,
        isActive: true,
      });

      if (!categoryExists) {
        res.status(400).json({
          success: false,
          message: "Category not found or inactive",
        });
        return;
      }
    }

    // 7. Apply only provided fields
    const updateFields = [
      "name",
      "slug",
      "description",
      "brand",
      "category",
      "productType",
      "images",
      "variants",
      "tags",
      "isActive",
    ] as const;

    for (const field of updateFields) {
      if (req.body[field] !== undefined) {
        product.set(field, req.body[field]);
      }
    }

    // 8. Validate and save document
    await product.save();

    // 9. Populate category information
    await product.populate("category", "name slug");

    res.status(200).json({
      success: true,
      message: "Product updated successfully",
      data: product,
    });
  } catch (error: unknown) {
    // Duplicate slug or SKU
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      res.status(409).json({
        success: false,
        message: "Product slug or variant SKU already exists",
      });
      return;
    }

    // Mongoose validation errors
    if (error instanceof mongoose.Error.ValidationError) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
      return;
    }

    console.error("Failed to update product:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update product",
    });
  }
};

export const deleteProduct = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    // 1. Extract the ID from the URL path parameters
    const { id } = req.params;

    // 2. Perform the deletion query
    const result = await Product.deleteOne({ _id: id });

    // 3. Check if a document was actually deleted
    if (result.deletedCount === 0) {
      res.status(404).json({
        success: false,
        message: "Product not found",
      });
      return;
    }

    // 4. Return success response
    res.status(200).json({
      success: true,
      message: "Product deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to delete product",
      error: error instanceof Error ? error.message : error,
    });
  }
};
