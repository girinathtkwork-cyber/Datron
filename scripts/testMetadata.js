const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const pool = require('../src/config/db');
const {
    saveFileMetadata,
    getFileMetadata,
    deleteFileMetadata
} = require('../src/services/metadataService');

async function main() {
    const fileId = `metadata-test-${randomUUID()}`;
    const file = {
        fileId,
        filename: 'sample-test-file.txt',
        fileSize: 10,
        importance: 'Medium',
        checksum: 'sample-file-checksum',
        status: 'available'
    };
    const chunks = [
        { chunkId: `${fileId}-chunk-0`, chunkIndex: 0, size: 5, checksum: 'chunk-zero-checksum' },
        { chunkId: `${fileId}-chunk-1`, chunkIndex: 1, size: 5, checksum: 'chunk-one-checksum' }
    ];
    // Each chunk has two replicas; the locations use all three configured node IDs.
    const replicas = [
        { chunkId: chunks[0].chunkId, nodeId: 'node1' },
        { chunkId: chunks[0].chunkId, nodeId: 'node2' },
        { chunkId: chunks[1].chunkId, nodeId: 'node2' },
        { chunkId: chunks[1].chunkId, nodeId: 'node3' }
    ];

    try {
        await saveFileMetadata(file, chunks, replicas);
        const savedMetadata = await getFileMetadata(fileId);

        assert.ok(savedMetadata, 'Inserted file metadata should be found');
        assert.equal(savedMetadata.chunks.length, 2, 'Both chunks should be found');
        assert.ok(
            savedMetadata.chunks.every((chunk) => chunk.replicas.length === 2),
            'Each chunk should have two replicas'
        );

        console.log('Retrieved file metadata:');
        console.dir(savedMetadata, { depth: null, colors: true });

        const wasDeleted = await deleteFileMetadata(fileId);
        assert.equal(wasDeleted, true, 'Test file metadata should be deleted');
        console.log('Test metadata verified and deleted successfully.');
    } finally {
        await pool.end();
    }
}

main().catch((error) => {
    console.error('Metadata test failed:', error);
    process.exitCode = 1;
});
