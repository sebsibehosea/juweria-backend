import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import db from "../db.js";
import {
    authMiddleware
} from "../middleware/auth.js";

const router = express.Router();

// Helper for safe error handling
const safeError = (err) => {
    if (!err) return "";
    return err.message || String(err);
};

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Register a new user account
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, password]
 *             properties:
 *               name:
 *                 type: string
 *               email:
 *                 type: string
 *                 format: email
 *               password:
 *                 type: string
 *               role:
 *                 type: string
 *                 description: Optional user role (defaults to beneficiary)
 *     responses:
 *       200:
 *         description: User registered successfully
 *       400:
 *         description: Missing required fields
 *       409:
 *         description: Email already in use
 */
// ✅ REGISTER
router.post("/register", async (req, res) => {
    try {
        const {
            name,
            email,
            password,
            role
        } = req.body;

        if (!name || !email || !password) {
            return res
                .status(400)
                .json({
                    success: false,
                    message: "Name, email, and password are required."
                });
        }

        const hashed = await bcrypt.hash(password, 10);

        await db.query(
            `INSERT INTO users (name, email, password_hash, role)
             VALUES ($1, $2, $3, $4)`, [name, email, hashed, role || "beneficiary"]
        );

        res.json({
            success: true,
            message: "User registered successfully.",
        });
    } catch (err) {
        console.error("Registration error:", err);

        if (err && err.code === "23505") {
            return res.status(409).json({
                success: false,
                message: "Email already in use.",
            });
        }

        const isDev = process.env.NODE_ENV !== "production";
        res.status(500).json({
            success: false,
            message: "Error registering user.",
            detail: isDev ? safeError(err) : undefined,
        });
    }
});

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Authenticate a user and issue a JWT
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               password:
 *                 type: string
 *     responses:
 *       200:
 *         description: Login successful
 *       400:
 *         description: Missing credentials
 *       401:
 *         description: Invalid credentials
 *       404:
 *         description: User not found
 */
// ✅ LOGIN
router.post("/login", async (req, res) => {
    console.log("Login attempt received:", req.body);
    const {
        email,
        password
    } = req.body;
    try {
        if (!email || !password)
            return res
                .status(400)
                .json({
                    success: false,
                    message: "Email and password are required."
                });

        const result = await db.query(`SELECT * FROM users WHERE LOWER(email) = LOWER($1)`, [
            email,
        ]);

        if (result.rows.length === 0)
            return res.status(404).json({
                success: false,
                message: "User not found."
            });

        const user = result.rows[0];
        const storedHash = user.password_hash || user.password;
        const isMatch = await bcrypt.compare(password, storedHash);

        if (!isMatch)
            return res.status(401).json({
                success: false,
                message: "Invalid password."
            });

        const token = jwt.sign({
                id: user.id,
                role: user.role
            },
            process.env.JWT_SECRET || "dev-secret", {
                expiresIn: "2h"
            }
        );

        res
            .cookie("token", token, {
                httpOnly: true,
                sameSite: "lax",
                maxAge: 1000 * 60 * 60 * 2, // 2 hours
                // secure: true, // enable if using HTTPS
            })
            .status(200)
            .json({
                success: true,
                message: "Login successful.",
                token,
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: user.role,
                },
            });
    } catch (err) {
        console.error("Login error:", err);
        const isDev = process.env.NODE_ENV !== "production";
        res.status(500).json({
            success: false,
            message: "Error logging in.",
            detail: isDev ? safeError(err) : undefined,
        });
    }
});

/**
 * @swagger
 * /api/auth/profile:
 *   patch:
 *     tags: [Auth]
 *     summary: Update the authenticated user's profile
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               email:
 *                 type: string
 *                 format: email
 *     responses:
 *       200:
 *         description: Profile updated successfully
 *       400:
 *         description: No changes submitted
 *       401:
 *         description: Unauthorized
 *       409:
 *         description: Email already in use
 */
// ✅ UPDATE PROFILE
router.patch("/profile", authMiddleware, async (req, res) => {
    try {
        const {
            name,
            email
        } = req.body;
        if (!name && !email)
            return res.status(400).json({
                success: false,
                message: "No changes submitted."
            });

        if (email) {
            const check = await db.query(
                `SELECT id FROM users WHERE email = $1 AND id <> $2`, [email, req.user.id]
            );
            if (check.rows.length > 0)
                return res.status(409).json({
                    success: false,
                    message: "Email already in use.",
                });
        }

        const fields = [];
        const vals = [];
        if (name) {
            fields.push(`name = $${fields.length + 1}`);
            vals.push(name);
        }
        if (email) {
            fields.push(`email = $${fields.length + 1}`);
            vals.push(email);
        }
        vals.push(req.user.id);

        await db.query(`UPDATE users SET ${fields.join(", ")} WHERE id = $${vals.length}`, vals);

        const updated = await db.query(
            `SELECT id, name, email, role, created_at FROM users WHERE id = $1`, [req.user.id]
        );

        res.json({
            success: true,
            message: "Profile updated.",
            user: updated.rows[0],
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: "Error updating profile.",
            detail: safeError(err),
        });
    }
});

/**
 * @swagger
 * /api/auth/password:
 *   patch:
 *     tags: [Auth]
 *     summary: Change the authenticated user's password
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [currentPassword, newPassword]
 *             properties:
 *               currentPassword:
 *                 type: string
 *               newPassword:
 *                 type: string
 *     responses:
 *       200:
 *         description: Password updated
 *       400:
 *         description: Missing fields
 *       401:
 *         description: Current password incorrect or unauthorized
 */
// ✅ CHANGE PASSWORD
router.patch("/password", authMiddleware, async (req, res) => {
    try {
        const {
            currentPassword,
            newPassword
        } = req.body;
        if (!currentPassword || !newPassword)
            return res
                .status(400)
                .json({
                    success: false,
                    message: "Both current and new password are required."
                });

        const userRes = await db.query(
            `SELECT id, password_hash FROM users WHERE id = $1`, [req.user.id]
        );
        const user = userRes.rows[0];

        const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
        if (!isMatch)
            return res.status(401).json({
                success: false,
                message: "Current password is incorrect.",
            });

        const newHash = await bcrypt.hash(newPassword, 10);
        await db.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [
            newHash,
            req.user.id,
        ]);

        res.json({
            success: true,
            message: "Password updated successfully."
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: "Error updating password.",
            detail: safeError(err),
        });
    }
});

export default router;