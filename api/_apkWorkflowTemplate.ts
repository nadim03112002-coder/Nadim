import fs from "fs";
import path from "path";

const FALLBACK_WORKFLOW_YAML = `name: Build SCHOOL+ Android APK

permissions:
  contents: write

on:
  push:
    branches:
      - main
      - master
    paths-ignore:
      - '**.md'
      - '.aistudio/**'
  workflow_dispatch:
    inputs:
      school_id:
        description: "School ID for automated callback"
        required: false
        default: ""
      school_name:
        description: "School App Name (blank = SCHOOL+)"
        required: false
        default: ""
      school_code:
        description: "School Code / ID for auto-launch (blank = multi-school)"
        required: false
        default: ""
      application_id:
        description: "Android package ID (blank = app.lifemaker.school)"
        required: false
        default: ""
      app_base_url:
        description: "Base portal URL (default = https://lmps27.vercel.app)"
        required: false
        default: ""
      school_logo_url:
        description: "HTTPS School Logo URL for launcher & splash icon"
        required: false
        default: ""
      school_first_video_url:
        description: "HTTPS First-Launch Loading Screen Video URL to bundle inside APK"
        required: false
        default: ""
      school_repeat_video_url:
        description: "HTTPS Repeat-Launch Loading Screen Video URL to bundle inside APK"
        required: false
        default: ""
      bundled_first_video_ref:
        description: "Canonical source ref for bundled first-launch video"
        required: false
        default: ""
      bundled_repeat_video_ref:
        description: "Canonical source ref for bundled repeat-launch video"
        required: false
        default: ""
      version_name:
        description: "App version name (e.g. 1.2.0)"
        required: false
        default: ""
      version_code:
        description: "Integer version code (blank = GitHub run number)"
        required: false
        default: ""
      callback_url:
        description: "Webhook URL to notify when APK build finishes"
        required: false
        default: ""
      job_id:
        description: "Server build job tracking ID"
        required: false
        default: ""
      developer_name:
        description: "Developer credit shown on APK splash (blank = NADIM ANWAR)"
        required: false
        default: ""

jobs:
  build-apk:
    name: Build SCHOOL+ APK & Play Bundle
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '17'

      - name: Set up Gradle 8.9
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.9'

      - name: Apply optional per-school branding & launcher icon
        env:
          SCHOOL_NAME: \${{ github.event.inputs.school_name }}
          SCHOOL_LOGO_URL: \${{ github.event.inputs.school_logo_url }}
        run: |
          if [ -n "$SCHOOL_NAME" ]; then
            python3 - <<'PY'
          import os, xml.etree.ElementTree as ET
          p = "android/app/src/main/res/values/strings.xml"
          tree = ET.parse(p)
          root = tree.getroot()
          name = os.environ["SCHOOL_NAME"].strip()
          android_name = name.replace("\\\\", "\\\\\\\\").replace("'", "\\\\'")
          for el in root.findall("string"):
              n = el.attrib.get("name", "")
              if n == "app_name":
                  el.text = android_name
              elif el.text and "SCHOOL+" in el.text:
                  el.text = el.text.replace("SCHOOL+", android_name)
          tree.write(p, encoding="utf-8", xml_declaration=True)
          print(f"Updated app strings to {name}")
          PY
          fi

          if [ -n "$SCHOOL_LOGO_URL" ]; then
            python3 -c "import PIL" 2>/dev/null || python3 -m pip install --quiet --break-system-packages pillow || python3 -m pip install --quiet pillow || true
            python3 - <<'PY'
          import os, io, urllib.request
          from PIL import Image, ImageDraw
          url = os.environ["SCHOOL_LOGO_URL"].strip()
          try:
              req = urllib.request.Request(url, headers={"User-Agent": "SCHOOL-PLUS-APK-Builder"})
              with urllib.request.urlopen(req, timeout=20) as resp:
                  data = resp.read()
              img = Image.open(io.BytesIO(data)).convert("RGBA")
              w, h = img.size
              if w < 8 or h < 8:
                  raise ValueError(f"Logo image too small: {w}x{h}")

              # Detect clean solid background color from corners (white if logo has transparent edges)
              sample_pts = [
                  (1, 1), (max(0, w - 2), 1), (1, max(0, h - 2)), (max(0, w - 2), max(0, h - 2)),
                  (w // 2, 1), (w // 2, max(0, h - 2)), (1, h // 2), (max(0, w - 2), h // 2),
              ]
              corner_alphas = [img.getpixel(pt)[3] for pt in sample_pts[:4]]
              opaque_pts = [img.getpixel(pt)[:3] for pt in sample_pts if img.getpixel(pt)[3] >= 220]
              if min(corner_alphas) >= 220 and len(opaque_pts) >= 4:
                  r = sum(p[0] for p in opaque_pts) // len(opaque_pts)
                  g = sum(p[1] for p in opaque_pts) // len(opaque_pts)
                  b = sum(p[2] for p in opaque_pts) // len(opaque_pts)
                  bg_rgb = (r, g, b)
              else:
                  bg_rgb = (255, 255, 255)
              bg_hex = f"#{bg_rgb[0]:02X}{bg_rgb[1]:02X}{bg_rgb[2]:02X}"

              # 0. Replace ic_launcher_background & splash_school_logo_card_bg with matching solid color
              with open("android/app/src/main/res/drawable/ic_launcher_background.xml", "w", encoding="utf-8") as f:
                  f.write(
                      '<?xml version="1.0" encoding="utf-8"?>\\n'
                      '<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">\\n'
                      f'    <solid android:color="{bg_hex}" />\\n'
                      '</shape>\\n'
                  )
              with open("android/app/src/main/res/drawable/splash_school_logo_card_bg.xml", "w", encoding="utf-8") as f:
                  f.write(
                      '<?xml version="1.0" encoding="utf-8"?>\\n'
                      '<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">\\n'
                      f'    <solid android:color="{bg_hex}" />\\n'
                      '    <corners android:radius="28dp" />\\n'
                      '    <stroke android:width="1.5dp" android:color="#66F59E0B" />\\n'
                      '</shape>\\n'
                  )

              # 1. Square splash logo (512x512)
              splash = Image.new("RGBA", (512, 512), (255, 255, 255, 0))
              copy = img.copy()
              copy.thumbnail((460, 460), Image.Resampling.LANCZOS)
              splash.paste(copy, ((512 - copy.width) // 2, (512 - copy.height) // 2), copy)
              splash.save("android/app/src/main/res/drawable/splash_logo.png")

              # 2. Adaptive icon foreground (432x432 inside 66% safe zone ~284x284)
              fg = Image.new("RGBA", (432, 432), (255, 255, 255, 0))
              fg_copy = img.copy()
              fg_copy.thumbnail((284, 284), Image.Resampling.LANCZOS)
              fg.paste(fg_copy, ((432 - fg_copy.width) // 2, (432 - fg_copy.height) // 2), fg_copy)
              fg.save("android/app/src/main/res/drawable/ic_launcher_foreground.png")

              # 3. Legacy mipmap icons across all densities (square rounded + circular)
              for folder, size in [
                  ("mipmap-mdpi", 48),
                  ("mipmap-hdpi", 72),
                  ("mipmap-xhdpi", 96),
                  ("mipmap-xxhdpi", 144),
                  ("mipmap-xxxhdpi", 192),
              ]:
                  out_dir = f"android/app/src/main/res/{folder}"
                  os.makedirs(out_dir, exist_ok=True)
                  base = Image.new("RGBA", (size, size), (*bg_rgb, 255))
                  ic = img.copy()
                  ic.thumbnail((max(1, int(size * 0.84)), max(1, int(size * 0.84))), Image.Resampling.LANCZOS)
                  base.paste(ic, ((size - ic.width) // 2, (size - ic.height) // 2), ic)

                  # Smooth antialiased rounded-square mask for ic_launcher.png
                  sq_mask_hi = Image.new("L", (size * 4, size * 4), 0)
                  sq_draw = ImageDraw.Draw(sq_mask_hi)
                  sq_draw.rounded_rectangle([0, 0, size * 4 - 1, size * 4 - 1], radius=max(4, int(size * 0.72)), fill=255)
                  sq_mask = sq_mask_hi.resize((size, size), Image.Resampling.LANCZOS)
                  sq_out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
                  sq_out.paste(base, (0, 0), sq_mask)
                  sq_out.save(f"{out_dir}/ic_launcher.png")

                  # Smooth antialiased circular mask for ic_launcher_round.png
                  rd_mask_hi = Image.new("L", (size * 4, size * 4), 0)
                  rd_draw = ImageDraw.Draw(rd_mask_hi)
                  rd_draw.ellipse([0, 0, size * 4 - 1, size * 4 - 1], fill=255)
                  rd_mask = rd_mask_hi.resize((size, size), Image.Resampling.LANCZOS)
                  rd_out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
                  rd_out.paste(base, (0, 0), rd_mask)
                  rd_out.save(f"{out_dir}/ic_launcher_round.png")

              print(f"Generated school launcher & splash icons (bg={bg_hex})")
          except Exception as e:
              print(f"Skipping custom icon generation: {e}")
          PY
          fi

      - name: Download & bundle optional per-school loading screen video
        id: bundle_video_step
        env:
          SCHOOL_FIRST_VIDEO_URL: \${{ github.event.inputs.school_first_video_url }}
          SCHOOL_REPEAT_VIDEO_URL: \${{ github.event.inputs.school_repeat_video_url }}
          BUNDLED_FIRST_REF: \${{ github.event.inputs.bundled_first_video_ref }}
          BUNDLED_REPEAT_REF: \${{ github.event.inputs.bundled_repeat_video_ref }}
        run: |
          if [ -z "$SCHOOL_FIRST_VIDEO_URL" ] && [ -z "$SCHOOL_REPEAT_VIDEO_URL" ]; then
            echo "No loading screen video configured — skipping raw video bundling"
            echo "first_bundled=false" >> "$GITHUB_OUTPUT"
            echo "repeat_bundled=false" >> "$GITHUB_OUTPUT"
            echo "video_notice=No loading screen video configured" >> "$GITHUB_OUTPUT"
            exit 0
          fi

          if ! command -v ffmpeg >/dev/null 2>&1; then
            sudo apt-get update -qq && sudo apt-get install -y -qq ffmpeg || true
          fi

          python3 - <<'PY'
          import os, re, shutil, subprocess, tempfile, urllib.error, urllib.request

          RAW_DIR = "android/app/src/main/res/raw"
          MAX_DOWNLOAD_BYTES = 24 * 1024 * 1024
          MAX_FINAL_BYTES = 14500000
          CHUNK_SIZE = 2200000

          def is_invalid_media_head(data: bytes, ct: str) -> str:
              ct_low = (ct or "").lower()
              if "text/html" in ct_low or "application/json" in ct_low or ct_low.startswith("image/"):
                  return f"Unexpected Content-Type: {ct_low}"
              head = data[:64].lstrip()
              if head.startswith(b"<") or head.startswith(b"{"):
                  return "Upstream returned HTML/JSON instead of video bytes"
              return ""

          def download_direct_stream(url: str, dest_path: str) -> bool:
              req = urllib.request.Request(url, headers={"User-Agent": "SCHOOL-PLUS-APK-Builder/1.0"})
              total = 0
              with urllib.request.urlopen(req, timeout=45) as resp:
                  ct = resp.headers.get("Content-Type", "") or ""
                  first_chunk = resp.read(256 * 1024)
                  bad = is_invalid_media_head(first_chunk, ct)
                  if bad:
                      raise ValueError(bad)
                  with open(dest_path, "wb") as out_f:
                      if first_chunk:
                          out_f.write(first_chunk)
                          total += len(first_chunk)
                      while True:
                          chunk = resp.read(256 * 1024)
                          if not chunk:
                              break
                          total += len(chunk)
                          if total > MAX_DOWNLOAD_BYTES:
                              raise ValueError("Downloaded video exceeded 24MB limit")
                          out_f.write(chunk)
              return os.path.exists(dest_path) and os.path.getsize(dest_path) > 1024

          def download_with_ranges(url: str, dest_path: str) -> bool:
              if not url:
                  return False
              total_known = None
              offset = 0
              with open(dest_path, "wb") as out_f:
                  while True:
                      headers = {
                          "User-Agent": "SCHOOL-PLUS-APK-Builder/1.0",
                          "Range": f"bytes={offset}-{offset + CHUNK_SIZE - 1}",
                      }
                      req = urllib.request.Request(url, headers=headers)
                      data = b""
                      status = 200
                      cr = ""
                      ct = ""
                      last_err = None
                      range_not_satisfiable = False
                      for _ in range(3):
                          try:
                              with urllib.request.urlopen(req, timeout=35) as resp:
                                  status = getattr(resp, "status", 200)
                                  cr = resp.headers.get("Content-Range", "") or ""
                                  ct = resp.headers.get("Content-Type", "") or ""
                                  data = resp.read()
                              last_err = None
                              break
                          except urllib.error.HTTPError as he:
                              if he.code == 416:
                                  range_not_satisfiable = True
                                  last_err = None
                                  break
                              if he.code in (400, 403, 405, 501) and offset == 0:
                                  return download_direct_stream(url, dest_path)
                              last_err = he
                          except Exception as exc:
                              last_err = exc
                      if range_not_satisfiable:
                          if offset > 0:
                              break
                          return download_direct_stream(url, dest_path)
                      if last_err is not None:
                          if offset == 0:
                              return download_direct_stream(url, dest_path)
                          raise last_err
                      if not data:
                          break
                      if offset == 0:
                          bad = is_invalid_media_head(data, ct)
                          if bad:
                              raise ValueError(bad)
                      out_f.write(data)
                      offset += len(data)
                      if offset > MAX_DOWNLOAD_BYTES:
                          raise ValueError("Downloaded video exceeded 24MB limit")
                      m = re.search(r"bytes\\s+(\\d+)-(\\d+)/(\\d+|\\*)", cr, re.I)
                      if m and m.group(3) != "*":
                          total_known = int(m.group(3))
                          if offset >= total_known:
                              break
                      elif status != 206:
                          break
              return os.path.exists(dest_path) and os.path.getsize(dest_path) > 1024

          def is_valid_mp4_header(path: str) -> bool:
              try:
                  with open(path, "rb") as f:
                      head = f.read(64)
                  return len(head) > 16 and (b"ftyp" in head or b"\\x1a\\x45\\xdf\\xa3" in head)
              except Exception:
                  return False

          def optimize_mp4(src_path: str, out_path: str) -> bool:
              ffmpeg_bin = shutil.which("ffmpeg")
              if not ffmpeg_bin:
                  if os.path.getsize(src_path) <= MAX_FINAL_BYTES and is_valid_mp4_header(src_path):
                      shutil.copyfile(src_path, out_path)
                      return True
                  return False

              vf = "scale='min(720,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2"
              last_stderr = ""
              for crf in ("25", "29"):
                  cmd = [
                      ffmpeg_bin, "-y", "-i", src_path,
                      "-vf", vf,
                      "-c:v", "libx264", "-profile:v", "main", "-level", "3.1",
                      "-pix_fmt", "yuv420p", "-crf", crf, "-preset", "veryfast",
                      "-movflags", "+faststart",
                      "-c:a", "aac", "-b:a", "96k", "-ac", "2",
                      out_path,
                  ]
                  proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
                  if proc.returncode == 0 and os.path.exists(out_path) and 1024 < os.path.getsize(out_path) <= MAX_FINAL_BYTES:
                      return True
                  last_stderr = proc.stderr.decode("utf-8", errors="ignore")[-240:]
                  cmd_no_audio = [
                      ffmpeg_bin, "-y", "-i", src_path,
                      "-vf", vf,
                      "-c:v", "libx264", "-profile:v", "main", "-level", "3.1",
                      "-pix_fmt", "yuv420p", "-crf", crf, "-preset", "veryfast",
                      "-movflags", "+faststart", "-an",
                      out_path,
                  ]
                  proc2 = subprocess.run(cmd_no_audio, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
                  if proc2.returncode == 0 and os.path.exists(out_path) and 1024 < os.path.getsize(out_path) <= MAX_FINAL_BYTES:
                      return True
                  last_stderr = proc2.stderr.decode("utf-8", errors="ignore")[-240:]

              if os.path.exists(src_path) and os.path.getsize(src_path) <= MAX_FINAL_BYTES and is_valid_mp4_header(src_path):
                  print(f"ffmpeg fallback: copying original valid video ({last_stderr})")
                  shutil.copyfile(src_path, out_path)
                  return True

              if last_stderr:
                  print(f"ffmpeg optimize failed: {last_stderr}")
              if os.path.exists(out_path):
                  os.remove(out_path)
              return False

          os.makedirs(RAW_DIR, exist_ok=True)
          github_env = os.environ.get("GITHUB_ENV", "")
          github_out = os.environ.get("GITHUB_OUTPUT", "")

          def write_env(key: str, val: str):
              if not github_env:
                  return
              with open(github_env, "a", encoding="utf-8") as ef:
                  ef.write(f"{key}<<__EOF__\\n{val}\\n__EOF__\\n")

          def write_out(key: str, val: str):
              if not github_out:
                  return
              with open(github_out, "a", encoding="utf-8") as of:
                  of.write(f"{key}={val}\\n")

          slots = [
              ("boot_video_first", os.environ.get("SCHOOL_FIRST_VIDEO_URL", "").strip(), os.environ.get("BUNDLED_FIRST_REF", "").strip(), "BUNDLED_FIRST_REF_ACTIVE", "first_bundled"),
              ("boot_video_repeat", os.environ.get("SCHOOL_REPEAT_VIDEO_URL", "").strip(), os.environ.get("BUNDLED_REPEAT_REF", "").strip(), "BUNDLED_REPEAT_REF_ACTIVE", "repeat_bundled"),
          ]

          notices = []
          with tempfile.TemporaryDirectory() as tmpdir:
              for raw_name, dl_url, ref_val, env_key, out_key in slots:
                  if not dl_url:
                      write_out(out_key, "false")
                      continue
                  dest_raw = os.path.join(RAW_DIR, f"{raw_name}.mp4")
                  src_tmp = os.path.join(tmpdir, f"{raw_name}.download")
                  try:
                      if download_with_ranges(dl_url, src_tmp) and optimize_mp4(src_tmp, dest_raw):
                          size_mb = os.path.getsize(dest_raw) / (1024 * 1024)
                          print(f"Bundled {raw_name}.mp4 ({size_mb:.2f} MB) into APK res/raw")
                          notices.append(f"{raw_name}: {size_mb:.2f}MB bundled")
                          write_out(out_key, "true")
                          if ref_val:
                              write_env(env_key, ref_val)
                      else:
                          print(f"Warning: could not bundle {raw_name} (skipped without failing build)")
                          notices.append(f"{raw_name}: skipped (download/optimize failed)")
                          write_out(out_key, "false")
                          if os.path.exists(dest_raw):
                              os.remove(dest_raw)
                  except Exception as exc:
                      print(f"Warning: {raw_name} bundle error ({exc}) — skipped")
                      notices.append(f"{raw_name}: error ({exc})")
                      write_out(out_key, "false")
                      if os.path.exists(dest_raw):
                          os.remove(dest_raw)
          summary_text = " | ".join(notices) if notices else "No boot video bundled"
          write_out("video_notice", summary_text.replace("\\n", " "))
          PY

      - name: Prepare optional Firebase & Keystore secrets
        id: firebase_config_step
        env:
          GS_JSON: \${{ secrets.ANDROID_GOOGLE_SERVICES_JSON }}
          KS_B64: \${{ secrets.ANDROID_KEYSTORE_BASE64 }}
          TARGET_APP_ID: \${{ github.event.inputs.application_id }}
        run: |
          FCM_OK="false"
          if [ -n "$GS_JSON" ]; then
            printf '%s' "$GS_JSON" > android/app/google-services.json
            python3 - <<'PY'
          import json, os
          path = "android/app/google-services.json"
          target_id = (os.environ.get("TARGET_APP_ID") or "app.lifemaker.school").strip()
          out_path = os.environ.get("GITHUB_OUTPUT", "")
          summary_path = os.environ.get("GITHUB_STEP_SUMMARY", "")
          fcm_ok = False
          try:
              with open(path, "r", encoding="utf-8") as f:
                  data = json.load(f)
              pkgs = [
                  c.get("client_info", {}).get("android_client_info", {}).get("package_name", "")
                  for c in data.get("client", [])
              ]
              if target_id not in pkgs:
                  os.remove(path)
                  warn_msg = f"⚠️ FCM Disabled: Removed google-services.json because package {target_id} is not registered in Firebase client list ({pkgs}). Use app.lifemaker.school or add {target_id} in Firebase Console."
                  print(warn_msg)
                  if summary_path:
                      with open(summary_path, "a", encoding="utf-8") as sf:
                          sf.write(f"### Firebase FCM Config Warning\\n{warn_msg}\\n")
              else:
                  fcm_ok = True
                  print(f"Verified google-services.json matches {target_id}")
          except Exception as e:
              print(f"google-services.json check warning: {e}")
          if out_path:
              with open(out_path, "a", encoding="utf-8") as of:
                  of.write(f"fcm_configured={'true' if fcm_ok else 'false'}\\n")
          PY
          else
            echo "No ANDROID_GOOGLE_SERVICES_JSON secret found — skipping optional FCM config"
            echo "fcm_configured=$FCM_OK" >> "$GITHUB_OUTPUT"
          fi

          if [ -n "$KS_B64" ]; then
            printf '%s' "$KS_B64" | tr -d '[:space:]' | base64 -d > android/app/keystore.jks
            echo "Decoded android/app/keystore.jks"
          else
            echo "No ANDROID_KEYSTORE_BASE64 secret found — will build Debug APK"
          fi

      - name: Build SCHOOL+ APK (Release or Debug)
        id: build_step
        working-directory: android
        env:
          KS_B64: \${{ secrets.ANDROID_KEYSTORE_BASE64 }}
          ANDROID_KEYSTORE_PASSWORD: \${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
          ANDROID_KEY_ALIAS: \${{ secrets.ANDROID_KEY_ALIAS }}
          ANDROID_KEY_PASSWORD: \${{ secrets.ANDROID_KEY_PASSWORD }}
          ANDROID_APPLICATION_ID: \${{ github.event.inputs.application_id }}
          ANDROID_APP_BASE_URL: \${{ github.event.inputs.app_base_url }}
          ANDROID_SCHOOL_CODE: \${{ github.event.inputs.school_code }}
          ANDROID_DEVELOPER_NAME: \${{ github.event.inputs.developer_name }}
          ANDROID_BUNDLED_FIRST_VIDEO_URL: \${{ env.BUNDLED_FIRST_REF_ACTIVE }}
          ANDROID_BUNDLED_REPEAT_VIDEO_URL: \${{ env.BUNDLED_REPEAT_REF_ACTIVE }}
          ANDROID_VERSION_NAME: \${{ github.event.inputs.version_name || format('1.{0}.0', github.run_number) }}
          ANDROID_VERSION_CODE: \${{ github.event.inputs.version_code || github.run_number }}
          SCHOOL_NAME: \${{ github.event.inputs.school_name }}
          SCHOOL_ID: \${{ github.event.inputs.school_id }}
        run: |
          APK_OUT="SCHOOL-PLUS.apk"
          AAB_OUT="SCHOOL-PLUS.aab"
          if [ -n "$SCHOOL_NAME" ]; then
            SLUG=$(printf '%s' "$SCHOOL_NAME" | tr '[:lower:]' '[:upper:]' | sed -E 's/[^A-Z0-9]+/-/g; s/^-+|-+$//g' | cut -c1-42)
            if [ -n "$SLUG" ]; then
              APK_OUT="\${SLUG}-Official-App.apk"
              AAB_OUT="\${SLUG}-Official-App.aab"
            fi
          fi
          rm -rf build app/build "$HOME/.gradle/caches/"*/transforms* "$HOME/.gradle/caches/transforms-"* "$HOME/.gradle/caches/build-cache-"* 2>/dev/null || true
          set -o pipefail
          BUILD_LOG="/tmp/gradle-build.log"
          run_gradle() {
            if ! gradle "$@" --no-daemon --no-build-cache --stacktrace 2>&1 | tee "$BUILD_LOG"; then
              echo ""
              echo "================ GRADLE FAILURE SUMMARY ================"
              grep -E -A 6 "FAILURE: Build failed|\\* What went wrong:|Caused by:|^e: file://|^> .*failed" "$BUILD_LOG" | tail -n 60 || tail -n 60 "$BUILD_LOG"
              echo "========================================================"
              if [ -n "\${GITHUB_STEP_SUMMARY:-}" ]; then
                {
                  echo "### Gradle Build Error Summary"
                  echo '\`\`\`'
                  grep -E -A 6 "FAILURE: Build failed|\\* What went wrong:|Caused by:|^e: file://|^> .*failed" "$BUILD_LOG" | tail -n 60 || tail -n 60 "$BUILD_LOG"
                  echo '\`\`\`'
                } >> "$GITHUB_STEP_SUMMARY"
              fi
              return 1
            fi
          }
          if [ -n "$KS_B64" ] && [ -f app/keystore.jks ]; then
            run_gradle :app:assembleRelease :app:bundleRelease
            cp app/build/outputs/apk/release/app-release.apk "$APK_OUT"
            cp app/build/outputs/bundle/release/app-release.aab "$AAB_OUT"
          else
            run_gradle :app:assembleDebug
            cp app/build/outputs/apk/debug/app-debug.apk "$APK_OUT"
          fi
          SAFE_ID=$(printf '%s' "\${SCHOOL_ID:-schoolplus}" | sed -E 's/[^A-Za-z0-9_-]+//g' | cut -c1-24)
          RELEASE_TAG="apk-\${SAFE_ID:-schoolplus}-v\${ANDROID_VERSION_CODE}"
          echo "apk_file=$APK_OUT" >> "$GITHUB_OUTPUT"
          echo "release_tag=$RELEASE_TAG" >> "$GITHUB_OUTPUT"
          echo "version_code=$ANDROID_VERSION_CODE" >> "$GITHUB_OUTPUT"
          echo "version_name=\${ANDROID_VERSION_NAME:-1.\${ANDROID_VERSION_CODE}.0}" >> "$GITHUB_OUTPUT"

      - name: Upload School Android APK artifact
        uses: actions/upload-artifact@v4
        with:
          name: SCHOOL-PLUS-Android-APK
          path: |
            android/*.apk
            android/*.aab
          if-no-files-found: error
          retention-days: 30

      - name: Publish School APK to GitHub Release
        id: publish_release
        continue-on-error: true
        if: github.event_name == 'workflow_dispatch' || github.event_name == 'push'
        uses: softprops/action-gh-release@v2
        env:
          GITHUB_TOKEN: \${{ secrets.GITHUB_TOKEN }}
        with:
          tag_name: \${{ steps.build_step.outputs.release_tag }}
          name: "\${{ github.event.inputs.school_name || 'SCHOOL+' }} v\${{ steps.build_step.outputs.version_name }}"
          body: "Automated Native Android APK build for School ID: \${{ github.event.inputs.school_id || 'default' }} (\${{ github.event.inputs.app_base_url || 'https://lmps27.vercel.app' }})"
          files: |
            android/*.apk
            android/*.aab
          fail_on_unmatched_files: false

      - name: Print Direct APK Download Link Summary
        if: always() && steps.build_step.outcome == 'success'
        env:
          REPO_SLUG: \${{ github.repository }}
          TAG_NAME: \${{ steps.build_step.outputs.release_tag }}
          FILE_NAME: \${{ steps.build_step.outputs.apk_file }}
          RELEASE_OUTCOME: \${{ steps.publish_release.outcome }}
          RUN_URL: \${{ github.server_url }}/\${{ github.repository }}/actions/runs/\${{ github.run_id }}
        run: |
          DIRECT_APK_URL="https://github.com/\${REPO_SLUG}/releases/download/\${TAG_NAME}/\${FILE_NAME}"
          RELEASE_PAGE_URL="https://github.com/\${REPO_SLUG}/releases/tag/\${TAG_NAME}"
          ALL_RELEASES_URL="https://github.com/\${REPO_SLUG}/releases"
          if [ "\$RELEASE_OUTCOME" = "success" ]; then
            echo "========================================================"
            echo "Direct APK Download Link: \$DIRECT_APK_URL"
            echo "GitHub Release Page:      \$RELEASE_PAGE_URL"
            echo "========================================================"
            if [ -n "\${GITHUB_STEP_SUMMARY:-}" ]; then
              {
                echo "### ✅ Direct APK Download Link"
                echo ""
                echo "- **Direct APK Link (Copy & Share):** \\\`\$DIRECT_APK_URL\\\`"
                echo "- **Download Click:** [Download \${FILE_NAME}](\${DIRECT_APK_URL})"
                echo "- **GitHub Release Page:** [Open Release \${TAG_NAME}](\${RELEASE_PAGE_URL})"
                echo "- **All Releases:** [View All APK Releases](\${ALL_RELEASES_URL})"
              } >> "\$GITHUB_STEP_SUMMARY"
            fi
          else
            echo "Warning: GitHub Release publish did not succeed (outcome=\$RELEASE_OUTCOME). Check Settings -> Actions -> General -> Workflow permissions (Read and write permissions)."
            if [ -n "\${GITHUB_STEP_SUMMARY:-}" ]; then
              {
                echo "### ⚠️ APK Built, But GitHub Release Publish Failed"
                echo ""
                echo "- **Artifacts (.zip):** [Open Workflow Run](\${RUN_URL}) ke neeche **Artifacts -> SCHOOL-PLUS-Android-APK** se download karein."
                echo "- **Direct .apk Link Fix:** GitHub Repo -> **Settings -> Actions -> General -> Workflow permissions** me **Read and write permissions** ON karein, phir **Re-run** dabayein."
              } >> "\$GITHUB_STEP_SUMMARY"
            fi
          fi

      - name: Notify SCHOOL+ Server Webhook
        if: always() && github.event_name == 'workflow_dispatch' && github.event.inputs.callback_url != ''
        env:
          CALLBACK_URL: \${{ github.event.inputs.callback_url }}
          WEBHOOK_SECRET: \${{ secrets.APK_WEBHOOK_SECRET }}
          SCHOOL_ID: \${{ github.event.inputs.school_id }}
          JOB_ID: \${{ github.event.inputs.job_id }}
          RUN_ID: \${{ github.run_id }}
          TAG_NAME: \${{ steps.build_step.outputs.release_tag }}
          FILE_NAME: \${{ steps.build_step.outputs.apk_file }}
          VERSION_CODE: \${{ steps.build_step.outputs.version_code }}
          VERSION_NAME: \${{ steps.build_step.outputs.version_name }}
          BUILD_STATUS: \${{ steps.build_step.outcome == 'success' && 'ready' || 'failed' }}
          FIRST_BUNDLED: \${{ steps.bundle_video_step.outputs.first_bundled }}
          REPEAT_BUNDLED: \${{ steps.bundle_video_step.outputs.repeat_bundled }}
          VIDEO_NOTICE: \${{ steps.bundle_video_step.outputs.video_notice }}
          FCM_CONFIGURED: \${{ steps.firebase_config_step.outputs.fcm_configured }}
          APPLICATION_ID: \${{ github.event.inputs.application_id || 'app.lifemaker.school' }}
          REPO_SLUG: \${{ github.repository }}
        run: |
          python3 - <<'PY'
          import json, os, urllib.request
          cb = os.environ["CALLBACK_URL"].strip()
          tag = os.environ.get("TAG_NAME", "").strip()
          fname = os.environ.get("FILE_NAME", "").strip()
          repo = os.environ.get("REPO_SLUG", "").strip()
          status = os.environ.get("BUILD_STATUS", "failed").strip()
          apk_url = f"https://github.com/{repo}/releases/download/{tag}/{fname}" if (status == "ready" and repo and tag and fname) else ""
          payload = {
              "schoolId": os.environ.get("SCHOOL_ID", ""),
              "jobId": os.environ.get("JOB_ID", ""),
              "runId": int(os.environ.get("RUN_ID") or 0),
              "tagName": tag,
              "fileName": fname,
              "apkUrl": apk_url,
              "versionCode": int(os.environ.get("VERSION_CODE") or 1),
              "versionName": os.environ.get("VERSION_NAME", ""),
              "applicationId": os.environ.get("APPLICATION_ID", "").strip(),
              "fcmConfigured": os.environ.get("FCM_CONFIGURED", "").strip().lower() == "true",
              "bootVideoFirstBundled": os.environ.get("FIRST_BUNDLED", "").strip().lower() == "true",
              "bootVideoRepeatBundled": os.environ.get("REPEAT_BUNDLED", "").strip().lower() == "true",
              "bootVideoNotice": os.environ.get("VIDEO_NOTICE", "").strip(),
              "status": status,
              "error": "" if status == "ready" else "GitHub Actions APK build failed — check Actions logs."
          }
          headers = {"Content-Type": "application/json", "User-Agent": "SCHOOL-PLUS-APK-Webhook"}
          sec = os.environ.get("WEBHOOK_SECRET", "").strip()
          if sec:
              headers["x-apk-webhook-secret"] = sec
          req = urllib.request.Request(cb, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST")
          try:
              with urllib.request.urlopen(req, timeout=15) as resp:
                  print(f"Webhook callback status: {resp.status}")
          except Exception as e:
              print(f"Webhook callback warning: {e}")
          PY

`;

export function getLatestApkWorkflowYaml(): string {
  try {
    const localPath = path.resolve(process.cwd(), ".github/workflows/build-android-apk.yml");
    if (fs.existsSync(localPath)) {
      const text = fs.readFileSync(localPath, "utf8");
      if (text.includes("workflow_dispatch:") && text.includes("build-apk:")) {
        return text;
      }
    }
  } catch {}
  return FALLBACK_WORKFLOW_YAML;
}
