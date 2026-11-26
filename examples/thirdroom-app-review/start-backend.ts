// Disposable in-memory account for local UI testing; no production account or data.
import bcrypt from "../../server/node_modules/bcrypt/bcrypt.js";
import { createUser } from "../../server/models/User";
process.env.HOST = "127.0.0.1";
process.env.PORT = "3001";
createUser("review-player", await bcrypt.hash("thirdroom-local-review-only", 10));
await import("../../server/index.ts");
