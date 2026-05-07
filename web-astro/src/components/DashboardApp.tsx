import { useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { getUserData, signOut, type UserData } from '../lib/auth';
import { listConversations, type Conversation } from '../lib/api';
import { isAuthorizedTrainer } from '../lib/constants';

function getUserInitials(ud: UserData | null) {
  if (!ud) return 'U';
  return `${ud.nombre?.[0] || ''}${ud.apellido?.[0] || ''}`.toUpperCase() || 'U';
}

export default function DashboardApp() {
  const [user, setUser] = useState<import('firebase/auth').User | null>(auth.currentUser);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);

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
    };

    if (auth.currentUser) loadData(auth.currentUser);

    const unsub = onAuthStateChanged(auth, (u) => {
      if (!u) { window.location.href = '/login'; return; }
      setUser(u);
      loadData(u);
    });
    return unsub;
  }, []);

  if (!user) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100vh', background: 'var(--bg)' }}>
        <div className="spinner" />
      </div>
    );
  }

  const totalMessages = conversations.reduce((s, c) => s + c.messageCount, 0);
  const avgMsgs = conversations.length > 0 ? Math.round(totalMessages / conversations.length) : 0;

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
          <a href="/historial" className="navlink">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
            </svg>
            Historial
          </a>
          <a href="/dashboard" className="navlink active">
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
            <div className="eyebrow">Métricas</div>
            <h1 className="serif page-title">Mi actividad</h1>
            <p className="muted" style={{ fontSize: 14 }}>Resumen de tu uso de BotUPC</p>
          </div>
        </div>

        <div className="kpi-grid">
          <div className="kpi highlight">
            <div className="kpi-top">
              <span className="eyebrow">Conversaciones</span>
              <div className="kpi-icon">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
              </div>
            </div>
            <div className="kpi-value">{conversations.length}</div>
            <div className="kpi-delta">total guardadas</div>
          </div>

          <div className="kpi">
            <div className="kpi-top">
              <span className="eyebrow">Mensajes</span>
              <div className="kpi-icon">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M8 9h8M8 13h6"/>
                </svg>
              </div>
            </div>
            <div className="kpi-value">{totalMessages}</div>
            <div className="kpi-delta">intercambiados</div>
          </div>

          <div className="kpi">
            <div className="kpi-top">
              <span className="eyebrow">Promedio</span>
              <div className="kpi-icon ok">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
                </svg>
              </div>
            </div>
            <div className="kpi-value">{avgMsgs}</div>
            <div className="kpi-delta ok">msgs por sesión</div>
          </div>

          <div className="kpi">
            <div className="kpi-top">
              <span className="eyebrow">Esta semana</span>
              <div className="kpi-icon">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
                </svg>
              </div>
            </div>
            <div className="kpi-value">
              {conversations.filter(c => {
                const d = new Date(c.updatedAt);
                const week = new Date();
                week.setDate(week.getDate() - 7);
                return d > week;
              }).length}
            </div>
            <div className="kpi-delta">conversaciones</div>
          </div>
        </div>

        <div className="card card-pad" style={{ marginTop: 24 }}>
          <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--ink-3)' }}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ marginBottom: 16, opacity: 0.4 }}>
              <rect x="2" y="3" width="6" height="18"/><rect x="9" y="8" width="6" height="13"/><rect x="16" y="13" width="6" height="8"/>
            </svg>
            <p style={{ fontSize: 14 }}>Gráficos detallados próximamente.</p>
            <p style={{ fontSize: 13, marginTop: 4 }}>Continúa usando BotUPC para acumular datos.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
