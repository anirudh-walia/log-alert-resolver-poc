import express from "express";
import usersRouter from "./routes/users.js";
import ordersRouter from "./routes/orders.js";

const app = express();
const port = process.env.PORT ?? 3000;

app.use(express.json());
app.use("/api/users", usersRouter);
app.use("/api/orders", ordersRouter);

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "demo-app" });
});

app.listen(port, () => {
  console.log(JSON.stringify({ level: "INFO", service: "demo-app", message: `Listening on ${port}` }));
});
