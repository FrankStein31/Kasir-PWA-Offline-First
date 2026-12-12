"""
Skrip Playwright untuk mengambil screenshot showcase GitHub Aplikasi Kasir - Heidy.
Menghasilkan gambar ke folder docs/screenshots/.
"""
import os
from playwright.sync_api import sync_playwright

URL = "https://kasirheidy.test"
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "docs", "screenshots")
os.makedirs(OUT_DIR, exist_ok=True)


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            ignore_https_errors=True,
            viewport={"width": 412, "height": 860},
            device_scale_factor=2,
        )
        page = context.new_page()

        # 1. Dashboard (Light)
        page.goto(URL, wait_until="networkidle")
        page.wait_for_timeout(600)
        page.screenshot(path=os.path.join(OUT_DIR, "01-dashboard-light.png"))

        # 2. Dashboard (Dark)
        page.click('[data-action="toggle-theme"]')
        page.wait_for_timeout(450)
        page.screenshot(path=os.path.join(OUT_DIR, "02-dashboard-dark.png"))
        page.click('[data-action="toggle-theme"]')
        page.wait_for_timeout(350)

        # 3. Kasir - Pilih Produk + Floating Cart Bar
        page.click('[data-nav="view-kasir"]')
        page.wait_for_selector(".product-tile:not(.is-out)")
        page.locator(".product-tile", has_text="Gula Pasir Putih").click()
        page.locator(".product-tile", has_text="Minyak Goreng Curah").click()
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT_DIR, "03-kasir-katalog.png"))

        # 4. Kasir - Keranjang & Konversi Satuan (kg -> ons)
        page.click(".floating-cart-bar")
        page.wait_for_selector(".cart-item")
        page.click('[data-pick-unit="0"][data-unit-id="01J00000000000000000000002"]')  # ons
        page.fill('[data-cart-qty="0"]', "5")
        page.locator('[data-cart-qty="0"]').dispatch_event("change")
        page.click('[data-quick-pay="20000"]')
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT_DIR, "04-kasir-keranjang.png"))

        # Kosongkan keranjang agar bersih
        page.click('[data-action="clear-cart"]')
        page.wait_for_timeout(200)

        # 5. Produk - Perlu Restok & Stok Aman
        page.click('[data-nav="view-produk"]')
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT_DIR, "05-produk-restock.png"))

        # 6. Satuan & Konversi
        page.click('[data-ptab="satuan"]')
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT_DIR, "06-master-satuan.png"))

        # 7. Riwayat & Perbandingan Mingguan
        page.click('[data-nav="view-riwayat"]')
        page.wait_for_selector("#riwayat-cmp-chart")
        page.wait_for_timeout(450)
        page.screenshot(path=os.path.join(OUT_DIR, "07-riwayat-mingguan.png"))

        # 8. Modal Detail Nota & Cetak Struk
        page.locator('[data-view-tx]').first.click()
        page.wait_for_selector(".modal-overlay.is-open")
        page.wait_for_timeout(350)
        page.screenshot(path=os.path.join(OUT_DIR, "08-detail-nota.png"))
        page.click('[data-close-modal="1"]')
        page.wait_for_timeout(300)

        browser.close()
    print("Screenshots saved to:", OUT_DIR)


if __name__ == "__main__":
    run()
