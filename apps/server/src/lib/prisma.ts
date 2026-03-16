import { PrismaClient } from "@prisma/client";
import { logger } from "./logger.js";

export const prisma = new PrismaClient({
  log: [
    { emit: "event", level: "error" },
    { emit: "event", level: "warn" },
  ],
});

prisma.$on("error", (e) => {
  logger.error({ event: "prisma.error", message: e.message }, "Prisma error");
});

prisma.$on("warn", (e) => {
  logger.warn({ event: "prisma.warn", message: e.message }, "Prisma warning");
});
