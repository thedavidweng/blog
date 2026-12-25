import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import sharp from 'sharp';

import {
  convertBatch,
  discoverInputFiles,
  formatBytes,
  sanitizeFilename,
} from '../scripts/lib/avif-converter.mjs';
import { assert, test } from './harness';

test('image conversion keeps or removes originals as requested', async () => {
  const inputDir = mkdtempSync(join(tmpdir(), 'blog-avif-'));
  const slug = `avif-test-${randomUUID()}`;
  const outputDir = join('public', 'posts', slug);
  const input = join(inputDir, 'Sample Image.png');

  try {
    await sharp({ create: { width: 4, height: 4, channels: 3, background: '#123456' } })
      .png()
      .toFile(input);

    const kept = spawnSync(process.execPath, [
      'scripts/convert-to-avif.mjs',
      input,
      slug,
      '--keep',
    ]);
    assert(kept.status === 0, `conversion with --keep failed: ${kept.stderr.toString()}`);
    assert(existsSync(input), 'original must remain with --keep');
    const output = join(outputDir, `${slug}-sample-image.avif`);
    assert(
      (await sharp(output).metadata()).mediaType === 'image/avif',
      'output must be an AVIF image',
    );

    const removed = spawnSync(process.execPath, ['scripts/convert-to-avif.mjs', input, slug]);
    assert(removed.status === 0, `conversion without --keep failed: ${removed.stderr.toString()}`);
    assert(!existsSync(input), 'original must be removed after conversion');

    const invalid = join(inputDir, 'invalid.png');
    writeFileSync(invalid, 'not an image');
    const failed = spawnSync(process.execPath, ['scripts/convert-to-avif.mjs', invalid, slug]);
    assert(failed.status === 1, 'invalid input must fail');
    assert(existsSync(invalid), 'original must remain after a failed conversion');

    const optionInput = join(inputDir, 'option-input.png');
    await sharp({ create: { width: 4, height: 4, channels: 3, background: '#abcdef' } })
      .png()
      .toFile(optionInput);
    const missingConcurrencyValue = spawnSync(process.execPath, [
      'scripts/convert-to-avif.mjs',
      optionInput,
      slug,
      '--concurrency',
      '--keep',
      '--concurrency',
      '2',
    ]);
    assert(missingConcurrencyValue.status === 1, 'missing concurrency value must fail');
    assert(existsSync(optionInput), 'invalid options must not delete original files');
  } finally {
    rmSync(inputDir, { recursive: true, force: true });
    rmSync(outputDir, { recursive: true, force: true });
  }
});

test('avif converter helpers sanitize names and format bytes', () => {
  assert(
    sanitizeFilename('A Sample_Image final.PNG') === 'a-sample-image-final-png',
    'sanitizeFilename must normalize mixed-case separators',
  );
  assert(
    sanitizeFilename('---already---kebab---') === 'already-kebab',
    'sanitizeFilename must collapse edge dashes',
  );
  assert(formatBytes(512) === '512 B', 'bytes must use B units');
  assert(formatBytes(1536) === '1.5 KiB', 'kilobytes must use KiB units');
  assert(formatBytes(2 * 1024 * 1024) === '2.0 MiB', 'megabytes must use MiB units');
});

test('discoverInputFiles accepts files and filters directories', async () => {
  const inputDir = mkdtempSync(join(tmpdir(), 'blog-avif-discovery-'));
  const image = join(inputDir, 'b-image.png');
  const otherImage = join(inputDir, 'a-image.jpg');

  try {
    await sharp({ create: { width: 2, height: 2, channels: 3, background: '#abcdef' } })
      .png()
      .toFile(image);
    writeFileSync(otherImage, 'not inspected during discovery');
    writeFileSync(join(inputDir, 'notes.txt'), 'not an image');

    assert(discoverInputFiles(image).length === 1, 'single file input must produce one file');
    const discovered = discoverInputFiles(inputDir);
    assert(discovered.length === 2, 'directory discovery must filter unsupported files');
    assert(discovered[0] === otherImage, 'directory discovery must sort results');
    assert(discovered[1] === image, 'directory discovery must keep input paths');
  } finally {
    rmSync(inputDir, { recursive: true, force: true });
  }
});

test('convertBatch handles mixed inputs with bounded concurrency', async () => {
  const inputDir = mkdtempSync(join(tmpdir(), 'blog-avif-batch-'));
  const outputDir = join(inputDir, 'out');
  mkdirSync(outputDir, { recursive: true });
  const validA = join(inputDir, 'First Image.png');
  const validB = join(inputDir, 'second.webp');
  const invalid = join(inputDir, 'broken.png');

  try {
    await sharp({ create: { width: 4, height: 4, channels: 3, background: '#123456' } })
      .png()
      .toFile(validA);
    await sharp({ create: { width: 4, height: 4, channels: 3, background: '#654321' } })
      .webp()
      .toFile(validB);
    writeFileSync(invalid, 'not an image');

    const batch = await convertBatch([validA, invalid, validB], outputDir, 'unit-slug', {
      keepOriginals: true,
      concurrency: 4,
    });

    assert(batch.successCount === 2, 'batch must count successful conversions');
    assert(batch.failCount === 1, 'batch must count failed conversions');
    const results = batch.results as Array<{ inputPath: string; success: boolean }>;
    assert(batch.results.length === 3, 'batch must return every input result');
    assert(results[0].inputPath === validA, 'first result must preserve input order');
    assert(results[1].inputPath === invalid, 'second result must preserve input order');
    assert(results[2].inputPath === validB, 'third result must preserve input order');
    assert(results[0].success === true, 'first input must convert');
    assert(results[1].success === false, 'invalid input must fail');
    assert(results[2].success === true, 'third input must convert');
    assert(
      existsSync(join(outputDir, 'unit-slug-first-image.avif')),
      'first AVIF output must exist',
    );
    assert(existsSync(join(outputDir, 'unit-slug-second.avif')), 'second AVIF output must exist');
    assert(existsSync(validA), 'first original must remain with keepOriginals');
    assert(existsSync(validB), 'second original must remain with keepOriginals');
    assert(existsSync(invalid), 'invalid original must remain after failure');
  } finally {
    rmSync(inputDir, { recursive: true, force: true });
  }
});

test('image format scan follows symlinked directories', () => {
  const inputDir = mkdtempSync(join(tmpdir(), 'blog-image-scan-'));
  const linkName = `__image-format-test-${randomUUID()}`;
  const linkPath = join('public', linkName);

  try {
    writeFileSync(join(inputDir, 'unoptimized.png'), 'not an image');
    symlinkSync(inputDir, linkPath, 'dir');

    const scan = spawnSync(process.execPath, ['scripts/check-image-formats.js']);
    assert(scan.status === 1, 'symlinked unoptimized images must fail the scan');
    assert(
      scan.stderr.includes(`${linkName}/unoptimized.png`),
      'scan output must report the symlinked image path',
    );
  } finally {
    rmSync(linkPath, { recursive: true, force: true });
    rmSync(inputDir, { recursive: true, force: true });
  }
});
