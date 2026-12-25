import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import sharp from 'sharp';

/**
 * @typedef {object} ConversionResult
 * @property {boolean} success
 * @property {string} inputPath
 * @property {string} outputPath
 * @property {boolean} overwritten
 * @property {number} [inputSize]
 * @property {number} [outputSize]
 * @property {number} [reductionRatio]
 * @property {Error} [error]
 */

export const AVIF_CONFIG = {
  quality: 65,
  effort: 6,
  chromaSubsampling: '4:2:0',
};

export const SUPPORTED_INPUT_FORMATS = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.tiff'];

export function sanitizeFilename(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

export function discoverInputFiles(inputPath) {
  let inputStat;
  try {
    inputStat = fs.statSync(inputPath);
  } catch (error) {
    throw new Error(`Cannot access input path: ${inputPath}\n${error.message}`, { cause: error });
  }

  if (inputStat.isDirectory()) {
    const files = fs
      .readdirSync(inputPath)
      .toSorted()
      .map((file) => path.join(inputPath, file))
      .filter((file) => SUPPORTED_INPUT_FORMATS.includes(path.extname(file).toLowerCase()));

    if (files.length === 0) {
      throw new Error(
        `No supported image files found in ${inputPath}\nSupported formats: ${SUPPORTED_INPUT_FORMATS.join(', ')}`,
      );
    }

    return files;
  }

  if (inputStat.isFile()) {
    const extension = path.extname(inputPath).toLowerCase();
    if (!SUPPORTED_INPUT_FORMATS.includes(extension)) {
      throw new Error(
        `Unsupported file format: ${extension}\nSupported formats: ${SUPPORTED_INPUT_FORMATS.join(', ')}`,
      );
    }
    return [inputPath];
  }

  throw new Error(`Input path is neither a file nor a directory: ${inputPath}`);
}

/** @returns {Promise<ConversionResult>} */
export async function convertImageFile(filePath, outputDir, slug, { keepOriginals = false } = {}) {
  const basename = path.basename(filePath, path.extname(filePath));
  const outputName = `${slug}-${sanitizeFilename(basename)}.avif`;
  const outputPath = path.join(outputDir, outputName);
  const overwritten = fs.existsSync(outputPath);

  fs.mkdirSync(outputDir, { recursive: true });

  try {
    await sharp(filePath).autoOrient().avif(AVIF_CONFIG).toFile(outputPath);
    const inputSize = fs.statSync(filePath).size;
    const outputSize = fs.statSync(outputPath).size;

    if (!keepOriginals) {
      fs.unlinkSync(filePath);
    }

    return {
      success: true,
      inputPath: filePath,
      outputPath,
      overwritten,
      inputSize,
      outputSize,
      reductionRatio: (1 - outputSize / inputSize) * 100,
    };
  } catch (error) {
    return {
      success: false,
      inputPath: filePath,
      outputPath,
      overwritten,
      error,
    };
  }
}

function normalizeConcurrency(concurrency) {
  const value = concurrency ?? Math.min(4, Math.max(1, os.availableParallelism()));
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`Concurrency must be a positive integer, received: ${value}`);
  }
  return value;
}

/**
 * @param {string[]} files
 * @param {string} outputDir
 * @param {string} slug
 * @param {{
 *   keepOriginals?: boolean,
 *   concurrency?: number,
 *   onResult?: (result: ConversionResult, index: number) => void,
 * }} [options]
 */
export async function convertBatch(
  files,
  outputDir,
  slug,
  { keepOriginals = false, concurrency, onResult } = {},
) {
  const workerCount = Math.min(normalizeConcurrency(concurrency), files.length);
  const results = Array.from({ length: files.length });
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < files.length) {
      const index = nextIndex;
      nextIndex += 1;
      const result = await convertImageFile(files[index], outputDir, slug, { keepOriginals });
      results[index] = result;
      onResult?.(result, index);
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  const successCount = results.filter((result) => result.success).length;
  return {
    successCount,
    failCount: results.length - successCount,
    results,
  };
}
