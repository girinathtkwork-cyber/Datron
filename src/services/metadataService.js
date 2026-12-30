const pool = require('../config/db');

/** Save a file, its chunks, and all replica locations as one atomic operation. */
async function saveFileMetadata(file, chunks, replicas) {
    if (!file || !file.fileId || !file.filename || !Number.isFinite(file.fileSize)) {
        throw new TypeError('file must include fileId, filename, and a numeric fileSize');
    }
    if (!Array.isArray(chunks) || !Array.isArray(replicas)) {
        throw new TypeError('chunks and replicas must be arrays');
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        await client.query(
            `INSERT INTO files (file_id, filename, file_size, importance, checksum, status)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [file.fileId, file.filename, file.fileSize, file.importance ?? null, file.checksum ?? null, file.status ?? 'available']
        );

        for (const chunk of chunks) {
            await client.query(
                `INSERT INTO chunks (chunk_id, file_id, chunk_index, chunk_size, checksum)
                 VALUES ($1, $2, $3, $4, $5)`,
                [chunk.chunkId, file.fileId, chunk.chunkIndex, chunk.size, chunk.checksum]
            );
        }

        for (const replica of replicas) {
            await client.query(
                `INSERT INTO chunk_replicas (chunk_id, node_id, status)
                 VALUES ($1, $2, $3)`,
                [replica.chunkId, replica.nodeId, replica.status ?? 'available']
            );
        }

        await client.query('COMMIT');
        return { fileId: file.fileId };
    } catch (error) {
        try {
            await client.query('ROLLBACK');
        } catch (rollbackError) {
            // Keep the original database error as the one reported to the caller.
            error.rollbackError = rollbackError;
        }
        throw error;
    } finally {
        client.release();
    }
}

/** Return a file and its chunk/replica metadata, or null when the file is absent. */
async function getFileMetadata(fileId) {
    const fileResult = await pool.query(
        `SELECT file_id, filename, file_size, importance, checksum, status, created_at
         FROM files WHERE file_id = $1`,
        [fileId]
    );
    if (fileResult.rowCount === 0) return null;

    const fileRow = fileResult.rows[0];
    const chunkResult = await pool.query(
        `SELECT chunk_id, file_id, chunk_index, chunk_size, checksum
         FROM chunks WHERE file_id = $1 ORDER BY chunk_index`,
        [fileId]
    );

    let replicaRows = [];
    if (chunkResult.rows.length > 0) {
        const chunkIds = chunkResult.rows.map((chunk) => chunk.chunk_id);
        const replicaResult = await pool.query(
            `SELECT replica_id, chunk_id, node_id, status, created_at
             FROM chunk_replicas WHERE chunk_id = ANY($1::text[]) ORDER BY chunk_id, node_id`,
            [chunkIds]
        );
        replicaRows = replicaResult.rows;
    }

    const replicasByChunkId = new Map();
    for (const replica of replicaRows) {
        const replicas = replicasByChunkId.get(replica.chunk_id) ?? [];
        replicas.push({
            replicaId: replica.replica_id,
            chunkId: replica.chunk_id,
            nodeId: replica.node_id,
            status: replica.status,
            createdAt: replica.created_at
        });
        replicasByChunkId.set(replica.chunk_id, replicas);
    }

    return {
        fileId: fileRow.file_id,
        filename: fileRow.filename,
        fileSize: Number(fileRow.file_size),
        importance: fileRow.importance,
        checksum: fileRow.checksum,
        status: fileRow.status,
        createdAt: fileRow.created_at,
        chunks: chunkResult.rows.map((chunk) => ({
            chunkId: chunk.chunk_id,
            fileId: chunk.file_id,
            chunkIndex: chunk.chunk_index,
            size: Number(chunk.chunk_size),
            checksum: chunk.checksum,
            replicas: replicasByChunkId.get(chunk.chunk_id) ?? []
        }))
    };
}

/** Delete the file row; database ON DELETE CASCADE removes its chunks and replicas. */
async function deleteFileMetadata(fileId) {
    const result = await pool.query('DELETE FROM files WHERE file_id = $1', [fileId]);
    return result.rowCount > 0;
}

module.exports = { saveFileMetadata, getFileMetadata, deleteFileMetadata };
