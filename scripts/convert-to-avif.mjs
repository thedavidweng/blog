#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { convertBatch, discoverInputFiles, formatBytes } from './lib/avif-converter.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function printUsage() {
  console.log(`
Usage: bun scripts/convert-to-avif.mjs <input-path> <slug> [--keep] [--concurrency <n>]

  <input-path>       Path to an image file or a directory containing images
  <slug>             Article slug (e.g., "hello-astro")
  --keep             Keep original files after conversion (default: delete)
  --concurrency <n>  Maximum number of images converted at once

Examples:
  bun scripts/convert-to-avif.mjs ./screenshots/ hello-astro
  bun scripts/convert-to-avif.mjs ./my-screenshot.png hello-astro
  bun scripts/convert-to-avif.mjs ./screenshots/ hello-astro --keep --concurrency 4
`);
}

function printError(error) {
  const lines = error.message.split('\n');
  console.error(`❌ ${lines[0]}`);
  for (const line of lines.slice(1)) {
    console.error(`   ${line}`);
  }
}

function parseArgs(args) {
  const positional = [];
  let keepOriginals = false;
  let concurrency;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--keep') {
      keepOriginals = true;
    } else if (arg === '--concurrency') {
      const value = args[index + 1];
      if (value === undefined || value.startsWith('--')) {
        throw new Error('Missing value for --concurrency.');
      }
      index += 1;
      concurrency = Number(value);
    } else if (arg.startsWith('--concurrency=')) {
      concurrency = Number(arg.slice('--concurrency='.length));
    } else {
      positional.push(arg);
    }
  }

  if (concurrency !== undefined && (!Number.isInteger(concurrency) || concurrency < 1)) {
    throw new Error('Concurrency must be a positive integer.');
  }

  return { positional, keepOriginals, concurrency };
}

function printResult(result) {
  const inputRelative = path.relative(process.cwd(), result.inputPath);
  const outputRelative = path.relative(process.cwd(), result.outputPath);

  if (result.overwritten) {
    console.log(`⚠️  Overwriting existing file: ${outputRelative}`);
  }

  console.log(`🔄 ${inputRelative} → ${outputRelative}`);

  if (result.success) {
    console.log(
      `   ✅ ${formatBytes(result.outputSize)} (${result.reductionRatio.toFixed(1)}% smaller)`,
    );
  } else {
    console.error(`   ❌ ${result.error.message}`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  let parsed;
  try {
    parsed = parseArgs(args);
  } catch (error) {
    printError(error);
    process.exit(1);
  }

  const { positional, keepOriginals, concurrency } = parsed;
  if (positional.length < 2) {
    printUsage();
    process.exit(1);
  }

  const inputPath = path.resolve(positional[0]);
  const slug = positional[1];

  if (!slug || slug.includes('/') || slug.includes('\\')) {
    console.error('❌ Invalid slug. Use a simple kebab-case string like "hello-astro".');
    process.exit(1);
  }

  let filesToConvert;
  try {
    filesToConvert = discoverInputFiles(inputPath);
  } catch (error) {
    printError(error);
    process.exit(1);
  }

  const outputDir = path.join(__dirname, '..', 'public', 'posts', slug);
  const outputDirExisted = fs.existsSync(outputDir);
  if (!outputDirExisted) {
    fs.mkdirSync(outputDir, { recursive: true });
    console.log(`📁 Created ${path.relative(process.cwd(), outputDir)}`);
  }

  const { successCount, failCount } = await convertBatch(filesToConvert, outputDir, slug, {
    keepOriginals,
    concurrency,
    onResult: printResult,
  });

  console.log(`\n🎉 Done: ${successCount} converted, ${failCount} failed.`);
  console.log(`   Output: public/posts/${slug}/`);

  if (!keepOriginals && successCount > 0) {
    console.log('   Original files were deleted. Use --keep to preserve them.');
  }

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
