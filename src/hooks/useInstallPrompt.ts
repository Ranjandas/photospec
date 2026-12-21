import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * `beforeinstallprompt` can fire before React mounts, so the listener is
 * registered at module load (this file is imported from main.tsx) and the
 * deferred event is kept in a module-level store.
 */
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installed = true;
    notify();
  });
}

const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);

const isIOS = () =>
  typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

export type InstallMode =
  /** Already running as an installed app. */
  | 'installed'
  /** Browser offered a native install prompt (Chrome, Edge, Brave, Samsung, Opera…). */
  | 'prompt'
  /** iOS/iPadOS: must use Share → Add to Home Screen. */
  | 'ios'
  /** No programmatic prompt (Firefox, desktop Safari, or not yet offered): show manual steps. */
  | 'manual';

export function useInstallPrompt() {
  const [, force] = useState(0);

  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    const mq = window.matchMedia?.('(display-mode: standalone)');
    mq?.addEventListener?.('change', l);
    return () => {
      listeners.delete(l);
      mq?.removeEventListener?.('change', l);
    };
  }, []);

  const mode: InstallMode =
    installed || isStandalone()
      ? 'installed'
      : deferredPrompt
        ? 'prompt'
        : isIOS()
          ? 'ios'
          : 'manual';

  const promptInstall = async (): Promise<boolean> => {
    const evt = deferredPrompt;
    if (!evt) return false;
    deferredPrompt = null; // a prompt event can only be used once
    await evt.prompt();
    const { outcome } = await evt.userChoice;
    if (outcome === 'accepted') installed = true;
    notify();
    return outcome === 'accepted';
  };

  return { mode, promptInstall };
}
