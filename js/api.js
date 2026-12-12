(function (global) {
    'use strict';

    async function request(action, method = 'GET', body = null) {
        const url = `api.php?action=${encodeURIComponent(action)}`;
        const options = {
            method,
            headers: {
                'Accept': 'application/json'
            }
        };

        if (body !== null && method !== 'GET') {
            options.headers['Content-Type'] = 'application/json';
            options.body = JSON.stringify(body);
        }

        try {
            const res = await fetch(url, options);
            const json = await res.json().catch(() => ({}));
            return {
                ok: res.ok && json.success !== false,
                status: res.status,
                offline: Boolean(json.offline),
                data: json.data ?? null,
                message: json.message || (res.ok ? 'Berhasil.' : 'Permintaan gagal.'),
                errors: json.errors || {}
            };
        } catch (err) {
            return {
                ok: false,
                status: 0,
                offline: true,
                data: null,
                message: 'Tidak ada koneksi ke server.',
                errors: {}
            };
        }
    }

    async function upload(action, formData) {
        const url = `api.php?action=${encodeURIComponent(action)}`;
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Accept': 'application/json' },
                body: formData
            });
            const json = await res.json().catch(() => ({}));
            return {
                ok: res.ok && json.success !== false,
                status: res.status,
                offline: Boolean(json.offline),
                data: json.data ?? null,
                message: json.message || (res.ok ? 'Berhasil.' : 'Gagal mengunggah file.'),
                errors: json.errors || {}
            };
        } catch (err) {
            return {
                ok: false,
                status: 0,
                offline: true,
                data: null,
                message: 'Tidak ada koneksi ke server.',
                errors: {}
            };
        }
    }

    global.KasirAPI = { request, upload };
})(window);
