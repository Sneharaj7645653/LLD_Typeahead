const express = require('express');
const cors = require('cors');
const { createClient } = require('redis');
const hashRing = require('./hashRing');
const db = require('./database');

const app = express();
app.use(cors());
app.use(express.json());

// Set up 3 Multiple Cache Nodes (Using logical databases 1, 2, 3 on local Redis)
const redisNodes = {
    'Redis_Node_A': createClient({ url: 'redis://127.0.0.1:6379/1' }),
    'Redis_Node_B': createClient({ url: 'redis://127.0.0.1:6379/2' }),
    'Redis_Node_C': createClient({ url: 'redis://127.0.0.1:6379/3' })
};

// Initialize consistent hashing ring with our 3 nodes
const Ring = new hashRing(Object.keys(redisNodes), 3);

// Connect all Redis clients
Object.values(redisNodes).forEach(async (client) => {
    client.on('error', (err) => console.log('Redis Client Error', err));
    await client.connect();
});
console.log('✅ Connected to 3 Redis Cache Nodes');

// Batch Configuration
let batchBufferQueue = [];
const BATCH_FLUSH_INTERVAL = 10000; // Flush queue to MongoDB every 10s
const DECAY_INTERVAL = 30000;       // Decay trending scores every 30s
const CACHE_TTL = 15;               // CACHE INVALIDATION: Stale after 15 seconds

// 1. GET Suggestions (Cache layer with Consistent Hashing)
// app.get('/suggest', async (req, res) => {
    const queryPrefix = req.query.q;
    if (!queryPrefix) return res.json([]);

    const prefixKey = queryPrefix.toLowerCase().trim();
    
    // Determine which Redis node owns this prefix
    const assignedNodeName = Ring.getNode(prefixKey);
    const targetRedisClient = redisNodes[assignedNodeName];

    try {
        // Attempt Cache Retrieval
        const cachedData = await targetRedisClient.get(prefixKey);
        
        if (cachedData) {
            return res.json({
                source: 'Redis Cache',
                node: assignedNodeName,
                data: JSON.parse(cachedData)
            });
        }

        // Cache Miss -> Fetch from MongoDB (Enforcing 10 limit)
        const dbResults = await db.getTopSuggestions(prefixKey, 10);
        
        // Cache the results in the assigned Redis node with an Expiration TTL
        await targetRedisClient.set(prefixKey, JSON.stringify(dbResults), {
            EX: CACHE_TTL 
        });

        return res.json({
            source: 'MongoDB',
            node: assignedNodeName,
            data: dbResults
        });
    } catch (error) {
        console.error("Lookup error:", error);
        res.status(500).send("Internal Server Error");
    }
});

// 2. POST Search Tracking Endpoint (With Batching)
app.post('/search', (req, res) => {
    const { query } = req.body;
    if (!query) return res.status(400).json({ error: 'Query parameter required' });

    // Push to memory queue, do NOT write to Mongo immediately
    batchBufferQueue.push({ query: query.toLowerCase().trim() });
    
    return res.json({ status: 'Buffered', message: 'Search query queued for batch write.' });
});

// 4. GET Overall Trending Endpoint
app.get('/trending', async (req, res) => {
    const trendingList = await db.getOverallTrending(5);
    return res.json(trendingList);
});

// 3. GET Cache Debug Dashboard Endpoint
app.get('/cache/debug', async (req, res) => {
    const prefix = req.query.prefix || '';
    const lookupKey = prefix.toLowerCase().trim();
    
    const nodeName = Ring.getNode(lookupKey);
    const targetRedisClient = redisNodes[nodeName];
    
    const ttl = await targetRedisClient.ttl(lookupKey);
    const dbSize = await targetRedisClient.dbSize();

    return res.json({
        queriedPrefix: prefix,
        mappedToNode: nodeName,
        cacheStatus: ttl > 0 ? 'Hit' : 'Miss (or Expired)',
        secondsUntilInvalidation: ttl,
        keysInThisCacheNode: dbSize
    });
});

// Background Workers
setInterval(() => {
    if (batchBufferQueue.length > 0) {
        const itemsToProcess = [...batchBufferQueue];
        batchBufferQueue = []; 
        db.applyBatchUpdates(itemsToProcess);
    }
}, BATCH_FLUSH_INTERVAL);

setInterval(() => {
    db.decayTrendingWindow();
}, DECAY_INTERVAL);

app.listen(5001, () => {
    console.log(`🚀 Typeahead API running on http://localhost:5001`);
});