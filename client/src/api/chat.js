import api from "./axios";

export async function listConversations(signal) {
  return (await api.get("/chat/conversations", { signal })).data.conversations;
}

export async function openConversation(username) {
  return (await api.post("/chat/conversations", { username })).data.conversation;
}

export async function getMessages(conversationId, signal, before) {
  return (
    await api.get(`/chat/conversations/${conversationId}/messages`, {
      params: { before },
      signal,
    })
  ).data;
}

export async function markConversationRead(conversationId) {
  return (await api.put(`/chat/conversations/${conversationId}/read`)).data;
}

export async function setConversationTheme({ conversationId, theme }) {
  return (await api.patch(`/chat/conversations/${conversationId}/theme`, { theme })).data;
}

export async function sendMessage({ conversationId, ...message }) {
  return (
    await api.post(`/chat/conversations/${conversationId}/messages`, message)
  ).data.message;
}

export async function uploadChatAttachment({ conversationId, file, onProgress }) {
  const bytes = await file.arrayBuffer();
  return (
    await api.post(
      `/chat/conversations/${conversationId}/attachments`,
      bytes,
      {
        headers: {
          "Content-Type": "application/octet-stream",
          "X-File-Name": encodeURIComponent(file.name || "voice-note.webm"),
          "X-File-Type": file.type || "application/octet-stream",
        },
        maxBodyLength: 12 * 1024 * 1024,
        onUploadProgress: (event) => onProgress?.(event.loaded, event.total || file.size),
      }
    )
  ).data.attachment;
}

export async function getChatAttachment(id) {
  return (await api.get(`/chat/attachments/${id}`, { responseType: "blob" })).data;
}

export async function editMessage({ messageId, body }) {
  return (await api.patch(`/chat/messages/${messageId}`, { body })).data.message;
}

export async function deleteMessage(messageId) {
  return (await api.delete(`/chat/messages/${messageId}`)).data;
}

export async function toggleMessageReaction({ messageId, emoji }) {
  return (
    await api.put(`/chat/messages/${messageId}/reactions`, { emoji })
  ).data.message;
}
