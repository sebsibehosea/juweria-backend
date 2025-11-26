import express from "express";
import db from "../db.js";
import {
    authMiddleware,
    requireRole
} from "../middleware/auth.js";

const router = express.Router();

// Ensure table exists lazily
async function ensureTable() {
    await db.query(`CREATE TABLE IF NOT EXISTS resources (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    url TEXT,
    category TEXT,
    created_at TIMESTAMP DEFAULT now()
  )`);
}

/**
 * @swagger
 * /api/resources:
 *   get:
 *     tags: [Resources]
 *     summary: List shared resources
 *     responses:
 *       200:
 *         description: Array of resources
 *       500:
 *         description: Server error
 */
router.get("/", async (_req, res) => {
    try {
        await ensureTable();
        const result = await db.query(`SELECT * FROM resources ORDER BY id DESC`);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({
            message: "Error fetching resources"
        });
    }
});

/**
 * @swagger
 * /api/resources:
 *   post:
 *     tags: [Resources]
 *     summary: Create a shared resource entry
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title]
 *             properties:
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               url:
 *                 type: string
 *               category:
 *                 type: string
 *     responses:
 *       200:
 *         description: Resource added
 *       401:
 *         description: Unauthorized
 */
router.post("/", authMiddleware, requireRole("admin", "volunteer"), async (req, res) => {
    const {
        title,
        description,
        url,
        category
    } = req.body;
    try {
        await ensureTable();
        await db.query(
            `INSERT INTO resources (title, description, url, category) VALUES ($1, $2, $3, $4)`,
            [title, description || null, url || null, category || null]
        );
        res.json({
            message: "Resource added"
        });
    } catch (err) {
        res.status(500).json({
            message: "Error adding resource"
        });
    }
});

export default router;