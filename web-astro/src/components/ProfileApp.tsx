import { useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { getUserData, updateUserData, signOut, type UserData } from '../lib/auth';
import { isAuthorizedTrainer } from '../lib/constants';

const CARRERAS = [
  'Ingeniería de Software',
  'Ingeniería de Sistemas',
  'Ciencias de la Computación',
  'Ingeniería Industrial',
  'Administración',
  'Contabilidad',
  'Derecho',
  'Medicina',
];

const CICLOS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];

function getUserInitials(ud: UserData | null) {
  if (!ud) return 'U';
  return `${ud.nombre?.[0] || ''}${ud.apellido?.[0] || ''}`.toUpperCase() || 'U';
}

export default function ProfileApp() {
  const [user, setUser] = useState<import('firebase/auth').User | null>(auth.currentUser);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const [form, setForm] = useState({ nombre: '', apellido: '', carrera: '', ciclo: '' });

  useEffect(() => {
    let loaded = false;

    const loadData = async (u: import('firebase/auth').User) => {
      if (loaded) return;
      loaded = true;
      const data = await getUserData(u.uid);
      setUserData(data);
      if (data) {
        setForm({
          nombre: data.nombre || '',
          apellido: data.apellido || '',
          carrera: data.carrera || '',
          ciclo: data.ciclo || '',
        });
      }
      setLoading(false);
    };

    if (auth.currentUser) loadData(auth.currentUser);

    const unsub = onAuthStateChanged(auth, (u) => {
      if (!u) { window.location.href = '/login'; return; }
      setUser(u);
      loadData(u);
    });
    return unsub;
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!form.nombre.trim()) { setError('El nombre es requerido.'); return; }
    if (!form.apellido.trim()) { setError('El apellido es requerido.'); return; }
    if (!form.carrera) { setError('Selecciona una carrera.'); return; }

    setSaving(true);
    setError('');
    try {
      await updateUserData(user.uid, {
        nombre: form.nombre.trim(),
        apellido: form.apellido.trim(),
        carrera: form.carrera,
        ciclo: form.ciclo,
      });
      setUserData(prev => prev ? { ...prev, ...form, nombre: form.nombre.trim(), apellido: form.apellido.trim() } : prev);
      showToast('Perfil actualizado correctamente.');
    } catch {
      setError('Error al guardar. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  if (!user || loading) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100vh', background: 'var(--bg)' }}>
        <div className="spinner" />
      </div>
    );
  }

  const displayName = `${form.nombre || userData?.nombre || ''} ${form.apellido || userData?.apellido || ''}`.trim();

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
          <button className="btn btn-quiet btn-sm" onClick={() => signOut().then(() => { window.location.href = '/'; })}>
            Salir
          </button>
        </div>
      </nav>

      <div className="page-body">
        <div className="page-head">
          <div>
            <div className="eyebrow">Cuenta</div>
            <h1 className="serif page-title">Mi perfil</h1>
            <p className="muted" style={{ fontSize: 14 }}>{userData?.email}</p>
          </div>
          <a href="/chat" className="btn btn-ghost btn-sm">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M19 12H5M12 5l-7 7 7 7"/>
            </svg>
            Volver al chat
          </a>
        </div>

        <div className="prof-grid">
          {/* Avatar card */}
          <div className="card card-pad prof-avatar-card">
            <div className="prof-avatar-big">{getUserInitials(userData)}</div>
            <div className="prof-avatar-name">{displayName}</div>
            {(form.carrera || userData?.carrera) && (
              <div className="muted" style={{ fontSize: 13, textAlign: 'center', marginTop: 4 }}>
                {form.carrera || userData?.carrera}
              </div>
            )}
            {(form.ciclo || userData?.ciclo) && (
              <div className="chip" style={{ marginTop: 10 }}>
                Ciclo {form.ciclo || userData?.ciclo}
              </div>
            )}
            <div className="prof-avatar-role">
              {userData?.role === 'trainer' ? (
                <span className="trainer-badge">Trainer</span>
              ) : (
                <span className="chip">Estudiante</span>
              )}
            </div>
          </div>

          {/* Edit form */}
          <form className="card card-pad prof-form" onSubmit={handleSave}>
            <h2 className="serif" style={{ fontSize: 22, marginBottom: 24, letterSpacing: '-0.01em' }}>
              Editar información
            </h2>

            {error && <div className="prof-error">{error}</div>}

            <div className="prof-form-grid">
              <div className="field">
                <label>Nombre</label>
                <input
                  className="input"
                  name="nombre"
                  value={form.nombre}
                  onChange={handleChange}
                  placeholder="Tu nombre"
                  required
                />
              </div>

              <div className="field">
                <label>Apellido</label>
                <input
                  className="input"
                  name="apellido"
                  value={form.apellido}
                  onChange={handleChange}
                  placeholder="Tu apellido"
                  required
                />
              </div>

              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>Carrera</label>
                <select
                  className="input select"
                  name="carrera"
                  value={form.carrera}
                  onChange={handleChange}
                >
                  <option value="">Selecciona tu carrera</option>
                  {CARRERAS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div className="field">
                <label>Ciclo</label>
                <select
                  className="input select"
                  name="ciclo"
                  value={form.ciclo}
                  onChange={handleChange}
                >
                  <option value="">— opcional —</option>
                  {CICLOS.map(c => <option key={c} value={c}>Ciclo {c}</option>)}
                </select>
              </div>

              <div className="field">
                <label>Correo institucional</label>
                <input
                  className="input"
                  value={userData?.email || ''}
                  readOnly
                  style={{ opacity: 0.55, cursor: 'not-allowed' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 28 }}>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
                style={{ minWidth: 140 }}
              >
                {saving ? (
                  <>
                    <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                    Guardando…
                  </>
                ) : 'Guardar cambios'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
