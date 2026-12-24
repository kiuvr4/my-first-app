// Dipakai saat build untuk membuat www/vendor/tailwind.css (lihat build.yml)
const pink = Object.fromEntries([50, 100, 200, 300, 400, 500, 600].map(n => [n, `var(--pink-${n})`]));

module.exports = {
  content: ['./www/index.html'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'sans-serif'],
        display: ['"Nunito"', 'sans-serif']
      },
      colors: { pinkbrand: pink },
      boxShadow: {
        'pink-sm': '0 4px 14px -2px rgba(182, 104, 120, 0.12)',
        'pink-md': '0 10px 25px -5px rgba(182, 104, 120, 0.18)',
        'pink-lg': '0 16px 36px -6px rgba(182, 104, 120, 0.25)'
      }
    }
  }
};
