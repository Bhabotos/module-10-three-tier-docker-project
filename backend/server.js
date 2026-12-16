
const express = require("express");
const mysql = require("mysql2/promise");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// Database Connection Pool
const db = mysql.createPool({
    host: process.env.DB_HOST || "database",
    user: process.env.DB_USER || "appuser",
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || "taskdb",

    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,

    // MySQL 8.4 authentication support for local Docker lab
    allowPublicKeyRetrieval: true
});

// Home Route
app.get("/", (req, res) => {
    res.json({
        application: "Three-Tier Task Management",
        status: "Running",
        version: "1.0.0"
    });
});

// Health Check API
app.get("/api/health", async (req, res) => {
    try {
        await db.query("SELECT 1");

        res.status(200).json({
            status: "healthy",
            database: "connected"
        });

    } catch (error) {
        console.error("Database Health Check Error:", error.message);

        res.status(503).json({
            status: "unhealthy",
            database: "disconnected"
        });
    }
});

// Get All Tasks
app.get("/api/tasks", async (req, res) => {
    try {
        const [tasks] = await db.query(
            "SELECT * FROM tasks ORDER BY id DESC"
        );

        res.status(200).json({
            success: true,
            count: tasks.length,
            tasks: tasks
        });

    } catch (error) {
        console.error("Fetch Tasks Error:", error.message);

        res.status(500).json({
            success: false,
            error: "Unable to fetch tasks"
        });
    }
});

// Get Single Task
app.get("/api/tasks/:id", async (req, res) => {
    try {
        const [tasks] = await db.query(
            "SELECT * FROM tasks WHERE id = ?",
            [req.params.id]
        );

        if (tasks.length === 0) {
            return res.status(404).json({
                success: false,
                error: "Task not found"
            });
        }

        res.status(200).json({
            success: true,
            task: tasks[0]
        });

    } catch (error) {
        console.error("Get Task Error:", error.message);

        res.status(500).json({
            success: false,
            error: "Unable to get task"
        });
    }
});

// Create New Task
app.post("/api/tasks", async (req, res) => {
    try {
        const { title } = req.body;

        if (typeof title !== "string" || !title.trim()) {
            return res.status(400).json({
                success: false,
                error: "Task title is required"
            });
        }

        const [result] = await db.query(
            "INSERT INTO tasks (title) VALUES (?)",
            [title.trim()]
        );

        res.status(201).json({
            success: true,
            message: "Task created successfully",
            id: result.insertId,
            title: title.trim()
        });

    } catch (error) {
        console.error("Create Task Error:", error.message);

        res.status(500).json({
            success: false,
            error: "Unable to create task"
        });
    }
});

// Update Existing Task
app.put("/api/tasks/:id", async (req, res) => {
    try {
        const { title } = req.body;

        if (typeof title !== "string" || !title.trim()) {
            return res.status(400).json({
                success: false,
                error: "Valid task title is required"
            });
        }

        const [result] = await db.query(
            "UPDATE tasks SET title = ? WHERE id = ?",
            [title.trim(), req.params.id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                error: "Task not found"
            });
        }

        res.status(200).json({
            success: true,
            message: "Task updated successfully",
            id: req.params.id,
            title: title.trim()
        });

    } catch (error) {
        console.error("Update Task Error:", error.message);

        res.status(500).json({
            success: false,
            error: "Unable to update task"
        });
    }
});

// Delete Task
app.delete("/api/tasks/:id", async (req, res) => {
    try {
        const [result] = await db.query(
            "DELETE FROM tasks WHERE id = ?",
            [req.params.id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                error: "Task not found"
            });
        }

        res.status(200).json({
            success: true,
            message: "Task deleted successfully"
        });

    } catch (error) {
        console.error("Delete Task Error:", error.message);

        res.status(500).json({
            success: false,
            error: "Unable to delete task"
        });
    }
});

// Start Backend Server
app.listen(PORT, "0.0.0.0", () => {
    console.log(`Backend running on port ${PORT}`);
});

// Graceful Shutdown
process.on("SIGTERM", async () => {
    console.log("Closing database connections...");

    await db.end();

    process.exit(0);
});
