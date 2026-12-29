const askBtn = document.getElementById('askBtn');
const questionInput = document.getElementById('questionInput');
const statusEl = document.getElementById('status');
const resultsEl = document.getElementById('results');
const toggleBtn = document.getElementById('toggleBtn');
const discussionGrid = document.getElementById('discussionGrid');
const suggestionsWrap = document.getElementById('suggestionsWrap');
const suggestionsList = document.getElementById('suggestionsList');

toggleBtn.addEventListener('click', () => {
  const isHidden = discussionGrid.classList.toggle('hidden');
  toggleBtn.textContent = isHidden ? 'Show discussion' : 'Hide discussion';
});

function renderMarkdown(text) {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const lines = escaped.split('\n');
  let html = '';
  let inList = false;

  for (let line of lines) {
    line = line.trim();
    if (!line) {
      if (inList) { html += '</ul>'; inList = false; }
      continue;
    }
    line = line.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    if (line.startsWith('### ')) {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<h3>${line.slice(4)}</h3>`;
    } else if (line.startsWith('* ') || line.startsWith('- ')) {
      if (!inList) { html += '<ul>'; inList = true; }
      html += `<li>${line.slice(2)}</li>`;
    } else {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<p>${line}</p>`;
    }
  }
  if (inList) html += '</ul>';
  return html;
}

function renderSuggestions(suggestions) {
  suggestionsList.innerHTML = '';
  if (!Array.isArray(suggestions) || suggestions.length === 0) {
    suggestionsWrap.classList.add('hidden');
    return;
  }
  for (const q of suggestions) {
    const btn = document.createElement('button');
    btn.className = 'suggestion-chip';
    btn.textContent = q;
    btn.addEventListener('click', () => {
      questionInput.value = q;
      askAIs();
    });
    suggestionsList.appendChild(btn);
  }
  suggestionsWrap.classList.remove('hidden');
}

async function askAIs() {
  const question = questionInput.value.trim();
  if (!question) {
    resultsEl.classList.add('hidden');
    statusEl.className = 'error-msg';
    statusEl.textContent = 'Please enter a question first so the AIs have something to analyze!';
    return;
  }

  askBtn.disabled = true;
  resultsEl.classList.add('hidden');
  discussionGrid.classList.add('hidden');
  suggestionsWrap.classList.add('hidden');
  toggleBtn.textContent = 'Show discussion';
  statusEl.className = 'status-msg';
  statusEl.textContent = 'Checking Wikipedia and consulting Gemini + GPT-OSS-120B...';

  try {
    const res = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');

    const wikiBox = document.getElementById('wikiBox');
    wikiBox.textContent = '';
    if (data.wiki) {
      wikiBox.append('Wikipedia source used: ');
      const link = document.createElement('a');
      const slug = encodeURIComponent(data.wiki.title.replace(/ /g, '_'));
      link.href = 'https://' + 'en.wikipedia.org' + '/wiki/' + slug;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = data.wiki.title;
      wikiBox.appendChild(link);
    } else {
      wikiBox.textContent = 'No source used for this answer.';
    }

    document.getElementById('combinedOut').innerHTML = renderMarkdown(data.combined);
    document.getElementById('geminiOut').innerHTML = renderMarkdown(data.gemini);
    document.getElementById('gptOut').innerHTML = renderMarkdown(data.gpt);
    renderSuggestions(data.suggestions);

    statusEl.classList.add('hidden');
    resultsEl.classList.remove('hidden');
  } catch (err) {
    statusEl.className = 'error-msg';
    statusEl.textContent = 'Error: ' + err.message;
  } finally {
    askBtn.disabled = false;
  }
}

askBtn.addEventListener('click', askAIs);
questionInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') askAIs();
});


