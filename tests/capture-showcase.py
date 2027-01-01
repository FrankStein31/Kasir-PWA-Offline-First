"""
Skrip Playwright untuk mengambil screenshot showcase GitHub Kasir PWA Offline-First.
Menghasilkan 10 gambar beresolusi tinggi (2x DPR) ke folder docs/screenshots/.
"""
import os
from playwright.sync_api import sync_playwright
from showcase_fixture import attach_showcase_bootstrap

URL = os.environ.get("KASIR_SHOWCASE_URL", "https://kasirheidy.test")
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "docs", "screenshots")
os.makedirs(OUT_DIR, exist_ok=True)


def save_shot(page, filename):
    target = os.path.join(OUT_DIR, filename)
    tmp = target + ".tmp.png"
    page.screenshot(path=tmp, type="png")
    os.replace(tmp, target)


def run():
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            ignore_https_errors=True,
            service_workers="block",
            viewport={"width": 412, "height": 860},
            device_scale_factor=2,
        )
        attach_showcase_bootstrap(context)
        page = context.new_page()
        page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
        page.on("console", lambda msg: errors.append(f"console.error: {msg.text}") if msg.type == "error" else None)

        # 1. Dashboard (Light)
        page.goto(URL, wait_until="networkidle")
        page.wait_for_timeout(700)
        save_shot(page, "01-dashboard-light.png")

        # 2. Dashboard (Dark)
        page.click('[data-action="toggle-theme"]')
        page.wait_for_timeout(450)
        save_shot(page, "02-dashboard-dark.png")
        page.click('[data-action="toggle-theme"]')
        page.wait_for_timeout(350)

        # 3. Kasir - Pilih Produk + Floating Cart Bar
        page.click('[data-nav="view-kasir"]')
        page.wait_for_selector(".product-tile:not(.is-out)")
        page.locator(".product-tile", has_text="Gula Pasir Putih").click()
        page.locator(".product-tile", has_text="Minyak Goreng Curah").click()
        page.wait_for_timeout(350)
        save_shot(page, "03-kasir-katalog.png")

        # 4. Kasir - Keranjang & Konversi Satuan (kg -> ons)
        page.click(".floating-cart-bar")
        page.wait_for_selector(".cart-item")
        page.evaluate("const tc = document.getElementById('toast-container'); if (tc) tc.innerHTML = '';")
        page.click('[data-pick-unit="0"][data-unit-id="01J00000000000000000000002"]')  # ons
        page.fill('[data-cart-qty="0"]', "5")
        page.locator('[data-cart-qty="0"]').dispatch_event("change")
        page.click('[data-quick-pay="20000"]')
        page.wait_for_timeout(350)
        save_shot(page, "04-kasir-keranjang.png")

        # Kosongkan keranjang agar bersih
        page.click('[data-action="clear-cart"]')
        page.wait_for_timeout(200)

        # 5. Produk - Perlu Restok & Stok Aman
        page.click('[data-nav="view-produk"]')
        page.evaluate("const tc = document.getElementById('toast-container'); if (tc) tc.innerHTML = '';")
        page.wait_for_timeout(350)
        save_shot(page, "05-produk-restock.png")

        # 6. Satuan & Konversi
        page.click('[data-ptab="satuan"]')
        page.wait_for_timeout(350)
        save_shot(page, "06-master-satuan.png")

        # 7. Riwayat & Perbandingan Mingguan
        page.click('[data-nav="view-riwayat"]')
        page.wait_for_selector("#riwayat-cmp-chart")
        page.wait_for_timeout(500)
        save_shot(page, "07-riwayat-mingguan.png")

        # 8. Modal Detail Nota & Cetak Struk
        page.locator('[data-view-tx]').first.click()
        page.wait_for_selector(".modal-overlay.is-open")
        page.wait_for_timeout(350)
        save_shot(page, "08-detail-nota.png")
        page.click('[data-close-modal="1"]')
        page.wait_for_timeout(300)

        # 9. Pengaturan Identitas, Logo & Bahasa (ID / EN)
        page.click('[data-nav="view-dashboard"]')
        page.wait_for_timeout(300)
        page.click('[data-action="open-settings"]')
        page.wait_for_selector("#form-settings")
        page.wait_for_timeout(350)
        save_shot(page, "09-pengaturan-toko.png")

        # 10. Tentang Aplikasi & Install PWA
        page.click('[data-action="open-about"]')
        page.wait_for_selector("#btn-check-update")
        page.wait_for_timeout(350)
        save_shot(page, "10-tentang-aplikasi.png")
        page.click('[data-close-modal="1"]')
        page.wait_for_timeout(200)

        browser.close()

    print("Screenshots saved to:", OUT_DIR)
    if errors:
        print("Console/Page errors:", errors)
        raise SystemExit(1)


if __name__ == "__main__":
    run()
