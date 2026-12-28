const storageNodes = require('../config/storageNodes');

const HEALTH_CHECK_TIMEOUT_MS = 2500;

async function checkNode(node) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT_MS);

    try {
        const response = await fetch(`${node.url}/health`, {
            method: 'GET',
            signal: controller.signal
        });

        return {
            id: node.id,
            url: node.url,
            status: response.ok ? 'online' : 'offline'
        };
    } finally {
        clearTimeout(timeout);
    }
}

async function getNodeStatuses(nodes = storageNodes) {
    const results = await Promise.allSettled(nodes.map((node) => checkNode(node)));

    return results.map((result, index) => {
        if (result.status === 'fulfilled') {
            return result.value;
        }

        const node = nodes[index];
        return { id: node.id, url: node.url, status: 'offline' };
    });
}

module.exports = { getNodeStatuses, checkNode, HEALTH_CHECK_TIMEOUT_MS };
