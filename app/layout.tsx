import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'MotionPlay — Catch the Word', description: 'Learn English by moving, playing and catching words.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
