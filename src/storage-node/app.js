const express = require('express');
const fs = require('node:fs/promises');
const path = require('node:path');

const MAX_CHUNK_SIZE = '10mb';
const CHUNK_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function isValidChunkId(chunkId) {
    return CHUNK_ID_PATTERN.test(chunkId);
}

function createStorageNodeApp({ nodeId, storageDirectory }) {
    if (!nodeId || !storageDirectory) {
        throw new TypeError('nodeId and storageDirectory are required');
    }

    const app = express();
    const absoluteStorageDirectory = path.resolve(storageDirectory);

    app.get('/health', (req, res) => {
        res.status(200).json({
            status: 'ok',
            service: 'storage-node',
            nodeId
        });
    });

    app.post(
        '/chunks/:chunkId',
        express.raw({ type: 'application/octet-stream', limit: MAX_CHUNK_SIZE }),
        async (req, res, next) => {
            const { chunkId } = req.params;
            if (!isValidChunkId(chunkId)) {
                return res.status(400).json({ error: 'Invalid chunk ID' });
            }
            if (!req.is('application/octet-stream')) {
                return res.status(415).json({ error: 'Content-Type must be application/octet-stream' });
            }
            if (!Buffer.isBuffer(req.body)) {
                return res.status(400).json({ error: 'Request body must contain binary chunk data' });
            }

            try {
                await fs.writeFile(path.join(absoluteStorageDirectory, `${chunkId}.chunk`), req.body);
                return res.status(201).json({
                    status: 'stored',
                    nodeId,
                    chunkId,
                    size: req.body.length
                });
            } catch (error) {
                return next(error);
            }
        }
    );

    app.get('/chunks/:chunkId', async (req, res, next) => {
        const { chunkId } = req.params;
        if (!isValidChunkId(chunkId)) {
            return res.status(400).json({ error: 'Invalid chunk ID' });
        }

        try {
            const chunk = await fs.readFile(path.join(absoluteStorageDirectory, `${chunkId}.chunk`));
            return res
                .status(200)
                .type('application/octet-stream')
                .set('Content-Length', String(chunk.length))
                .send(chunk);
        } catch (error) {
            if (error.code === 'ENOENT') {
                return res.status(404).json({ error: 'Chunk not found' });
            }
            return next(error);
        }
    });

    app.delete('/chunks/:chunkId', async (req, res, next) => {
        const { chunkId } = req.params;
        if (!isValidChunkId(chunkId)) {
            return res.status(400).json({ error: 'Invalid chunk ID' });
        }

        try {
            await fs.unlink(path.join(absoluteStorageDirectory, `${chunkId}.chunk`));
            return res.status(200).json({ status: 'deleted', nodeId, chunkId });
        } catch (error) {
            if (error.code === 'ENOENT') {
                return res.status(404).json({ error: 'Chunk not found' });
            }
            return next(error);
        }
    });

    app.use((error, req, res, next) => {
        if (res.headersSent) return next(error);

        if (error.type === 'entity.too.large') {
            return res.status(413).json({ error: `Chunk exceeds the ${MAX_CHUNK_SIZE} limit` });
        }
        if (error.type === 'entity.parse.failed') {
            return res.status(400).json({ error: 'Invalid binary request body' });
        }

        console.error(`Storage node ${nodeId} filesystem/request error:`, error);
        return res.status(500).json({ error: 'Storage operation failed' });
    });

    return app;
}

module.exports = { createStorageNodeApp, isValidChunkId };
