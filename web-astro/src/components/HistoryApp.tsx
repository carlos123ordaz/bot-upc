import { useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { getUserData, signOut, type UserData } from '../lib/auth';
import { listConversations, deleteConversation, type Conversation } from '../lib/api';
import { isAuthorizedTrainer } from '../lib/constants';

function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' });
}

function getUserInitials(ud: UserData | null) {
  if (!ud) return 'U';
  return `${ud.nombre?.[0] || ''}${ud.apellido?.[0] || ''}`.toUpperCase() || 'U';
}

export default function HistoryApp() {
  const [user, setUser] = useState<import('firebase/auth').User | null>(auth.currentUser);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'recent' | 'oldest' | 'alpha'>('recent');
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  useEffect(() => {
    let loaded = false;

    const loadData = async (u: import('firebase/auth').User) => {
      if (loaded) return;
      loaded = true;
      const [data, list] = await Promise.all([
        getUserData(u.uid),
        listConversations(u.uid).catch(() => [] as Conversation[]),
      ]);
      setUserData(data);
      setConversations(list);
      setDataLoading(false);
    };

    if (auth.currentUser) loadData(auth.currentUser);

    const unsub = onAuthStateChanged(auth, (u) => {
      if (!u) { window.location.href = '/login'; return; }
      setUser(u);
      loadData(u);
    });
    return unsub;
  }, []);

  const handleDelete = async (id: string) => {
    if (!user) return;
    await deleteConversation(id, user.uid);
    setConversations(prev => prev.filter(c => c._id !== id));
    setDeleteConfirm(null);
  };

  const filtered = conversations
    .filter(c => !search || c.title.toLowerCase().includes(search.toLowerCase()) || c.preview.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sort === 'oldest') return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
      if (sort === 'alpha') return a.title.localeCompare(b.title);
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

  if (!user) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100vh', background: 'var(--bg)' }}>
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="page">
      <nav className="topnav">
        <a href="/" className="brand">
          <div className="brand-mark">B</div>
          <span>BotUPC</span>
        </a>
        <div className="navlinks">
          <a href="/chat" className="navlink">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
            Chat
          </a>
          <a href="/historial" className="navlink active">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>
            </svg>
            Historial
          </a>
          <a href="/dashboard" className="navlink">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="2" y="3" width="6" height="18"/><rect x="9" y="8" width="6" height="13"/><rect x="16" y="13" width="6" height="8"/>
            </svg>
            Dashboard
          </a>
          {isAuthorizedTrainer(user?.email) && (
            <a href="/training" className="navlink">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
              </svg>
              Entrenamiento
            </a>
          )}
        </div>
        <div className="right">
          <div className="avatar">{getUserInitials(userData)}</div>
          <span className="topnav-username">{userData?.nombre}</span>
          <button className="btn btn-quiet btn-sm" onClick={() => signOut().then(() => window.location.href = '/')}>
            Salir
          </button>
        </div>
      </nav>

      <div className="page-body">
        <div className="page-head">
          <div>
            <div className="eyebrow">Conversaciones</div>
            <h1 className="serif page-title">Historial</h1>
            <p className="muted" style={{ fontSize: 14 }}>
              {filtered.length} conversación{filtered.length !== 1 ? 'es' : ''}
            </p>
          </div>
          <a href="/chat" className="btn btn-primary">
            Nueva
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 5v14M5 12h14"/>
            </svg>
          </a>
        </div>

        <div className="hist-toolbar">
          <div className="hist-search">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
            </svg>
            <input
              placeholder="Buscar conversaciones…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <select
            value={sort}
            onChange={e => setSort(e.target.value as typeof sort)}
            style={{
              border: '1px solid var(--line-2)', background: 'var(--bg-elev)',
              borderRadius: 6, padding: '7px 10px', fontSize: 13,
              outline: 'none', color: 'var(--ink)', flexShrink: 0,
            }}
          >
            <option value="recent">Más recientes</option>
            <option value="oldest">Más antiguas</option>
            <option value="alpha">Alfabético</option>
          </select>
        </div>

        {dataLoading ? (
          <div style={{ display: 'grid', placeItems: 'center', padding: '48px 0' }}>
            <div className="spinner" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="hist-empty muted">
            {search ? `Sin resultados para "${search}"` : 'Aún no tienes conversaciones.'}
          </div>
        ) : (
          <div className="hist-table">
            <div className="hist-row hist-head">
              <span>Conversación</span>
              <span>Mensajes</span>
              <span>Fecha</span>
              <span></span>
            </div>
            {filtered.map(c => (
              <div key={c._id} style={{ display: 'contents' }}>
                <div className="hist-row" style={{ cursor: 'pointer' }} onClick={() => window.location.href = `/chat?id=${c._id}`}>
                  <div className="hr-title">
                    <div style={{ minWidth: 0 }}>
                      <div className="hr-name">{c.title}</div>
                      <div className="hr-preview muted">{c.preview}</div>
                    </div>
                  </div>
                  <span style={{ fontSize: 13.5, color: 'var(--ink-2)' }}>{c.messageCount}</span>
                  <span style={{ fontSize: 13, color: 'var(--ink-3)' }}>{formatDate(c.updatedAt)}</span>
                  <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                    <button
                      className="btn btn-quiet btn-sm"
                      onClick={e => { e.stopPropagation(); setDeleteConfirm(c._id); }}
                      title="Eliminar"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                        <path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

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
    </div>
  );
}
