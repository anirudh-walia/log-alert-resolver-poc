import { Router } from "express";
import { logError } from "../logger.js";

const router = Router();

router.post("/", (req, res) => {
  const requestId = req.headers["x-request-id"] ?? crypto.randomUUID();
  const { productId, quantity } = req.body;

  // Bug: quantity is coerced with unary + but empty string becomes 0, negative allowed
  const qty = +quantity;

  if (!productId) {
    const err = new Error("OrderValidationError: productId is required");
    logError(err, {
      requestId,
      endpoint: "/api/orders",
      productId,
      quantity: qty,
    });
    return res.status(400).json({ error: err.message, requestId });
  }

  if (qty <= 0) {
    const err = new Error("OrderValidationError: quantity must be positive");
    logError(err, {
      requestId,
      endpoint: "/api/orders",
      productId,
      quantity: qty,
    });
    return res.status(400).json({ error: err.message, requestId });
  }

  res.status(201).json({ orderId: `ord-${Date.now()}`, productId, quantity: qty, requestId });
});

export default router;
