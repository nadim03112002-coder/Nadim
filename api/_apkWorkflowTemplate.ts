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
    paths:
      - 'android/**'
      - '.github/workflows/build-android-apk.yml'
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

              with open("android/app/src/main/res/drawable/ic_launcher_background.xml", "w", encoding="utf-8") as f:
                  f.write(
                      '<?xml version="1.0" encoding="utf-8"?>\\n'
                      '<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">\\n'
                      f'    <solid android:color="{bg_hex}" />\\n'
                      '</shape>\\n'
                  )

              splash = Image.new("RGBA", (512, 512), (255, 255, 255, 0))
              copy = img.copy()
              copy.thumbnail((460, 460), Image.Resampling.LANCZOS)
              splash.paste(copy, ((512 - copy.width) // 2, (512 - copy.height) // 2), copy)
              splash.save("android/app/src/main/res/drawable/splash_logo.png")

              fg = Image.new("RGBA", (432, 432), (255, 255, 255, 0))
              fg_copy = img.copy()
              fg_copy.thumbnail((284, 284), Image.Resampling.LANCZOS)
              fg.paste(fg_copy, ((432 - fg_copy.width) // 2, (432 - fg_copy.height) // 2), fg_copy)
              fg.save("android/app/src/main/res/drawable/ic_launcher_foreground.png")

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

                  sq_mask_hi = Image.new("L", (size * 4, size * 4), 0)
                  sq_draw = ImageDraw.Draw(sq_mask_hi)
                  sq_draw.rounded_rectangle([0, 0, size * 4 - 1, size * 4 - 1], radius=max(4, int(size * 0.72)), fill=255)
                  sq_mask = sq_mask_hi.resize((size, size), Image.Resampling.LANCZOS)
                  sq_out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
                  sq_out.paste(base, (0, 0), sq_mask)
                  sq_out.save(f"{out_dir}/ic_launcher.png")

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

      - name: Prepare optional Firebase & Keystore secrets
        env:
          GS_JSON: \${{ secrets.ANDROID_GOOGLE_SERVICES_JSON }}
          KS_B64: \${{ secrets.ANDROID_KEYSTORE_BASE64 }}
          TARGET_APP_ID: \${{ github.event.inputs.application_id }}
        run: |
          if [ -n "$GS_JSON" ]; then
            printf '%s' "$GS_JSON" > android/app/google-services.json
            python3 - <<'PY'
          import json, os
          path = "android/app/google-services.json"
          target_id = (os.environ.get("TARGET_APP_ID") or "app.lifemaker.school").strip()
          try:
              with open(path, "r", encoding="utf-8") as f:
                  data = json.load(f)
              pkgs = [
                  c.get("client_info", {}).get("android_client_info", {}).get("package_name", "")
                  for c in data.get("client", [])
              ]
              if target_id not in pkgs:
                  os.remove(path)
                  print(f"Removed google-services.json because package {target_id} is not in client list ({pkgs})")
              else:
                  print(f"Verified google-services.json matches {target_id}")
          except Exception as e:
              print(f"google-services.json check warning: {e}")
          PY
          else
            echo "No ANDROID_GOOGLE_SERVICES_JSON secret found — skipping optional FCM config"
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
          ANDROID_VERSION_NAME: \${{ github.event.inputs.version_name }}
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
          if [ -n "$KS_B64" ] && [ -f app/keystore.jks ]; then
            gradle :app:assembleRelease :app:bundleRelease --no-daemon --stacktrace
            cp app/build/outputs/apk/release/app-release.apk "$APK_OUT"
            cp app/build/outputs/bundle/release/app-release.aab "$AAB_OUT"
          else
            gradle :app:assembleDebug --no-daemon --stacktrace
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
        if: github.event_name == 'workflow_dispatch'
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
