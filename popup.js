document.addEventListener('DOMContentLoaded', async () => {
  const intentInput = document.getElementById('intentInput');
  const saveBtn = document.getElementById('saveBtn');
  const categoryBtns = document.querySelectorAll('#categoryGroup .pill');
  const savedTabsList = document.getElementById('savedTabsList');
  const emptyState = document.getElementById('emptyState');
  const tabCount = document.getElementById('tabCount');
  const reloadBtn = document.getElementById('reloadBtn');

  let currentCategory = 'Work';

  // State management for pills
  function setupPills(nodeList, callback) {
    nodeList.forEach(btn => {
      btn.addEventListener('click', () => {
        nodeList.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        callback(btn.dataset.value);
      });
    });
  }

  setupPills(categoryBtns, val => currentCategory = val);

  // Load existing tabs
  await loadSavedTabs();

  // Reload button listener
  if (reloadBtn) {
    reloadBtn.addEventListener('click', async () => {
      reloadBtn.style.transform = 'rotate(180deg)';
      setTimeout(() => reloadBtn.style.transform = '', 300);
      await loadSavedTabs();
    });
  }

  // Save new tab
  saveBtn.addEventListener('click', async () => {
    const reason = intentInput.value.trim();

    if (!reason) {
      intentInput.style.animation = 'shake 0.4s ease';
      setTimeout(() => intentInput.style.animation = '', 400);
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    // Get current tab info
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      const activeTab = tabs[0];
      if (!activeTab || !activeTab.url) {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Intent';
        return;
      }

      const newTabEntry = {
        id: crypto.randomUUID(),
        chromeTabId: activeTab.id,
        url: activeTab.url,
        title: activeTab.title || activeTab.url,
        reason: reason,
        category: currentCategory,
        createdAt: Date.now(),
        screenTime: 0 // Initialize to 0 minutes
      };

      try {
        const result = await chrome.storage.local.get({ savedTabs: [] });
        const updatedTabs = [newTabEntry, ...result.savedTabs];
        
        await chrome.storage.local.set({ savedTabs: updatedTabs });
        
        // Reset UI
        intentInput.value = '';
        saveBtn.disabled = false;
        saveBtn.textContent = 'Saved!';
        setTimeout(() => saveBtn.textContent = 'Save Intent', 2000);

        await loadSavedTabs();
      } catch (e) {
        console.error("Error saving tab intent:", e);
        saveBtn.disabled = false;
        saveBtn.textContent = 'Error';
        setTimeout(() => saveBtn.textContent = 'Save Intent', 2000);
      }
    });
  });

  // Handle enter key
  intentInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      saveBtn.click();
    }
  });

  // Render logic
  async function loadSavedTabs() {
    const result = await chrome.storage.local.get({ savedTabs: [] });
    const tabs = result.savedTabs;
    
    tabCount.textContent = tabs.length;

    if (tabs.length === 0) {
      emptyState.style.display = 'flex';
      savedTabsList.style.display = 'none';
      return;
    }

    emptyState.style.display = 'none';
    savedTabsList.style.display = 'block';
    savedTabsList.innerHTML = '';

    tabs.forEach(tab => {
      const li = document.createElement('li');
      li.className = 'tab-item';
      
      const timeAgo = formatTimeAgo(tab.createdAt);
      
      li.innerHTML = `
        <div class="tab-top">
          <div class="tab-reason">${escapeHTML(tab.reason)}</div>
          <div class="tab-meta">
            <span class="tab-timestamp">${timeAgo}</span>
          </div>
        </div>
        
        <div class="tab-notes-container">
          ${tab.notes ? `
            <div class="tab-notes-display">
              <div class="tab-notes-text">${escapeHTML(tab.notes)}</div>
              <button class="edit-note-btn icon-btn" title="Edit Note">
                <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </button>
            </div>
          ` : `
            <button class="add-note-btn text-btn">+ Add Note</button>
          `}
          <div class="tab-notes-editor" style="display: none;">
            <textarea class="inline-note-input" placeholder="Type your note here...">${tab.notes ? escapeHTML(tab.notes) : ''}</textarea>
            <div class="note-editor-actions">
              <button class="save-note-btn small-btn">Save</button>
              <button class="cancel-note-btn small-btn-outline">Cancel</button>
            </div>
          </div>
        </div>

        <a href="${escapeHTML(tab.url)}" target="_blank" class="tab-url" title="${escapeHTML(tab.title)}">
          ${escapeHTML(tab.title)}
        </a>
        <div class="tab-badges">
          <span class="badge category-${tab.category}">${tab.category}</span>
          <span class="badge screen-time" title="Screen Time">
            <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            ${tab.screenTime || 0}m
          </span>
        </div>
        <button class="delete-btn" data-id="${tab.id}" aria-label="Delete">
          <svg fill="currentColor" viewBox="0 0 20 20">
            <path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd" />
          </svg>
        </button>
      `;

      // Delete action
      const deleteBtn = li.querySelector('.delete-btn');
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeTab(tab.id, true);
      });

      // Notes actions
      const notesContainer = li.querySelector('.tab-notes-container');
      const addNoteBtn = notesContainer.querySelector('.add-note-btn');
      const editNoteBtn = notesContainer.querySelector('.edit-note-btn');
      const editorDiv = notesContainer.querySelector('.tab-notes-editor');
      const displayDiv = notesContainer.querySelector('.tab-notes-display');
      const cancelBtn = notesContainer.querySelector('.cancel-note-btn');
      const saveNoteBtn = notesContainer.querySelector('.save-note-btn');
      const noteInput = notesContainer.querySelector('.inline-note-input');

      const showEditor = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (displayDiv) displayDiv.style.display = 'none';
        if (addNoteBtn) addNoteBtn.style.display = 'none';
        editorDiv.style.display = 'flex';
        noteInput.focus();
      };

      const hideEditor = (e) => {
        e.preventDefault();
        e.stopPropagation();
        editorDiv.style.display = 'none';
        if (displayDiv) displayDiv.style.display = 'flex';
        if (addNoteBtn) addNoteBtn.style.display = 'block';
      };

      if (addNoteBtn) addNoteBtn.addEventListener('click', showEditor);
      if (editNoteBtn) editNoteBtn.addEventListener('click', showEditor);
      cancelBtn.addEventListener('click', hideEditor);

      saveNoteBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const updatedNote = noteInput.value.trim();
        saveNoteBtn.textContent = 'Saving...';
        await updateTabNote(tab.id, updatedNote);
      });

      savedTabsList.appendChild(li);
    });
  }

  async function updateTabNote(id, noteText) {
    const result = await chrome.storage.local.get({ savedTabs: [] });
    const tabs = result.savedTabs;
    const tabIndex = tabs.findIndex(t => t.id === id);
    if (tabIndex !== -1) {
      if (noteText) {
        tabs[tabIndex].notes = noteText;
      } else {
        delete tabs[tabIndex].notes;
      }
      await chrome.storage.local.set({ savedTabs: tabs });
      await loadSavedTabs();
    }
  }

  async function removeTab(id, reload = true) {
    const result = await chrome.storage.local.get({ savedTabs: [] });
    const filtered = result.savedTabs.filter(t => t.id !== id);
    await chrome.storage.local.set({ savedTabs: filtered });
    if (reload) await loadSavedTabs();
  }

  // Utilities
  function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, 
      tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag]));
  }

  function formatTimeAgo(timestamp) {
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }
});
