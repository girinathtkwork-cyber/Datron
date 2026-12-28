const express = require('express');
const { getNodeStatuses } = require('../services/nodeStatusService');

const router = express.Router();

router.get('/status', async (req, res, next) => {
    try {
        const nodes = await getNodeStatuses();
        const onlineNodes = nodes.filter((node) => node.status === 'online').length;

        return res.status(200).json({
            totalNodes: nodes.length,
            onlineNodes,
            offlineNodes: nodes.length - onlineNodes,
            nodes
        });
    } catch (error) {
        return next(error);
    }
});

module.exports = router;
