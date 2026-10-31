import { Router } from "express";
import {
  createCategory,
  deleteCategory,
  getCategories,
  getCategoriesById,
  getCategoryOptions,
  updateCategory,
} from "../controllers/category.controller";

const router = Router();

router.post("/", createCategory);
router.get("/options/:id", getCategoryOptions);
router.patch("/:id", updateCategory);
router.get("/", getCategories);
router.get("/:id", getCategoriesById);
router.delete("/:id", deleteCategory);

export default router;
