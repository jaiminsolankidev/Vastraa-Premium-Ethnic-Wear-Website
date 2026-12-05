const mongoose = require("mongoose");
const env = require("./env");

async function connectDB(uriOverride) {
  const uri = uriOverride || env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not configured in environment variables.");
  }

  mongoose.set("strictQuery", true);

  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000
  });

  if (env.NODE_ENV !== "test") {
    console.log(`[Vastraa MongoDB] Connected: ${conn.connection.host}/${conn.connection.name}`);
  }

  return conn;
}

async function disconnectDB() {
  await mongoose.disconnect();
}

module.exports = {
  connectDB,
  disconnectDB
};
