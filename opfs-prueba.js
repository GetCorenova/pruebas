// Worker de prueba: ¿funciona el acceso síncrono a OPFS en este equipo?
// Es la base de opfs-sahpool (D-023). Escribe, lee y borra un archivo propio.
self.onmessage = async () => {
  const nombre = 'prueba-sah.bin';
  let manija;
  try {
    const raiz = await navigator.storage.getDirectory();
    const archivo = await raiz.getFileHandle(nombre, { create: true });
    manija = await archivo.createSyncAccessHandle();
    const escrito = new TextEncoder().encode('prueba ' + new Date().toISOString());
    manija.truncate(0);
    manija.write(escrito, { at: 0 });
    manija.flush();
    const leido = new Uint8Array(manija.getSize());
    manija.read(leido, { at: 0 });
    manija.close();
    manija = undefined;
    await raiz.removeEntry(nombre);
    const igual = leido.length === escrito.length && leido.every((b, i) => b === escrito[i]);
    self.postMessage({ ok: igual, detalle: igual ? 'escribió, leyó y borró ' + escrito.length + ' bytes' : 'lo leído no coincide' });
  } catch (error) {
    if (manija) manija.close();
    self.postMessage({ ok: false, detalle: (error && error.name) + ': ' + (error && error.message) });
  }
};
