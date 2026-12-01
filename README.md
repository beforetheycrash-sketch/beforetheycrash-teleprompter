# Before They Crash Teleprompter

A teleprompter and front-camera recorder that runs in the phone browser. Paste a script, read it from a band at the **top** of the screen (next to the front lens), and record a vertical talking-head video.

The words are only on the glass. The file is the camera and microphone. Nothing is uploaded, and there is no account.

Works best in **iPhone Safari**. Android Chrome works too. The whole app is static files: `index.html` (CSS and JavaScript inside it), `manifest.json`, `sw.js`, and two icons. No build step and no external libraries.

## On an iPhone

Camera and microphone only work on **https** (or on a computer’s localhost). Opening the HTML file from the Files app will not start the camera. Prompter-only mode still works from the file.

1. Open the site in **Safari** (the https link from your host). Chrome on iPhone can record too, but Add to Home Screen has to be done from Safari.
2. Allow **Camera** and **Microphone** when asked.
3. Paste the script. It is saved on this phone in the browser’s local storage.
4. Leave **Record on this phone** selected and tap **Open camera**.
5. Frame yourself. The words sit in the band at the top. Pinch nothing; use **Adjust** for text size (starts at 48px), speed, band height, and opacity.
6. Tap **Record**. A 3-2-1 countdown runs, then the words scroll and the recording starts together. Look at the lens.
7. Tap the words to pause or resume scrolling. **Back 3 lines** jumps back. **Top** returns to the start. Pausing the words does not stop the recording.
8. Tap **Stop**. On the next screen tap **Save / Share**, then **Save Video**, to put the take in Photos. **Download** is the backup.
9. If you denied permission earlier: **Settings → Safari → Camera** and **Microphone** → Allow, then reload.

### If there is no sound, or the phone never asked for the microphone

The record screen shows a **Mic on** meter when the microphone is actually being captured. If you instead see **Mic not available — check Settings > Safari > Microphone**, the take will be silent until the mic is allowed.

If you previously denied the microphone:

1. Open **Settings → Safari → Microphone** (on some iPhones: **Settings → Apps → Safari**) and set it to **Allow**.
2. If you added the icon to your Home Screen, also check **Settings → BTC Prompter** — the Home Screen app has its own Camera and Microphone switches.
3. Or delete the Home Screen icon and add it again from Safari, then allow Camera and Microphone when asked.
4. Reload the page, or close the Home Screen app and open it again, before you record.

### Add to Home Screen

In Safari, tap Share → **Add to Home Screen**. The icon is “BTC Prompter”. The first visit caches the page, so later takes still open when the car has bad signal.

If the home-screen icon cannot open the camera, use the Safari tab instead and allow Camera and Microphone for the site. iOS treats the installed icon as its own app for permissions.

### Prompter only

Choose **Prompter only** when a second phone, or the normal Camera app, is doing the recording. This phone will not use the camera. Park it just under the lens of the phone that is filming. Tap **Start**, wait for the countdown, then read.

**Mirror words** flips the script sideways for a glass reflector in front of the lens. Leave it off if you are reading the screen directly.

### Keep the screen awake

Where the browser allows it (iPhone on iOS 16.4 or newer, and Android Chrome), the page asks for a screen wake lock while the prompter is open. If the phone still dims, set **Settings → Display & Brightness → Auto-Lock** to **Never** for the take, then set it back.

## On Android

Use Chrome. Allow camera and microphone. The recording is usually a `.webm` file. Save / Share hands it to Photos, Drive, or the share sheet. Download saves the file if share is not available. Add to Home Screen from the Chrome menu.

## Record with the in-app button

Use **Record** inside this page. Do not use iPhone Screen Recording or a screen-capture app for the take. Those would film the words along with your face. The in-app recorder is attached to the camera stream only, so the script band is not in the file.

The preview is mirrored like a mirror, so framing feels natural. The saved video is not mirrored, so a shirt reads the right way for the viewer. **Mirror preview** turns the mirror off if you want the preview to match the file.

## What you are asking the phone for

The page requests a front camera (`facingMode: user`) at about **720×1280 (9:16)** and 30 fps, plus the microphone with echo cancellation and noise suppression. The status line shows the size the phone actually gave. Some phones answer with 3:4 or another portrait size. The preview is cropped to fill the screen; that crop is display-only and is not burned into the file.

Target size is about 4 Mbps video and 128 kbps audio, so a 5-minute take is on the order of 150–180 MB **if** the browser honors the hint. A 15-minute take can reach around 450 MB. Browsers may ignore the hint. Very large files can fail the iPhone share sheet; use Download, or record a shorter take.

## Browser limits

These are limits of the phone browsers, not of the script.

- **Secure context.** `getUserMedia` requires https, or localhost on a computer. A `file://` page can scroll a script and cannot record.
- **iOS recording format.** Safari (and every other iOS browser, because they use WebKit) records **MP4** (H.264 + AAC) when `video/mp4` is supported. That needs **iOS 14.3 or newer**. Android Chrome usually records **WebM**. The review screen shows which one you got. The page asks for MP4 first and falls back to WebM.
- **Timeslice on iPhone.** The recorder writes a chunk about once a second. On iOS 26 and later, starting an MP4 recording with no timeslice freezes the video after about 15–20 seconds while audio keeps going (WebKit bug 315091). The chunks are combined into one file when you press Stop, and that file is what you Save / Share. Individual mid-take chunks are only a backup.
- **Interrupted takes.** Chunks are also saved on the phone in this browser. If the tab is killed mid-take, the next visit can offer a Review saved take button so the recording is not always lost. Press Stop when you can, and still use Save / Share to put the file in Photos.
- **Interruptions.** A phone call, locking the phone, switching apps, or Low Power Mode can stop the camera. The page shows a warning if the video track pauses or ends, and it will try to finish and save whatever it already has.
- **Wake lock.** Missing on iOS before 16.4. The page asks again if the lock is released or the screen comes back. The yellow note on the record screen means you should still turn Auto-Lock off yourself.
- **Share sheet.** iPhone “Save Video” comes from the system share sheet, and it needs a tap (the Save / Share button). Very large files can fail to share; use Download, or record a shorter take. The download attribute is unreliable on iOS, which is why Share is first.
- **Home-screen camera.** If it fails, record from the Safari tab.
- **Offline.** The service worker caches the app after the first https visit. It does not run from a file, and it does not upload anything.
- **No beep.** A countdown tone would be picked up by the microphone. The countdown is silent. The live preview is muted so the speaker does not feed back into the mic. Turn the volume down before you play the take back in a small car.

## Host this for free

Any static host works. Upload these files next to each other, with no build:

- `index.html`
- `manifest.json`
- `sw.js`
- `icon-192.png`
- `icon-512.png`

### GitHub Pages

Push the files to a repository, then Settings → Pages → Deploy from branch → root (or `/`). Open the `https://…github.io/…` link in Safari.

### Render

`render.yaml` is a static-site Blueprint. It copies the five files into `site/` and publishes that folder. From a GitHub, GitLab, or Bitbucket repo:

1. Push this project, including `render.yaml`.
2. Open `https://dashboard.render.com/blueprint/new?repo=<YOUR-REPO-HTTPS-URL>`
3. Apply the Blueprint. Render’s URL is https, so the camera can start.

This copy was built in an environment whose git remote is not a GitHub, GitLab, or Bitbucket repository Render can clone, so it was **not deployed**. There is no live URL until you put the files on a host.

## Run it on a computer

```bash
python3 -m http.server 8741 --bind 0.0.0.0
```

Open `http://127.0.0.1:8741`. Localhost counts as a secure page, so a webcam can be used for a dry run. Use a phone on the https host for a real take.

## Smoke test

With [puppeteer-core](https://github.com/puppeteer/puppeteer) installed somewhere Node can see it, and Chrome available:

```bash
python3 -m http.server 8741 --bind 127.0.0.1
NODE_PATH=/tmp/btc-node/node_modules node test/smoke.cjs
```

The test uses Chrome’s fake camera. It checks local save, the top band, countdown, scroll, pause, rewind, text mirror, front-camera constraints, that MediaRecorder receives the camera stream (not a canvas with the words on it), MP4-or-WebM output, the file-page https warning, and the service worker. It does not cover a physical iPhone.

To confirm a recording actually contains an audio track (Chrome’s fake microphone):

```bash
python3 -m http.server 8741 --bind 127.0.0.1
NODE_PATH=/tmp/btc-puppeteer/node_modules node test/record-audio.cjs
ffprobe -hide_banner /tmp/btc-teleprompter-take.webm
```

To run a longer fake-camera recording (past the 20-second iOS freeze point), confirm the 1-second timeslice, health UI, chunk backup, and that video and audio durations stay together:

```bash
python3 -m http.server 8741 --bind 127.0.0.1
NODE_PATH=/tmp/btc-puppeteer/node_modules RECORD_MS=25000 node test/long-record.cjs
```

These tests use Chrome’s fake camera and microphone. They cannot reproduce the iPhone Safari MP4 freeze, and they are not a substitute for a take on a real iPhone.
