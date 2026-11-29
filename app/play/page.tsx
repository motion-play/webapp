import Link from 'next/link';
export default function Play(){return <main className="shell"><Link className="brand" href="/">Motion<span>Play</span></Link><section className="center panel"><h1>Play Catch the Word</h1><p className="muted">Open the host screen on your laptop or TV, then scan its QR code with your phone.</p><Link className="btn" href="/host">Open host screen</Link></section></main>}
