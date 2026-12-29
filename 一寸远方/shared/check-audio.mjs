import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// The motor, wind and weather are synthesized. Only birds need an embedded file.
export async function checkRecording(page, birds) {
  const html = await readFile(page, 'utf8');
  const recording = await readFile(birds);
  assert.equal(html.match(/data:audio\//g)?.length, 1, 'one embedded recording');
  assert.ok(html.includes('data:audio/mp4;base64,' + recording.toString('base64')), 'forest birds');
}

export function monitorSound() {
  window.soundStarts = [];
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    window.soundStarts.push({ length: this.buffer?.duration, loop: this.loop });
    return start.apply(this, args);
  };
  window.channels = [];
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (target, ...rest) {
    if (this instanceof GainNode && target === window.master) window.channels.push(this.gain.value);
    if (this instanceof GainNode && target instanceof AudioDestinationNode) window.master = this;
    return connect.call(this, target, ...rest);
  };
}

export async function checkForestSound(page, expected) {
  await page.waitForFunction(() => window.soundStarts.some((s) => s.loop && Math.round(s.length) === 31));
  const sources = await page.evaluate(() =>
    window.soundStarts.map((s) => Math.round(s.length)).sort((a, b) => a - b),
  );
  assert.deepEqual(sources, expected, 'only engine noise, optional wind and forest birds');
  await page.keyboard.press('m');
  await page.waitForFunction(() => window.master.gain.value < 0.01);
  await page.keyboard.press('m');
  await page.waitForFunction(() => window.master.gain.value > 0.99);
}
