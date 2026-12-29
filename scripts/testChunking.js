const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { splitFile, reconstructFile, calculateChecksum } = require('../src/utils/fileChunking');

const DEFAULT_CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB, measured in bytes.

async function main() {
    // Supply a file path first and an optional chunk size in bytes second.
    // Example: node scripts/testChunking.js test-data/sample.txt 64
    const testDataDirectory = path.resolve(__dirname, '..', 'test-data');
    const inputPath = process.argv[2]
        ? path.resolve(process.argv[2])
        : path.join(testDataDirectory, 'sample.txt');
    const chunkSize = Number(process.argv[3] ?? DEFAULT_CHUNK_SIZE);
    if (!Number.isSafeInteger(chunkSize) || chunkSize <= 0) {
        throw new RangeError('Chunk size must be a positive safe integer in bytes');
    }

    const parsedInputPath = path.parse(inputPath);
    const outputPath = path.join(
        parsedInputPath.dir,
        `${parsedInputPath.name}.reconstructed${parsedInputPath.ext}`
    );

    // fs.readFile without an encoding returns a Buffer, preserving the file bytes exactly.
    const originalBuffer = await fs.readFile(inputPath);
    const chunks = splitFile(originalBuffer, chunkSize);

    console.log(`Chunk size: ${chunkSize} bytes`);
    console.log(`Number of chunks: ${chunks.length}`);
    for (const chunk of chunks) {
        console.log(
            `Chunk ${chunk.chunkIndex}: ${chunk.size} bytes, SHA-256 ${chunk.checksum}`
        );
    }

    const reconstructedBuffer = reconstructFile(chunks);
    await fs.writeFile(outputPath, reconstructedBuffer);

    const originalChecksum = calculateChecksum(originalBuffer);
    const reconstructedChecksum = calculateChecksum(reconstructedBuffer);
    const reconstructionSucceeded = originalChecksum === reconstructedChecksum;
    console.log(`Original SHA-256:      ${originalChecksum}`);
    console.log(`Reconstructed SHA-256: ${reconstructedChecksum}`);
    console.log(`Reconstruction ${reconstructionSucceeded ? 'succeeded' : 'failed'}.`);
    console.log(`Reconstructed file: ${outputPath}`);
    assert.equal(reconstructionSucceeded, true, 'Reconstructed file must match the original');

    // Empty files have no data chunks and reconstruct to an empty Buffer.
    const emptyChunks = splitFile(Buffer.alloc(0), chunkSize);
    assert.equal(emptyChunks.length, 0);
    assert.deepEqual(reconstructFile(emptyChunks), Buffer.alloc(0));

    // Ten bytes split into four-byte chunks leaves a smaller two-byte final chunk.
    const nonMultipleBuffer = Buffer.from('0123456789');
    const nonMultipleChunks = splitFile(nonMultipleBuffer, 4);
    assert.deepEqual(nonMultipleChunks.map((chunk) => chunk.size), [4, 4, 2]);
    assert.deepEqual(reconstructFile(nonMultipleChunks), nonMultipleBuffer);

    // Reverse the chunks to confirm reconstruction uses chunkIndex rather than array order.
    const reversedChunks = [...nonMultipleChunks].reverse();
    assert.deepEqual(reconstructFile(reversedChunks), nonMultipleBuffer);
    console.log('Edge checks passed: empty input, partial final chunk, and shuffled order.');
}

main().catch((error) => {
    console.error('Chunking test failed:', error);
    process.exitCode = 1;
});
