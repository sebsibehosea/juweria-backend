import express from "express";
import db from "../db.js";
import {
    authMiddleware,
    requireRole
} from "../middleware/auth.js";

const router = express.Router();

async function ensureTable() {
    await db.query(
        `CREATE TABLE IF NOT EXISTS hygiene_distributions (
            id SERIAL PRIMARY KEY,
            location TEXT NOT NULL,
            beneficiary_count INTEGER NOT NULL,
            package_type TEXT,
            notes TEXT,
            created_at TIMESTAMP DEFAULT now()
        )`
    );
}

/**
 * @swagger
 * /api/hygiene:
 *   get:
 *     tags: [Hygiene]
 *     summary: List hygiene distributions
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Array of hygiene distribution records
 *       401:
 *         description: Unauthorized
 */
// List hygiene distributions
router.get("/", authMiddleware, async (req, res) => {
    try {
        await ensureTable();
        const result = await db.query(
            `SELECT id,
                    location,
                    beneficiary_count,
                    package_type,
                    notes,
                    created_at
             FROM hygiene_distributions
             ORDER BY id DESC`
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({
            message: "Error fetching hygiene distributions"
        });
    }
});

/**
 * @swagger
 * /api/hygiene:
 *   post:
 *     tags: [Hygiene]
 *     summary: Create a hygiene distribution record
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [location, beneficiary_count]
 *             properties:
 *               location:
 *                 type: string
 *               beneficiary_count:
 *                 type: integer
 *               package_type:
 *                 type: string
 *               notes:
 *                 type: string
 *     responses:
 *       200:
 *         description: Distribution recorded
 *       400:
 *         description: Missing required fields
 *       401:
 *         description: Unauthorized
 */
// Create hygiene package distribution record
router.post("/", authMiddleware, requireRole("admin", "volunteer"), async (req, res) => {
    const {
        location,
        beneficiary_count,
        package_type,
        notes
    } = req.body;
    if (!location || !beneficiary_count) {
        return res.status(400).json({
            message: "Location and beneficiary count are required."
        });
    }
    try {
        await ensureTable();
        await db.query(
            `INSERT INTO hygiene_distributions (location, beneficiary_count, package_type, notes)
             VALUES ($1, $2, $3, $4)`, [location, beneficiary_count, package_type || null, notes || null]
        );
        res.json({
            message: "Hygiene distribution recorded"
        });
    } catch (err) {
        res.status(500).json({
            message: "Error creating hygiene record"
        });
    }
});

export default router;