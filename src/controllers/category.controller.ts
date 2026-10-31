import { Request, Response } from "express";
import { Category } from "../models/category.model";
import mongoose from "mongoose";

export const createCategory = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const { name, slug, description, parentCategory } = req.body;

    const category = await Category.create({
      name,
      slug,
      description,
      parentCategory: parentCategory || null,
    });

    res.status(201).json({
      success: true,
      data: category,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to create category",
      error,
    });
  }
};

export const deleteCategory = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    // 1. Extract the ID from the URL path parameters
    const { id } = req.params;

    // 2. Perform the deletion query
    const result = await Category.deleteOne({ _id: id });

    // 3. Check if a document was actually deleted
    if (result.deletedCount === 0) {
      res.status(404).json({
        success: false,
        message: "Category not found",
      });
      return;
    }

    // 4. Return success response
    res.status(200).json({
      success: true,
      message: "Category deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to delete category",
      error: error instanceof Error ? error.message : error,
    });
  }
};

export const updateCategory = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const id = req.params.id;

    // 1. Validate category ID
    if (typeof id !== "string") {
      res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });
      return;
    }

    const { name, slug, description, parentCategory, isActive } = req.body;

    // 2. Check whether the category exists
    const existingCategory = await Category.findById(id);

    if (!existingCategory) {
      res.status(404).json({
        success: false,
        message: "Category not found",
      });
      return;
    }

    // 3. Build an update object using only allowed fields
    const updates: Record<string, unknown> = {};

    if (name !== undefined) updates.name = name;
    if (slug !== undefined) updates.slug = slug;
    if (description !== undefined) updates.description = description;
    if (isActive !== undefined) updates.isActive = isActive;

    if (parentCategory !== undefined) {
      // null means move the category to the root level
      if (parentCategory === null) {
        updates.parentCategory = null;
      } else {
        if (
          typeof parentCategory !== "string" ||
          !mongoose.isValidObjectId(parentCategory)
        ) {
          res.status(400).json({
            success: false,
            message: "Invalid parent category ID",
          });
          return;
        }

        const proposedParentId = parentCategory.toLowerCase();

        // 4. Prevent a category from being its own parent
        if (proposedParentId === id.toLowerCase()) {
          res.status(400).json({
            success: false,
            message: "A category cannot be its own parent",
          });
          return;
        }

        // 5. Verify the proposed parent exists
        const proposedParent = await Category.findById(proposedParentId)
          .select("_id")
          .lean();

        if (!proposedParent) {
          res.status(400).json({
            success: false,
            message: "Parent category not found",
          });
          return;
        }

        // 6. Walk up the proposed parent's ancestor chain
        const visited = new Set<string>();
        let currentId: string | null = proposedParentId;

        while (currentId) {
          if (currentId === id.toLowerCase()) {
            res.status(400).json({
              success: false,
              message: "Cannot select a descendant as the parent category",
            });
            return;
          }

          // Protect against an already-corrupted hierarchy
          if (visited.has(currentId)) {
            res.status(400).json({
              success: false,
              message: "The existing category hierarchy contains a cycle",
            });
            return;
          }

          visited.add(currentId);

          const ancestor: {
            parentCategory?: mongoose.Types.ObjectId | null;
          } | null = await Category.findById(currentId)
            .select("parentCategory")
            .lean();

          if (!ancestor) {
            res.status(400).json({
              success: false,
              message: "Invalid category hierarchy",
            });
            return;
          }

          currentId = ancestor.parentCategory
            ? ancestor.parentCategory.toString()
            : null;
        }

        updates.parentCategory = proposedParentId;
      }
    }

    // 7. Reject requests containing no updateable fields
    if (Object.keys(updates).length === 0) {
      res.status(400).json({
        success: false,
        message: "Provide at least one field to update",
      });
      return;
    }

    // 8. Update the category and run schema validators
    const updatedCategory = await Category.findByIdAndUpdate(
      id,
      { $set: updates },
      {
        new: true,
        runValidators: true,
      },
    );

    if (!updatedCategory) {
      res.status(404).json({
        success: false,
        message: "Category not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Category updated successfully",
      data: updatedCategory,
    });
  } catch (error: unknown) {
    // Duplicate unique slug
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      res.status(409).json({
        success: false,
        message: "A category with this slug already exists",
      });
      return;
    }

    if (error instanceof mongoose.Error.ValidationError) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
      return;
    }

    console.error("Failed to update category:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update category",
    });
  }
};

export const getCategories = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const categories = await Category.find()
      .populate("parentCategory", "name slug")
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({
      success: true,
      count: categories.length,
      data: categories,
    });
  } catch (error) {
    console.error("Failed to fetch categories:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch categories",
    });
  }
};

export const getCategoriesById = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const id = req.params.id;
    const category = await Category.findById(id)
      .populate("parentCategory")
      .sort({ createdAt: -1 })
      .lean();

    if (!category) {
      res.status(404).json({
        success: false,
        message: "Category not found",
      });
      return;
    }

    res.status(200).json({
      data: category,
    });
  } catch (error) {
    console.error("Failed to fetch category:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch category",
    });
  }
};

export const getCategoryOptions = async (
  req: Request<{ id?: string }>,
  res: Response,
): Promise<void> => {
  try {
    const { id } = req.params;

    // Fetch all active categories if no ID is provided
    if (!id) {
      const categories = await Category.find({
        isActive: true,
      })
        .select("_id name")
        .sort({ name: 1 })
        .lean();

      res.status(200).json({
        success: true,
        data: categories,
      });

      return;
    }

    // Validate the passed category ID
    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });
      return;
    }

    const categoryId = id.toLowerCase();

    // Fetch categories to identify descendants
    const categories = await Category.find()
      .select("_id name parentCategory isActive")
      .lean();

    const categoryExists = categories.some(
      (category) => category._id.toString() === categoryId,
    );

    if (!categoryExists) {
      res.status(404).json({
        success: false,
        message: "Category not found",
      });
      return;
    }

    // Map each parent ID to its child IDs
    const childrenMap = new Map<string, string[]>();

    for (const category of categories) {
      if (!category.parentCategory) continue;

      const parentId = category.parentCategory.toString();
      const childId = category._id.toString();

      const children = childrenMap.get(parentId) ?? [];
      children.push(childId);
      childrenMap.set(parentId, children);
    }

    // Find the current category and all descendants
    const excludedIds = new Set<string>([categoryId]);
    const stack = [categoryId];

    while (stack.length > 0) {
      const currentId = stack.pop()!;

      for (const childId of childrenMap.get(currentId) ?? []) {
        if (excludedIds.has(childId)) continue;

        excludedIds.add(childId);
        stack.push(childId);
      }
    }

    // Return eligible active parent categories
    const options = categories
      .filter(
        (category) =>
          category.isActive && !excludedIds.has(category._id.toString()),
      )
      .map(({ _id, name }) => ({ _id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));

    res.status(200).json({
      success: true,
      data: options,
    });
  } catch (error) {
    console.error("Failed to fetch category options:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch category options",
    });
  }
};
