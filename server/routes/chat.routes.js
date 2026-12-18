const express = require("express");
const { requireAuth } = require("../middleware/auth");
const controller = require("../controllers/chat.controller");
const { MAX_ATTACHMENT_BYTES } = require("../services/chat.service");

const router = express.Router();
router.use(requireAuth);

router.get("/conversations", controller.listConversations);
router.post("/conversations", controller.startConversation);
router.get("/conversations/:conversationId/messages", controller.getMessages);
router.put("/conversations/:conversationId/read", controller.markConversationRead);
router.patch("/conversations/:conversationId/theme", controller.setConversationTheme);
router.post("/conversations/:conversationId/messages", controller.createMessage);
router.post(
  "/conversations/:conversationId/attachments",
  express.raw({ type: "application/octet-stream", limit: MAX_ATTACHMENT_BYTES }),
  controller.uploadAttachment
);
router.get("/attachments/:id", controller.getAttachment);
router.patch("/messages/:id", controller.editMessage);
router.delete("/messages/:id", controller.deleteMessage);
router.put("/messages/:id/reactions", controller.toggleReaction);

module.exports = router;
