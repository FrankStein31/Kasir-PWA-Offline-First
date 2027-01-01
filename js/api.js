(function (global) {
    'use strict';

    const AUTH_TOKEN_KEY = 'kasir_auth_token';

    function getAuthToken() {
        try {
            return localStorage.getItem(AUTH_TOKEN_KEY) || '';
        } catch (_) {
            return '';
        }
    }

    function setAuthToken(token) {
        try {
            if (token) {
                localStorage.setItem(AUTH_TOKEN_KEY, token);
            } else {
                localStorage.removeItem(AUTH_TOKEN_KEY);
            }
        } catch (_) {}
    }

    function clearAuthToken() {
        setAuthToken('');
    }

    async function safeParseJson(response) {
        if (response.status >= 500) {
            return {
                isServerDown: true,
                json: { success: false, offline: true, message: 'Server sedang gangguan sementara.' }
            };
        }
        const text = await response.text();
        try {
            return { isServerDown: false, json: JSON.parse(text) };
        } catch (_) {
            const cleaned = text.trim();
            const jsonStart = cleaned.indexOf('{');
            const jsonEnd = cleaned.lastIndexOf('}');
            if (jsonStart !== -1 && jsonEnd > jsonStart) {
                try {
                    return { isServerDown: false, json: JSON.parse(cleaned.slice(jsonStart, jsonEnd + 1)) };
                } catch (_) {}
            }
            const isHtmlChallenge = response.ok && /<html|<!doctype|<script/i.test(text);
            return {
                isServerDown: true,
                isHtmlSessionExpired: isHtmlChallenge,
                json: { success: false, offline: true, message: 'Server memberikan respons yang tidak valid.' }
            };
        }
    }

    async function request(action, method = 'GET', body = null, timeoutMs = 15000, queryParams = null) {
        let url = `api.php?action=${encodeURIComponent(action)}`;
        if (queryParams && typeof queryParams === 'object') {
            for (const [k, v] of Object.entries(queryParams)) {
                if (v !== undefined && v !== null && v !== '') {
                    url += `&${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`;
                }
            }
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        const headers = {
            'Accept': 'application/json'
        };
        const tok = getAuthToken();
        if (tok) {
            headers['X-Auth-Token'] = tok;
        }

        const options = {
            method,
            signal: controller.signal,
            headers
        };

        if (body !== null && method !== 'GET') {
            options.headers['Content-Type'] = 'application/json';
            options.body = JSON.stringify(body);
        }

        try {
            const res = await fetch(url, options);
            clearTimeout(timer);
            const { isServerDown, isHtmlSessionExpired = false, json } = await safeParseJson(res);
            return {
                ok: !isServerDown && res.ok && json.success !== false,
                status: res.status,
                offline: isServerDown || Boolean(json.offline),
                serverDown: isServerDown,
                isHtmlSessionExpired,
                data: json.data ?? null,
                message: json.message || (res.ok ? 'Berhasil.' : 'Permintaan gagal.'),
                errors: json.errors || {}
            };
        } catch (err) {
            clearTimeout(timer);
            return {
                ok: false,
                status: 0,
                offline: true,
                serverDown: true,
                data: null,
                message: err && err.name === 'AbortError'
                    ? 'Koneksi ke server melebihi batas waktu.'
                    : 'Tidak ada koneksi ke server.',
                errors: {}
            };
        }
    }

    async function upload(action, formData, timeoutMs = 20000) {
        const url = `api.php?action=${encodeURIComponent(action)}`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        const headers = { 'Accept': 'application/json' };
        const tok = getAuthToken();
        if (tok) {
            headers['X-Auth-Token'] = tok;
        }

        try {
            const res = await fetch(url, {
                method: 'POST',
                signal: controller.signal,
                headers,
                body: formData
            });
            clearTimeout(timer);
            const { isServerDown, json } = await safeParseJson(res);
            return {
                ok: !isServerDown && res.ok && json.success !== false,
                status: res.status,
                offline: isServerDown || Boolean(json.offline),
                serverDown: isServerDown,
                data: json.data ?? null,
                message: json.message || (res.ok ? 'Berhasil.' : 'Gagal mengunggah file.'),
                errors: json.errors || {}
            };
        } catch (_) {
            clearTimeout(timer);
            return {
                ok: false,
                status: 0,
                offline: true,
                serverDown: true,
                data: null,
                message: 'Tidak ada koneksi ke server.',
                errors: {}
            };
        }
    }

    global.KasirAPI = { request, upload, getAuthToken, setAuthToken, clearAuthToken };
})(window);
