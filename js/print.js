(function (global) {
    'use strict';

    function formatRp(num) {
        return 'Rp ' + Math.round(Number(num) || 0).toLocaleString('id-ID');
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function printStruk(transaksi, paperWidth = '58mm', settings = {}) {
        const root = document.getElementById('print-receipt-root');
        if (!root || !transaksi) return;

        const t = (global.KasirI18n && global.KasirI18n.t) ? global.KasirI18n.t : (k) => k;
        const storeTitle = (settings.app_name || 'KASIR HEIDY').toUpperCase();
        const storeFooter = settings.receipt_footer || 'Terima kasih telah berbelanja';

        const itemsHtml = (transaksi.items || []).map((item) => `
            <div class="rcp-item">
                <div class="rcp-item-name">${escapeHtml(item.nama_produk)}</div>
                <div class="rcp-item-row">
                    <span>${Number(item.qty_beli)} ${escapeHtml(item.nama_satuan_beli)} x ${formatRp(item.harga_satuan_beli)}</span>
                    <span>${formatRp(item.subtotal)}</span>
                </div>
            </div>
        `).join('');

        const metodeLabel = {
            tunai: t('method_tunai'),
            qris: t('method_qris'),
            transfer: t('method_transfer')
        }[transaksi.metode_bayar] || t('method_tunai');

        root.className = `print-only paper-${paperWidth}`;
        root.innerHTML = `
            <div class="rcp-paper">
                <div class="rcp-header">
                    <div class="rcp-title">${escapeHtml(storeTitle)}</div>
                    <div class="rcp-sub">${escapeHtml(t('receipt_note_label'))}: ${escapeHtml(transaksi.nomor_nota)}</div>
                    <div class="rcp-sub">${escapeHtml(transaksi.tanggal)}</div>
                </div>
                <div class="rcp-divider"></div>
                <div class="rcp-items">${itemsHtml}</div>
                <div class="rcp-divider"></div>
                <div class="rcp-summary">
                    <div class="rcp-row"><span>${escapeHtml(t('subtotal_label'))}</span><span>${formatRp(transaksi.subtotal)}</span></div>
                    ${Number(transaksi.diskon) > 0 ? `<div class="rcp-row"><span>Diskon</span><span>-${formatRp(transaksi.diskon)}</span></div>` : ''}
                    <div class="rcp-row rcp-total"><span>Total</span><span>${formatRp(transaksi.total_akhir)}</span></div>
                    <div class="rcp-row"><span>${escapeHtml(t('receipt_pay'))} (${escapeHtml(metodeLabel)})</span><span>${formatRp(transaksi.jumlah_bayar)}</span></div>
                    <div class="rcp-row"><span>${escapeHtml(t('change_label'))}</span><span>${formatRp(transaksi.kembalian)}</span></div>
                </div>
                <div class="rcp-divider"></div>
                <div class="rcp-footer">${escapeHtml(storeFooter)}</div>
            </div>
        `;

        setTimeout(() => {
            global.print();
        }, 60);
    }

    global.KasirPrint = { printStruk };
})(window);
