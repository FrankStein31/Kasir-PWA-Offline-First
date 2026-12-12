(function (global) {
    'use strict';

    let deferredPrompt = null;
    let swRegistration = null;
    let isReloading = false;

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
    });

    global.isStandalonePwa = function () {
        return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
            || window.navigator.standalone === true;
    };

    global.triggerInstallPrompt = async function () {
        if (deferredPrompt) {
            deferredPrompt.prompt();
            const choice = await deferredPrompt.userChoice;
            deferredPrompt = null;
            return choice && choice.outcome === 'accepted';
        }
        return false;
    };

    function reloadOnce() {
        if (isReloading) return;
        isReloading = true;
        window.location.reload();
    }

    /**
     * Hard-refresh Cache Storage & Service Worker TANPA menyentuh IndexedDB
     * sehingga seluruh transaksi lokal, produk, dan antrean offline tetap aman 100%.
     */
    global.applyAppUpdateHardRefresh = async function () {
        if (!navigator.onLine) return false;
        try {
            if ('caches' in window) {
                const keys = await caches.keys();
                await Promise.all(keys.map((k) => caches.delete(k)));
            }
            if (swRegistration) {
                await swRegistration.update().catch(() => {});
                if (swRegistration.waiting) {
                    swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
                }
            }
        } catch (_) {}
        reloadOnce();
        return true;
    };

    global.checkForAppUpdate = async function () {
        if (!navigator.onLine) return false;
        if (swRegistration) {
            await swRegistration.update().catch(() => {});
            if (swRegistration.waiting) {
                swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
                return true;
            }
        }
        return false;
    };

    if ('serviceWorker' in navigator) {
        let hadController = Boolean(navigator.serviceWorker.controller);

        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (hadController) {
                reloadOnce();
            }
            hadController = true;
        });

        window.addEventListener('load', () => {
            navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
                swRegistration = reg;
                reg.addEventListener('updatefound', () => {
                    const installing = reg.installing;
                    if (!installing) return;
                    installing.addEventListener('statechange', () => {
                        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                            installing.postMessage({ type: 'SKIP_WAITING' });
                        }
                    });
                });
            }).catch(() => {});
        });
    }
})(window);
