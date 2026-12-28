const fs = require('node:fs/promises');
const path = require('node:path');
const { createStorageNodeApp } = require('./app');

const [nodeId, portArgument] = process.argv.slice(2);
const nodeIdPattern = /^[A-Za-z0-9_-]{1,64}$/;

if (!nodeId || !nodeIdPattern.test(nodeId)) {
    console.error('Usage: node src/storage-node/server.js <nodeId> <port>');
    console.error('Node ID may contain letters, numbers, underscores, and hyphens.');
    process.exit(1);
}

const port = Number(portArgument);
if (!portArgument || !Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('Port must be an integer between 1 and 65535.');
    process.exit(1);
}

const projectRoot = path.resolve(__dirname, '..', '..');
const storageDirectory = path.join(projectRoot, 'storage', nodeId);

async function start() {
    await fs.mkdir(storageDirectory, { recursive: true });
    const app = createStorageNodeApp({ nodeId, storageDirectory });
    const server = app.listen(port, () => {
        console.log(`Storage node ${nodeId} running on port ${port}`);
        console.log(`Using storage directory ${storageDirectory}`);
    });

    for (const signal of ['SIGINT', 'SIGTERM']) {
        process.once(signal, () => {
            server.close(() => process.exit(0));
        });
    }
}

start().catch((error) => {
    console.error(`Failed to start storage node ${nodeId}:`, error);
    process.exit(1);
});
