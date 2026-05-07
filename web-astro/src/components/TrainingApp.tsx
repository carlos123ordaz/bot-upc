import { useState, useEffect, useRef } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { getUserData, signOut, type UserData } from '../lib/auth';
import {
  isAuthorizedTrainer,
  CURSOS_DISPONIBLES,
  CARRERAS_DISPONIBLES,
} from '../lib/constants';

const API_BASE = 'https://preguntas-01-anonimas.ue.r.appspot.com/api';

interface ArchivoLocal {
  file: File;
  id: string;
}

interface AsistenteEntrenado {
  curso: string;
  carrera: string;
  archivos: Array<{ fileId: string; filename: string; uploadedAt: string }>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

type ProgresoFase = '' | 'Subiendo archivos…' | 'Creando vector store…' | 'Entrenando asistente…' | 'Finalizando…' | '¡Completado!';

function formatBytes(bytes: number) {
  return (bytes / 1024 / 1024).toFixed(2) + ' MB';
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('es-PE', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function getUserInitials(ud: UserData | null) {
  if (!ud) return 'U';
  return `${ud.nombre?.[0] || ''}${ud.apellido?.[0] || ''}`.toUpperCase() || 'U';
}

function AccessDenied() {
  return (
    <div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh', background: 'var(--bg)', padding: 24 }}>
      <div className="card card-pad" style={{ maxWidth: 440, width: '100%', textAlign: 'center', padding: 48 }}>
        <div style={{
          width: 64, height: 64, borderRadius: 16,
          background: 'rgba(255,91,53,0.1)', color: 'var(--accent-ink)',
          display: 'grid', placeItems: 'center', margin: '0 auto 20px',
        }}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
          </svg>
        </div>
        <h2 className="serif" style={{ fontSize: 26, letterSpacing: '-0.01em', marginBottom: 10 }}>Acceso restringido</h2>
        <p className="muted" style={{ fontSize: 14, marginBottom: 28 }}>
          No tienes permisos para acceder a esta sección. Solo los entrenadores autorizados pueden gestionar asistentes.
        </p>
        <a href="/chat" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
          Volver al chat
        </a>
      </div>
    </div>
  );
}

export default function TrainingApp() {
  const [user, setUser] = useState<import('firebase/auth').User | null>(auth.currentUser);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [authLoading, setAuthLoading] = useState(!auth.currentUser);

  const [curso, setCurso] = useState(CURSOS_DISPONIBLES[0]);
  const [carrera, setCarrera] = useState(CARRERAS_DISPONIBLES[0]);
  const [archivos, setArchivos] = useState<ArchivoLocal[]>([]);
  const [drag, setDrag] = useState(false);

  const [loading, setLoading] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [progresoFase, setProgresoFase] = useState<ProgresoFase>('');

  const [alerta, setAlerta] = useState<{ tipo: 'ok' | 'error' | 'warn'; texto: string } | null>(null);
  const [asistentes, setAsistentes] = useState<AsistenteEntrenado[]>([]);
  const [loadingAsistentes, setLoadingAsistentes] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (auth.currentUser) {
      getUserData(auth.currentUser.uid).then(setUserData);
    }

    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u && !userData) {
        const data = await getUserData(u.uid);
        setUserData(data);
      }
      setAuthLoading(false);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!user || !isAuthorizedTrainer(user.email)) return;
    fetchAsistentes();
  }, [user]);

  const fetchAsistentes = async () => {
    setLoadingAsistentes(true);
    try {
      const res = await fetch(`${API_BASE}/asistentes`);
      const data = await res.json();
      if (data.success) {
        const lista: AsistenteEntrenado[] = [];
        Object.entries(data.asistentes as Record<string, Record<string, Omit<AsistenteEntrenado, 'curso' | 'carrera'>>>).forEach(([c, carreras]) => {
          Object.entries(carreras).forEach(([ca, info]) => {
            lista.push({ curso: c, carrera: ca, ...info });
          });
        });
        setAsistentes(lista);
      }
    } catch {
      // silently fail
    } finally {
      setLoadingAsistentes(false);
    }
  };

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const pdfs = Array.from(files).filter(f => f.type === 'application/pdf');
    const noValidos = files.length - pdfs.length;
    if (noValidos > 0) {
      setAlerta({ tipo: 'warn', texto: `${noValidos} archivo(s) ignorado(s). Solo se permiten PDFs.` });
    }
    const nuevos = pdfs.map(f => ({ file: f, id: Math.random().toString(36).slice(2) }));
    setArchivos(prev => [...prev, ...nuevos]);
  };

  const removeFile = (id: string) => {
    setArchivos(prev => prev.filter(a => a.id !== id));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDrag(false);
    addFiles(e.dataTransfer.files);
  };

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!user || archivos.length === 0) return;

    setLoading(true);
    setAlerta(null);
    setProgreso(0);

    const fases: ProgresoFase[] = [
      'Subiendo archivos…',
      'Creando vector store…',
      'Entrenando asistente…',
      'Finalizando…',
    ];

    let faseIdx = 0;
    setProgresoFase(fases[0]);

    const interval = setInterval(() => {
      setProgreso(prev => {
        const next = prev + 8;
        if (next >= 30 && faseIdx === 0) { faseIdx = 1; setProgresoFase(fases[1]); }
        if (next >= 55 && faseIdx === 1) { faseIdx = 2; setProgresoFase(fases[2]); }
        if (next >= 80 && faseIdx === 2) { faseIdx = 3; setProgresoFase(fases[3]); }
        if (next >= 92) { clearInterval(interval); return 92; }
        return next;
      });
    }, 900);

    try {
      const formData = new FormData();
      formData.append('curso', curso);
      formData.append('carrera', carrera);
      formData.append('userEmail', user.email!);
      archivos.forEach(a => formData.append('archivos', a.file));

      const res = await fetch(`${API_BASE}/entrenar`, { method: 'POST', body: formData });
      const data = await res.json();

      clearInterval(interval);
      setProgreso(100);
      setProgresoFase('¡Completado!');

      if (data.success) {
        setAlerta({ tipo: 'ok', texto: `Asistente entrenado para ${curso} — ${carrera}.` });
        setArchivos([]);
        await fetchAsistentes();
      } else {
        setAlerta({ tipo: 'error', texto: data.error || 'Error al entrenar. Intenta de nuevo.' });
      }
    } catch {
      clearInterval(interval);
      setAlerta({ tipo: 'error', texto: 'Error de conexión. Verifica el servidor.' });
    } finally {
      setLoading(false);
      setTimeout(() => { setProgreso(0); setProgresoFase(''); }, 2500);
    }
  };

  const handleDesactivar = async (c: string, ca: string) => {
    if (!user) return;
    try {
      const res = await fetch(
        `${API_BASE}/asistentes/${encodeURIComponent(c)}/${encodeURIComponent(ca)}`,
        {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userEmail: user.email }),
        }
      );
      const data = await res.json();
      if (data.success) {
        setAlerta({ tipo: 'ok', texto: `Asistente de ${c} desactivado.` });
        await fetchAsistentes();
      }
    } catch {
      setAlerta({ tipo: 'error', texto: 'Error al desactivar.' });
    }
  };

  if (authLoading) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100vh', background: 'var(--bg)' }}>
        <div className="spinner" />
      </div>
    );
  }

  if (!user) { window.location.href = '/login'; return null; }
  if (!isAuthorizedTrainer(user.email)) return <AccessDenied />;

  return (
    <div className="page">
      {/* Topnav */}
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
          <a href="/training" className="navlink active">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
            </svg>
            Entrenamiento
          </a>
        </div>
        <div className="right">
          <span className="chip ok" style={{ fontSize: 11 }}>Trainer</span>
          <div className="avatar">{getUserInitials(userData)}</div>
          <span className="topnav-username">{userData?.nombre}</span>
          <button className="btn btn-quiet btn-sm" onClick={() => signOut().then(() => window.location.href = '/')}>
            Salir
          </button>
        </div>
      </nav>

      <div className="page-body">
        {/* Header */}
        <div className="page-head">
          <div>
            <div className="eyebrow">Entrenamiento</div>
            <h1 className="serif page-title">Asistentes de IA</h1>
            <p className="muted" style={{ maxWidth: 560, fontSize: 14 }}>
              Sube PDFs del syllabus, lecturas y ejercicios. BotUPC los indexa y los usa como contexto para ese curso y carrera.
            </p>
          </div>
          <span className="chip ok mono" style={{ fontSize: 11.5, alignSelf: 'flex-start' }}>
            {asistentes.length} asistente{asistentes.length !== 1 ? 's' : ''} activo{asistentes.length !== 1 ? 's' : ''}
          </span>
        </div>

        {/* Alerta */}
        {alerta && (
          <div className={`train-alert train-alert--${alerta.tipo}`}>
            <div className="train-alert-icon">
              {alerta.tipo === 'ok' && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
              )}
              {alerta.tipo === 'error' && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              )}
              {alerta.tipo === 'warn' && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
                </svg>
              )}
            </div>
            <span>{alerta.texto}</span>
            <button className="btn-quiet btn btn-sm" style={{ marginLeft: 'auto', padding: '2px 6px' }} onClick={() => setAlerta(null)}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>
        )}

        {/* Main grid: form + upload zone */}
        <form onSubmit={handleSubmit}>
          <div className="train-grid">
            {/* Left panel: context selector */}
            <div className="card card-pad" style={{ padding: 24 }}>
              <div className="eyebrow" style={{ marginBottom: 14 }}>1 · Selecciona el contexto</div>
              <div className="col" style={{ gap: 16 }}>
                <div className="field">
                  <label>Carrera</label>
                  <select
                    className="select"
                    value={carrera}
                    onChange={e => setCarrera(e.target.value)}
                    disabled={loading}
                  >
                    {CARRERAS_DISPONIBLES.map(c => <option key={c}>{c}</option>)}
                  </select>
                </div>

                <div className="field">
                  <label>Curso</label>
                  <select
                    className="select"
                    value={curso}
                    onChange={e => setCurso(e.target.value)}
                    disabled={loading}
                  >
                    {CURSOS_DISPONIBLES.map(c => <option key={c}>{c}</option>)}
                  </select>
                </div>

                <div className="train-tip">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--accent-ink)', marginTop: 2, flexShrink: 0 }}>
                    <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                  </svg>
                  <span>Si ya existe un asistente para ese curso y carrera, será reemplazado automáticamente al entrenar.</span>
                </div>

                <div className="train-tip">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--accent-ink)', marginTop: 2, flexShrink: 0 }}>
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                  </svg>
                  <span>Sube PDFs con texto legible (no imágenes escaneadas). El entrenamiento puede tardar varios minutos.</span>
                </div>

                {/* Progress bar */}
                {loading && (
                  <div className="train-progress-wrap">
                    <div className="train-progress-track">
                      <div
                        className="train-progress-fill"
                        style={{ width: `${progreso}%` }}
                      />
                    </div>
                    <div className="row" style={{ justifyContent: 'space-between', marginTop: 6 }}>
                      <span className="mono" style={{ fontSize: 11.5, color: 'var(--accent-ink)' }}>{progresoFase}</span>
                      <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-4)' }}>{progreso}%</span>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={loading || archivos.length === 0}
                  style={{ width: '100%', justifyContent: 'center', padding: '11px 16px' }}
                >
                  {loading ? (
                    <>
                      <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                      Entrenando…
                    </>
                  ) : (
                    <>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
                      </svg>
                      Entrenar asistente
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Right panel: drop zone + file list */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Drop zone */}
              <div
                className={`upload-zone ${drag ? 'drag' : ''}`}
                onDragOver={e => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={handleDrop}
              >
                <div className="upload-icon">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                    <polyline points="17 8 12 3 7 8"/>
                    <line x1="12" y1="3" x2="12" y2="15"/>
                  </svg>
                </div>
                <h3 className="serif" style={{ fontSize: 22, letterSpacing: '-0.01em', marginTop: 10 }}>
                  Arrastra PDFs aquí
                </h3>
                <p className="muted" style={{ marginTop: 6, fontSize: 13.5 }}>
                  o selecciona desde tu computadora · hasta 50 MB por archivo
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ marginTop: 18 }}
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loading}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
                  </svg>
                  Seleccionar archivos
                </button>
                <div className="upload-meta mono">PDF · máx. 50 MB · hasta 10 archivos</div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf"
                  multiple
                  style={{ display: 'none' }}
                  onChange={e => addFiles(e.target.files)}
                />
              </div>

              {/* Selected files list */}
              {archivos.length > 0 && (
                <div>
                  <div className="row" style={{ marginBottom: 10 }}>
                    <h3 className="serif" style={{ fontSize: 17, letterSpacing: '-0.01em' }}>
                      Archivos seleccionados
                    </h3>
                    <span className="chip" style={{ marginLeft: 8 }}>{archivos.length}</span>
                    <span className="spacer" />
                    <span className="muted mono" style={{ fontSize: 12 }}>
                      {(archivos.reduce((s, a) => s + a.file.size, 0) / 1024 / 1024).toFixed(2)} MB total
                    </span>
                  </div>
                  <div className="files-list">
                    {archivos.map(a => (
                      <div key={a.id} className="file-row">
                        <div className="file-icon">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                            <polyline points="14 2 14 8 20 8"/>
                          </svg>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="file-name" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {a.file.name}
                          </div>
                          <div className="file-meta mono">{formatBytes(a.file.size)}</div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-quiet btn-sm"
                          onClick={() => removeFile(a.id)}
                          disabled={loading}
                          title="Quitar"
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <polyline points="3 6 5 6 21 6"/>
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                            <path d="M10 11v6M14 11v6"/>
                            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                          </svg>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </form>

        {/* Asistentes entrenados */}
        <section style={{ marginTop: 40 }}>
          <div className="row" style={{ marginBottom: 14 }}>
            <h2 className="serif" style={{ fontSize: 22, letterSpacing: '-0.01em' }}>Asistentes entrenados</h2>
            <span className="spacer" />
            <button
              className="btn btn-ghost btn-sm"
              onClick={fetchAsistentes}
              disabled={loadingAsistentes}
            >
              {loadingAsistentes ? (
                <div className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} />
              ) : (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
                </svg>
              )}
              Actualizar
            </button>
          </div>

          {loadingAsistentes ? (
            <div style={{ padding: '32px', textAlign: 'center' }}>
              <div className="spinner" style={{ margin: '0 auto' }} />
            </div>
          ) : asistentes.length === 0 ? (
            <div className="card card-pad" style={{ textAlign: 'center', padding: '48px 24px' }}>
              <p className="muted" style={{ fontSize: 14 }}>No hay asistentes entrenados aún.</p>
            </div>
          ) : (
            <div className="files-list">
              {asistentes.map((a, i) => (
                <div key={i} className="file-row">
                  <div className="file-icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>
                    </svg>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
                      <span className="file-name">{a.curso}</span>
                      <span className="chip ok" style={{ color: 'var(--forest)' }}>Activo</span>
                    </div>
                    <div className="file-meta mono">
                      {a.carrera} · {a.archivos?.length || 0} archivo(s) · Creado {formatDate(a.createdAt)} · por {a.createdBy}
                    </div>
                  </div>
                  <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                    <button
                      className="btn btn-quiet btn-sm"
                      onClick={() => handleDesactivar(a.curso, a.carrera)}
                      title="Desactivar asistente"
                      style={{ color: 'var(--accent-ink)' }}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="3 6 5 6 21 6"/>
                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                        <path d="M10 11v6M14 11v6"/>
                        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                      </svg>
                      Desactivar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
