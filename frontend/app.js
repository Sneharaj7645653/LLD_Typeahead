const searchInput = document.getElementById('search-input');
const suggestionsBox = document.getElementById('suggestions-box');
const metricSource = document.getElementById('metric-source');
const metricNode = document.getElementById('metric-node');

let debounceTimeout = null;
let currentFocusIndex = -1;
let localSuggestionsList = [];

// Client-Side Debouncing Strategy Optimization to stop endpoint spamming
searchInput.addEventListener('input', () => {
    clearTimeout(debounceTimeout);
    const query = searchInput.value;

    if (query.trim().length === 0) {
        hideSuggestions();
        return;
    }

    debounceTimeout = setTimeout(() => {
        fetchSuggestions(query);
    }, 250); // Fires 250ms after typing halts
});

// Implementation of keyboard selection processing maps
searchInput.addEventListener('keydown', (e) => {
    const items = suggestionsBox.getElementsByClassName('suggestion-item');
    if (!items.length) return;

    if (e.key === 'ArrowDown') {
        currentFocusIndex++;
        setActiveItem(items);
    } else if (e.key === 'ArrowUp') {
        currentFocusIndex--;
        setActiveItem(items);
    } else if (e.key === 'Enter') {
        e.preventDefault();
        if (currentFocusIndex > -1 && items[currentFocusIndex]) {
            items[currentFocusIndex].click();
        } else {
            submitSearch(searchInput.value);
        }
    }
});

async function fetchSuggestions(query) {
    try {
        const response = await fetch(`http://localhost:5001/suggest?q=${encodeURIComponent(query)}`);
        const result = await response.json();
        
        localSuggestionsList = result.data || [];
        metricSource.textContent = result.source || 'N/A';
        metricNode.textContent = result.node || 'N/A';

        renderSuggestions(localSuggestionsList);
    } catch (err) {
        console.error('Failed to query lookup suggestion backend api context:', err);
    }
}

function renderSuggestions(suggestions) {
    suggestionsBox.innerHTML = '';
    currentFocusIndex = -1;

    if (suggestions.length === 0) {
        hideSuggestions();
        return;
    }

    suggestions.forEach((item, index) => {
        const div = document.createElement('div');
        div.className = 'suggestion-item';
        
        // Show terms alongside calculated weighting variables
        div.innerHTML = `
            <span>${item.query}</span>
            <span class="score-badge">score: ${item.score} (H:${item.historicalCount} R:${item.recentCount})</span>
        `;

        div.addEventListener('click', () => {
            searchInput.value = item.query;
            hideSuggestions();
            submitSearch(item.query);
        });

        suggestionsBox.appendChild(div);
    });

    suggestionsBox.classList.remove('hidden');
}

function setActiveItem(items) {
    // Clear all existing active states
    for (let item of items) item.classList.remove('active');
    
    if (currentFocusIndex >= items.length) currentFocusIndex = 0;
    if (currentFocusIndex < 0) currentFocusIndex = items.length - 1;

    items[currentFocusIndex].classList.add('active');
    searchInput.value = localSuggestionsList[currentFocusIndex].query;
}

async function submitSearch(query) {
    if (!query.trim()) return;
    console.log(`Executing explicit search transaction pipeline for: "${query}"`);
    
    try {
        await fetch('http://localhost:5001/search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query })
        });
    } catch (err) {
        console.error('Error posting search event transaction:', err);
    }
}

function hideSuggestions() {
    suggestionsBox.classList.add('hidden');
    suggestionsBox.innerHTML = '';
}

// Close dropdown on click outside
document.addEventListener('click', (e) => {
    if (e.target !== searchInput && e.target !== suggestionsBox) {
        hideSuggestions();
    }
});

async function loadTrendingOverall() {
    try {
        const response = await fetch('http://localhost:5001/trending');
        const trends = await response.json();
        const list = document.getElementById('trending-list');
        
        if (trends.length > 0) {
            list.innerHTML = ''; // Clear default text
            trends.forEach(trend => {
                const li = document.createElement('li');
                li.textContent = trend;
                // If they click a trending item, auto-fill and submit it
                li.onclick = () => {
                    searchInput.value = trend;
                    submitSearch(trend);
                };
                list.appendChild(li);
            });
        }
    } catch (err) {
        console.error('Failed to load trending items', err);
    }
}

// Load immediately on startup, and refresh every 15 seconds
loadTrendingOverall();
setInterval(loadTrendingOverall, 15000);