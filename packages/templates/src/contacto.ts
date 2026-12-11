/**
 * US-CRE-15: los datos de contacto del negocio, listos para ir en las piezas
 * para redes y en el PDF. Se limpian para que se lean igual en todas partes:
 * "@usuario" en Instagram y TikTok, la web sin "https://" y sin barra final.
 */
export const REDES_DEL_NEGOCIO = ['whatsapp', 'instagram', 'tiktok', 'facebook', 'web'] as const;
export type RedSocial = (typeof REDES_DEL_NEGOCIO)[number];
export type RedesDelNegocio = Partial<Record<RedSocial, string | null | undefined>>;

export interface LineaDeContacto {
  red: RedSocial;
  /** "WhatsApp", "Instagram"… */
  etiqueta: string;
  /** Lo que se imprime: "999 888 777", "@dulcevalle", "dulcevalle.pe". */
  texto: string;
}

export const ETIQUETA_DE_RED: Record<RedSocial, string> = {
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  facebook: 'Facebook',
  web: 'Web',
};

const DOMINIO: Partial<Record<RedSocial, RegExp>> = {
  instagram: /^(?:https?:\/\/)?(?:www\.)?instagram\.com\//i,
  tiktok: /^(?:https?:\/\/)?(?:www\.)?tiktok\.com\//i,
  facebook: /^(?:https?:\/\/)?(?:www\.|m\.)?(?:facebook|fb)\.com\//i,
};

function sinBarras(texto: string): string {
  return texto.replace(/[?#].*$/, '').replace(/\/+$/, '');
}

/** Cómo se muestra un dato de contacto, o '' si no hay nada que mostrar. */
export function textoDeContacto(red: RedSocial, valor: string | null | undefined): string {
  const limpio = (valor ?? '').trim();
  if (!limpio) return '';
  switch (red) {
    case 'instagram':
    case 'tiktok': {
      const usuario = sinBarras(limpio.replace(DOMINIO[red]!, '')).replace(/^@+/, '').split('/')[0]!.trim();
      return usuario ? `@${usuario}` : '';
    }
    case 'facebook': {
      const pagina = sinBarras(limpio.replace(DOMINIO.facebook!, ''));
      if (!pagina) return '';
      return DOMINIO.facebook!.test(limpio) ? `facebook.com/${pagina}` : pagina;
    }
    case 'web':
      return sinBarras(limpio.replace(/^https?:\/\//i, ''));
    default:
      return limpio.replace(/\s+/g, ' ');
  }
}

/** Los contactos que el dueño dejó, en un orden fijo: primero WhatsApp. */
export function lineasDeContacto(redes: RedesDelNegocio | Record<string, string | null | undefined> | null | undefined): LineaDeContacto[] {
  if (!redes) return [];
  const lineas: LineaDeContacto[] = [];
  for (const red of REDES_DEL_NEGOCIO) {
    const texto = textoDeContacto(red, (redes as RedesDelNegocio)[red]);
    if (texto) lineas.push({ red, etiqueta: ETIQUETA_DE_RED[red], texto });
  }
  return lineas;
}

/** En una sola línea, para el pie del PDF: "WhatsApp 999 888 777 · @dulcevalle". */
export function contactoEnUnaLinea(lineas: LineaDeContacto[], maximo = 3): string {
  return lineas
    .slice(0, maximo)
    .map((l) => (l.red === 'whatsapp' || (l.red === 'facebook' && !l.texto.includes('facebook.com')) ? `${l.etiqueta} ${l.texto}` : l.texto))
    .join(' · ');
}
