
const API = "/api/tasks";

// Load all tasks from Backend
async function loadTasks() {
    try {
        const response = await fetch(API);

        if (!response.ok) {
            throw new Error("API request failed");
        }

        const data = await response.json();

        // Extract tasks array from API response
        const tasks = data.tasks;

        if (!Array.isArray(tasks)) {
            throw new Error("Invalid API response format");
        }

        const list = document.getElementById("taskList");

        list.innerHTML = "";

        tasks.forEach(task => {
            const li = document.createElement("li");

            li.textContent = task.title;

            list.appendChild(li);
        });

        document.getElementById("status").textContent =
            "Application Connected Successfully";

    } catch (error) {
        console.error("Load Tasks Error:", error);

        document.getElementById("status").textContent =
            "Unable to connect to Backend";
    }
}


// Add a new task
async function addTask() {
    const input = document.getElementById("taskInput");

    const title = input.value.trim();

    if (!title) {
        alert("Please enter a task");
        return;
    }

    try {
        const response = await fetch(API, {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({ title })
        });

        if (!response.ok) {
            throw new Error("Task creation failed");
        }

        // Clear input after successful creation
        input.value = "";

        // Reload updated task list
        await loadTasks();

    } catch (error) {
        console.error("Add Task Error:", error);

        alert("Unable to add task");
    }
}


// Load tasks when application starts
document.addEventListener("DOMContentLoaded", () => {
    loadTasks();
});
