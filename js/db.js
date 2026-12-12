/**
 * Penyimpanan Lokal IndexedDB menggunakan Dexie.js (Offline-First)
 */
(function (global) {
    'use strict';

    const db = new Dexie('kasir_heidy_db');

    db.version(1).stores({
        categories: 'id, nama',
        units: 'id, nama, kode, grup',
        products: 'id, kategori_id, satuan_dasar_id, nama, kode, aktif',
        transactions: 'id, client_uuid, nomor_nota, tanggal, metode_bayar',
        syncQueue: '++queueId, entity, action, status, createdAt',
        appPrefs: 'key'
    });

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
        db,
        generateUlid,
        generateUuid,
        getPref,
        setPref
    };
})(window);
