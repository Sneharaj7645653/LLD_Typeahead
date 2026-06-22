const mongoose = require('mongoose');

// Connect to local MongoDB
mongoose.connect('mongodb://127.0.0.1:27017/typeahead_system')
    .then(() => console.log('✅ MongoDB Connected'))
    .catch(err => console.error('MongoDB Connection Error:', err));

// Schema Design
const querySchema = new mongoose.Schema({
    query: {
        type: String,
        required: true,
        lowercase: true,
        trim: true
    },
    historicalCount: {
        type: Number,
        default: 0
    },
    recentCount: {
        type: Number,
        default: 0
    }
});

// Index for fast prefix searches
querySchema.index({ query: 1 });

const SearchQuery = mongoose.model('SearchQuery', querySchema);

class DatabaseService {
    constructor() {
        this.checkAndSeedData();
    }

    async checkAndSeedData() {
        try {
            const count = await SearchQuery.countDocuments();

            if (count === 0) {
                console.log('Seeding MongoDB with mock data... This will take a few seconds.');

                const seedWords = [
                    'apple',
                    'application',
                    'api',
                    'backend',
                    'bootcamp',
                    'banana',
                    'cat',
                    'cache',
                    'database',
                    'developer',
                    'engineering',
                    'frontend',
                    'google',
                    'java',
                    'javascript',
                    'react',
                    'redis',
                    'system',
                    'software',
                    'technology'
                ];

                const batch = [];

                for (const word of seedWords) {
                    for (let i = 0; i < 5000; i++) {
                        batch.push({
                            query: `${word} ${Math.random().toString(36).substring(2, 8)}`,
                            historicalCount: Math.floor(Math.random() * 5000) + 1,
                            recentCount: 0
                        });
                    }
                }

                await SearchQuery.insertMany(batch);

                console.log(`✅ Seeded ${batch.length} queries into MongoDB.`);
            }
        } catch (err) {
            console.error("❌ Error while seeding:", err);
        }
    }

    // Returns top suggestions ranked by:
    // score = historicalCount + (recentCount * 15)
    async getTopSuggestions(prefix, limit = 10) {
        try {
            const matches = await SearchQuery.find({
                query: new RegExp('^' + prefix.toLowerCase())
            })
                .limit(50)
                .lean();

            const scoredMatches = matches.map(doc => ({
                query: doc.query,
                historicalCount: doc.historicalCount,
                recentCount: doc.recentCount,
                score: doc.historicalCount + (doc.recentCount * 15)
            }));

            return scoredMatches
                .sort((a, b) => b.score - a.score)
                .slice(0, limit);

        } catch (err) {
            console.error("❌ Error fetching suggestions:", err);
            return [];
        }
    }

    // Fetches the top 5 overall trending searches based purely on recent spikes
    async getOverallTrending(limit = 5) {
        try {
            const trending = await SearchQuery.find({ recentCount: { $gt: 0 } })
                .sort({ recentCount: -1 }) // Sort strictly by the highest recent surge
                .limit(limit)
                .lean();
            return trending.map(doc => doc.query);
        } catch (err) {
            console.error("❌ Error fetching trending overall:", err);
            return [];
        }
    }

    // Batch updates using BulkWrite
    async applyBatchUpdates(batchArray) {
        try {
            if (!batchArray || batchArray.length === 0) {
                return;
            }

            const bulkOps = batchArray.map(item => ({
                updateOne: {
                    filter: {
                        query: item.query.toLowerCase()
                    },
                    update: {
                        $inc: {
                            historicalCount: 1,
                            recentCount: 1
                        }
                    },
                    upsert: true
                }
            }));

            await SearchQuery.bulkWrite(bulkOps);

            console.log(
                `[DB Write] Flushed batch of ${batchArray.length} updates to MongoDB.`
            );

        } catch (err) {
            console.error("❌ BulkWrite Error:", err);
        }
    }

    // Decay recentCount periodically
    async decayTrendingWindow() {
        try {

            await SearchQuery.updateMany(
                {},
                {
                    $mul: {
                        recentCount: 0.7
                    }
                }
            );

            console.log(
                "[DB Maintenance] Trending recency decay algorithm applied."
            );

        } catch (err) {
            console.error(
                "❌ Error during trending decay:",
                err
            );
        }
    }
}

module.exports = new DatabaseService();