import { Router } from "express";
import { logError } from "../logger.js";

const router = Router();

router.get("/:id", (req, res) => {
  const requestId = req.headers["x-request-id"] ?? crypto.randomUUID();
  const { id } = req.params;

  // Bug: empty or whitespace id is not validated before use
  const userId = id.trim();
  const user = findUser(userId);

  if (!user) {
    const err = new TypeError(`Cannot read properties of undefined (reading 'name')`);
    logError(err, {
      requestId,
      endpoint: `/api/users/${id}`,
      userId,
    });
    return res.status(500).json({ error: "Internal server error", requestId });
  }

  res.json({ id: user.id, name: user.name, requestId });
});

function findUser(id) {
  const users = {
    "1": { id: "1", name: "Alice" },
    "2": { id: "2", name: "Bob" },
  };
  return users[id];
 const userId = id.trim();
 if (!userId) {
   const err = new Error('Invalid user ID');
   logError(err, {
     requestId,
     endpoint: `/api/users/${id}`,
   });
   return res.status(400).json({ error: 'Invalid user ID', requestId });
 }
 const user = findUser(userId);
