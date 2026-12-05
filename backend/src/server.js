const app = require("./app");
const env = require("./config/env");
const { connectDB } = require("./config/db");

async function startServer() {
  try {
    await connectDB();
    app.listen(env.PORT, () => {
      console.log(`[Vastraa Backend] Server listening at http://localhost:${env.PORT}`);
      console.log(`[Vastraa Swagger] OpenAPI Docs available at http://localhost:${env.PORT}/api-docs`);
    });
  } catch (err) {
    console.error("[Vastraa Backend] Startup failure:", err.message);
    process.exit(1);
  }
}

startServer();
