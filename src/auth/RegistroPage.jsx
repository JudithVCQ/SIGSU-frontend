/**
 * RegistroPage.jsx — Registro público de solicitantes (ruta /registro).
 * La cuenta se crea sin sesión: al terminar se vuelve a /login con el correo ya escrito.
 */
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ROLE_HOME, VINCULOS } from '../config/constants';
import { registrarse } from '../services/auth.js';
import { getErrorMessage } from '../services/apiClient.js';
import { useToast } from '../components/Toast';
import AuthShell from './AuthShell';
import Button from '../components/Button';
import FormField from '../components/FormField';
import FormSelect from '../components/FormSelect';
import PasswordField from '../components/PasswordField';
import ServidorIniciando from '../components/ServidorIniciando';
import { validarRegistro } from './validarRegistro';

const MENSAJE_CUENTA_CREADA = 'Cuenta creada. Inicia sesión con tu correo';
const MENSAJE_CORREO_REPETIDO = 'Ya existe una cuenta con este correo.';

const OPCIONES_VINCULO = Object.entries(VINCULOS).map(([value, label]) => ({ value, label }));

const VACIO = { nombres: '', apellidos: '', correo: '', vinculo: '', contrasena: '', confirmacion: '' };

/** true si el backend rechazó el alta porque el correo ya está en uso. */
function esCorreoRepetido(err) {
  if (err?.status === 409) return true;
  const mensaje = String(err?.body?.message ?? err?.message ?? '');
  return err?.status === 400
    && /correo|e-?mail/i.test(mensaje)
    && /existe|registrad|en uso|duplicad/i.test(mensaje);
}

export default function RegistroPage() {
  const { user, loading, descartarSesion } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [datos, setDatos] = useState(VACIO);
  const [tried, setTried] = useState(false);
  const [correoRepetido, setCorreoRepetido] = useState('');
  const [enviando, setEnviando] = useState(false);

  // Con sesión activa no tiene sentido registrarse
  if (loading) return <ServidorIniciando onIrAlLogin={descartarSesion} />;
  if (user) return <Navigate to={ROLE_HOME[user.rol] ?? '/login'} replace />;

  const errores = validarRegistro(datos);
  const errorDe = (campo) => (tried ? errores[campo] : '');
  const cambiar = (campo) => (valor) => {
    setDatos((d) => ({ ...d, [campo]: valor }));
    if (campo === 'correo') setCorreoRepetido('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTried(true);
    if (Object.keys(errores).length > 0) return;

    const correo = datos.correo.trim().toLowerCase();
    setEnviando(true);
    try {
      await registrarse({
        nombres:    datos.nombres.trim(),
        apellidos:  datos.apellidos.trim(),
        correo,
        contrasena: datos.contrasena,
        vinculo:    datos.vinculo,
      });
      navigate('/login', { state: { notice: MENSAJE_CUENTA_CREADA, correo } });
    } catch (err) {
      if (esCorreoRepetido(err)) setCorreoRepetido(MENSAJE_CORREO_REPETIDO);
      else toast.error(getErrorMessage(err, 'No se pudo crear la cuenta.'));
      setEnviando(false);
    }
  };

  return (
    <AuthShell>
      <h1>Crear cuenta</h1>
      <p className="auth-lead">Regístrate para reportar y seguir tus solicitudes</p>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <div className="two-col">
          <FormField
            label="Nombres"
            value={datos.nombres}
            onChange={cambiar('nombres')}
            autoComplete="given-name"
            error={errorDe('nombres')}
            disabled={enviando}
          />
          <FormField
            label="Apellidos"
            value={datos.apellidos}
            onChange={cambiar('apellidos')}
            autoComplete="family-name"
            error={errorDe('apellidos')}
            disabled={enviando}
          />
        </div>
        <FormField
          label="Correo"
          type="email"
          value={datos.correo}
          onChange={cambiar('correo')}
          autoComplete="email"
          error={correoRepetido || errorDe('correo')}
          disabled={enviando}
        />
        <FormSelect
          label="Vínculo con la universidad"
          value={datos.vinculo}
          onChange={cambiar('vinculo')}
          options={OPCIONES_VINCULO}
          error={errorDe('vinculo')}
          disabled={enviando}
        />
        <PasswordField
          label="Contraseña"
          value={datos.contrasena}
          onChange={cambiar('contrasena')}
          autoComplete="new-password"
          hint="Entre 8 y 72 caracteres."
          error={errorDe('contrasena')}
          disabled={enviando}
        />
        <PasswordField
          label="Confirmar contraseña"
          value={datos.confirmacion}
          onChange={cambiar('confirmacion')}
          autoComplete="new-password"
          error={errorDe('confirmacion')}
          disabled={enviando}
        />
        <Button type="submit" full disabled={enviando}>
          {enviando ? 'Creando cuenta…' : 'Crear cuenta'}
        </Button>
      </form>

      <p className="auth-switch">
        ¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link>
      </p>
    </AuthShell>
  );
}
