(function (global) {
    'use strict';

    const { request } = global.KasirAPI;

    function getActiveDb() {
        return global.KasirDB.getDb();
    }

    async function enqueue(entity, action, payload) {
        const db = getActiveDb();
        await db.syncQueue.add({
            entity,
            action,
            payload,
            status: 'pending',
            createdAt: Date.now()
        });
    }

    async function getPendingCount() {
        const db = getActiveDb();
        return db.syncQueue.count();
    }

    async function flushQueue() {
        const db = getActiveDb();
        const items = await db.syncQueue.orderBy('queueId').toArray();
        let synced = 0;

        for (const item of items) {
            const res = await request(item.action, 'POST', item.payload);
            if (res.status === 401) {
                return { stoppedOffline: false, unauthorized: true, synced };
            }
            if (res.offline || res.status === 0 || res.status >= 500) {
                return { stoppedOffline: true, isHtmlSessionExpired: Boolean(res.isHtmlSessionExpired), synced };
            }
            if (res.ok || res.status === 422 || res.status === 404 || res.status === 403) {
                await db.syncQueue.delete(item.queueId);
                synced++;
            }
        }

        return { stoppedOffline: false, synced };
    }

    async function pullBootstrap() {
        const res = await request('bootstrap', 'GET');
        if (res.status === 401) {
            return { ok: false, unauthorized: true, offline: false };
        }
        if (!res.ok || !res.data) {
            return {
                ok: false,
                offline: res.offline,
                serverDown: Boolean(res.serverDown),
                isHtmlSessionExpired: Boolean(res.isHtmlSessionExpired)
            };
        }

        const pending = await getPendingCount();
        if (pending > 0) {
            return { ok: true, skippedOverwrite: true, appVersion: res.data.app_version || null };
        }

        const db = getActiveDb();
        const { categories = [], units = [], products = [], transactions = [], settings = null, feature_flags = null, app_version = null } = res.data;

        await db.transaction('rw', db.categories, db.units, db.products, db.transactions, db.appPrefs, async () => {
            await db.categories.clear();
            if (categories.length) await db.categories.bulkPut(categories);

            await db.units.clear();
            if (units.length) await db.units.bulkPut(units);

            await db.products.clear();
            if (products.length) await db.products.bulkPut(products);

            await db.transactions.clear();
            if (transactions.length) await db.transactions.bulkPut(transactions);

            if (settings) {
                await db.appPrefs.put({ key: 'settings', value: settings });
            }

            if (feature_flags && typeof feature_flags === 'object') {
                await db.appPrefs.put({ key: 'feature_flags', value: feature_flags });
            }
        });

        return { ok: true, data: res.data, appVersion: app_version };
    }

    async function syncAll() {
        const flushRes = await flushQueue();
        if (flushRes.unauthorized) {
            return { ok: false, unauthorized: true, offline: false, synced: flushRes.synced };
        }
        if (flushRes.stoppedOffline) {
            return {
                ok: false,
                offline: true,
                serverDown: true,
                isHtmlSessionExpired: Boolean(flushRes.isHtmlSessionExpired),
                synced: flushRes.synced
            };
        }
        const pullRes = await pullBootstrap();
        return {
            ok: pullRes.ok,
            unauthorized: Boolean(pullRes.unauthorized),
            offline: Boolean(pullRes.offline),
            serverDown: Boolean(pullRes.serverDown),
            isHtmlSessionExpired: Boolean(pullRes.isHtmlSessionExpired),
            synced: flushRes.synced,
            appVersion: pullRes.appVersion || null
        };
    }

    global.KasirSync = {
        enqueue,
        getPendingCount,
        flushQueue,
        pullBootstrap,
        syncAll
    };
})(window);
