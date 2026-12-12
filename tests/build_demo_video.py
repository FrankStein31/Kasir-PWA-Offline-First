"""
Produser Video Demo 1080p (1920x1080, 30fps) untuk Kasir PWA Offline-First.
Menggabungkan rekaman aplikasi asli via Playwright dalam bingkai 3D Glassmorphism
dan audio BGM felt-piano/ambient yang dihasilkan secara prosedural + ffmpeg.
"""
import os
import math
import wave
import struct
import shutil
import subprocess
import numpy as np
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD_DIR = os.path.join(ROOT, "tests", "_video_build")
OUT_DIR = os.path.join(ROOT, "docs", "demo")
os.makedirs(BUILD_DIR, exist_ok=True)
os.makedirs(OUT_DIR, exist_ok=True)

URL = "https://kasirheidy.test"
OUT_MP4 = os.path.join(OUT_DIR, "kasir-pwa-demo.mp4")
OUT_GIF = os.path.join(OUT_DIR, "kasir-pwa-demo.gif")


def record_app_clips():
    """Merekam 3 klip interaksi asli aplikasi di viewport mobile (412x860)."""
    clip_dir = os.path.join(BUILD_DIR, "clips")
    os.makedirs(clip_dir, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # Klip 1: Dashboard & Produk Restok
        ctx1 = browser.new_context(
            ignore_https_errors=True,
            viewport={"width": 412, "height": 860},
            record_video_dir=clip_dir,
            record_video_size={"width": 412, "height": 860},
        )
        page1 = ctx1.new_page()
        page1.goto(URL, wait_until="networkidle")
        page1.wait_for_timeout(1200)
        page1.click('[data-action="toggle-theme"]')
        page1.wait_for_timeout(1200)
        page1.click('[data-action="toggle-theme"]')
        page1.wait_for_timeout(800)
        page1.click('[data-nav="view-produk"]')
        page1.wait_for_timeout(1800)
        v1_path = page1.video.path()
        ctx1.close()
        shutil.move(v1_path, os.path.join(clip_dir, "clip1_dash.webm"))

        # Klip 2: Kasir Pilih Produk + Konversi Satuan (kg -> ons) + Nota
        ctx2 = browser.new_context(
            ignore_https_errors=True,
            viewport={"width": 412, "height": 860},
            record_video_dir=clip_dir,
            record_video_size={"width": 412, "height": 860},
        )
        page2 = ctx2.new_page()
        page2.goto(URL, wait_until="networkidle")
        page2.click('[data-nav="view-kasir"]')
        page2.wait_for_timeout(1000)
        page2.locator(".product-tile", has_text="Gula Pasir Putih").click()
        page2.wait_for_timeout(700)
        page2.locator(".product-tile", has_text="Minyak Goreng Curah").click()
        page2.wait_for_timeout(900)
        page2.click(".floating-cart-bar")
        page2.wait_for_timeout(900)
        page2.click('[data-pick-unit="0"][data-unit-id="01J00000000000000000000002"]')  # ons
        page2.wait_for_timeout(800)
        page2.fill('[data-cart-qty="0"]', "5")
        page2.locator('[data-cart-qty="0"]').dispatch_event("change")
        page2.wait_for_timeout(1000)
        page2.click('[data-quick-pay="20000"]')
        page2.wait_for_timeout(1200)
        v2_path = page2.video.path()
        ctx2.close()
        shutil.move(v2_path, os.path.join(clip_dir, "clip2_kasir.webm"))

        # Klip 3: Riwayat Mingguan & Bulanan
        ctx3 = browser.new_context(
            ignore_https_errors=True,
            viewport={"width": 412, "height": 860},
            record_video_dir=clip_dir,
            record_video_size={"width": 412, "height": 860},
        )
        page3 = ctx3.new_page()
        page3.goto(URL, wait_until="networkidle")
        page3.click('[data-nav="view-riwayat"]')
        page3.wait_for_timeout(1600)
        page3.click('[data-rperiod="monthly"]')
        page3.wait_for_timeout(1600)
        page3.locator('[data-view-tx]').first.click()
        page3.wait_for_timeout(1600)
        v3_path = page3.video.path()
        ctx3.close()
        shutil.move(v3_path, os.path.join(clip_dir, "clip3_riwayat.webm"))

        browser.close()

    return (
        os.path.join(clip_dir, "clip1_dash.webm"),
        os.path.join(clip_dir, "clip2_kasir.webm"),
        os.path.join(clip_dir, "clip3_riwayat.webm"),
    )


def generate_bgm(wav_path, duration_sec=36.0, sr=44100):
    """Menghasilkan BGM ambient warm felt-piano & pad lembut dalam stereo."""
    n = int(duration_sec * sr)
    t = np.linspace(0, duration_sec, n, endpoint=False)

    # Progresi akor Cmaj7 -> Am7 -> Fmaj7 -> G6 (frekuensi Hz)
    chords = [
        [261.63, 329.63, 392.00, 493.88],  # Cmaj7
        [220.00, 261.63, 329.63, 392.00],  # Am7
        [174.61, 220.00, 261.63, 329.63],  # Fmaj7
        [196.00, 246.94, 293.66, 329.63],  # G6
    ]
    bar_len = 3.0
    audio_l = np.zeros(n, dtype=np.float64)
    audio_r = np.zeros(n, dtype=np.float64)

    for bar_idx in range(int(math.ceil(duration_sec / bar_len))):
        start_s = bar_idx * bar_len
        end_s = min(duration_sec, (bar_idx + 1) * bar_len)
        i0 = int(start_s * sr)
        i1 = int(end_s * sr)
        if i1 <= i0:
            continue
        lt = t[i0:i1] - start_s
        env = np.exp(-lt * 1.1) * (1.0 - np.exp(-lt * 25.0))
        chord = chords[bar_idx % len(chords)]

        bar_sig_l = np.zeros(i1 - i0)
        bar_sig_r = np.zeros(i1 - i0)
        for k, freq in enumerate(chord):
            tone = 0.22 * np.sin(2 * np.pi * freq * lt) + 0.06 * np.sin(2 * np.pi * freq * 2 * lt)
            delay_s = k * 0.14
            note_env = np.where(lt >= delay_s, np.exp(-(lt - delay_s) * 1.4) * (1.0 - np.exp(-(lt - delay_s) * 35.0)), 0.0)
            pan = 0.35 + 0.3 * (k / 3.0)
            bar_sig_l += tone * note_env * (1.0 - pan * 0.4)
            bar_sig_r += tone * note_env * (0.6 + pan * 0.4)

        # Soft sub pad
        pad = 0.12 * np.sin(2 * np.pi * (chord[0] / 2.0) * lt) * env
        audio_l[i0:i1] += bar_sig_l + pad
        audio_r[i0:i1] += bar_sig_r + pad

    # Fade in & fade out global
    fade_n = int(1.5 * sr)
    audio_l[:fade_n] *= np.linspace(0, 1, fade_n)
    audio_r[:fade_n] *= np.linspace(0, 1, fade_n)
    audio_l[-fade_n:] *= np.linspace(1, 0, fade_n)
    audio_r[-fade_n:] *= np.linspace(1, 0, fade_n)

    peak = max(np.max(np.abs(audio_l)), np.max(np.abs(audio_r)), 1e-6)
    scale = 0.28 / peak
    pcm_l = np.clip(audio_l * scale * 32767, -32767, 32767).astype(np.int16)
    pcm_r = np.clip(audio_r * scale * 32767, -32767, 32767).astype(np.int16)

    interleaved = np.empty(n * 2, dtype=np.int16)
    interleaved[0::2] = pcm_l
    interleaved[1::2] = pcm_r

    with wave.open(wav_path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(interleaved.tobytes())


def render_studio_scenes(c1, c2, c3):
    """Merender panggung studio 1920x1080 HTML5 + 3D Glassmorphism menjadi video MP4."""
    # Konversi klip webm ke mp4 agar mudah diputar Chromium headless
    mp4_clips = []
    for idx, webm in enumerate([c1, c2, c3], start=1):
        mp4 = os.path.join(BUILD_DIR, f"clip{idx}.mp4")
        subprocess.run([
            "ffmpeg", "-y", "-i", webm,
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an", mp4
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        mp4_clips.append(mp4)

    logo_path = os.path.join(ROOT, "icons", "icon.png").replace("\\", "/")
    c1_url = "file:///" + mp4_clips[0].replace("\\", "/")
    c2_url = "file:///" + mp4_clips[1].replace("\\", "/")
    c3_url = "file:///" + mp4_clips[2].replace("\\", "/")
    logo_url = "file:///" + logo_path

    stage_html = os.path.join(BUILD_DIR, "stage.html")
    with open(stage_html, "w", encoding="utf-8") as f:
        f.write(f"""<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    width: 1920px; height: 1080px; overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    background: radial-gradient(circle at 18% 20%, #D8E8F8 0%, #E6EBF2 45%, #DCE5F2 100%);
    color: #0F172A;
    position: relative;
  }}
  .orb {{
    position: absolute; border-radius: 50%; filter: blur(90px); opacity: 0.55;
  }}
  .orb-1 {{ width: 620px; height: 620px; background: #38BDF8; top: -180px; right: -120px; }}
  .orb-2 {{ width: 520px; height: 520px; background: #93C5FD; bottom: -160px; left: -120px; }}
  .scene {{
    position: absolute; inset: 0;
    display: flex; align-items: center; justify-content: center;
    opacity: 0; transform: translateY(18px) scale(0.985);
    transition: opacity 650ms cubic-bezier(0.16, 1, 0.3, 1), transform 650ms cubic-bezier(0.16, 1, 0.3, 1);
    padding: 70px 110px;
  }}
  .scene.active {{ opacity: 1; transform: translateY(0) scale(1); }}
  .glass-card {{
    background: rgba(255, 255, 255, 0.72);
    backdrop-filter: blur(22px);
    border: 1.5px solid rgba(255, 255, 255, 0.9);
    border-radius: 32px;
    box-shadow: 0 28px 65px rgba(15, 23, 42, 0.12), inset 0 1px 0 rgba(255,255,255,0.9);
  }}
  .open-wrap {{
    text-align: center; padding: 64px 86px; max-width: 1120px;
  }}
  .logo-lg {{
    width: 136px; height: 136px; border-radius: 32px;
    box-shadow: 0 16px 36px rgba(14, 165, 233, 0.28);
    margin-bottom: 28px;
  }}
  h1 {{ font-size: 68px; font-weight: 800; letter-spacing: -0.03em; color: #0F172A; margin-bottom: 14px; }}
  .sub {{ font-size: 28px; color: #475569; margin-bottom: 34px; font-weight: 500; }}
  .pill-row {{ display: flex; justify-content: center; gap: 16px; flex-wrap: wrap; }}
  .pill {{
    padding: 12px 24px; border-radius: 999px; font-size: 20px; font-weight: 700;
    background: rgba(14, 165, 233, 0.12); color: #0284C7;
    border: 1px solid rgba(14, 165, 233, 0.25);
  }}
  .demo-grid {{
    display: grid; grid-template-columns: 1fr 480px; gap: 80px; align-items: center; width: 100%; max-width: 1560px;
  }}
  .demo-info {{ display: flex; flex-direction: column; gap: 22px; }}
  .eyebrow {{
    display: inline-block; align-self: flex-start;
    padding: 8px 18px; border-radius: 999px; font-size: 18px; font-weight: 700;
    background: #0EA5E9; color: #FFFFFF; letter-spacing: 0.04em; text-transform: uppercase;
  }}
  .demo-title {{ font-size: 54px; font-weight: 800; line-height: 1.12; letter-spacing: -0.025em; }}
  .demo-desc {{ font-size: 25px; color: #475569; line-height: 1.45; }}
  .feature-box {{ padding: 24px 28px; display: flex; flex-direction: column; gap: 12px; }}
  .feat-item {{ font-size: 22px; font-weight: 600; color: #1E293B; display: flex; align-items: center; gap: 12px; }}
  .dot {{ width: 12px; height: 12px; border-radius: 50%; background: #0EA5E9; flex-shrink: 0; }}
  .phone-3d {{
    width: 412px; height: 860px; border-radius: 44px; padding: 12px;
    background: linear-gradient(145deg, #1E293B, #0F172A);
    box-shadow: -28px 36px 70px rgba(15, 23, 42, 0.28), 0 0 0 2px rgba(255,255,255,0.2);
    transform: perspective(1400px) rotateY(-12deg) rotateX(4deg);
    overflow: hidden;
  }}
  .phone-3d video {{
    width: 100%; height: 100%; object-fit: cover; border-radius: 34px; display: block;
  }}
  .watermark {{
    position: absolute; top: 34px; left: 48px;
    display: flex; align-items: center; gap: 14px;
    padding: 10px 18px; border-radius: 18px;
    background: rgba(255,255,255,0.68); backdrop-filter: blur(12px);
    border: 1px solid rgba(255,255,255,0.85);
    font-size: 18px; font-weight: 700; color: #0F172A; z-index: 10;
  }}
  .watermark img {{ width: 32px; height: 32px; border-radius: 8px; }}
</style>
</head>
<body>
  <div class="orb orb-1"></div>
  <div class="orb orb-2"></div>

  <div class="watermark">
    <img src="{logo_url}" alt="Logo">
    <span>Kasir PWA Offline-First · Dibuat oleh Frankie Steinlie</span>
  </div>

  <!-- Scene 1: Opening -->
  <div id="sc1" class="scene active">
    <div class="glass-card open-wrap">
      <img class="logo-lg" src="{logo_url}" alt="Logo">
      <h1>Kasir PWA Offline-First</h1>
      <p class="sub">Aplikasi Kasir Cepat, Ringan, &amp; Tetap Jalan Tanpa Koneksi Internet</p>
      <div class="pill-row">
        <span class="pill">100% Offline IndexedDB</span>
        <span class="pill">Auto-Sync MySQL</span>
        <span class="pill">Konversi Satuan Otomatis</span>
        <span class="pill">Cetak Struk 58mm / 80mm</span>
      </div>
    </div>
  </div>

  <!-- Scene 2: Dashboard & Restok -->
  <div id="sc2" class="scene">
    <div class="demo-grid">
      <div class="demo-info">
        <span class="eyebrow">01 · Dashboard &amp; Stok</span>
        <h2 class="demo-title">Pantau Omzet &amp; Stok Menipis Secara Real-Time</h2>
        <p class="demo-desc">Ringkasan omzet harian dan bulanan lengkap dengan persentase perbandingan serta mode Terang &amp; Gelap.</p>
        <div class="glass-card feature-box">
          <div class="feat-item"><span class="dot"></span>Grafik pemasukan 7 hari terakhir</div>
          <div class="feat-item"><span class="dot"></span>Produk habis &amp; menipis otomatis di paling atas</div>
          <div class="feat-item"><span class="dot"></span>Tombol Tambah Stok cepat 1-ketuk</div>
        </div>
      </div>
      <div class="phone-3d"><video id="vid1" src="{c1_url}" muted playsinline></video></div>
    </div>
  </div>

  <!-- Scene 3: Kasir & Konversi Satuan -->
  <div id="sc3" class="scene">
    <div class="demo-grid">
      <div class="demo-info">
        <span class="eyebrow">02 · Kasir &amp; Konversi</span>
        <h2 class="demo-title">Hitung Harga &amp; Konversi Satuan Otomatis</h2>
        <p class="demo-desc">Produk berharga per kilogram dapat langsung dibeli dalam ons atau gram dengan pemotongan stok otomatis.</p>
        <div class="glass-card feature-box">
          <div class="feat-item"><span class="dot"></span>1 kg = 10 ons = 1.000 gram otomatis</div>
          <div class="feat-item"><span class="dot"></span>Floating Cart Bar &amp; tombol bayar cepat</div>
          <div class="feat-item"><span class="dot"></span>Penyesuaian otomatis saat sisa stok terbatas</div>
        </div>
      </div>
      <div class="phone-3d"><video id="vid2" src="{c2_url}" muted playsinline></video></div>
    </div>
  </div>

  <!-- Scene 4: Riwayat & Perbandingan -->
  <div id="sc4" class="scene">
    <div class="demo-grid">
      <div class="demo-info">
        <span class="eyebrow">03 · Laporan &amp; Struk</span>
        <h2 class="demo-title">Perbandingan Mingguan, Bulanan &amp; Cetak Struk</h2>
        <p class="demo-desc">Bandingkan performa penjualan minggu ini vs minggu lalu, bulan ini vs bulan lalu, serta cetak struk thermal 58mm/80mm.</p>
        <div class="glass-card feature-box">
          <div class="feat-item"><span class="dot"></span>Grafik perbandingan mingguan &amp; bulanan</div>
          <div class="feat-item"><span class="dot"></span>Filter metode bayar (Tunai, QRIS, Transfer)</div>
          <div class="feat-item"><span class="dot"></span>Auto-sync otomatis ke MySQL saat online</div>
        </div>
      </div>
      <div class="phone-3d"><video id="vid3" src="{c3_url}" muted playsinline></video></div>
    </div>
  </div>

  <!-- Scene 5: End Card -->
  <div id="sc5" class="scene">
    <div class="glass-card open-wrap">
      <img class="logo-lg" src="{logo_url}" alt="Logo">
      <h1>Kasir PWA Offline-First</h1>
      <p class="sub">Dibuat oleh <strong>Frankie Steinlie</strong> (@FrankStein31)</p>
      <div class="pill-row">
        <span class="pill">Installable PWA</span>
        <span class="pill">Bilingual ID / EN</span>
        <span class="pill">PHP + MySQL + Dexie.js</span>
      </div>
    </div>
  </div>

<script>
  function showScene(id, vidId) {{
    document.querySelectorAll('.scene').forEach(s => s.classList.remove('active'));
    const el = document.getElementById(id);
    if (el) el.classList.add('active');
    if (vidId) {{
      const v = document.getElementById(vidId);
      if (v) {{ v.currentTime = 0; v.play().catch(() => {{}}); }}
    }}
  }}
</script>
</body>
</html>""")

    raw_video_dir = os.path.join(BUILD_DIR, "master_rec")
    os.makedirs(raw_video_dir, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        ctx = browser.new_context(
            viewport={"width": 1920, "height": 1080},
            record_video_dir=raw_video_dir,
            record_video_size={"width": 1920, "height": 1080},
        )
        page = ctx.new_page()
        page.goto("file:///" + stage_html.replace("\\", "/"), wait_until="load")

        # Timeline ~30 detik
        page.wait_for_timeout(4500)                 # Scene 1: 4.5s
        page.evaluate("showScene('sc2', 'vid1')")
        page.wait_for_timeout(6500)                 # Scene 2: 6.5s
        page.evaluate("showScene('sc3', 'vid2')")
        page.wait_for_timeout(8500)                 # Scene 3: 8.5s
        page.evaluate("showScene('sc4', 'vid3')")
        page.wait_for_timeout(6500)                 # Scene 4: 6.5s
        page.evaluate("showScene('sc5', null)")
        page.wait_for_timeout(4000)                 # Scene 5: 4.0s

        master_webm = page.video.path()
        ctx.close()
        browser.close()

    bgm_wav = os.path.join(BUILD_DIR, "bgm.wav")
    generate_bgm(bgm_wav, duration_sec=32.0)

    subprocess.run([
        "ffmpeg", "-y",
        "-i", master_webm,
        "-i", bgm_wav,
        "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "160k", "-shortest",
        "-movflags", "+faststart",
        OUT_MP4
    ], check=True)

    # Buat GIF ringan (800px, 10fps) agar langsung tampil & berputar inline di GitHub README
    subprocess.run([
        "ffmpeg", "-y",
        "-i", OUT_MP4,
        "-vf", "fps=10,scale=800:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer",
        "-loop", "0",
        OUT_GIF
    ], check=True)


if __name__ == "__main__":
    print("1. Merekam klip interaksi aplikasi via Playwright...")
    clips = record_app_clips()
    print("2. Merender panggung 3D Glassmorphism 1920x1080 + audio BGM...")
    render_studio_scenes(*clips)
    size_mb = round(os.path.getsize(OUT_MP4) / (1024 * 1024), 2)
    print(f"Selesai! Video demo tersimpan di: {OUT_MP4} ({size_mb} MB)")
