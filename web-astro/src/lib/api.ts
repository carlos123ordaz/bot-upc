const API_BASE = 'http://localhost:4000/api';
//const API_BASE = 'https://preguntas-01-anonimas.ue.r.appspot.com/api';

export interface ChatResponse {
  success: boolean;
  respuesta: string;
  threadId: string;
  conversationId: string | null;
  error?: string;
}

export interface Conversation {
  _id: string;
  userId: string;
  title: string;
  preview: string;
  threadId: string | null;
  messageCount: number;
  updatedAt: string;
  createdAt: string;
}

export interface ConversationDetail extends Conversation {
  messages: Array<{
    _id: string;
    role: 'user' | 'bot';
    content: string;
    feedback: 'up' | 'down' | null;
    createdAt: string;
  }>;
}

export interface FeedbackPayload {
  messageId: string;
  rating: 'up' | 'down';
  userId: string;
}

export async function sendMessage(
  pregunta: string,
  options: {
    threadId?: string | null;
    conversationId?: string | null;
    userId?: string;
    signal?: AbortSignal;
  } = {}
): Promise<ChatResponse> {
  const res = await fetch(`${API_BASE}/chat/preguntar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pregunta,
      threadId: options.threadId || undefined,
      conversationId: options.conversationId || undefined,
      userId: options.userId,
    }),
    signal: options.signal,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Error ${res.status}`);
  }
  return res.json();
}

export async function checkHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/chat/health`, {
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function listConversations(userId: string): Promise<Conversation[]> {
  const res = await fetch(`${API_BASE}/chat/conversations?userId=${encodeURIComponent(userId)}`);
  if (!res.ok) throw new Error('Error cargando historial');
  const data = await res.json();
  return data.conversations || [];
}

export async function getConversation(id: string, userId: string): Promise<ConversationDetail> {
  const res = await fetch(`${API_BASE}/chat/conversations/${id}?userId=${encodeURIComponent(userId)}`);
  if (!res.ok) throw new Error('Error cargando conversación');
  const data = await res.json();
  return data.conversation;
}

export async function deleteConversation(id: string, userId: string): Promise<void> {
  await fetch(`${API_BASE}/chat/conversations/${id}?userId=${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
}

export async function submitFeedback(
  conversationId: string,
  payload: FeedbackPayload
): Promise<void> {
  await fetch(`${API_BASE}/chat/conversations/${conversationId}/feedback`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => { });
}
