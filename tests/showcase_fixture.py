"""
Helper fixture showcase untuk Playwright (capture-showcase.py & build_demo_video.py).
Menggunakan data demo sembako yang rapi & konsisten saat merender screenshot/video
tanpa mengubah database lokal pengguna.
"""
import json

DEMO_DATE_INIT_SCRIPT = """
(() => {
    const OrigDate = Date;
    const targetStart = new OrigDate('2026-12-12T18:00:00+07:00').getTime();
    const realStart = OrigDate.now();
    const offset = targetStart - realStart;

    class ShiftedDate extends OrigDate {
        constructor(...args) {
            if (args.length === 0) {
                super(OrigDate.now() + offset);
            } else {
                super(...args);
            }
        }
        static now() {
            return OrigDate.now() + offset;
        }
    }
    ShiftedDate.UTC = OrigDate.UTC;
    ShiftedDate.parse = OrigDate.parse;
    window.Date = ShiftedDate;
})();
"""

SHOWCASE_CATEGORIES = [
    {"id": "01J00000000000000000000101", "nama": "Sembako", "keterangan": "Kebutuhan pokok harian"},
    {"id": "01J00000000000000000000102", "nama": "Sayur & Bumbu", "keterangan": "Bumbu dapur & bahan segar"},
    {"id": "01J00000000000000000000103", "nama": "Minuman & Kemasan", "keterangan": "Minuman & produk kemasan"},
]

SHOWCASE_UNITS = [
    {"id": "01J00000000000000000000001", "nama": "Gram", "kode": "gr", "grup": "berat", "faktor_dasar": 1.0},
    {"id": "01J00000000000000000000002", "nama": "Ons", "kode": "ons", "grup": "berat", "faktor_dasar": 100.0},
    {"id": "01J00000000000000000000003", "nama": "Kilogram", "kode": "kg", "grup": "berat", "faktor_dasar": 1000.0},
    {"id": "01J00000000000000000000004", "nama": "Pcs", "kode": "pcs", "grup": "jumlah", "faktor_dasar": 1.0},
    {"id": "01J00000000000000000000005", "nama": "Lusin", "kode": "lsn", "grup": "jumlah", "faktor_dasar": 12.0},
    {"id": "01J00000000000000000000006", "nama": "Kodi", "kode": "kodi", "grup": "jumlah", "faktor_dasar": 20.0},
    {"id": "01J00000000000000000000007", "nama": "Mililiter", "kode": "ml", "grup": "volume", "faktor_dasar": 1.0},
    {"id": "01J00000000000000000000008", "nama": "Liter", "kode": "L", "grup": "volume", "faktor_dasar": 1000.0},
]

SHOWCASE_PRODUCTS = [
    {
        "id": "01JSHOWCASE000000000000001", "kategori_id": "01J00000000000000000000102",
        "satuan_dasar_id": "01J00000000000000000000003", "kode": "SYR-002", "nama": "Bawang Merah Brebes",
        "harga_jual": 40000.0, "harga_modal": 34000.0, "stok": 0.0, "stok_minimum": 2.0, "aktif": 1,
        "kategori_nama": "Sayur & Bumbu", "satuan_nama": "Kilogram", "satuan_kode": "kg",
        "satuan_grup": "berat", "satuan_faktor": 1000.0,
    },
    {
        "id": "01JSHOWCASE000000000000002", "kategori_id": "01J00000000000000000000102",
        "satuan_dasar_id": "01J00000000000000000000003", "kode": "SYR-001", "nama": "Cabai Rawit Merah",
        "harga_jual": 60000.0, "harga_modal": 50000.0, "stok": 0.0, "stok_minimum": 1.0, "aktif": 1,
        "kategori_nama": "Sayur & Bumbu", "satuan_nama": "Kilogram", "satuan_kode": "kg",
        "satuan_grup": "berat", "satuan_faktor": 1000.0,
    },
    {
        "id": "01JSHOWCASE000000000000003", "kategori_id": "01J00000000000000000000101",
        "satuan_dasar_id": "01J00000000000000000000008", "kode": "SMB-002", "nama": "Minyak Goreng Curah",
        "harga_jual": 18000.0, "harga_modal": 15500.0, "stok": 0.5, "stok_minimum": 3.0, "aktif": 1,
        "kategori_nama": "Sembako", "satuan_nama": "Liter", "satuan_kode": "L",
        "satuan_grup": "volume", "satuan_faktor": 1000.0,
    },
    {
        "id": "01JSHOWCASE000000000000004", "kategori_id": "01J00000000000000000000101",
        "satuan_dasar_id": "01J00000000000000000000003", "kode": "SMB-003", "nama": "Gula Pasir Putih",
        "harga_jual": 18000.0, "harga_modal": 15000.0, "stok": 23.5, "stok_minimum": 5.0, "aktif": 1,
        "kategori_nama": "Sembako", "satuan_nama": "Kilogram", "satuan_kode": "kg",
        "satuan_grup": "berat", "satuan_faktor": 1000.0,
    },
    {
        "id": "01JSHOWCASE000000000000005", "kategori_id": "01J00000000000000000000101",
        "satuan_dasar_id": "01J00000000000000000000003", "kode": "SMB-004", "nama": "Beras Pandan Wangi",
        "harga_jual": 16000.0, "harga_modal": 13500.0, "stok": 41.0, "stok_minimum": 10.0, "aktif": 1,
        "kategori_nama": "Sembako", "satuan_nama": "Kilogram", "satuan_kode": "kg",
        "satuan_grup": "berat", "satuan_faktor": 1000.0,
    },
    {
        "id": "01JSHOWCASE000000000000006", "kategori_id": "01J00000000000000000000101",
        "satuan_dasar_id": "01J00000000000000000000003", "kode": "SMB-005", "nama": "Tepung Terigu Segitiga",
        "harga_jual": 14000.0, "harga_modal": 11500.0, "stok": 17.0, "stok_minimum": 4.0, "aktif": 1,
        "kategori_nama": "Sembako", "satuan_nama": "Kilogram", "satuan_kode": "kg",
        "satuan_grup": "berat", "satuan_faktor": 1000.0,
    },
    {
        "id": "01JSHOWCASE000000000000007", "kategori_id": "01J00000000000000000000102",
        "satuan_dasar_id": "01J00000000000000000000003", "kode": "SYR-003", "nama": "Bawang Putih Kating",
        "harga_jual": 44000.0, "harga_modal": 37000.0, "stok": 5.5, "stok_minimum": 2.0, "aktif": 1,
        "kategori_nama": "Sayur & Bumbu", "satuan_nama": "Kilogram", "satuan_kode": "kg",
        "satuan_grup": "berat", "satuan_faktor": 1000.0,
    },
    {
        "id": "01JSHOWCASE000000000000008", "kategori_id": "01J00000000000000000000101",
        "satuan_dasar_id": "01J00000000000000000000003", "kode": "SMB-001", "nama": "Telur Ayam Kampung",
        "harga_jual": 32000.0, "harga_modal": 28000.0, "stok": 7.0, "stok_minimum": 2.0, "aktif": 1,
        "kategori_nama": "Sembako", "satuan_nama": "Kilogram", "satuan_kode": "kg",
        "satuan_grup": "berat", "satuan_faktor": 1000.0,
    },
    {
        "id": "01JSHOWCASE000000000000009", "kategori_id": "01J00000000000000000000102",
        "satuan_dasar_id": "01J00000000000000000000003", "kode": "SYR-004", "nama": "Tomat Segar",
        "harga_jual": 15000.0, "harga_modal": 11000.0, "stok": 8.0, "stok_minimum": 2.0, "aktif": 1,
        "kategori_nama": "Sayur & Bumbu", "satuan_nama": "Kilogram", "satuan_kode": "kg",
        "satuan_grup": "berat", "satuan_faktor": 1000.0,
    },
    {
        "id": "01JSHOWCASE000000000000010", "kategori_id": "01J00000000000000000000103",
        "satuan_dasar_id": "01J00000000000000000000005", "kode": "MNM-001", "nama": "Mie Instan Goreng",
        "harga_jual": 36000.0, "harga_modal": 31000.0, "stok": 13.6667, "stok_minimum": 3.0, "aktif": 1,
        "kategori_nama": "Minuman & Kemasan", "satuan_nama": "Lusin", "satuan_kode": "lsn",
        "satuan_grup": "jumlah", "satuan_faktor": 12.0,
    },
    {
        "id": "01JSHOWCASE000000000000011", "kategori_id": "01J00000000000000000000103",
        "satuan_dasar_id": "01J00000000000000000000004", "kode": "MNM-002", "nama": "Air Mineral 600ml",
        "harga_jual": 4000.0, "harga_modal": 2800.0, "stok": 70.0, "stok_minimum": 12.0, "aktif": 1,
        "kategori_nama": "Minuman & Kemasan", "satuan_nama": "Pcs", "satuan_kode": "pcs",
        "satuan_grup": "jumlah", "satuan_faktor": 1.0,
    },
    {
        "id": "01JSHOWCASE000000000000012", "kategori_id": "01J00000000000000000000103",
        "satuan_dasar_id": "01J00000000000000000000008", "kode": "MNM-003", "nama": "Sirup Cocopandan",
        "harga_jual": 22000.0, "harga_modal": 18000.0, "stok": 11.0, "stok_minimum": 3.0, "aktif": 1,
        "kategori_nama": "Minuman & Kemasan", "satuan_nama": "Liter", "satuan_kode": "L",
        "satuan_grup": "volume", "satuan_faktor": 1000.0,
    },
]


def attach_showcase_bootstrap(context):
    """Menerapkan jam demo & katalog showcase sembako secara non-destruktif pada Playwright context."""
    context.add_init_script(DEMO_DATE_INIT_SCRIPT)

    def handle_bootstrap(route):
        response = route.fetch()
        try:
            body = response.json()
        except Exception:
            route.fulfill(response=response)
            return

        if isinstance(body, dict) and isinstance(body.get("data"), dict):
            data = body["data"]
            data["categories"] = SHOWCASE_CATEGORIES
            data["units"] = SHOWCASE_UNITS
            data["products"] = SHOWCASE_PRODUCTS
            txs = data.get("transactions") or []
            data["transactions"] = [
                tx for tx in txs
                if str(tx.get("tanggal") or "") <= "2026-12-12 23:59:59"
            ]
            route.fulfill(
                status=response.status,
                headers={"Content-Type": "application/json; charset=utf-8"},
                body=json.dumps(body),
            )
            return

        route.fulfill(response=response)

    context.route("**/api.php?action=bootstrap*", handle_bootstrap)
