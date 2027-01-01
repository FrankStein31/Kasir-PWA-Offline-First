/**
 * Penyimpanan Lokal IndexedDB menggunakan Dexie.js (Offline-First & Terisolasi per Tenant)
 */
(function (global) {
    'use strict';

    let currentTenantKey = 'default';
    let db = openDatabase('kasir_heidy_db');

    function openDatabase(dbName) {
        const instance = new Dexie(dbName);
        instance.version(1).stores({
            categories: 'id, nama',
            units: 'id, nama, kode, grup',
            products: 'id, kategori_id, satuan_dasar_id, nama, kode, aktif',
            transactions: 'id, client_uuid, nomor_nota, tanggal, metode_bayar',
            syncQueue: '++queueId, entity, action, status, createdAt',
            appPrefs: 'key'
        });
        return instance;
    }

    function initTenantDb(tenantId) {
        const safeKey = String(tenantId || 'default').replace(/[^a-zA-Z0-9_-]/g, '');
        if (safeKey === currentTenantKey && db) {
            return db;
        }
        try {
            if (db && typeof db.close === 'function') {
                db.close();
            }
        } catch (_) {}
        currentTenantKey = safeKey;
        const dbName = safeKey === 'default' ? 'kasir_heidy_db' : `kasir_heidy_db_${safeKey}`;
        db = openDatabase(dbName);
        return db;
    }

    function getDb() {
        return db;
    }

    function generateUlid() {
        const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
        let timeMs = Date.now();
        let timeChars = '';
        for (let i = 9; i >= 0; i--) {
            const mod = timeMs % 32;
            timeChars = alphabet[mod] + timeChars;
            timeMs = Math.floor(timeMs / 32);
        }
        let randChars = '';
        const bytes = new Uint8Array(16);
        if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
            global.crypto.getRandomValues(bytes);
        } else {
            for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
        }
        for (let i = 0; i < 16; i++) {
            randChars += alphabet[bytes[i] % 32];
        }
        return timeChars + randChars;
    }

    function generateUuid() {
        if (global.crypto && typeof global.crypto.randomUUID === 'function') {
            return global.crypto.randomUUID();
        }
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = (Math.random() * 16) | 0;
            const v = c === 'x' ? r : (r & 0x3) | 0x8;
            return v.toString(16);
        });
    }

    async function getPref(key, fallback = null) {
        const row = await db.appPrefs.get(key);
        return row ? row.value : fallback;
    }

    async function setPref(key, value) {
        await db.appPrefs.put({ key, value });
    }

    global.KasirDB = {
        get db() { return db; },
        getDb,
        initTenantDb,
        generateUlid,
        generateUuid,
        getPref,
        setPref
    };
})(window);
