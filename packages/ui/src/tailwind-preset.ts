const preset = {
  content: [],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        border: 'var(--border)',
        ink: 'var(--text)',
        muted: 'var(--text-muted)',
        primary: 'var(--primary)',
        'primary-hover': 'var(--primary-hover)',
        'on-primary': 'var(--on-primary)',
        accent: 'var(--accent)',
        danger: 'var(--danger)',
        warning: 'var(--warning)',
        info: 'var(--info)',
        sage: 'var(--sage)',
        'on-sage': 'var(--on-sage)',
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'Noto Sans', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'Segoe UI', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        ethiopic: ['Noto Sans Ethiopic', 'Ebrima', 'Nyala', 'sans-serif'],
      },
      minHeight: {
        tap: '48px',
        exit: '56px',
      },
      minWidth: {
        tap: '48px',
        exit: '56px',
      },
      maxWidth: {
        column: '520px',
      },
      borderRadius: {
        card: '4px',
      },
    },
  },
};

export default preset;
