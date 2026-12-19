const mongoose = require("mongoose");
const Conversation = require("../models/Conversation");
const ChatMessage = require("../models/ChatMessage");
const ChatAttachment = require("../models/ChatAttachment");
const ChatRead = require("../models/ChatRead");
const User = require("../models/User");
const { ensureChat, excludedPeers } = require("./safety.service");
const AppError = require("../errors/AppError");

const EDIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTACHMENT_BYTES = 12 * 1024 * 1024;
const MESSAGE_PAGE_SIZE = 50;
const REACTIONS = new Set(["👍", "❤️", "😂", "😮", "😢", "🙏"]);
const publicUserFields = "username avatarUrl";

function fail(code, message, status) {
  throw new AppError(code, message, status);
}

function validId(id, label) {
  if (!mongoose.isValidObjectId(id)) fail("INVALID_ID", `Invalid ${label}.`, 400);
}

function participantKey(a, b) {
  return [a.toString(), b.toString()].sort().join(":");
}

async function requireParticipant(conversationId, userId) {
  validId(conversationId, "conversation ID");
  const conversation = await Conversation.findOne({
    _id: conversationId,
    participants: userId,
  });
  if (!conversation) fail("NOT_FOUND", "Conversation not found.", 404);
  await ensureChat(userId, conversation.participants.find(id => String(id) !== String(userId)));
  return conversation;
}

async function startConversation(userId, username) {
  const normalized = String(username || "").trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(normalized)) {
    fail("VALIDATION_ERROR", "Enter a valid username.", 400);
  }
  const other = await User.findOne({ username: normalized }).select("_id username avatarUrl").lean();
  if (!other) fail("USER_NOT_FOUND", "User not found.", 404);
  if (other._id.equals(userId)) fail("VALIDATION_ERROR", "You cannot message yourself.", 400);

  await ensureChat(userId, other._id);
  const participants = [userId, other._id].sort((a, b) => a.toString().localeCompare(b.toString()));
  const key = participantKey(...participants);
  let conversation = await Conversation.findOne({ participantKey: key });
  if (!conversation) {
    try {
      conversation = await Conversation.create({ participants, participantKey: key });
    } catch (error) {
      if (error.code !== 11000) throw error;
      conversation = await Conversation.findOne({ participantKey: key });
    }
  }
  const populated = await Conversation.findById(conversation._id)
    .populate("participants", publicUserFields)
    .lean();
  const otherUser = populated.participants.find(
    (participant) => participant._id.toString() !== userId.toString()
  );
  return {
    _id: populated._id,
    user: otherUser,
    totalCount: 0,
    unreadCount: 0,
    theme: "classic",
    lastMessage: null,
  };
}

async function listConversations(userId) {
  const hidden = await excludedPeers(userId);
  const conversations = await Conversation.find({ participants: { $all: [userId], $nin: hidden } })
    .sort({ lastMessageAt: -1, _id: -1 })
    .populate("participants", publicUserFields)
    .lean();
  const ids = conversations.map((conversation) => conversation._id);
  const latestMessages = await ChatMessage.aggregate([
    { $match: { conversationId: { $in: ids } } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $group: { _id: "$conversationId", message: { $first: "$$ROOT" } } },
  ]);
  const receipts = await ChatRead.find({ conversationId: { $in: ids } }).lean();
  const messageCounts = await ChatMessage.aggregate([
    { $match: { conversationId: { $in: ids } } },
    {
      $lookup: {
        from: ChatRead.collection.name,
        let: { currentConversation: "$conversationId" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$conversationId", "$$currentConversation"] },
                  { $eq: ["$userId", userId] },
                ],
              },
            },
          },
          { $project: { lastReadAt: 1 } },
        ],
        as: "currentUserReceipt",
      },
    },
    {
      $addFields: {
        readAt: { $ifNull: [{ $arrayElemAt: ["$currentUserReceipt.lastReadAt", 0] }, new Date(0)] },
      },
    },
    {
      $group: {
        _id: "$conversationId",
        totalCount: { $sum: 1 },
        unreadCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $ne: ["$senderId", userId] },
                  { $eq: ["$deletedAt", null] },
                  { $gt: ["$createdAt", "$readAt"] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);
  const messageByConversation = new Map(latestMessages.map((entry) => [entry._id.toString(), entry.message]));
  const countByConversation = new Map(messageCounts.map((entry) => [entry._id.toString(), entry]));
  const receiptByKey = new Map(receipts.map((receipt) => [`${receipt.conversationId}:${receipt.userId}`, receipt]));
  return conversations.map((conversation) => {
    const latest = messageByConversation.get(conversation._id.toString());
    const other = conversation.participants.find((participant) => !participant._id.equals(userId));
    const ownReceipt = receiptByKey.get(`${conversation._id}:${userId}`);
    const counts = countByConversation.get(conversation._id.toString());
    return {
      _id: conversation._id,
      user: other,
      lastMessageAt: latest?.createdAt || conversation.lastMessageAt,
      unreadCount: counts?.unreadCount || 0,
      totalCount: counts?.totalCount || 0,
      theme: ownReceipt?.theme || "classic",
      lastMessage: latest ? {
        type: latest.deletedAt ? "deleted" : latest.type,
        body: latest.deletedAt ? "Message deleted" : latest.body,
        senderId: latest.senderId,
      } : null,
    };
  });
}

function messageCursorFilter(before) {
  if (typeof before !== "string" || !/^[\w-]+$/.test(before) || before.length > 80) {
    fail("VALIDATION_ERROR", "Invalid message cursor.", 400);
  }
  const [timestamp, id, extra] = Buffer.from(before, "base64url").toString("utf8").split("|");
  const createdAt = new Date(timestamp);
  if (
    extra !== undefined ||
    !/^[a-f0-9]{24}$/.test(id ?? "") ||
    Number.isNaN(createdAt.getTime()) ||
    createdAt.toISOString() !== timestamp
  ) {
    fail("VALIDATION_ERROR", "Invalid message cursor.", 400);
  }
  return {
    $or: [
      { createdAt: { $lt: createdAt } },
      { createdAt, _id: { $lt: new mongoose.Types.ObjectId(id) } },
    ],
  };
}

async function getMessages({ conversationId, userId, before }) {
  const conversation = await requireParticipant(conversationId, userId);
  const filter = { conversationId, ...(before === undefined ? {} : messageCursorFilter(before)) };
  const messages = await ChatMessage.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(MESSAGE_PAGE_SIZE + 1)
    .populate("senderId", publicUserFields)
    .populate("reactions.userId", "username")
    .populate("attachmentId", "filename contentType size")
    .lean();
  const otherUserId = conversation.participants.find((id) => !id.equals(userId));
  const peerReceipt = await ChatRead.findOne({ conversationId, userId: otherUserId }).select("lastReadAt").lean();
  const hasMore = messages.length > MESSAGE_PAGE_SIZE;
  if (hasMore) messages.pop();
  const oldest = messages.at(-1);
  const nextCursor = hasMore
    ? Buffer.from(`${oldest.createdAt.toISOString()}|${oldest._id}`).toString("base64url")
    : null;
  return { messages: messages.reverse(), peerReadAt: peerReceipt?.lastReadAt || null, nextCursor };
}

async function markConversationRead({ conversationId, userId }) {
  await requireParticipant(conversationId, userId);
  const receipt = await ChatRead.findOneAndUpdate(
    { conversationId, userId },
    { $max: { lastReadAt: new Date() }, $setOnInsert: { theme: "classic" } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();
  return { lastReadAt: receipt.lastReadAt };
}

async function setConversationTheme({ conversationId, userId, theme }) {
  await requireParticipant(conversationId, userId);
  if (!["classic", "ocean", "lavender", "mint"].includes(theme)) {
    fail("VALIDATION_ERROR", "Choose a valid chat theme.", 400);
  }
  const receipt = await ChatRead.findOneAndUpdate(
    { conversationId, userId },
    { $set: { theme }, $setOnInsert: { lastReadAt: new Date(0) } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();
  return { theme: receipt.theme };
}

async function createMessage({ conversationId, userId, type, body = "", gifUrl = "", attachmentId = null }) {
  const conversation = await requireParticipant(conversationId, userId);
  const text = String(body).trim();
  if (text.length > 2000) fail("VALIDATION_ERROR", "Messages must be 2,000 characters or fewer.", 400);
  if (!["text", "gif", "image", "video", "file", "voice"].includes(type)) {
    fail("VALIDATION_ERROR", "Unsupported message type.", 400);
  }
  if (type === "text" && !text) fail("VALIDATION_ERROR", "Message cannot be empty.", 400);
  if (type === "gif") {
    let url;
    try { url = new URL(gifUrl); } catch { fail("VALIDATION_ERROR", "Choose a valid GIF.", 400); }
    if (url.protocol !== "https:" || !/(^|\.)(giphy\.com|tenor\.com)$/i.test(url.hostname)) {
      fail("VALIDATION_ERROR", "GIFs must come from Giphy or Tenor.", 400);
    }
  }
  const hasAttachment = ["image", "video", "file", "voice"].includes(type);
  const message = new ChatMessage({
    conversationId,
    senderId: userId,
    type,
    body: text,
    gifUrl: type === "gif" ? gifUrl : "",
    attachmentId: hasAttachment ? attachmentId : null,
  });
  if (hasAttachment) {
    validId(attachmentId, "attachment ID");
    // Claim the pending upload and create the message in the same transaction.
    await ChatAttachment.db.transaction(async (session) => {
      const claimed = await ChatAttachment.updateOne(
        { _id: attachmentId, ownerId: userId, conversationId, expiresAt: { $gt: new Date() } },
        { $unset: { expiresAt: 1 } },
        { session }
      );
      if (!claimed.matchedCount) fail("NOT_FOUND", "Uploaded attachment not found.", 404);
      await message.save({ session });
    });
  } else {
    await message.save();
  }
  await Conversation.updateOne(
    { _id: conversation._id },
    { $max: { lastMessageAt: message.createdAt } }
  );
  return ChatMessage.findById(message._id)
    .populate("senderId", publicUserFields)
    .populate("reactions.userId", "username")
    .populate("attachmentId", "filename contentType size")
    .lean();
}

async function uploadAttachment({ conversationId, userId, filename, contentType, data }) {
  await requireParticipant(conversationId, userId);
  if (!Buffer.isBuffer(data) || data.length === 0) fail("VALIDATION_ERROR", "Choose a non-empty file.", 400);
  if (data.length > MAX_ATTACHMENT_BYTES) fail("PAYLOAD_TOO_LARGE", "Files must be 12 MB or smaller.", 413);
  const safeName = String(filename || "attachment").replace(/[\\/\r\n\0]/g, "_").slice(0, 180);
  const type = String(contentType || "application/octet-stream").toLowerCase().split(";")[0].trim().slice(0, 120);
  const allowed = /^(image\/(png|jpeg|gif|webp|avif)|video\/(mp4|webm|quicktime)|audio\/(webm|ogg|mpeg|mp4|wav|x-m4a|aac)|application\/(octet-stream|pdf|zip|x-zip-compressed|msword|vnd\.[\w.-]+)|text\/(plain|csv))$/;
  if (!allowed.test(type)) fail("VALIDATION_ERROR", "This file type is not supported.", 415);
  const attachment = await ChatAttachment.create({
    conversationId, ownerId: userId, filename: safeName, contentType: type, size: data.length, data,
  });
  return { _id: attachment._id, filename: attachment.filename, contentType: attachment.contentType, size: attachment.size };
}

async function getAttachment({ attachmentId, userId }) {
  validId(attachmentId, "attachment ID");
  const scope = await ChatAttachment.findById(attachmentId).select("conversationId").lean();
  if (!scope) fail("NOT_FOUND", "Attachment not found.", 404);
  let conversationFilter = scope.conversationId;
  if (conversationFilter) {
    await requireParticipant(conversationFilter, userId);
  } else {
    // Legacy uploads can be linked to more than one conversation.
    conversationFilter = { $in: await Conversation.distinct("_id", { participants: userId }) };
  }
  const linked = await ChatMessage.exists({ attachmentId, conversationId: conversationFilter, deletedAt: null });
  if (!linked) fail("NOT_FOUND", "Attachment not found.", 404);
  const attachment = await ChatAttachment.findById(attachmentId).select("filename contentType size data").lean();
  if (!attachment) fail("NOT_FOUND", "Attachment not found.", 404);
  let data;
  if (Buffer.isBuffer(attachment.data)) data = attachment.data;
  else if (Buffer.isBuffer(attachment.data?.buffer)) {
    const length = attachment.data.position ?? attachment.data.buffer.length;
    data = Buffer.from(attachment.data.buffer.subarray(0, length));
  } else if (attachment.data?.buffer instanceof Uint8Array) {
    const length = attachment.data.position ?? attachment.data.buffer.length;
    data = Buffer.from(attachment.data.buffer.subarray(0, length));
  } else if (attachment.data instanceof Uint8Array) data = Buffer.from(attachment.data);
  else if (attachment.data instanceof ArrayBuffer) data = Buffer.from(attachment.data);
  else if (typeof attachment.data?.value === "function") data = Buffer.from(attachment.data.value(true));
  else if (attachment.data?.type === "Buffer" && Array.isArray(attachment.data.data)) {
    data = Buffer.from(attachment.data.data);
  }
  else fail("ATTACHMENT_READ_FAILED", "Stored attachment data is invalid.", 500);
  if (data.length !== attachment.size) {
    fail("ATTACHMENT_READ_FAILED", "Stored attachment data is incomplete.", 500);
  }
  return { ...attachment, data };
}

async function editMessage({ messageId, userId, body }) {
  validId(messageId, "message ID");
  const text = String(body || "").trim();
  if (!text || text.length > 2000) fail("VALIDATION_ERROR", "Enter a message of 1–2,000 characters.", 400);
  const original = await ChatMessage.findOne({ _id: messageId, senderId: userId }).select("conversationId").lean();
  if (!original) fail("NOT_FOUND", "Message not found.", 404);
  await requireParticipant(original.conversationId, userId);
  const updated = await ChatMessage.findOneAndUpdate(
    { _id: messageId, senderId: userId, deletedAt: null, createdAt: { $gte: new Date(Date.now() - EDIT_WINDOW_MS) } },
    { $set: { body: text, editedAt: new Date() } },
    { new: true, runValidators: true }
  ).populate("senderId", publicUserFields).populate("reactions.userId", "username").populate("attachmentId", "filename contentType size").lean();
  if (!updated) fail("EDIT_NOT_ALLOWED", "This message can no longer be edited.", 409);
  return updated;
}

async function deleteMessage({ messageId, userId }) {
  validId(messageId, "message ID");
  const deletedAt = new Date();
  const message = await ChatMessage.findOneAndUpdate(
    { _id: messageId, senderId: userId, deletedAt: null },
    { $set: { body: "", gifUrl: "", attachmentId: null, deletedAt }, $unset: { reactions: 1 } },
    { returnDocument: "before" }
  ).select("attachmentId conversationId").lean();
  if (!message) fail("NOT_FOUND", "Message not found.", 404);

  const { attachmentId, conversationId } = message;
  // Older messages may share a file. Sent uploads cannot acquire new links.
  if (attachmentId && !(await ChatMessage.exists({ attachmentId, deletedAt: null }))) {
    await ChatAttachment.deleteOne({
      _id: attachmentId,
      ownerId: userId,
      $or: [{ conversationId }, { conversationId: { $exists: false } }],
    });
  }
  return { _id: message._id, deletedAt };
}

async function toggleReaction({ messageId, userId, emoji }) {
  validId(messageId, "message ID");
  if (!REACTIONS.has(emoji)) fail("VALIDATION_ERROR", "Choose one of the available reactions.", 400);
  const message = await ChatMessage.findById(messageId).select("conversationId deletedAt").lean();
  if (!message || message.deletedAt) fail("NOT_FOUND", "Message not found.", 404);
  await requireParticipant(message.conversationId, userId);
  const exists = await ChatMessage.exists({ _id: messageId, reactions: { $elemMatch: { userId, emoji } } });
  if (exists) {
    await ChatMessage.updateOne({ _id: messageId }, { $pull: { reactions: { userId, emoji } } });
  } else {
    await ChatMessage.updateOne({ _id: messageId, deletedAt: null }, { $addToSet: { reactions: { userId, emoji } } });
  }
  return ChatMessage.findById(messageId).populate("senderId", publicUserFields).populate("reactions.userId", "username").populate("attachmentId", "filename contentType size").lean();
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
  MAX_ATTACHMENT_BYTES,
};
