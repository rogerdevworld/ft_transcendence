import { DM_Mono, Manrope } from 'next/font/google';

const fontSans = Manrope({
  subsets: ['latin'],
  variable: '--font-manrope'
});

const fontMono = DM_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-dm-mono'
});

export const fontVariables = `${fontSans.variable} ${fontMono.variable}`;
