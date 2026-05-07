import { useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { login, register, loginWithGoogle, getUserData } from '../lib/auth';
import { auth } from '../lib/firebase';

type Mode = 'login' | 'register';

export default function AuthForm() {
  const [mode, setMode] = useState<Mode>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    nombre: '',
    apellido: '',
    email: '',
    password: '',
    carrera: 'Ingeniería de Software',
  });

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

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const redirect = async (uid: string) => {
    const userData = await getUserData(uid);
    if (!userData?.carrera) {
      window.location.href = '/perfil';
    } else {
      window.location.href = '/chat';
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u) await redirect(u.uid);
    });
    return unsub;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const cred = await login(form.email, form.password);
        await redirect(cred.user.uid);
      } else {
        const cred = await register(form.email, form.password, form.nombre, form.apellido, form.carrera);
        await redirect(cred.user.uid);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error desconocido';
      if (msg.includes('user-not-found') || msg.includes('wrong-password') || msg.includes('invalid-credential')) {
        setError('Correo o contraseña incorrectos.');
      } else if (msg.includes('email-already-in-use')) {
        setError('Este correo ya está registrado.');
      } else {
        setError('Ocurrió un error. Intenta de nuevo.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      const cred = await loginWithGoogle();
      await redirect(cred.user.uid);
    } catch {
      setError('No se pudo iniciar sesión con Google.');
    } finally {
      setLoading(false);
    }
  };

  const isLogin = mode === 'login';

  return (
    <div className="auth">
      <a href="/" className="auth-back">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M19 12H5M12 5l-7 7 7 7"/>
        </svg>
        Volver
      </a>

      <div className="auth-grid">
        <aside className="auth-side">
          <div className="brand" style={{ marginBottom: 28 }}>
            <div className="brand-mark" style={{ background: 'var(--bg)', color: 'var(--ink)' }}>B</div>
            <span style={{ fontWeight: 600 }}>BotUPC</span>
          </div>
          <h2 className="serif" style={{ fontSize: 36, lineHeight: 1.1, letterSpacing: '-0.02em', marginBottom: 16 }}>
            "Como tener al profesor disponible a las 2 a.m. del día del parcial."
          </h2>
          <p className="muted" style={{ fontSize: 14 }}>— Mariana C., Ingeniería de Software, ciclo 6</p>

          <div className="auth-side-foot">
            <div className="eyebrow" style={{ marginBottom: 8 }}>Privacidad</div>
            <p style={{ fontSize: 13 }}>
              Tu cuenta institucional nunca se comparte. Las conversaciones son privadas y se almacenan cifradas en Firestore.
            </p>
          </div>
        </aside>

        <div className="auth-main">
          <div className="auth-card">
            <div className="row" style={{ marginBottom: 20 }}>
              <div className="auth-tab-row">
                <button
                  className={`auth-tab ${isLogin ? 'active' : ''}`}
                  onClick={() => { setMode('login'); setError(''); }}
                >
                  Ingresar
                </button>
                <button
                  className={`auth-tab ${!isLogin ? 'active' : ''}`}
                  onClick={() => { setMode('register'); setError(''); }}
                >
                  Registrarme
                </button>
              </div>
            </div>

            <h3 className="serif" style={{ fontSize: 26, letterSpacing: '-0.01em', marginBottom: 6 }}>
              {isLogin ? 'Bienvenido de vuelta' : 'Crea tu cuenta académica'}
            </h3>
            <p className="muted" style={{ fontSize: 13.5, marginBottom: 24 }}>
              {isLogin
                ? 'Continúa donde dejaste tu última conversación.'
                : 'Toma 30 segundos. Después podrás personalizar tu perfil.'}
            </p>

            {error && (
              <div style={{
                padding: '10px 14px', marginBottom: 16,
                background: 'rgba(255,91,53,0.08)',
                border: '1px solid rgba(255,91,53,0.25)',
                borderRadius: 8,
                fontSize: 13, color: 'var(--accent-ink)',
              }}>
                {error}
              </div>
            )}

            <form className="col" style={{ gap: 14 }} onSubmit={handleSubmit}>
              {!isLogin && (
                <div className="row" style={{ gap: 10 }}>
                  <div className="field" style={{ flex: 1 }}>
                    <label>Nombre</label>
                    <input
                      className="input" name="nombre" required
                      placeholder="Mariana" value={form.nombre}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="field" style={{ flex: 1 }}>
                    <label>Apellido</label>
                    <input
                      className="input" name="apellido" required
                      placeholder="Castillo" value={form.apellido}
                      onChange={handleChange}
                    />
                  </div>
                </div>
              )}

              {!isLogin && (
                <div className="field">
                  <label>Carrera</label>
                  <select className="input select" name="carrera" value={form.carrera} onChange={handleChange}>
                    {CARRERAS.map(c => <option key={c}>{c}</option>)}
                  </select>
                </div>
              )}

              <div className="field">
                <label>Correo institucional</label>
                <input
                  className="input" name="email" type="email" required
                  placeholder="u202012345@upc.edu.pe"
                  value={form.email} onChange={handleChange}
                />
              </div>

              <div className="field">
                <label>Contraseña</label>
                <input
                  className="input" name="password" type="password" required
                  placeholder="••••••••••" minLength={6}
                  value={form.password} onChange={handleChange}
                />
              </div>

              {isLogin && (
                <div className="row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
                  <label className="row" style={{ gap: 6, color: 'var(--ink-3)', cursor: 'pointer' }}>
                    <input type="checkbox" defaultChecked /> Mantener sesión
                  </label>
                  <a href="/recuperar" style={{ color: 'var(--accent-ink)' }}>¿Olvidaste tu contraseña?</a>
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading}
                style={{ marginTop: 10, width: '100%', padding: '12px', opacity: loading ? 0.7 : 1 }}
              >
                {loading ? (
                  <span className="spinner" style={{ width: 16, height: 16 }} />
                ) : (
                  <>
                    {isLogin ? 'Ingresar' : 'Crear cuenta'}
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M5 12h14M12 5l7 7-7 7"/>
                    </svg>
                  </>
                )}
              </button>

              <div className="auth-divider"><span>o</span></div>

              <button
                type="button"
                className="btn btn-ghost"
                style={{ width: '100%', padding: '11px' }}
                onClick={handleGoogle}
                disabled={loading}
              >
                <svg width="16" height="16" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Continuar con Google
              </button>
            </form>
          </div>

          <p className="auth-fineprint">
            Al continuar aceptas los <a href="/terminos">Términos de uso</a> y la <a href="/privacidad">Política de privacidad</a> académica.
          </p>
        </div>
      </div>
    </div>
  );
}
