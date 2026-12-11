/**
 * Tipografías que la vista previa y las plantillas saben cargar (Google Fonts).
 * El Estratega solo puede elegir de esta lista, así la marca siempre se ve igual
 * en la web, el PDF y las imágenes.
 */
export const TIPOGRAFIAS_DISPONIBLES = [
  'Inter',
  'Lato',
  'Montserrat',
  'Nunito',
  'Open Sans',
  'Poppins',
  'Raleway',
  'Work Sans',
  'DM Sans',
  'Playfair Display',
  'Fraunces',
  'Lora',
  'Merriweather',
  'Cormorant Garamond',
  'DM Serif Display',
  'Abril Fatface',
  'Pacifico',
  'Caveat',
  'Bebas Neue',
  'Oswald',
] as const;

export type Tipografia = (typeof TIPOGRAFIAS_DISPONIBLES)[number];
