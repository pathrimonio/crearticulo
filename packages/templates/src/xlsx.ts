import { strToU8, zipSync } from 'fflate';

/**
 * Una hoja de cálculo .xlsx mínima (Office Open XML), escrita a mano para no
 * cargar una librería grande en el navegador. Admite texto y números, una fila
 * de encabezado en negrita y anchos de columna. Excel, Google Sheets y
 * LibreOffice la abren.
 */
export type Celda = string | number | null | undefined;

export interface Hoja {
  /** Hasta 31 caracteres, sin : \ / ? * [ ] */
  nombre: string;
  encabezados: string[];
  filas: Celda[][];
  /** Ancho de cada columna, en caracteres. */
  anchos?: number[];
}

const MAXIMO_POR_CELDA = 32767;

/** Quita lo que XML no admite y escapa lo demás. */
export function escaparXml(texto: string): string {
  return texto
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** A, B, ..., Z, AA, AB... */
export function letraDeColumna(indice: number): string {
  let n = indice + 1;
  let letras = '';
  while (n > 0) {
    const resto = (n - 1) % 26;
    letras = String.fromCharCode(65 + resto) + letras;
    n = Math.floor((n - 1) / 26);
  }
  return letras;
}

export function nombreDeHoja(nombre: string): string {
  const limpio = nombre.replace(/[:\\/?*[\]]/g, ' ').trim().slice(0, 31);
  return limpio || 'Hoja';
}

function celda(valor: Celda, referencia: string, estilo: number): string {
  const s = estilo ? ` s="${estilo}"` : '';
  if (valor === null || valor === undefined || valor === '') return '';
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? `<c r="${referencia}"${s}><v>${valor}</v></c>` : '';
  }
  const texto = escaparXml(valor.slice(0, MAXIMO_POR_CELDA));
  return `<c r="${referencia}" t="inlineStr"${s}><is><t xml:space="preserve">${texto}</t></is></c>`;
}

function hojaXml(hoja: Hoja): string {
  const filas = [hoja.encabezados as Celda[], ...hoja.filas].map((fila, i) => {
    const numero = i + 1;
    // Estilo 1: encabezado en negrita. Estilo 2: texto que se ajusta a la celda.
    const celdas = fila.map((valor, j) => celda(valor, `${letraDeColumna(j)}${numero}`, i === 0 ? 1 : 2)).join('');
    return `<row r="${numero}">${celdas}</row>`;
  }).join('');
  const columnas = hoja.anchos?.length
    ? `<cols>${hoja.anchos.map((ancho, j) => `<col min="${j + 1}" max="${j + 1}" width="${ancho}" customWidth="1"/>`).join('')}</cols>`
    : '';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    + `${columnas}<sheetData>${filas}</sheetData></worksheet>`;
}

const ESTILOS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
  + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
  + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="3">'
  + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
  + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
  + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

/** Arma el archivo .xlsx con una o más hojas. */
export function construirXlsx(hojas: Hoja[]): Uint8Array {
  if (hojas.length === 0) throw new Error('La hoja de cálculo necesita al menos una hoja');
  const nombres: string[] = [];
  for (const hoja of hojas) {
    let nombre = nombreDeHoja(hoja.nombre);
    for (let n = 2; nombres.includes(nombre); n += 1) nombre = `${nombreDeHoja(hoja.nombre).slice(0, 28)} ${n}`;
    nombres.push(nombre);
  }
  const archivos: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '</Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
      + '</Relationships>'),
    'xl/workbook.xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      + `<sheets>${nombres.map((nombre, i) => `<sheet name="${escaparXml(nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>`
      + '</workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
      + `<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
      + '</Relationships>'),
    'xl/styles.xml': strToU8(ESTILOS),
  };
  hojas.forEach((hoja, i) => {
    archivos[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(hojaXml(hoja));
  });
  return zipSync(archivos, { level: 6 });
}
