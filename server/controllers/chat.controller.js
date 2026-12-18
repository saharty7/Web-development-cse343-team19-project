const chat = require("../services/chat.service");

async function startConversation(req, res) {
  const conversation = await chat.startConversation(req.user._id, req.body?.username);
  res.status(200).json({ conversation });
}

async function listConversations(req, res) {
  res.set("Cache-Control", "no-store").json({ conversations: await chat.listConversations(req.user._id) });
}

async function getMessages(req, res) {
  const result = await chat.getMessages({
    conversationId: req.params.conversationId,
    userId: req.user._id,
    before: req.query.before,
  });
  res.set("Cache-Control", "no-store").json(result);
}

async function markConversationRead(req, res) {
  res.set("Cache-Control", "no-store").json(await chat.markConversationRead({
    conversationId: req.params.conversationId,
    userId: req.user._id,
  }));
}

async function setConversationTheme(req, res) {
  res.json(await chat.setConversationTheme({
    conversationId: req.params.conversationId,
    userId: req.user._id,
    theme: req.body?.theme,
  }));
}

async function createMessage(req, res) {
  const message = await chat.createMessage({
    conversationId: req.params.conversationId,
    userId: req.user._id,
    type: req.body?.type,
    body: req.body?.body,
    gifUrl: req.body?.gifUrl,
    attachmentId: req.body?.attachmentId,
  });
  res.status(201).json({ message });
}

async function uploadAttachment(req, res) {
  const attachment = await chat.uploadAttachment({
    conversationId: req.params.conversationId,
    userId: req.user._id,
    filename: (() => { try { return decodeURIComponent(req.get("x-file-name") || ""); } catch { return "attachment"; } })(),
    contentType: req.get("x-file-type") || req.get("content-type"),
    data: req.body,
  });
  res.status(201).json({ attachment });
}

async function getAttachment(req, res) {
  const attachment = await chat.getAttachment({ attachmentId: req.params.id, userId: req.user._id });
  res.set({
    "Content-Type": attachment.contentType,
    "Content-Length": String(attachment.size),
    "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(attachment.filename)}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  }).send(attachment.data);
}

async function editMessage(req, res) {
  const message = await chat.editMessage({ messageId: req.params.id, userId: req.user._id, body: req.body?.body });
  res.json({ message });
}

async function deleteMessage(req, res) {
  res.json(await chat.deleteMessage({ messageId: req.params.id, userId: req.user._id }));
}

async function toggleReaction(req, res) {
  const message = await chat.toggleReaction({ messageId: req.params.id, userId: req.user._id, emoji: req.body?.emoji });
  res.json({ message });
}

module.exports = {
  startConversation,
  listConversations,
  getMessages,
  markConversationRead,
  setConversationTheme,
  createMessage,
  uploadAttachment,
  getAttachment,
  editMessage,
  deleteMessage,
  toggleReaction,
};
