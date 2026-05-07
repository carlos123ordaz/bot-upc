import { useState, useEffect, useRef, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { auth } from '../lib/firebase';
import { getUserData, signOut, type UserData } from '../lib/auth';
import { isAuthorizedTrainer } from '../lib/constants';
import {
  sendMessage,
  checkHealth,
  listConversations,
  getConversation,
  deleteConversation,
  submitFeedback,
  type Conversation,
} from '../lib/api';

interface Message {
  id: string;
  role: 'user' | 'bot';
  content: string;
  feedback?: 'up' | 'down' | null;
  feedbackAsked?: boolean;
}

const SUGGESTIONS = [
  { kind: 'Concepto', title: 'Resúmeme el tema de la última clase', prompt: 'Resúmeme el tema de la última clase.' },
  { kind: 'Práctica', title: 'Dame ejercicios de práctica para el examen', prompt: 'Dame ejercicios de práctica para el examen parcial.' },
  { kind: 'Código', title: 'Explícame este fragmento de código', prompt: 'Explícame este fragmento de código línea por línea.' },
  { kind: 'Comparación', title: 'Compara dos enfoques del syllabus', prompt: 'Compara los dos enfoques que vimos en clase.' },
];

function getUserInitials(ud: UserData | null): string {
  if (!ud) return 'U';
  return `${ud.nombre?.[0] || ''}${ud.apellido?.[0] || ''}`.toUpperCase() || 'U';
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  if (diff < 86400000) return 'Hoy';
  if (diff < 172800000) return 'Ayer';
  return date.toLocaleDateString('es-PE', { day: 'numeric', month: 'short' });
}

function MarkdownContent({ content }: { content: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        code({ className, children }) {
          const match = /language-(\w+)/.exec(className || '');
          const isBlock = !!match || String(children).includes('\n');
          if (isBlock) {
            const lang = match?.[1] || 'code';
            const code = String(children).replace(/\n$/, '');
            return (
              <div className="md-code">
                <div className="md-code-head">
                  <span className="mono">{lang}</span>
                  <button className="md-copy" onClick={() => navigator.clipboard.writeText(code)}>
                    Copiar
                  </button>
                </div>
                <pre className="mono"><code>{code}</code></pre>
              </div>
            );
          }
          return <code className={className}>{children}</code>;
        },
        table({ children }) {
          return <div className="md-table-wrap"><table className="md-table">{children}</table></div>;
        },
        a({ href, children }) {
          return <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
        },
      }}
    >
      {content}
    </ReactMarkdown>
  );
}

function ThinkingDots() {
  return (
    <div className="msg msg-bot">
      <div className="bot-mark">B</div>
      <div className="bubble bubble-bot">
        <div className="thinking">
          <span className="dot" /><span className="dot" /><span className="dot" />
        </div>
      </div>
    </div>
  );
}

function IconPlus() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14"/></svg>;
}
function IconSearch() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>;
}
function IconHistory() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>;
}
function IconChart() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="6" height="18"/><rect x="9" y="8" width="6" height="13"/><rect x="16" y="13" width="6" height="8"/></svg>;
}
function IconLogout() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>;
}
function IconSend() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>;
}
function IconArrow() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>;
}
function IconThumbUp() {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z"/><path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>;
}
function IconThumbDown() {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10z"/><path d="M17 2h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"/></svg>;
}
function IconUpload() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>;
}
function IconMenu() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>;
}
function IconClose() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>;
}
function IconTrash() {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>;
}
function IconEdit() {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>;
}

export default function ChatApp() {
  const [user, setUser] = useState<import('firebase/auth').User | null>(auth.currentUser);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [authLoading, setAuthLoading] = useState(!auth.currentUser);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [serverStatus, setServerStatus] = useState<'online' | 'offline' | 'checking'>('checking');
  const [threadId, setThreadId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let initialized = false;

    if (auth.currentUser) {
      initialized = true;
      getUserData(auth.currentUser.uid).then(setUserData);
      loadConversations(auth.currentUser.uid);
    }

    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u && !initialized) {
        initialized = true;
        const data = await getUserData(u.uid);
        setUserData(data);
        loadConversations(u.uid);
      }
      setAuthLoading(false);
    });
    return unsub;
  }, []);

  useEffect(() => {
    checkHealth().then(ok => setServerStatus(ok ? 'online' : 'offline'));
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  // Close sidebar on mobile when clicking outside
  useEffect(() => {
    if (!sidebarOpen) return;
    const handler = (e: MouseEvent) => {
      const sidebar = document.getElementById('chat-sidebar');
      if (sidebar && !sidebar.contains(e.target as Node)) {
        setSidebarOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [sidebarOpen]);

  const loadConversations = async (uid: string) => {
    try {
      const list = await listConversations(uid);
      setConversations(list);
    } catch {
      // silently fail
    }
  };

  const loadConversation = useCallback(async (id: string) => {
    if (!user) return;
    setActiveId(id);
    setSidebarOpen(false);
    try {
      const conv = await getConversation(id, user.uid);
      setThreadId(conv.threadId);
      setMessages(conv.messages.map((m, i) => ({
        id: m._id,
        role: m.role,
        content: m.content,
        feedback: m.feedback,
        feedbackAsked: m.role === 'bot' && i === conv.messages.length - 1,
      })));
    } catch {
      showToast('Error cargando la conversación');
    }
  }, [user]);

  const handleNew = () => {
    abortRef.current?.abort();
    setActiveId(null);
    setMessages([]);
    setThreadId(null);
    setDraft('');
    setIsTyping(false);
    setSidebarOpen(false);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const handleSend = async () => {
    if (!draft.trim() || isTyping || !user) return;
    const text = draft.trim();
    setDraft('');
    if (inputRef.current) { inputRef.current.style.height = 'auto'; }

    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: text };
    setMessages(prev => [...prev, userMsg]);
    setIsTyping(true);

    abortRef.current = new AbortController();

    try {
      const res = await sendMessage(text, {
        threadId,
        conversationId: activeId,
        userId: user.uid,
        signal: abortRef.current.signal,
      });

      const botMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'bot',
        content: res.respuesta,
        feedbackAsked: true,
        feedback: null,
      };

      setThreadId(res.threadId);
      if (res.conversationId && !activeId) {
        setActiveId(res.conversationId);
      }
      setMessages(prev => [...prev, botMsg]);
      // Refresh sidebar list
      loadConversations(user.uid);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      const msg = (err as Error).message || 'Error del servidor';
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: 'bot',
        content: msg.includes('asistente') ? `**Sin asistente disponible.** ${msg}` : 'No se pudo conectar con el servidor. Verifica tu conexión.',
      }]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleFeedback = async (msgIndex: number, rating: 'up' | 'down') => {
    const msg = messages[msgIndex];
    if (!msg || !user || !activeId) return;
    setMessages(prev => prev.map((m, i) => i === msgIndex ? { ...m, feedback: rating } : m));
    await submitFeedback(activeId, { messageId: msg.id, rating, userId: user.uid });
    if (rating === 'up') showToast('¡Gracias por tu feedback!');
  };

  const handleDelete = async (id: string) => {
    if (!user) return;
    await deleteConversation(id, user.uid);
    setDeleteConfirm(null);
    if (activeId === id) handleNew();
    setConversations(prev => prev.filter(c => c._id !== id));
  };

  const filteredConversations = conversations.filter(c =>
    !searchQuery || c.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const grouped = {
    hoy: filteredConversations.filter(c => formatDate(c.updatedAt) === 'Hoy'),
    ayer: filteredConversations.filter(c => formatDate(c.updatedAt) === 'Ayer'),
    antes: filteredConversations.filter(c => !['Hoy', 'Ayer'].includes(formatDate(c.updatedAt))),
  };

  const activeConv = conversations.find(c => c._id === activeId);

  if (authLoading) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100vh', background: 'var(--bg)' }}>
        <div className="spinner" />
      </div>
    );
  }

  if (!user) {
    window.location.href = '/login';
    return null;
  }

  const SidebarContent = (
    <>
      <div className="cs-head">
        <a href="/" className="brand" style={{ textDecoration: 'none' }}>
          <div className="brand-mark">B</div>
          <span style={{ fontWeight: 600, fontSize: 14 }}>BotUPC</span>
        </a>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button className="cs-new-btn" onClick={handleNew} title="Nueva conversación">
            <IconPlus />
          </button>
          <button
            className="cs-new-btn chat-sidebar-close"
            onClick={() => setSidebarOpen(false)}
            title="Cerrar"
          >
            <IconClose />
          </button>
        </div>
      </div>

      <button className="cs-new" onClick={handleNew}>
        <span style={{ color: 'var(--accent-ink)' }}><IconPlus /></span>
        Nueva conversación
      </button>

      <div className="cs-search">
        <span style={{ color: 'var(--ink-4)', flexShrink: 0 }}><IconSearch /></span>
        <input
          placeholder="Buscar en tus chats…"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
        />
      </div>

      <div className="cs-nav">
        <a href="/historial" className="cs-nav-item">
          <IconHistory /> Historial completo
        </a>
        <a href="/dashboard" className="cs-nav-item">
          <IconChart /> Mi feedback
        </a>
        {isAuthorizedTrainer(user?.email) && (
          <a href="/training" className="cs-nav-item cs-nav-item--trainer">
            <IconUpload /> Entrenamiento
          </a>
        )}
      </div>

      <div className="cs-threads scroll">
        {grouped.hoy.length > 0 && (
          <>
            <div className="cs-group">Hoy</div>
            {grouped.hoy.map(c => (
              <div key={c._id} className="thread-row-wrap">
                <button
                  className={`thread-row ${activeId === c._id ? 'active' : ''}`}
                  onClick={() => loadConversation(c._id)}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="tr-title">{c.title}</div>
                    <div className="tr-meta mono">{c.messageCount} msgs</div>
                  </div>
                </button>
                <button
                  className="thread-delete-btn"
                  onClick={() => setDeleteConfirm(c._id)}
                  title="Eliminar"
                >
                  <IconTrash />
                </button>
              </div>
            ))}
          </>
        )}
        {grouped.ayer.length > 0 && (
          <>
            <div className="cs-group">Ayer</div>
            {grouped.ayer.map(c => (
              <div key={c._id} className="thread-row-wrap">
                <button
                  className={`thread-row ${activeId === c._id ? 'active' : ''}`}
                  onClick={() => loadConversation(c._id)}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="tr-title">{c.title}</div>
                    <div className="tr-meta mono">{c.messageCount} msgs</div>
                  </div>
                </button>
                <button
                  className="thread-delete-btn"
                  onClick={() => setDeleteConfirm(c._id)}
                  title="Eliminar"
                >
                  <IconTrash />
                </button>
              </div>
            ))}
          </>
        )}
        {grouped.antes.length > 0 && (
          <>
            <div className="cs-group">Anteriores</div>
            {grouped.antes.map(c => (
              <div key={c._id} className="thread-row-wrap">
                <button
                  className={`thread-row ${activeId === c._id ? 'active' : ''}`}
                  onClick={() => loadConversation(c._id)}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="tr-title">{c.title}</div>
                    <div className="tr-meta mono">{formatDate(c.updatedAt)}</div>
                  </div>
                </button>
                <button
                  className="thread-delete-btn"
                  onClick={() => setDeleteConfirm(c._id)}
                  title="Eliminar"
                >
                  <IconTrash />
                </button>
              </div>
            ))}
          </>
        )}
        {filteredConversations.length === 0 && (
          <div style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--ink-4)', fontSize: 13 }}>
            {searchQuery ? 'Sin resultados' : 'Empieza tu primera conversación'}
          </div>
        )}
      </div>

      <div className="cs-foot">
        <div className="avatar">{getUserInitials(userData)}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {userData?.nombre} {userData?.apellido}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ink-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {userData?.carrera || userData?.email}
          </div>
        </div>
        <a
          href="/perfil"
          className="btn-quiet btn btn-sm"
          title="Editar perfil"
        >
          <IconEdit />
        </a>
        <button
          className="btn-quiet btn btn-sm"
          title="Cerrar sesión"
          onClick={() => signOut().then(() => window.location.href = '/')}
        >
          <IconLogout />
        </button>
      </div>
    </>
  );

  return (
    <div className="chat-app">
      {/* Mobile overlay backdrop */}
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        id="chat-sidebar"
        className={`chat-sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}
      >
        {SidebarContent}
      </aside>

      {/* Main */}
      <main className="chat-main">
        <header className="chat-head">
          {/* Mobile hamburger */}
          <button
            className="chat-menu-btn"
            onClick={() => setSidebarOpen(true)}
            title="Menú"
          >
            <IconMenu />
          </button>

          <div className="row" style={{ gap: 14, flex: 1, minWidth: 0 }}>
            {activeConv ? (
              <>
                <h2 className="chat-title">{activeConv.title}</h2>
                <span className="chip" style={{ flexShrink: 0 }}>{activeConv.messageCount} msgs</span>
              </>
            ) : (
              <h2 className="chat-title muted">Nueva conversación</h2>
            )}
          </div>

          <div className="row" style={{ gap: 5, fontSize: 12, color: 'var(--ink-3)', flexShrink: 0 }}>
            <span
              className={`status-dot ${serverStatus}`}
              title={serverStatus === 'online' ? 'Online' : serverStatus === 'offline' ? 'Offline' : 'Verificando'}
            />
            <span className="chat-status-label">
              {serverStatus === 'online' ? 'Online' : serverStatus === 'offline' ? 'Offline' : '...'}
            </span>
          </div>
        </header>

        <div className="chat-scroll" ref={scrollRef}>
          {messages.length === 0 && !isTyping ? (
            <div className="chat-empty">
              <div className="ce-greet">
                <div className="ce-mark">B</div>
                <h1 className="serif">Hola{userData?.nombre ? `, ${userData.nombre}` : ''}.</h1>
                <p className="muted">¿En qué te ayudo hoy?</p>
              </div>
              <div className="ce-grid">
                {SUGGESTIONS.map((s, i) => (
                  <button
                    key={i}
                    className="ce-card"
                    onClick={() => { setDraft(s.prompt); inputRef.current?.focus(); }}
                  >
                    <div className="ce-card-kind eyebrow">{s.kind}</div>
                    <div className="ce-card-title">{s.title}</div>
                    <div className="ce-card-arrow"><IconArrow /></div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="chat-stream">
              {messages.map((m, idx) => (
                m.role === 'user' ? (
                  <div key={m.id} className="msg msg-user">
                    <div className="bubble bubble-user">{m.content}</div>
                  </div>
                ) : (
                  <div key={m.id} className="msg msg-bot">
                    <div className="bot-mark">B</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="bubble bubble-bot">
                        <MarkdownContent content={m.content} />
                      </div>
                      {m.feedbackAsked && (
                        <div className="fb-bar">
                          <span>¿Te ayudó esta respuesta?</span>
                          <div className="row" style={{ gap: 6 }}>
                            <button
                              className={`fb-btn ${m.feedback === 'up' ? 'on' : ''}`}
                              onClick={() => handleFeedback(idx, 'up')}
                            >
                              <IconThumbUp /> Sí
                            </button>
                            <button
                              className={`fb-btn ${m.feedback === 'down' ? 'on-down' : ''}`}
                              onClick={() => handleFeedback(idx, 'down')}
                            >
                              <IconThumbDown /> No
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )
              ))}
              {isTyping && <ThinkingDots />}
            </div>
          )}
        </div>

        <div className="chat-composer">
          <div className="composer-inner">
            <div className="composer-row">
              <textarea
                ref={inputRef}
                className="composer-input"
                placeholder="Pregúntale a BotUPC…"
                rows={1}
                value={draft}
                onChange={e => {
                  setDraft(e.target.value);
                  e.target.style.height = 'auto';
                  e.target.style.height = Math.min(e.target.scrollHeight, 200) + 'px';
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
                }}
              />
              <button
                className="composer-send"
                onClick={handleSend}
                disabled={!draft.trim() || isTyping}
              >
                <IconSend />
              </button>
            </div>
            <div className="composer-foot">
              <span>BotUPC puede equivocarse. Verifica con tu material del curso.</span>
              <span className="mono composer-foot-hint">Enter · Shift+Enter nueva línea</span>
            </div>
          </div>
        </div>
      </main>

      {/* Delete confirm */}
      {deleteConfirm && (
        <div className="modal-overlay">
          <div className="card card-pad" style={{ maxWidth: 380, width: '100%', margin: 16 }}>
            <h3 className="serif" style={{ fontSize: 22, marginBottom: 10 }}>¿Eliminar conversación?</h3>
            <p className="muted" style={{ fontSize: 14, marginBottom: 24 }}>Esta acción no se puede deshacer.</p>
            <div className="row" style={{ gap: 10, justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setDeleteConfirm(null)}>Cancelar</button>
              <button className="btn btn-accent" onClick={() => handleDelete(deleteConfirm)}>Eliminar</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
