const crypto = require('crypto');

class ConsistentHashRing {
    constructor(nodes = [], replicas = 3) {
        this.replicas = replicas;
        this.ring = {};
        this.sortedKeys = [];

        nodes.forEach(node => this.addNode(node));
    }

    // Generate an MD5 hash string for a key
    hash(key) {
        return crypto.createHash('md5').update(key).digest('hex');
    }

    // Adds a physical cache node onto the hash ring with virtual replicas
    addNode(node) {
        for (let i = 0; i < this.replicas; i++) {
            const replicaKey = this.hash(`${node}-replica-${i}`);
            this.ring[replicaKey] = node;
            this.sortedKeys.push(replicaKey);
        }
        this.sortedKeys.sort();
    }

    // Finds the closest node clockwise on the ring for a given prefix key
    getNode(key) {
        if (this.sortedKeys.length === 0) return null;
        const hash = this.hash(key);
        
        for (let i = 0; i < this.sortedKeys.length; i++) {
            if (hash <= this.sortedKeys[i]) {
                return this.ring[this.sortedKeys[i]];
            }
        }
        // Fallback wrap-around to the first node on the ring
        return this.ring[this.sortedKeys[0]];
    }
}

module.exports = ConsistentHashRing;