import { ArrowUpRight, AudioLines, Github, Info } from 'lucide-react';
import './MusicPage.scss';

export default function MusicPage() {
  const openMusicLibrary = () => {
    window.dispatchEvent(new Event('eco:open-music-library'));
  };

  return (
    <main id="main" className="page-main music-page" tabIndex={-1}>
      <section className="music-page-card">
        <span className="eyebrow">MUSIC LIBRARY</span>
        <span className="music-page-icon" aria-hidden="true"><AudioLines size={28} /></span>
        <h1>Your listening space.</h1>
        <p>Play the shared playlist, add audio from this device, or manage your private saved links in the music library.</p>
        <div className="music-page-actions">
          <button type="button" className="primary-button" onClick={openMusicLibrary}><AudioLines size={16} /> Open music library <ArrowUpRight size={15} /></button>
          <a className="secondary-button" href="/about.html"><Info size={16} /> About <ArrowUpRight size={15} /></a>
          <a className="secondary-button" href="https://github.com/simoouahbiGHALINOA" target="_blank" rel="noreferrer"><Github size={16} /> GitHub profile <ArrowUpRight size={15} /></a>
        </div>
      </section>
    </main>
  );
}
