import { Game } from './Game';
import './index.css';
import { sdk } from '@smoud/playable-sdk';

// Initialize the SDK
sdk.init((width: number, height: number) => {
  // Initialize game with container dimensions
  const game = new Game(width, height);

  // Set up all event listeners
  sdk.on('resize', game.resize, game);
  sdk.on('pause', game.pause, game);
  sdk.on('resume', game.resume, game);
  sdk.on('volume', game.volume, game);
  sdk.on('finish', game.finish, game);

  // Pause/resume when the page loses/gains focus or visibility changes
  const onWindowBlur = () => {
    try { game.pause(); } catch (e) { console.warn('[index] Failed to pause game on blur', e); }
  };
  const onWindowFocus = () => {
    try { game.resume(); } catch (e) { console.warn('[index] Failed to resume game on focus', e); }
  };

  window.addEventListener('blur', onWindowBlur);
  window.addEventListener('focus', onWindowFocus);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) onWindowBlur(); else onWindowFocus();
  });

  // Clean up event listeners when SDK fires finish (optional)
  sdk.on('finish', () => {
    window.removeEventListener('blur', onWindowBlur);
    window.removeEventListener('focus', onWindowFocus);
  });
});

if (__DEV__) {
  // Development mode
}
