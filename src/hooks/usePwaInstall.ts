import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mq = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone,
  );
  return mq || iosStandalone;
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(detectStandalone);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showInstructions, setShowInstructions] = useState(false);

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 3500);
  };

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      showToast('App installed! You can launch it from your home screen.');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    // Watch service worker for available updates
    let regRef: ServiceWorkerRegistration | undefined;
    let onControllerChange: (() => void) | undefined;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (!reg) return;
          regRef = reg;
          if (reg.waiting) setUpdateAvailable(true);

          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (
                installing.state === 'installed' &&
                navigator.serviceWorker.controller
              ) {
                setUpdateAvailable(true);
              }
            });
          });
        })
        .catch(() => {
          // ignore SW registration errors in dev
        });

      onControllerChange = () => {
        window.location.reload();
      };
      navigator.serviceWorker.addEventListener(
        'controllerchange',
        onControllerChange,
      );
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      if (onControllerChange && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener(
          'controllerchange',
          onControllerChange,
        );
      }
      void regRef;
    };
  }, []);

  const triggerUpdate = async () => {
    if (!('serviceWorker' in navigator)) {
      window.location.reload();
      return;
    }

    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        showToast('App is up to date.');
        return;
      }

      if (reg.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        showToast('Updating to the latest version...');
        window.setTimeout(() => window.location.reload(), 600);
        return;
      }

      await reg.update();
      if (reg.waiting || reg.installing) {
        setUpdateAvailable(true);
        showToast('Update found — refreshing...');
        window.setTimeout(() => window.location.reload(), 800);
      } else {
        showToast('You are already on the latest version.');
      }
    } catch {
      showToast('Could not check for updates right now.');
    }
  };

  const triggerInstallOrUpdate = async () => {
    if (isInstalled || updateAvailable) {
      await triggerUpdate();
      return;
    }

    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }

    // Fallback for iOS Safari / browsers that don't expose beforeinstallprompt
    setShowInstructions(true);
  };

  return {
    isInstalled,
    updateAvailable,
    statusMessage,
    showInstructions,
    setShowInstructions,
    triggerInstallOrUpdate,
    triggerUpdate,
  };
}
