(function (global) {
    'use strict';

    /**
     * Mengembalikan daftar satuan yang berada dalam grup yang sama dengan satuan dasar produk.
     */
    function getSatuanSeGrup(units, satuanDasarId) {
        const dasar = units.find((u) => u.id === satuanDasarId);
        if (!dasar) return [];
        return units.filter((u) => u.grup === dasar.grup);
    }

    /**
     * Menghitung konversi satuan dan harga otomatis:
     * - faktorKonversi = faktor_satuan_beli / faktor_satuan_dasar_produk
     * - hargaSatuanBeli = harga_jual_dasar * faktorKonversi
     * - subtotal = qtyBeli * hargaSatuanBeli
     * - qtyStokTerpakai = qtyBeli * faktorKonversi (dalam satuan dasar produk)
     */
    function hitungKonversi(produk, satuanDasar, satuanBeli, qtyBeli) {
        const faktorDasar = Number(satuanDasar?.faktor_dasar || produk?.satuan_faktor || 1);
        const faktorBeli = Number(satuanBeli?.faktor_dasar || faktorDasar);
        const faktorKonversi = faktorDasar > 0 ? (faktorBeli / faktorDasar) : 1;

        const qty = Math.max(0, Number(qtyBeli) || 0);
        const hargaDasar = Number(produk?.harga_jual || 0);
        const hargaSatuanBeli = Math.round(hargaDasar * faktorKonversi * 100) / 100;
        const subtotal = Math.round(qty * hargaSatuanBeli * 100) / 100;
        const qtyStokTerpakai = Math.round(qty * faktorKonversi * 10000) / 10000;

        return {
            faktorKonversi,
            hargaSatuanBeli,
            subtotal,
            qtyStokTerpakai
        };
    }

    /**
     * Membatasi jumlah beli sesuai sisa stok produk dalam satuan beli yang dipilih.
     */
    function clampQtyToStock(produk, satuanDasar, satuanBeli, desiredQty) {
        const faktorDasar = Number(satuanDasar?.faktor_dasar || produk?.satuan_faktor || 1);
        const faktorBeli = Number(satuanBeli?.faktor_dasar || faktorDasar);
        const faktorKonversi = faktorDasar > 0 ? (faktorBeli / faktorDasar) : 1;
        const stokDasar = Math.max(0, Number(produk?.stok || 0));
        const maxQty = faktorKonversi > 0
            ? Math.round((stokDasar / faktorKonversi) * 10000) / 10000
            : stokDasar;
        const req = Math.max(0.01, Number(desiredQty) || 0.01);
        if (req > maxQty) {
            return { qty: maxQty, clamped: true, maxQty };
        }
        return { qty: req, clamped: false, maxQty };
    }

    global.KasirKonversi = {
        getSatuanSeGrup,
        hitungKonversi,
        clampQtyToStock
    };
})(window);
