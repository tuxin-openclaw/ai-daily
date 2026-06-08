import "dotenv/config";
import cron from "node-cron";
import { collectAll } from "./collect.js";

console.log("[collector] worker started, schedule: every 30 minutes");

cron.schedule("*/30 * * * *", () => {
  void collectAll();
});
