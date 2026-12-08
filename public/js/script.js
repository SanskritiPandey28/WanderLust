// Example starter JavaScript for disabling form submissions if there are invalid fields
(() => {
  'use strict'

  // Fetch all the forms we want to apply custom Bootstrap validation styles to
  const forms = document.querySelectorAll('.needs-validation')

  // Loop over them and prevent submission
  Array.from(forms).forEach(form => {
    form.addEventListener('submit', event => {
      if (!form.checkValidity()) {
        event.preventDefault()
        event.stopPropagation()
      }

      form.classList.add('was-validated')
    }, false)
  })
})();

// WanderLust AI Smart Stay Search integration
(() => {
  'use strict';

  const aiSearchForm = document.getElementById('aiSearchForm');
  const aiSearchInput = document.getElementById('aiSearchInput');
  const aiSearchStatus = document.getElementById('aiSearchStatus');
  const listingsGrid = document.getElementById('listingsGrid');

  if (!aiSearchForm || !aiSearchInput || !aiSearchStatus || !listingsGrid) {
    return;
  }

  if (aiSearchForm.dataset.bound === 'true') {
    return;
  }
  aiSearchForm.dataset.bound = 'true';

  const submitBtn = aiSearchForm.querySelector('button[type="submit"]');
  const initialBtnHtml = submitBtn ? submitBtn.innerHTML : '';
  const initialGridHtml = listingsGrid.innerHTML;
  const activeFilterBar = document.querySelector('.active-filter-bar');

  let activeController = null;
  let latestRequestId = 0;

  function syncTaxVisibility() {
    const taxSwitch = document.getElementById('switchCheckDefault');
    const showTax = Boolean(taxSwitch && taxSwitch.checked);
    const taxInfos = document.getElementsByClassName('tax-info');
    for (const info of taxInfos) {
      info.style.display = showTax ? 'inline' : 'none';
    }
  }

  function setLoadingState(isLoading) {
    if (submitBtn) {
      submitBtn.disabled = isLoading;
      if (isLoading) {
        submitBtn.innerHTML =
          '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span><span>Searching...</span>';
      } else {
        submitBtn.innerHTML = initialBtnHtml;
      }
    }

    if (isLoading) {
      aiSearchStatus.innerHTML = '';
      const loadingBox = document.createElement('div');
      loadingBox.className = 'active-filter-bar d-flex align-items-center gap-2';

      const spinner = document.createElement('span');
      spinner.className = 'spinner-border spinner-border-sm text-danger';
      spinner.setAttribute('role', 'status');
      spinner.setAttribute('aria-hidden', 'true');

      const label = document.createElement('span');
      label.className = 'active-filter-summary';
      label.textContent = 'Finding stays matching your description...';

      loadingBox.append(spinner, label);
      aiSearchStatus.appendChild(loadingBox);
    }
  }

  function renderError(message) {
    aiSearchStatus.innerHTML = '';
    const alert = document.createElement('div');
    alert.className = 'alert alert-danger d-flex align-items-center justify-content-between flex-wrap gap-2 mb-0';
    alert.setAttribute('role', 'alert');

    const text = document.createElement('span');
    text.textContent = message;

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'btn-close';
    dismissBtn.setAttribute('aria-label', 'Close');
    dismissBtn.addEventListener('click', () => {
      aiSearchStatus.innerHTML = '';
    });

    alert.append(text, dismissBtn);
    aiSearchStatus.appendChild(alert);
  }

  function resetToAllListings() {
    if (window.location.search) {
      window.location.href = '/listings';
      return;
    }
    aiSearchStatus.innerHTML = '';
    aiSearchInput.value = '';
    listingsGrid.innerHTML = initialGridHtml;
    if (activeFilterBar) {
      activeFilterBar.classList.remove('d-none');
    }
    syncTaxVisibility();
  }

  function renderResultBanner(interpretation, count) {
    aiSearchStatus.innerHTML = '';
    const bar = document.createElement('div');
    bar.className = 'active-filter-bar d-flex align-items-center justify-content-between flex-wrap gap-2';

    const summary = document.createElement('span');
    summary.className = 'active-filter-summary';

    const badge = document.createElement('strong');
    badge.textContent = `AI Search (${count} ${count === 1 ? 'stay' : 'stays'}): `;

    const desc = document.createElement('span');
    desc.textContent = interpretation || 'Showing stays matching your query.';

    summary.append(badge, desc);

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'btn btn-sm btn-outline-dark clear-filter-btn';
    clearBtn.innerHTML = '<i class="fa-solid fa-xmark me-1" aria-hidden="true"></i>Show all listings';
    clearBtn.addEventListener('click', resetToAllListings);

    bar.append(summary, clearBtn);
    aiSearchStatus.appendChild(bar);
  }

  function createListingCard(listing) {
    const card = document.createElement('div');
    card.className = 'card col listing-card';

    const link = document.createElement('a');
    link.href = `/listings/${encodeURIComponent(listing._id)}`;
    link.className = 'listing-link';

    const img = document.createElement('img');
    img.src = listing.image && listing.image.url ? listing.image.url : '';
    img.style.height = '20rem';
    img.className = 'card-img-top';
    img.alt = listing.title ? `${listing.title} image` : 'listing image';

    const overlay = document.createElement('div');
    overlay.className = 'card-img-overlay';

    const body = document.createElement('div');
    body.className = 'card-body';

    const text = document.createElement('p');
    text.className = 'card-text';

    const titleEl = document.createElement('b');
    titleEl.textContent = listing.title || 'Untitled Stay';

    const br = document.createElement('br');
    const numericPrice = typeof listing.price === 'number' ? listing.price : 0;
    const priceText = document.createTextNode(`${numericPrice.toLocaleString('en-IN')}/night; `);

    const taxInfo = document.createElement('i');
    taxInfo.className = 'tax-info';
    taxInfo.textContent = '  +18% GST';

    text.append(titleEl, br, priceText, taxInfo);
    body.appendChild(text);
    link.append(img, overlay, body);
    card.appendChild(link);

    return card;
  }

  function renderEmptyState(interpretation) {
    listingsGrid.innerHTML = '';

    const col = document.createElement('div');
    col.className = 'col-12';

    const box = document.createElement('div');
    box.className = 'no-listings-state text-center py-5 my-2';

    const icon = document.createElement('i');
    icon.className = 'fa-regular fa-compass fa-2x mb-3 text-muted';
    icon.setAttribute('aria-hidden', 'true');

    const heading = document.createElement('h4');
    heading.textContent = 'No matching stays found';

    const sub = document.createElement('p');
    sub.className = 'text-muted mb-3';
    sub.textContent = interpretation
      ? `${interpretation} Try adjusting your location, budget, or keywords.`
      : 'Try adjusting your search description or view all available stays.';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn ai-search-btn';
    resetBtn.textContent = 'View all listings';
    resetBtn.addEventListener('click', resetToAllListings);

    box.append(icon, heading, sub, resetBtn);
    col.appendChild(box);
    listingsGrid.appendChild(col);
  }

  function renderListings(listings, interpretation) {
    if (activeFilterBar) {
      activeFilterBar.classList.add('d-none');
    }
    document.querySelectorAll('#filters .filter.active-filter').forEach((el) => {
      el.classList.remove('active-filter');
      el.setAttribute('aria-pressed', 'false');
    });

    const items = Array.isArray(listings) ? listings : [];
    renderResultBanner(interpretation, items.length);

    if (items.length === 0) {
      renderEmptyState(interpretation);
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const listing of items) {
      fragment.appendChild(createListingCard(listing));
    }

    listingsGrid.innerHTML = '';
    listingsGrid.appendChild(fragment);
    syncTaxVisibility();
  }

  aiSearchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      aiSearchForm.requestSubmit();
    }
  });

  aiSearchForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const query = aiSearchInput.value.trim();
    if (!query) {
      renderError('Please describe what kind of stay you are looking for.');
      aiSearchInput.focus();
      return;
    }

    if (activeController) {
      activeController.abort();
    }
    activeController = new AbortController();
    const requestId = ++latestRequestId;

    setLoadingState(true);

    try {
      const response = await fetch('/api/ai/stay-search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query }),
        signal: activeController.signal,
      });

      let data = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }

      if (requestId !== latestRequestId) {
        return;
      }

      if (!response.ok || !data || !data.success) {
        const errMsg =
          (data && data.message) ||
          'Unable to process AI search right now. Please try again.';
        renderError(errMsg);
        return;
      }

      renderListings(data.listings, data.interpretation);
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return;
      }
      if (requestId !== latestRequestId) {
        return;
      }
      renderError('Network error while connecting to AI search. Please check your connection and try again.');
    } finally {
      if (requestId === latestRequestId) {
        setLoadingState(false);
        activeController = null;
      }
    }
  });
})();
