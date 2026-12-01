#!/usr/bin/env node
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawnSync } = require('child_process');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '..');
const OUT = process.env.TAKE_PATH || '/tmp/btc-teleprompter-long.webm';
const PORT = Number(process.env.PORT || 8742);
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const RECORD_MS = Number(process.env.RECORD_MS || 25000);

function contentType(file) {
  if (file.endsWith('.html')) return 'text/html; charset=utf-8';
  if (file.endsWith('.js')) return 'application/javascript; charset=utf-8';
  if (file.endsWith('.json')) return 'application/manifest+json';
  if (file.endsWith('.png')) return 'image/png';
  if (file.endsWith('.md')) return 'text/markdown; charset=utf-8';
  return 'application/octet-stream';
}

function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    const file = path.normalize(path.join(ROOT, rel));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType(file) });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.listen(PORT, '127.0.0.1', () => resolve(server));
    server.on('error', reject);
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const server = await startServer();
  let browser;
  try {
    browser = await puppeteer.launch({
      executablePath: CHROME,
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--autoplay-policy=no-user-gesture-required',
        '--window-size=390,844'
      ]
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument(() => {
      window.__recorderStarts = [];
      window.__wakeCalls = [];
      const Orig = window.MediaRecorder;
      function Wrapped(stream, options) {
        const rec = new Orig(stream, options);
        const origStart = rec.start.bind(rec);
        rec.start = function (timeslice) {
          window.__recorderStarts.push({
            timeslice: timeslice,
            mimeType: options && options.mimeType,
            videoBitsPerSecond: options && options.videoBitsPerSecond,
            audioBitsPerSecond: options && options.audioBitsPerSecond
          });
          return origStart(timeslice);
        };
        return rec;
      }
      Wrapped.isTypeSupported = Orig.isTypeSupported.bind(Orig);
      Object.defineProperty(Wrapped, 'name', { value: 'MediaRecorder' });
      window.MediaRecorder = Wrapped;

      if (navigator.wakeLock && navigator.wakeLock.request) {
        const origWake = navigator.wakeLock.request.bind(navigator.wakeLock);
        navigator.wakeLock.request = function (type) {
          window.__wakeCalls.push({ type: type, at: Date.now(), visibility: document.visibilityState });
          return origWake(type);
        };
      }
    });

    await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle0', timeout: 30000 });

    const version = await page.evaluate(() => ({
      attr: document.documentElement.getAttribute('data-btc-version'),
      js: window.BTC_PROMPTER_VERSION
    }));
    console.log('VERSION', JSON.stringify(version));
    if (version.attr !== '3' || version.js !== 3) {
      throw new Error('Expected app version 3, got ' + JSON.stringify(version));
    }

    await page.$eval('#script-input', (el) => {
      el.value = Array(40).fill('Look at the lens. Short sentences. One idea at a time.').join('\n\n');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.click('#start-btn');
    await page.waitForFunction(
      () => {
        const btn = document.getElementById('record-btn');
        return btn && !btn.disabled && !btn.hidden;
      },
      { timeout: 20000 }
    );

    await page.click('#record-btn');
    await page.waitForFunction(
      () => document.getElementById('record-btn').dataset.state === 'recording',
      { timeout: 10000 }
    );

    const started = await page.evaluate(() => ({
      starts: window.__recorderStarts,
      healthOn: document.getElementById('rec-health').classList.contains('is-on'),
      healthText: document.getElementById('rec-health-label').textContent,
      healthState: document.getElementById('rec-health').dataset.state,
      timer: document.getElementById('timer').textContent,
      timerLive: document.getElementById('timer').classList.contains('is-live')
    }));
    console.log('STARTED', JSON.stringify(started, null, 2));
    if (!started.starts.length) throw new Error('MediaRecorder.start was not called');
    const timeslice = started.starts[0].timeslice;
    if (timeslice !== 1000) throw new Error('Expected start(1000), got ' + timeslice);
    if (!started.healthOn) throw new Error('Recording health indicator was not visible');
    if (!started.timerLive) throw new Error('Elapsed timer was not marked live');

    await sleep(Math.min(4000, Math.max(1500, Math.floor(RECORD_MS / 5))));

    const mid = await page.evaluate(async () => {
      const timer = document.getElementById('timer').textContent;
      const warningBefore = document.getElementById('cam-health-warning').hidden;
      const preview = document.getElementById('preview');
      const stream = preview.srcObject;
      const video = stream && stream.getVideoTracks()[0];
      if (video) video.dispatchEvent(new Event('mute'));
      await new Promise((r) => setTimeout(r, 200));
      const warningAfter = {
        hidden: document.getElementById('cam-health-warning').hidden,
        text: document.getElementById('cam-health-warning').textContent,
        health: document.getElementById('rec-health-label').textContent,
        healthState: document.getElementById('rec-health').dataset.state
      };
      if (video) video.dispatchEvent(new Event('unmute'));
      await new Promise((r) => setTimeout(r, 200));

      let takeCount = 0;
      let chunkCount = 0;
      try {
        const db = await new Promise((resolve, reject) => {
          const req = indexedDB.open('btc-teleprompter-takes', 1);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        takeCount = await new Promise((resolve, reject) => {
          const tx = db.transaction(['meta'], 'readonly');
          const req = tx.objectStore('meta').getAll();
          req.onsuccess = () => resolve((req.result || []).length);
          req.onerror = () => reject(req.error);
        });
        chunkCount = await new Promise((resolve, reject) => {
          const tx = db.transaction(['chunks'], 'readonly');
          const req = tx.objectStore('chunks').getAll();
          req.onsuccess = () => resolve((req.result || []).length);
          req.onerror = () => reject(req.error);
        });
      } catch (e) {
        chunkCount = -1;
      }

      document.dispatchEvent(new Event('visibilitychange'));
      return {
        timer,
        warningBefore,
        warningAfter,
        warningHiddenAfterUnmute: document.getElementById('cam-health-warning').hidden,
        takeCount,
        chunkCount,
        wakeCalls: window.__wakeCalls.length
      };
    });
    console.log('MID', JSON.stringify(mid, null, 2));
    if (mid.warningBefore !== true) throw new Error('Camera warning was visible before mute');
    if (mid.warningAfter.hidden) throw new Error('Camera warning did not appear after video mute');
    if (!/Video paused|camera/i.test(mid.warningAfter.text + ' ' + mid.warningAfter.health)) {
      throw new Error('Mute warning text was not shown: ' + mid.warningAfter.text + ' / ' + mid.warningAfter.health);
    }
    if (mid.chunkCount === 0) throw new Error('No backup chunks were saved during the take');
    if (mid.chunkCount < 0) console.log('WARN IndexedDB not available in this Chrome, skipped chunk count');

    const remaining = Math.max(0, RECORD_MS - 4500);
    console.log('WAITING_REMAINING_MS', remaining);
    await sleep(remaining);

    const late = await page.evaluate(() => ({
      timer: document.getElementById('timer').textContent,
      state: document.getElementById('record-btn').dataset.state,
      healthOn: document.getElementById('rec-health').classList.contains('is-on'),
      health: document.getElementById('rec-health-label').textContent
    }));
    console.log('LATE', JSON.stringify(late));
    if (late.state !== 'recording') throw new Error('Recording stopped early: ' + late.state);
    const parts = late.timer.split(':').map(Number);
    const elapsedSec = parts[0] * 60 + parts[1];
    const expectedSec = Math.floor(RECORD_MS / 1000);
    if (elapsedSec < expectedSec - 3) {
      throw new Error('Timer lagged or recording stalled at ' + late.timer + ', expected about ' + expectedSec + 's');
    }

    await page.click('#record-btn');
    await page.waitForFunction(
      () => {
        const review = document.getElementById('review');
        const link = document.getElementById('download-link');
        return review && !review.hidden && link && link.href && link.href.indexOf('blob:') === 0;
      },
      { timeout: 15000 }
    );

    const post = await page.evaluate(async () => {
      const link = document.getElementById('download-link');
      const res = await fetch(link.href);
      const buf = await res.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
      }
      return {
        name: link.download,
        bytes: bytes.length,
        reviewMeta: document.getElementById('review-meta').textContent,
        starts: window.__recorderStarts,
        base64: btoa(binary)
      };
    });
    console.log('POST_RECORD', JSON.stringify({
      name: post.name,
      bytes: post.bytes,
      reviewMeta: post.reviewMeta,
      starts: post.starts
    }, null, 2));
    if (post.bytes < 10000) throw new Error('Recording was too small: ' + post.bytes);

    fs.writeFileSync(OUT, Buffer.from(post.base64, 'base64'));
    console.log('WROTE', OUT, fs.statSync(OUT).size);
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  const probe = spawnSync('ffprobe', [
    '-hide_banner',
    '-show_streams',
    '-show_format',
    '-print_format', 'json',
    OUT
  ], { encoding: 'utf8' });
  if (probe.status !== 0) {
    console.error(probe.stderr);
    throw new Error('ffprobe failed');
  }
  const info = JSON.parse(probe.stdout);
  const streams = info.streams || [];
  const audio = streams.filter((s) => s.codec_type === 'audio');
  const video = streams.filter((s) => s.codec_type === 'video');
  const formatDur = parseFloat(info.format && info.format.duration) || 0;
  const videoDur = parseFloat(video[0] && (video[0].duration || video[0].tags && video[0].tags.DURATION)) || formatDur;
  const audioDur = parseFloat(audio[0] && (audio[0].duration || audio[0].tags && audio[0].tags.DURATION)) || formatDur;
  console.log('FFPROBE', JSON.stringify({
    formatDuration: formatDur,
    videoDuration: videoDur,
    audioDuration: audioDur,
    streams: streams.map((s) => ({
      codec_type: s.codec_type,
      codec_name: s.codec_name,
      width: s.width,
      height: s.height,
      duration: s.duration,
      nb_frames: s.nb_frames
    }))
  }, null, 2));
  if (!video.length) throw new Error('Recorded file has no video stream');
  if (!audio.length) throw new Error('Recorded file has no audio stream');
  const expected = RECORD_MS / 1000;
  if (formatDur && formatDur < expected - 4) {
    throw new Error('Container duration ' + formatDur + 's is much shorter than ' + expected + 's');
  }
  if (videoDur && audioDur && Math.abs(videoDur - audioDur) > 3) {
    throw new Error('Video duration ' + videoDur + 's and audio duration ' + audioDur + 's drifted apart');
  }
  console.log('LONG_RECORD_OK', formatDur, 'video', videoDur, 'audio', audioDur);
}

main().catch((err) => {
  console.error('FAIL', err && err.stack || err);
  process.exit(1);
});
