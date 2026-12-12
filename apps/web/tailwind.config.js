/** @type {import('tailwindcss').Config} */

// Las distancias de las entradas se multiplican por --m-dist: con "reducir movimiento" vale 0 y solo queda el fundido.
const subir = (px) => `translateY(calc(${px}px * var(--m-dist, 1)))`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  future: {
    // En el celular, un toque no deja pegado el estilo de "pasar el mouse".
    hoverOnlyWhenSupported: true,
  },
  theme: {
    extend: {
      fontFamily: {
        // Instrument Sans para leer y Fraunces, una serifa de catálogo impreso, para los títulos de Crearticulo.
        sans: ['"Instrument Sans"', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['Fraunces', 'Georgia', 'ui-serif', 'serif'],
      },
      // Una salida rápida que frena suave: responde al toque sin sentirse brusca.
      transitionTimingFunction: {
        DEFAULT: 'cubic-bezier(0.23, 1, 0.32, 1)',
        salida: 'cubic-bezier(0.23, 1, 0.32, 1)',
        mover: 'cubic-bezier(0.77, 0, 0.175, 1)',
      },
      transitionDuration: {
        DEFAULT: '180ms',
      },
      // Las transiciones de siempre también animan el "hundirse" de los botones al tocarlos.
      transitionProperty: {
        DEFAULT: 'color, background-color, border-color, text-decoration-color, fill, stroke, opacity, box-shadow, transform, filter, scale',
        colors: 'color, background-color, border-color, text-decoration-color, fill, stroke, scale',
        shadow: 'box-shadow, scale',
      },
      keyframes: {
        deslizar: { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'translateX(300%)' } },
        aparecer: { '0%': { opacity: '0', transform: subir(6) }, '100%': { opacity: '1', transform: 'none' } },
        // Una pantalla nueva: sube un poco y aparece.
        entrar: { '0%': { opacity: '0', transform: subir(10) }, '100%': { opacity: '1', transform: 'none' } },
        // Un resultado terminado: el momento que más se nota.
        revelar: {
          '0%': { opacity: '0', transform: `${subir(18)} scale(0.985)` },
          '100%': { opacity: '1', transform: 'none' },
        },
        desvanecer: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        // El visto bueno de un ayudante que terminó.
        sello: {
          '0%': { opacity: '0', transform: 'scale(0.6)' },
          '60%': { opacity: '1', transform: 'scale(1.08)' },
          '100%': { opacity: '1', transform: 'none' },
        },
        // El brillo que recorre el tramo del ayudante que está trabajando.
        relevo: { '0%': { transform: 'translateX(-110%)' }, '100%': { transform: 'translateX(260%)' } },
        respirar: { '0%, 100%': { opacity: '1' }, '50%': { opacity: '0.45' } },
      },
      animation: {
        aparecer: 'aparecer .24s cubic-bezier(0.23, 1, 0.32, 1)',
        entrar: 'entrar .32s cubic-bezier(0.23, 1, 0.32, 1)',
        revelar: 'revelar .6s cubic-bezier(0.16, 1, 0.3, 1)',
        desvanecer: 'desvanecer .18s cubic-bezier(0.23, 1, 0.32, 1)',
        sello: 'sello .42s cubic-bezier(0.23, 1, 0.32, 1)',
        relevo: 'relevo 1.6s linear infinite',
        respirar: 'respirar 1.8s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
