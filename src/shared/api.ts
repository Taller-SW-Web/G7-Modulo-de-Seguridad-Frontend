// Instancia única del cliente y endpoints del contrato que consume la SPA en H3.
import { crearAlmacenSesion } from './almacenSesion'
import { FORMATO_ACCESO } from './formatoAcceso'
import { crearClienteHttp, type ClienteHttp } from './http'
import type { CanalOrigen } from './retornoCanal'
import type {
  ClienteTecnico,
  ClienteTecnicoConSecreto,
  CodigoRol,
  CambioMfaEnviado,
  CuentaRegistrada,
  Direccion,
  DesafioMfa,
  EstadoCuenta,
  NuevaDireccion,
  OtpEnviado,
  PaginaActividad,
  PaginaAuditoria,
  PaginaUsuarios,
  PoliticaPassword,
  ScopeCatalogo,
  RegistroCliente,
  SesionIniciada,
  Usuario,
} from './tipos'

/** Única variable pública de build (README). Nunca secretos con prefijo VITE_. */
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080/api/v1'

export const almacenSesion = crearAlmacenSesion()
export const http: ClienteHttp = crearClienteHttp(API_BASE_URL, almacenSesion)

export interface FiltrosUsuarios {
  estado?: EstadoCuenta
  rol?: CodigoRol
  correo?: string
  pagina?: number
  tamano?: number
}

export function crearApi(cliente: ClienteHttp) {
  return {
    bloquearUsuario: (id: string, motivo: string) =>
      cliente.request<void>(`/usuarios/${encodeURIComponent(id)}/bloquear`, { method: 'POST', body: { motivo }, renovarAntesDeEnviar: true, renovarAnteTokenInvalido: false }),
    darDeBajaUsuario: (id: string) =>
      cliente.request<void>(`/usuarios/${encodeURIComponent(id)}`, { method: 'DELETE', renovarAntesDeEnviar: true, renovarAnteTokenInvalido: false }),
    reactivarUsuario: (id: string) =>
      cliente.request<void>(`/usuarios/${encodeURIComponent(id)}/reactivar`, { method: 'POST', renovarAntesDeEnviar: true, renovarAnteTokenInvalido: false }),
    desbloquearUsuario: (id: string) =>
      cliente.request<void>(`/usuarios/${encodeURIComponent(id)}/desbloquear`, { method: 'POST', renovarAntesDeEnviar: true, renovarAnteTokenInvalido: false }),
    mfaSolicitar: (accion: 'HABILITAR' | 'DESHABILITAR') =>
      cliente.request<CambioMfaEnviado>('/auth/mfa/cambios', {
        method: 'POST', version: 'v2', body: { accion },
      }),
    mfaReenviar: (mfaChangeToken: string) =>
      cliente.request<CambioMfaEnviado>('/auth/mfa/cambios/reenviar', {
        method: 'POST', version: 'v2', renovarAntesDeEnviar: true, renovarAnteTokenInvalido: false, body: { mfaChangeToken },
      }),
    mfaConfirmar: (mfaChangeToken: string, codigo: string) =>
      cliente.request<void>('/auth/mfa/cambios/confirmar', {
        method: 'POST', version: 'v2', renovarAntesDeEnviar: true, renovarAnteTokenInvalido: false, body: { mfaChangeToken, codigo },
      }),
    login: (correo: string, contrasena: string) =>
      cliente.request<SesionIniciada | DesafioMfa>('/auth/login', {
        method: 'POST',
        body: { correo, contrasena, formatoAcceso: FORMATO_ACCESO },
        autenticada: false,
      }),
    logout: (refreshToken: string) =>
      cliente.request<void>('/auth/logout', { method: 'POST', body: { refreshToken }, autenticada: false }),
    otpSolicitar: (challengeToken: string) =>
      cliente.request<OtpEnviado>('/auth/otp/solicitar', {
        method: 'POST',
        body: { challengeToken, canal: 'EMAIL' },
        autenticada: false,
      }),
    otpVerificar: (challengeToken: string, codigo: string) =>
      cliente.request<SesionIniciada>('/auth/otp/verificar', {
        method: 'POST',
        body: { challengeToken, codigo, formatoAcceso: FORMATO_ACCESO },
        autenticada: false,
      }),
    registrar: (datos: RegistroCliente) =>
      cliente.request<CuentaRegistrada>('/auth/registro', { method: 'POST', body: datos, autenticada: false }),
    verificarCorreo: (token: string) =>
      cliente.request<void>('/auth/verificar-correo', { method: 'POST', body: { token }, autenticada: false }),
    reenviarVerificacion: (correo: string) =>
      cliente.request<void>('/auth/verificar-correo/reenviar', { method: 'POST', body: { correo }, autenticada: false }),
    desbloquear: (token: string) =>
      cliente.request<void>('/auth/desbloquear', { method: 'POST', body: { token }, autenticada: false }),
    cambiarContrasena: (contrasenaActual: string, nuevaContrasena: string) =>
      cliente.request<void>('/password/cambiar', { method: 'POST', body: { contrasenaActual, nuevaContrasena } }),
    solicitarRecuperacion: (correo: string, canalOrigen?: CanalOrigen) =>
      cliente.request<void>('/password/recuperar', {
        method: 'POST', body: { correo, ...(canalOrigen ? { canalOrigen } : {}) }, autenticada: false,
      }),
    restablecerContrasena: (token: string, nuevaContrasena: string) =>
      cliente.request<void>('/password/restablecer', {
        method: 'POST', body: { token, nuevaContrasena }, autenticada: false,
      }),
    actividadPropia: (pagina: number, signal?: AbortSignal) =>
      cliente.request<PaginaActividad>(`/auth/me/actividad?pagina=${pagina}&tamano=20`, { signal }),
    consultarAuditoria: (filtros: URLSearchParams, signal?: AbortSignal) =>
      cliente.request<PaginaAuditoria>(`/auditoria?${filtros.toString()}`, { signal }),
    actualizarPerfilPropio: (id: string, cambios: { nombres?: string; apellidos?: string; celular?: string }) =>
      cliente.request<Usuario>(`/usuarios/${encodeURIComponent(id)}/atributos`, { method: 'PATCH', body: cambios }),
    // FEAT-04-T6: edición administrativa (atributos.editar). null deja el dato sin registrar.
    actualizarAtributosVendedor: (
      id: string,
      cambios: { codigoVendedor?: string | null; tienda?: string | null; fechaIngreso?: string | null },
    ) => cliente.request<Usuario>(`/usuarios/${encodeURIComponent(id)}/atributos`, { method: 'PATCH', body: cambios }),
    solicitarCambioCorreo: (id: string, nuevoCorreo: string, contrasenaActual: string) =>
      cliente.request<void>(`/usuarios/${encodeURIComponent(id)}/correo`, {
        method: 'POST',
        body: { nuevoCorreo, contrasenaActual },
      }),
    listarDirecciones: (id: string, signal?: AbortSignal) =>
      cliente.request<{ direcciones: Direccion[] }>(`/usuarios/${encodeURIComponent(id)}/direcciones`, { signal }),
    crearDireccion: (id: string, direccion: NuevaDireccion) =>
      cliente.request<Direccion>(`/usuarios/${encodeURIComponent(id)}/direcciones`, { method: 'POST', body: direccion }),
    perfilPropio: (signal?: AbortSignal) => cliente.request<Usuario>('/auth/me', { signal }),
    politicaPassword: (signal?: AbortSignal) =>
      cliente.request<PoliticaPassword>('/password/politica', { autenticada: false, signal }),
    listarUsuarios: (filtros: FiltrosUsuarios, signal?: AbortSignal) => {
      const q = new URLSearchParams()
      for (const [clave, valor] of Object.entries(filtros)) {
        if (valor !== undefined && valor !== '') q.set(clave, String(valor))
      }
      const consulta = q.toString()
      return cliente.request<PaginaUsuarios>(`/usuarios${consulta ? `?${consulta}` : ''}`, { signal })
    },
    obtenerUsuario: (id: string, signal?: AbortSignal) =>
      cliente.request<Usuario>(`/usuarios/${encodeURIComponent(id)}`, { signal }),
    // FEAT-13 (SPEC-03, OpenAPI v2 crearUsuarioV2): sin contraseña; «sin rol» omite el campo. No se repite
    // sola ante un 401 porque crearía la cuenta dos veces.
    crearUsuario: (datos: { correo: string; nombres: string; apellidos: string; rol?: CodigoRol }) =>
      cliente.request<Usuario>('/usuarios', {
        method: 'POST', version: 'v2', body: datos, renovarAntesDeEnviar: true, renovarAnteTokenInvalido: false,
      }),
    // FEAT-13 (SPEC-03 RF-03.5): público; el titular define su contraseña y acepta los términos.
    activarCuenta: (token: string, contrasena: string) =>
      cliente.request<void>('/auth/activar-cuenta', {
        method: 'POST', body: { token, contrasena, aceptaTerminos: true }, autenticada: false,
      }),
    asignarRol: (id: string, rol: CodigoRol) =>
      cliente.request<Usuario>(`/usuarios/${encodeURIComponent(id)}/roles`, { method: 'POST', body: { rol } }),
    // FEAT-14 / SPEC-19 (v2). Alta y rotación entregan un secreto: no se repiten solas ante un 401.
    listarClientesTecnicos: (signal?: AbortSignal) =>
      cliente.request<ClienteTecnico[]>('/clientes-servicio', { version: 'v2', signal }),
    catalogoScopes: (signal?: AbortSignal) =>
      cliente.request<ScopeCatalogo[]>('/scopes', { version: 'v2', signal }),
    crearScopeCatalogo: (scope: ScopeCatalogo) =>
      cliente.request<ScopeCatalogo>('/scopes', {
        method: 'POST', version: 'v2', body: scope,
        renovarAntesDeEnviar: true, renovarAnteTokenInvalido: false,
      }),
    crearClienteTecnico: (clientId: string, nombre: string, scopes: string[]) =>
      cliente.request<ClienteTecnicoConSecreto>('/clientes-servicio', {
        method: 'POST', version: 'v2', body: { clientId, nombre, scopes },
        renovarAntesDeEnviar: true, renovarAnteTokenInvalido: false,
      }),
    rotarSecretoClienteTecnico: (clientId: string) =>
      cliente.request<ClienteTecnicoConSecreto>(`/clientes-servicio/${encodeURIComponent(clientId)}/secreto`, {
        method: 'POST', version: 'v2', renovarAntesDeEnviar: true, renovarAnteTokenInvalido: false,
      }),
    cambiarEstadoClienteTecnico: (clientId: string, activo: boolean) =>
      cliente.request<void>(`/clientes-servicio/${encodeURIComponent(clientId)}/${activo ? 'reactivar' : 'desactivar'}`, {
        method: 'POST', version: 'v2',
      }),
    concederScope: (clientId: string, scope: string) =>
      cliente.request<void>(`/clientes-servicio/${encodeURIComponent(clientId)}/scopes`, {
        method: 'POST', version: 'v2', body: { scope },
      }),
    revocarScope: (clientId: string, scope: string) =>
      cliente.request<void>(`/clientes-servicio/${encodeURIComponent(clientId)}/scopes/${encodeURIComponent(scope)}`, {
        method: 'DELETE', version: 'v2',
      }),
    revocarRol: (id: string, rol: CodigoRol) =>
      cliente.request<void>(`/usuarios/${encodeURIComponent(id)}/roles/${encodeURIComponent(rol)}`, {
        method: 'DELETE',
      }),
  }
}

export type Api = ReturnType<typeof crearApi>
export const api: Api = crearApi(http)
