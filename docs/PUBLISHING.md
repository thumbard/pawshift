# Automated Publishing & One-Time Secrets Setup

Pawshift uses GitHub Actions for hands-off delivery across **Web/PWA**, **iOS (TestFlight)**, and **Android (Google Play)**.

- **App / Bundle ID:** `com.thumbard.pawshift`
- **Live Web Preview URL:** `https://thumbard.github.io/pawshift/`

---

## 1. Web / PWA (Zero Secrets Required)

1. Open your repository on GitHub → **Settings → Pages**.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Every push to `main` automatically runs tests, builds the PWA, and deploys to `https://thumbard.github.io/pawshift/`.
4. On iPhone/iPad (Safari) or Android (Chrome), open the link and tap **Add to Home Screen** for full-screen mobile play!

---

## 2. iOS (TestFlight / App Store)

Go to **Settings → Secrets and variables → Actions → New repository secret** and add these 6 one-time secrets:

| Secret Name | How to Obtain |
|---|---|
| `APPLE_DIST_CERT_P12_BASE64` | Export your Apple Distribution certificate from Keychain Access as `.p12`, then run `base64 -i cert.p12 \| pbcopy` |
| `APPLE_DIST_CERT_PASSWORD` | The export password you chose when exporting `cert.p12` |
| `APPLE_PROVISIONING_PROFILE_BASE64` | Create an **App Store Connect** provisioning profile for `com.thumbard.pawshift` in Apple Developer Portal, download `.mobileprovision`, then run `base64 -i profile.mobileprovision \| pbcopy` |
| `APP_STORE_CONNECT_API_KEY_ID` | App Store Connect → Users & Access → Integrations → App Store Connect API → Key ID |
| `APP_STORE_CONNECT_ISSUER_ID` | Issuer ID shown on the same App Store Connect API page |
| `APP_STORE_CONNECT_API_KEY_P8` | Full plain-text contents of the downloaded `AuthKey_<ID>.p8` file |

**One-time App Store Connect step:** Register the app with Bundle ID `com.thumbard.pawshift` in App Store Connect.

---

## 3. Android (Google Play Internal / Production Track)

Add these 5 one-time secrets in **Settings → Secrets and variables → Actions**:

| Secret Name | How to Obtain |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Generate once: `keytool -genkey -v -keystore pawshift-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias pawshift` then `base64 -i pawshift-upload.jks \| pbcopy` |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Key alias (e.g., `pawshift`) |
| `ANDROID_KEY_PASSWORD` | Key password |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | Google Cloud / Play Console → API Access → Create Service Account with **Release Manager** permission → paste full JSON key text |

**One-time Play Console step:** Create the app entry for `com.thumbard.pawshift` in Google Play Console and upload the first `.aab` manually once (Google Play requires the very first binary upload via web console before API uploads unlock).

---

## 4. Triggering a Native Store Release

Push a version tag (or run either workflow manually from the **Actions** tab):

```bash
git tag v0.1.0
git push origin v0.1.0
```

GitHub Actions will automatically test, build, sign, and upload both iOS (TestFlight) and Android (Google Play Internal Track).
