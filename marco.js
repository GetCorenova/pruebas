// Contra marcos (01 §5): el CSS oculta la página y solo este script la muestra,
// y solo si no está dentro de un marco. Va en un archivo propio, sin nada en línea.
if (self === top) {
  document.documentElement.classList.add('visible');
}
