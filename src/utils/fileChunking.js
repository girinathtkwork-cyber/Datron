const { createHash, randomUUID } = require('node:crypto');

/** Return the SHA-256 checksum of a Buffer as a hexadecimal string. */
function calculateChecksum(buffer) {
    if (!Buffer.isBuffer(buffer)) {
        throw new TypeError('buffer must be a Node.js Buffer');
    }

    return createHash('sha256').update(buffer).digest('hex');
}

/** Split a Buffer into independent chunk records without changing its contents. */
function splitFile(fileBuffer, chunkSize) {
    if (!Buffer.isBuffer(fileBuffer)) {
        throw new TypeError('fileBuffer must be a Node.js Buffer');
    }
    if (!Number.isSafeInteger(chunkSize) || chunkSize <= 0) {
        throw new RangeError('chunkSize must be a positive safe integer in bytes');
    }

    // A per-call ID prefix makes chunk IDs unique across separate split operations too.
    const splitId = randomUUID();
    const chunks = [];

    for (let offset = 0, chunkIndex = 0; offset < fileBuffer.length; offset += chunkSize, chunkIndex += 1) {
        // subarray creates a view over this byte range; it does not copy or alter the source Buffer.
        const data = fileBuffer.subarray(offset, Math.min(offset + chunkSize, fileBuffer.length));
        chunks.push({
            chunkIndex,
            chunkId: `${splitId}-${chunkIndex}`,
            data,
            size: data.length,
            checksum: calculateChecksum(data)
        });
    }

    // An empty Buffer naturally produces an empty array because the loop does not run.
    return chunks;
}

/** Reassemble chunk records in index order, regardless of their current array order. */
function reconstructFile(chunks) {
    if (!Array.isArray(chunks)) {
        throw new TypeError('chunks must be an array');
    }

    const orderedChunks = [...chunks].sort((a, b) => a.chunkIndex - b.chunkIndex);
    for (const chunk of orderedChunks) {
        if (!chunk || !Number.isSafeInteger(chunk.chunkIndex) || chunk.chunkIndex < 0) {
            throw new TypeError('each chunk must have a non-negative integer chunkIndex');
        }
        if (!Buffer.isBuffer(chunk.data)) {
            throw new TypeError('each chunk must contain its data as a Buffer');
        }
    }

    return Buffer.concat(orderedChunks.map((chunk) => chunk.data));
}

module.exports = { splitFile, reconstructFile, calculateChecksum };
