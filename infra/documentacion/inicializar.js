window.ui = window.SwaggerUIBundle({
  url: 'openapi.json',
  dom_id: '#swagger-ui',
  layout: 'BaseLayout',
  deepLinking: false,
  persistAuthorization: false,
  validatorUrl: null,
  queryConfigEnabled: false,
  withCredentials: false,
  responseInterceptor(respuesta) {
    const ruta = new URL(respuesta.url).pathname;
    if (respuesta.status === 200 && (ruta.endsWith('/acceso/equipo/activar') || ruta.endsWith('/acceso/renovar'))) {
      const datos = respuesta.obj ?? respuesta.body;
      if (datos && typeof datos.jwt === 'string') window.ui.preauthorizeApiKey('sesion', datos.jwt);
    }
    return respuesta;
  },
});

document.getElementById('borrar-autorizacion').addEventListener('click', () => {
  window.location.reload();
});
