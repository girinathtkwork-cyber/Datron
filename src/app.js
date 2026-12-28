const express = require('express');
const nodeStatusRouter = require('./routes/nodeStatus');

const app = express();

app.use(express.json());
app.use('/nodes', nodeStatusRouter);

app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'ok',
        service: 'coordinator',
        timestamp: new Date().toISOString()
    });
});

module.exports = app;
