import express from "express";
import db from "../db.js";
import {
    authMiddleware
} from "../middleware/auth.js";

const router = express.Router();

/**
 * @swagger
 * /api/activities:
 *   get:
 *     tags: [Activities]
 *     summary: List all activities
 *     responses:
 *       200:
 *         description: Array of activities
 *       500:
 *         description: Server error
 */
// Get all activities (public)
router.get("/", async (req, res) => {
    try {
        const result = await db.query(
            `SELECT id,
                    slug,
                    title,
                    description,
                    category,
                    parent_category AS "parentCategory",
                    meta,
                    created_at
             FROM activities
             ORDER BY id DESC`
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({
            message: "Error fetching activities"
        });
    }
});

/**
 * @swagger
 * /api/activities:
 *   post:
 *     tags: [Activities]
 *     summary: Create a new activity
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title, description]
 *             properties:
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               date:
 *                 type: string
 *                 format: date
 *               parentCategory:
 *                 type: string
 *               category:
 *                 type: string
 *     responses:
 *       200:
 *         description: Activity added successfully
 *       400:
 *         description: Missing required fields
 *       401:
 *         description: Unauthorized
 */
// Add new activity (admin/volunteer or sub-entry with parentCategory if user is authed)
router.post("/", authMiddleware, async (req, res) => {
    const {
        title,
        description,
        date,
        parentCategory,
        category
    } = req.body;
    if (!title || !description) {
        return res.status(400).json({
            message: "Title and description are required."
        });
    }
    try {
        const meta = date ? {
            date
        } : null;
        const parentValue = parentCategory || null;
        const categoryValue = category || parentValue;
        await db.query(
            `INSERT INTO activities (title, description, category, parent_category, meta)
             VALUES ($1, $2, $3, $4, $5)`, [
                title,
                description,
                categoryValue,
                parentValue,
                meta ? JSON.stringify(meta) : null,
            ]
        );
        res.json({
            message: "Activity added successfully"
        });
    } catch (err) {
        res.status(500).json({
            message: "Error adding activity"
        });
    }
});
/**
 * @swagger
 * /api/activities/{id}:
 *   delete:
 *     tags: [Activities]
 *     summary: Delete an activity by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Activity deleted
 *       401:
 *         description: Unauthorized
 */
// Delete an activity by ID (auth required)
router.delete("/:id", authMiddleware, async (req, res) => {
    try {
        await db.query("DELETE FROM activities WHERE id = $1", [req.params.id]);
        res.json({
            message: "Deleted."
        });
    } catch (err) {
        res.status(500).json({
            message: "Error deleting activity"
        });
    }
});

export default router;