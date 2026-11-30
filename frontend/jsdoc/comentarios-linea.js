// Plugin de JSDoc: el frontend documenta sus funciones con comentarios de línea (//).
// Antes de analizar cada archivo, convierte en memoria el bloque de "//" que está justo
// encima de una función en un comentario de documentación (/** ... */). Las funciones
// sin comentario reciben uno vacío para que igual aparezcan en la documentación.
// El código fuente del proyecto no se modifica.

const DECLARACION = /^\s*(export\s+)?(default\s+)?((async\s+)?function\b|(const|let)\s+[\w$]+\s*=\s*(async\s*)?(\(|function\b|[\w$]+\s*=>))/;
const LINEA = /^\s*\/\/\s?(.*)$/;

exports.handlers = {
  beforeParse(e) {
    const lineas = e.source.split(/\r?\n/);
    for (let i = 0; i < lineas.length; i++) {
      if (!DECLARACION.test(lineas[i])) continue;
      let inicio = i;
      while (inicio > 0 && LINEA.test(lineas[inicio - 1])) inicio--;
      if (inicio === i) {
        // Función sin comentario: se marca en la misma línea para que también aparezca en el índice.
        if (!/\*\/\s*$/.test(lineas[i - 1] || '')) lineas[i] = lineas[i].replace(/^(\s*)/, '$1/** */ ');
        continue;
      }
      const sangria = lineas[inicio].match(/^\s*/)[0];
      const texto = lineas.slice(inicio, i).map((l) => l.match(LINEA)[1].replace(/\*\//g, '* /'));
      // Se conserva el número de líneas para que los enlaces al código fuente sigan siendo exactos.
      texto.forEach((t, k) => {
        const abre = k === 0 ? '/** ' : ' * ';
        const cierra = k === texto.length - 1 ? ' */' : '';
        lineas[inicio + k] = sangria + abre + t + cierra;
      });
    }
    e.source = lineas.join('\n');
  }
};
