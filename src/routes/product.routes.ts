import { Router } from "express";
import {
  createProduct,
  getProducts,
  deleteProduct,
  getProductById,
  updateProduct,
} from "../controllers/product.controller";
import { authenticate } from "../middlewares/auth.middleware";

const router = Router();

router.use(authenticate);

router.get("/", getProducts);
router.post("/", createProduct);
router.patch("/:id", updateProduct);
router.get("/:id", getProductById);
router.delete("/:id", deleteProduct);

export default router;
