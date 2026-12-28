"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setupDatabase = setupDatabase;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const pool_1 = require("./pool");
async function setupDatabase() {
    const schemaPath = path_1.default.join(__dirname, "../../db/schema.sql");
    const schema = fs_1.default.readFileSync(schemaPath, "utf8");
    await pool_1.pool.query(schema);
    await pool_1.pool.query(`
    ALTER TABLE narudzbe
    ADD COLUMN IF NOT EXISTS status_kuhinje TEXT NOT NULL DEFAULT 'POSLANO'
  `);
}
