require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");

const User = require("./models/User");
const Conversation = require("./models/Conversation");
const ChatMessage = require("./models/ChatMessage");
const ChatAttachment = require("./models/ChatAttachment");
const ChatRead = require("./models/ChatRead");

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    if (process.env.MONGO_URI) {
      if (!process.env.JWT_SECRET?.trim()) {
        throw new Error("JWT_SECRET is required");
      }
      await connectDB();
      await Promise.all([
        User.init(),
        Conversation.init(),
        ChatMessage.init(),
        ChatAttachment.init(),
        ChatRead.init(),
      ]);
    }else if (process.env.NODE_ENV === "production") {
      throw new Error("MONGO_URI is required");
    } else {
      console.warn("Running without MongoDB");
    }

    app.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

startServer();
