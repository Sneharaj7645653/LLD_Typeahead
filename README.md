# Distributed Search Typeahead System

A high-performance, low-latency search auto-complete system built with Node.js, MongoDB, and Redis. This system handles real-time distributed caching via consistent hashing, intelligent trending search ranking, and database write-reduction through batching.

## 📊 Architecture Diagram
![Architecture Diagram](./architecture.png)

## 🚀 Setup & Installation Instructions

### Prerequisites
You must have the following running locally:
* **Node.js** (v18+)
* **MongoDB** (Running on default port `27017`)
* **Redis** (Running on default port `6379`)

### 1. Start the Backend
Navigate to the backend directory, install dependencies, and start the server.
\`\`\`bash
cd backend
npm install
node server.js
\`\`\`
*Note: On the very first startup, the system will automatically seed MongoDB with exactly 100,000 mock search queries. Do not close the terminal until you see the `✅ Seeded` success message.*

### 2. Start the Frontend
Simply open `frontend/index.html` in any web browser.

---

## ⚡ Performance Report
Performance was tested using `autocannon` with 1,000 concurrent connections over 10 seconds.
![Performance Metrics](./perf-screenshot.png)

* **p95 Latency:** 6 ms
* **Throughput:** ~18,300 requests/second
* **Cache Hit Rate:** ~98% (After initial database fetch)
* **Database Write Reduction:** By aggregating search submissions into a 10-second memory buffer and executing a single MongoDB `BulkWrite`, the system achieves an approximate **99.9% reduction** in direct database write pressure under heavy load.

---

## 🧠 Design Choices & Trade-offs

1. **Caching & Consistent Hashing:** * **Design:** We use 3 logical Redis nodes. A custom MD5 Hash Ring maps specific search prefixes to specific nodes. 
   * **Trade-off:** We trade slightly more complex routing logic for high availability. If one cache node fails, only a subset of the cache is invalidated, preventing a thundering herd from crashing MongoDB.
2. **Trending Searches (Freshness vs. All-Time):**
   * **Design:** Scoring formula `score = historicalCount + (recentCount * 15)`. A background cron job decays the `recentCount` by 30% every 30 seconds.
   * **Trade-off:** We sacrifice strict mathematical accuracy for speed. Calculating dynamic time-windows per query is computationally expensive, so we use a lightweight decay multiplier.
3. **Batch Writes:**
   * **Design:** Incoming `POST /search` events are queued in memory and flushed to MongoDB every 10 seconds.
   * **Trade-off:** We prioritize high availability over strict durability. If the Node server crashes before a 10-second flush, up to 10 seconds of search analytics are lost. This is acceptable for search metrics, whereas crashing the DB with synchronous writes is not.

---

## 🔌 API Documentation

| Method | Endpoint | Purpose |
|--------|----------|---------|
| `GET` | `/suggest?q=<prefix>` | Returns up to 10 suggestions, sorted by trending score. Checks Redis first, falls back to MongoDB. |
| `POST` | `/search` | Accepts `{ "query": "apple" }`. Queues the search for background batch processing. |
| `GET` | `/trending` | Returns the top 5 queries currently surging in recent popularity. |
| `GET` | `/cache/debug?prefix=<prefix>`| Displays which Redis node owns the prefix, cache hit/miss status, and TTL. |

## 📸 UI Showcase
![User Interface](./ui-screenshot.png)