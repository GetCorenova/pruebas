// Página de prueba de I0 (C1 a C4). Sin dependencias y sin nada en línea.
// El token de Google vive solo en memoria: nunca se guarda, se registra ni se copia.
'use strict';

(() => {
  if (self !== top) return; // Dentro de un marco no se muestra ni pide token (01 §5).

  const VERSION = 'pruebas-1';
  const ALCANCE = 'https://www.googleapis.com/auth/drive.appdata';
  const GSI = 'https://accounts.google.com/gsi/client';
  const DRIVE = 'https://www.googleapis.com/drive/v3/files';
  const SUBIDA = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,createdTime';
  // ID de cliente del proyecto de prueba en modo Personal. No es secreto.
  // El cliente 2 es opcional: sirve para saber si appDataFolder depende del cliente o del proyecto (01 §9).
  const CLIENTES = { 1: '457764868653-ukg1b8uvh16reiqj069u6dplo0od8aco.apps.googleusercontent.com', 2: '' };
  const VARIANTE = document.querySelector('meta[name="variante"]')?.content ?? '?';
  const PREFIJO = 'prueba-';

  // ---------- Trusted Types: una sola política, con lista cerrada de URL ----------
  const URLS_PERMITIDAS = new Set([
    GSI,
    new URL('sw.js', location.href).href,
    new URL('opfs-prueba.js', location.href).href,
  ]);
  function revisarUrl(url) {
    const absoluta = new URL(url, location.href).href;
    if (!URLS_PERMITIDAS.has(absoluta)) throw new TypeError('URL de script no permitida: ' + absoluta);
    return absoluta;
  }
  let politica = { createScriptURL: revisarUrl };
  let errorPolitica = '';
  if (self.trustedTypes?.createPolicy) {
    try {
      politica = self.trustedTypes.createPolicy('app', { createScriptURL: revisarUrl });
    } catch (error) {
      errorPolitica = String(error?.message ?? error);
    }
  }

  // ---------- Estado ----------
  const estado = {
    token: null,
    emitido: 0,
    vence: 0,
    cliente: '1',
    clienteToken: null,
    enRevision: null,
    t0: 0,
    modoPedido: '',
    ultimo: null,
    registro: [],
  };

  // ---------- Interfaz, solo con createElement y textContent ----------
  function el(etiqueta, props = {}, ...hijos) {
    const nodo = document.createElement(etiqueta);
    for (const [clave, valor] of Object.entries(props)) {
      if (clave === 'texto') nodo.textContent = valor;
      else if (clave === 'clase') nodo.className = valor;
      else if (clave === 'para') nodo.htmlFor = valor;
      else if (clave === 'alPulsar') nodo.addEventListener('click', valor);
      else nodo[clave] = valor;
    }
    nodo.append(...hijos);
    return nodo;
  }
  const boton = (texto, alPulsar, clase = '') => el('button', { type: 'button', texto, alPulsar, clase });

  const modo = () => (matchMedia('(display-mode: standalone)').matches ? 'instalada' : 'navegador');
  const hora = () => new Date().toISOString().slice(11, 23);

  const nodos = {
    estado: el('dl'),
    token: el('dd', { texto: 'sin token' }),
    sw: el('dd', { texto: 'registrando…' }),
    modo: el('dd', { texto: modo() }),
    cookies: el('input', { type: 'checkbox', id: 'cookies' }),
    pista: el('input', { type: 'email', id: 'pista', autocomplete: 'off', spellcheck: false }),
    selectorCliente: el('select', { id: 'cliente' },
      el('option', { value: '1', texto: 'Cliente 1' }),
      el('option', { value: '2', texto: 'Cliente 2' })),
    pregunta: el('div', { hidden: true }),
    registro: el('ol', { clase: 'registro' }),
    informe: el('textarea', { id: 'informe', readOnly: true, rows: 8 }),
  };

  // Nada con forma de token o de correo llega al registro ni al informe (revisión B-1).
  function limpiar(texto) {
    let limpio = String(texto);
    for (const token of [estado.token, estado.enRevision]) {
      if (token) limpio = limpio.split(token).join('[token]');
    }
    return limpio.replace(/[^\s@<>"'()]+@[^\s@<>"'()]+\.[A-Za-z]{2,}/g, '[correo]');
  }

  function sinConsulta(uri) {
    try {
      const url = new URL(uri);
      return url.origin + url.pathname;
    } catch {
      return uri || '-'; // 'inline', 'eval' y similares no son URL.
    }
  }

  function registrar(tipo, texto) {
    const linea = limpiar(`${hora()} · ${texto}`);
    estado.registro.push(linea);
    nodos.registro.append(el('li', { clase: tipo, texto: linea }));
    nodos.registro.scrollTop = nodos.registro.scrollHeight;
    nodos.informe.value = informe();
  }

  function informe() {
    return [
      `Pruebas C1 a C4 · ${VERSION} · variante ${VARIANTE}`,
      `Fecha (UTC): ${new Date().toISOString()}`,
      `Modo: ${modo()}`,
      `Cookies de terceros bloqueadas (marcado a mano): ${nodos.cookies.checked ? 'sí' : 'no'}`,
      `Cliente: ${estado.cliente}`,
      `Navegador: ${navigator.userAgent}`,
      ...(estado.plataforma ? [`Plataforma: ${estado.plataforma}`] : []),
      '--- Registro',
      ...estado.registro,
    ].join('\n');
  }

  function fila(nombre, valor) {
    nodos.estado.append(el('dt', { texto: nombre }), valor);
  }

  // Cualquier bloqueo de la política de contenido queda en el registro (C7 temprano).
  document.addEventListener('securitypolicyviolation', (e) => {
    registrar('error', `Política bloqueó · ${e.effectiveDirective} · ${sinConsulta(e.blockedURI)} · ${e.sample || '-'}`);
  });
  addEventListener('error', (e) => registrar('error', `Error: ${e.message}`));
  addEventListener('unhandledrejection', (e) => registrar('error', `Promesa rechazada: ${e.reason?.message ?? e.reason}`));
  matchMedia('(display-mode: standalone)').addEventListener('change', () => {
    nodos.modo.textContent = modo();
    registrar('info', `Modo cambió a ${modo()}`);
  });

  function accion(nombre, fn) {
    return async () => {
      try {
        await fn();
      } catch (error) {
        registrar('error', `${nombre}: ${error?.message ?? error}`);
      }
    };
  }

  // ---------- C1 · Token de Google ----------
  function gsiLista() {
    return Boolean(self.google?.accounts?.oauth2);
  }

  function cargarGsi() {
    if (gsiLista()) {
      registrar('info', 'La librería de Google ya estaba cargada');
      return Promise.resolve();
    }
    const t0 = performance.now();
    return new Promise((resolver, rechazar) => {
      const script = document.createElement('script');
      script.async = true;
      script.onload = () => {
        registrar('ok', `Librería de Google cargada en ${Math.round(performance.now() - t0)} ms`);
        crearCliente();
        resolver();
      };
      script.onerror = () => rechazar(new Error('no cargó (red o política)'));
      script.src = politica.createScriptURL(GSI);
      document.head.append(script);
    });
  }

  function crearCliente() {
    const id = CLIENTES[estado.cliente];
    estado.clienteToken = self.google.accounts.oauth2.initTokenClient({
      client_id: id,
      scope: ALCANCE,
      include_granted_scopes: false,
      callback: recibirToken,
      error_callback: errorVentana,
    });
  }

  function pedirToken(prompt, conGesto = true) {
    if (!gsiLista() || !estado.clienteToken) throw new Error('primero toca «Cargar librería de Google»');
    const opciones = { prompt };
    const pista = nodos.pista.value.trim();
    if (pista) opciones.login_hint = pista;
    estado.t0 = performance.now();
    estado.modoPedido = `prompt '${prompt}'${pista ? ' con login_hint' : ''}${conGesto ? '' : ' sin gesto'}`;
    // Prueba de que hubo o no gesto: en Chromium un toque vale 5 s (revisión M-2).
    const activacion = navigator.userActivation ? String(navigator.userActivation.isActive) : 'no disponible';
    registrar('info', `Pidiendo token (${estado.modoPedido}, activación del usuario: ${activacion}, cliente ${estado.cliente}, ${modo()})`);
    estado.clienteToken.requestAccessToken(opciones);
  }

  function recibirToken(respuesta) {
    const ms = Math.round(performance.now() - estado.t0);
    if (respuesta.error) {
      registrar('error', `Token: ${respuesta.error} ${respuesta.error_description ?? ''} (${ms} ms)`);
      return;
    }
    const alcances = String(respuesta.scope ?? '').split(' ').filter(Boolean);
    if (alcances.length !== 1 || alcances[0] !== ALCANCE) {
      registrar('error', `Alcance inesperado (${alcances.join(', ')}): se revoca y no se usa`);
      revocarYComprobar(respuesta.access_token).catch((error) => registrar('error', `Revocar: ${error?.message ?? error}`));
      return;
    }
    const segundos = Number(respuesta.expires_in);
    estado.token = respuesta.access_token;
    estado.emitido = Date.now();
    estado.vence = estado.emitido + segundos * 1000;
    registrar('ok', `Token recibido en ${ms} ms · expires_in ${segundos} s · ${estado.modoPedido}`);
    nodos.pregunta.hidden = false;
  }

  function errorVentana(error) {
    const ms = Math.round(performance.now() - estado.t0);
    registrar('error', `Ventana de Google: ${error?.type ?? '?'} ${error?.message ?? ''} (${ms} ms)`);
  }

  // GIS marca successful = true aunque el pedido falle (revisión M-1). Por eso la
  // revocación se comprueba con Drive: un token revocado debe recibir 401.
  const pausa = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

  async function estadoDelToken(token) {
    const respuesta = await fetch(`${DRIVE}?spaces=appDataFolder&pageSize=1&fields=files(id)`, {
      cache: 'no-store',
      headers: { Authorization: 'Bearer ' + token },
    });
    return respuesta.status;
  }

  async function revocarYComprobar(token) {
    estado.enRevision = token;
    try {
      const dice = await Promise.race([
        new Promise((resolver) => self.google.accounts.oauth2.revoke(token, resolver)),
        pausa(10000).then(() => null),
      ]);
      registrar('info', dice
        ? `La librería dice: successful=${dice.successful}${dice.error ? ' · ' + dice.error : ''}`
        : 'La librería no respondió en 10 s');
      for (const espera of [0, 10000]) {
        if (espera) {
          registrar('info', 'Drive aún acepta el token; se comprueba otra vez en 10 s');
          await pausa(espera);
        }
        const estadoHttp = await estadoDelToken(token);
        if (estadoHttp === 401) {
          registrar('ok', 'Revocación comprobada: Drive responde 401');
          return;
        }
        if (estadoHttp !== 200) {
          registrar('error', `Comprobación de la revocación: Drive respondió ${estadoHttp}`);
          return;
        }
      }
      registrar('error', 'La revocación NO tuvo efecto: Drive sigue aceptando el token a los 10 s');
    } finally {
      estado.enRevision = null;
    }
  }

  async function revocar() {
    if (!estado.token) throw new Error('no hay token en memoria');
    const token = estado.token;
    estado.token = null;
    await revocarYComprobar(token);
  }

  // ---------- C1 · Drive appDataFolder con fetch directo ----------
  async function drive(url, opciones = {}) {
    if (!estado.token) throw new Error('primero pide un token');
    const respuesta = await fetch(url, {
      ...opciones,
      cache: 'no-store',
      headers: { ...(opciones.headers ?? {}), Authorization: 'Bearer ' + estado.token },
    });
    if (!respuesta.ok) {
      let detalle = '';
      try {
        detalle = (await respuesta.json())?.error?.message ?? '';
      } catch {
        // Sin cuerpo JSON.
      }
      const edad = Math.round((Date.now() - estado.emitido) / 60000);
      throw new Error(`HTTP ${respuesta.status} ${detalle} (token emitido hace ${edad} min)`);
    }
    return respuesta;
  }

  async function listar() {
    const parametros = new URLSearchParams({
      spaces: 'appDataFolder',
      fields: 'files(id,name,createdTime)',
      orderBy: 'createdTime desc',
      pageSize: '100',
    });
    const t0 = performance.now();
    const datos = await (await drive(`${DRIVE}?${parametros}`)).json();
    const archivos = datos.files ?? [];
    const nombres = archivos.map((a) => a.name).join(', ') || 'ninguno';
    registrar('ok', `Cliente ${estado.cliente} ve ${archivos.length} archivo(s) en ${Math.round(performance.now() - t0)} ms: ${nombres}`);
    return archivos;
  }

  async function escribir() {
    const nombre = `${PREFIJO}c1-${Date.now()}.json`;
    const contenido = JSON.stringify({ creado: new Date().toISOString(), variante: VARIANTE, modo: modo(), cliente: estado.cliente });
    const limite = 'limite-' + crypto.randomUUID();
    const cuerpo = new Blob([
      `--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
      JSON.stringify({ name: nombre, parents: ['appDataFolder'] }),
      `\r\n--${limite}\r\nContent-Type: application/json\r\n\r\n`,
      contenido,
      `\r\n--${limite}--`,
    ]);
    const t0 = performance.now();
    const creado = await (await drive(SUBIDA, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${limite}` },
      body: cuerpo,
    })).json();
    estado.ultimo = { id: creado.id, name: creado.name };
    registrar('ok', `Escrito ${creado.name} en ${Math.round(performance.now() - t0)} ms`);
  }

  async function leerUltimo() {
    let archivo = estado.ultimo;
    if (!archivo) [archivo] = await listar();
    if (!archivo) throw new Error('no hay archivos para leer');
    const datos = await (await drive(`${DRIVE}/${encodeURIComponent(archivo.id)}?alt=media`)).json();
    registrar('ok', `Leído ${archivo.name}: creado ${datos.creado}, cliente ${datos.cliente}, ${datos.modo}`);
  }

  async function borrarPruebas() {
    const archivos = (await listar()).filter((a) => a.name.startsWith(PREFIJO));
    for (const archivo of archivos) {
      await drive(`${DRIVE}/${encodeURIComponent(archivo.id)}`, { method: 'DELETE' });
    }
    estado.ultimo = null;
    registrar('ok', `Borrados ${archivos.length} archivo(s) de prueba`);
  }

  // ---------- C3 · Almacenamiento persistente ----------
  async function revisarAlmacenamiento() {
    const persistente = await navigator.storage.persisted();
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    const mb = (b) => (b / 1048576).toFixed(1);
    registrar('info', `persisted() = ${persistente} · uso ${mb(usage)} MB de ${mb(quota)} MB · ${modo()}`);
  }

  async function pedirPersistencia() {
    const concedido = await navigator.storage.persist();
    registrar(concedido ? 'ok' : 'error', `persist() = ${concedido} · ${modo()}`);
    await revisarAlmacenamiento();
  }

  function probarOpfsWorker() {
    return new Promise((resolver, rechazar) => {
      const worker = new Worker(politica.createScriptURL('opfs-prueba.js'));
      const plazo = setTimeout(() => {
        worker.terminate();
        rechazar(new Error('el worker no respondió en 10 s'));
      }, 10000);
      worker.onmessage = (e) => {
        clearTimeout(plazo);
        worker.terminate();
        registrar(e.data.ok ? 'ok' : 'error', `OPFS síncrono en worker: ${e.data.detalle}`);
        resolver();
      };
      worker.onerror = (e) => {
        clearTimeout(plazo);
        worker.terminate();
        rechazar(new Error(`worker: ${e.message || 'no cargó (red o política)'}`));
      };
      worker.postMessage('probar');
    });
  }

  // ---------- C4 · Datos de prueba en OPFS, IndexedDB y localStorage ----------
  const ARCHIVO_C4 = `${PREFIJO}c4.txt`;
  const CLAVE_C4 = `${PREFIJO}c4`;

  function abrirIdb() {
    return new Promise((resolver, rechazar) => {
      const pedido = indexedDB.open('pruebas-c4', 1);
      pedido.onupgradeneeded = () => pedido.result.createObjectStore('datos');
      pedido.onsuccess = () => resolver(pedido.result);
      pedido.onerror = () => rechazar(pedido.error);
    });
  }

  async function idb(modoTx, operacion) {
    const base = await abrirIdb();
    try {
      return await new Promise((resolver, rechazar) => {
        const pedido = operacion(base.transaction('datos', modoTx).objectStore('datos'));
        pedido.onsuccess = () => resolver(pedido.result);
        pedido.onerror = () => rechazar(pedido.error);
      });
    } finally {
      base.close();
    }
  }

  async function guardarC4() {
    const aleatorio = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('');
    const marca = `c4-${new Date().toISOString()}-${aleatorio}`;
    const raiz = await navigator.storage.getDirectory();
    const escritor = await (await raiz.getFileHandle(ARCHIVO_C4, { create: true })).createWritable();
    await escritor.write(marca);
    await escritor.close();
    await idb('readwrite', (almacen) => almacen.put(marca, 'marca'));
    localStorage.setItem(CLAVE_C4, marca);
    registrar('ok', `Guardado ${marca} en OPFS, IndexedDB y localStorage · ${modo()}`);
  }

  async function revisarC4() {
    let opfs = 'no está';
    try {
      const raiz = await navigator.storage.getDirectory();
      opfs = await (await (await raiz.getFileHandle(ARCHIVO_C4)).getFile()).text();
    } catch (error) {
      if (error?.name !== 'NotFoundError') opfs = `error ${error?.name}`;
    }
    const indexada = (await idb('readonly', (almacen) => almacen.get('marca'))) ?? 'no está';
    const local = localStorage.getItem(CLAVE_C4) ?? 'no está';
    const cachés = (await caches.keys()).join(', ') || 'ninguna';
    registrar('info', `C4 · OPFS: ${opfs} · IndexedDB: ${indexada} · localStorage: ${local} · cachés: ${cachés} · ${modo()}`);
  }

  // ---------- Copiar resultados ----------
  async function copiar() {
    nodos.informe.value = informe();
    try {
      await navigator.clipboard.writeText(nodos.informe.value);
      registrar('ok', 'Resultados copiados: pégalos en el chat');
    } catch {
      nodos.informe.focus();
      nodos.informe.select();
      registrar('error', 'No se pudo copiar solo: el texto quedó seleccionado en el cuadro; cópialo a mano');
    }
  }

  // ---------- Construir la página ----------
  const otraVariante = VARIANTE === 'sin-tt'
    ? el('p', {}, 'Política: ', el('strong', { texto: 'sin Trusted Types' }), '. ', el('a', { href: './', texto: 'Volver a la versión con Trusted Types' }), '.')
    : el('p', {}, 'Política: ', el('strong', { texto: 'con Trusted Types' }), '. Si C1 falla aquí, repítela en la ', el('a', { href: 'sin-tt.html', texto: 'versión sin Trusted Types' }), '.');

  const faltaCliente = !CLIENTES[1] || CLIENTES[1] === 'PENDIENTE';
  const preguntaOpciones = ['No vi ventana', 'Se vio y se cerró sola', '1 toque', '2 toques', '3 o más toques'];
  nodos.pregunta.append(
    el('p', { texto: '¿Qué pasó en la ventana de Google?' }),
    el('div', { clase: 'botones' }, ...preguntaOpciones.map((opcion) => boton(opcion, () => {
      registrar('info', `Ventana de Google: ${opcion}`);
      nodos.pregunta.hidden = true;
    }, 'secundario'))),
  );

  nodos.cookies.addEventListener('change', () => {
    registrar('info', `Cookies de terceros bloqueadas (marcado a mano): ${nodos.cookies.checked ? 'sí' : 'no'}`);
  });
  nodos.selectorCliente.addEventListener('change', () => {
    estado.cliente = nodos.selectorCliente.value;
    estado.token = null;
    if (gsiLista()) crearCliente();
    registrar('info', `Cambio al cliente ${estado.cliente}; el token anterior se descartó de la memoria`);
  });

  fila('Versión', el('dd', { texto: `${VERSION} · ${VARIANTE}` }));
  fila('Modo', nodos.modo);
  fila('Service worker', nodos.sw);
  fila('Token', nodos.token);

  document.getElementById('app').append(
    el('h1', { texto: 'Pruebas C1 a C4' }),
    el('p', { clase: 'nota', texto: 'Página técnica de prueba, solo con la cuenta de Google de prueba. Sin datos reales.' }),
    otraVariante,

    el('h2', { texto: 'Estado' }),
    nodos.estado,
    el('label', { clase: 'casilla' }, nodos.cookies, 'Bloqueé las cookies de terceros en este navegador (C2)'),

    el('h2', { texto: 'C1 · Token de Google y Drive' }),
    ...(faltaCliente ? [el('p', { clase: 'alerta', texto: 'Falta el ID de cliente: esta versión no se puede probar todavía.' })] : []),
    ...(CLIENTES[2] ? [el('label', { para: 'cliente', texto: 'Cliente' }), nodos.selectorCliente] : []),
    el('label', { para: 'pista', texto: 'Correo de la cuenta de prueba (opcional; no se guarda ni se copia)' }),
    nodos.pista,
    el('div', { clase: 'botones' },
      boton('1. Cargar librería de Google', accion('Cargar librería', cargarGsi)),
      boton('2. Pedir token', accion('Pedir token', () => pedirToken('consent'))),
      boton('Renovar token', accion('Renovar token', () => pedirToken(''))),
      boton('Renovar sin gesto (en 12 s)', () => {
        registrar('info', 'En 12 s se pide un token sin gesto; no toques la pantalla durante 15 s');
        setTimeout(accion('Renovar sin gesto', () => pedirToken('', false)), 12000);
      }, 'secundario')),
    nodos.pregunta,
    el('div', { clase: 'botones' },
      boton('Escribir archivo', accion('Escribir', escribir)),
      boton('Listar archivos', accion('Listar', listar)),
      boton('Leer el último', accion('Leer', leerUltimo)),
      boton('Borrar los de prueba', accion('Borrar', borrarPruebas), 'secundario'),
      boton('Revocar permiso', accion('Revocar', revocar), 'secundario')),

    el('h2', { texto: 'C3 · Almacenamiento persistente' }),
    el('div', { clase: 'botones' },
      boton('Revisar', accion('Revisar almacenamiento', revisarAlmacenamiento)),
      boton('Pedir persistencia', accion('Pedir persistencia', pedirPersistencia)),
      boton('Probar OPFS en un worker', accion('OPFS en worker', probarOpfsWorker), 'secundario')),

    el('h2', { texto: 'C4 · Qué borra la desinstalación' }),
    el('div', { clase: 'botones' },
      boton('Guardar datos de prueba', accion('Guardar C4', guardarC4)),
      boton('Revisar datos de prueba', accion('Revisar C4', revisarC4))),

    el('h2', { texto: 'Registro' }),
    el('div', { clase: 'botones' },
      boton('Copiar resultados', accion('Copiar', copiar)),
      boton('Limpiar registro', () => {
        estado.registro.length = 0;
        nodos.registro.replaceChildren();
        nodos.informe.value = informe();
      }, 'secundario')),
    nodos.registro,
    el('label', { para: 'informe', texto: 'Resultados para pegar en el chat' }),
    nodos.informe,
  );

  // ---------- Arranque ----------
  registrar('info', `Página abierta · ${VERSION} · variante ${VARIANTE} · ${modo()}`);
  if (errorPolitica) registrar('error', `No se pudo crear la política de Trusted Types: ${errorPolitica}`);

  navigator.userAgentData?.getHighEntropyValues(['platformVersion', 'fullVersionList'])
    .then((datos) => {
      const navegadores = (datos.fullVersionList ?? []).map((n) => `${n.brand} ${n.version}`).join(', ');
      estado.plataforma = `${datos.platform} ${datos.platformVersion} · ${navegadores}`;
      nodos.informe.value = informe();
    })
    .catch(() => {});

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register(politica.createScriptURL('sw.js'), { scope: './', updateViaCache: 'none' })
      .then(() => {
        nodos.sw.textContent = 'registrado';
      })
      .catch((error) => {
        nodos.sw.textContent = 'falló';
        registrar('error', `Service worker: ${error?.message ?? error}`);
      });
  } else {
    nodos.sw.textContent = 'no disponible';
  }

  setInterval(() => {
    if (!estado.token) {
      nodos.token.textContent = 'sin token';
      return;
    }
    const restante = Math.max(0, Math.round((estado.vence - Date.now()) / 1000));
    nodos.token.textContent = `en memoria · vence en ${Math.floor(restante / 60)} min ${restante % 60} s (según expires_in)`;
  }, 1000);
})();
