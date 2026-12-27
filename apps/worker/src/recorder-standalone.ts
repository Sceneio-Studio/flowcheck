import { buildRecorderService } from "./recorder-service.js";

const token = process.env.WORKER_INTERNAL_TOKEN;
if (!token) throw new Error("WORKER_INTERNAL_TOKEN is required");
const app = await buildRecorderService({ token, allowPrivate: process.env.ALLOW_PRIVATE_TARGETS === "true" });
await app.listen({ host: process.env.HOST ?? "0.0.0.0", port: Number(process.env.WORKER_PORT ?? 3002) });
