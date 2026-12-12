import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatTime, parseTime, platform, vimeoId, youtubeId } from './video.ts';

test('recognises platforms', () => {
  assert.equal(platform('https://www.youtube.com/watch?v=abc123xyz'), 'youtube');
  assert.equal(platform('https://youtu.be/abc123xyz'), 'youtube');
  assert.equal(platform('https://m.youtube.com/shorts/abc123xyz'), 'youtube');
  assert.equal(platform('https://vimeo.com/123456789'), 'vimeo');
  assert.equal(platform('https://www.instagram.com/reel/Cxyz/'), 'instagram');
  assert.equal(platform('https://www.tiktok.com/@a/video/1'), 'tiktok');
  assert.equal(platform('not a url'), 'other');
});

test('extracts video ids', () => {
  assert.equal(youtubeId('https://www.youtube.com/watch?v=_fDKWJLzGDU&t=10'), '_fDKWJLzGDU');
  assert.equal(youtubeId('https://youtu.be/_fDKWJLzGDU'), '_fDKWJLzGDU');
  assert.equal(youtubeId('https://www.youtube.com/shorts/_fDKWJLzGDU'), '_fDKWJLzGDU');
  assert.equal(vimeoId('https://vimeo.com/76979871'), '76979871');
  assert.equal(vimeoId('https://player.vimeo.com/video/76979871?h=x'), '76979871');
  assert.equal(vimeoId('https://vimeo.com/channels/staffpicks/76979871'), '76979871');
});

test('parses and formats times', () => {
  assert.equal(parseTime('1:02.5'), 62.5);
  assert.equal(parseTime('83'), 83);
  assert.equal(parseTime('1:00:00'), 3600);
  assert.equal(parseTime(''), null);
  assert.equal(parseTime('abc'), null);
  assert.equal(formatTime(62.5), '1:02.5');
  assert.equal(formatTime(null), '--:--');
});
