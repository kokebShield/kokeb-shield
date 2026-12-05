import type { Config } from 'tailwindcss';
import tailwindPreset from '../../packages/ui/src/tailwind-preset';

const config: Config = {
  presets: [tailwindPreset],
  content: [
    './index.html',
    './src/**/*.{ts,tsx}',
    '../portal/src/**/*.{ts,tsx}',
    '../../packages/ui/src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {},
  },
  plugins: [],
};

export default config;
