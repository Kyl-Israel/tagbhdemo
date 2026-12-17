(function () {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const cards = Array.from(document.querySelectorAll('.school-card[data-school]'));
  const radiusButtons = Array.from(document.querySelectorAll('.radius-btn[data-radius]'));
  const grid = $('#listingGrid');
  const title = $('#listingsTitle');
  const count = $('#listingsCount');
  const search = $('#listingSearch');
  const clearButton = $('#clearSchoolBtn');
  const section = $('#listingsSection');

  const schools = ((window.TAGBH_DATA || {}).universities || []).slice();
  const fallbackHouses = ((window.TAGBH_DATA || {}).houses || []).slice();
  const state = {
    schoolId: null,
    radius: 1000,
    query: '',
    houses: [],
    loading: true,
    loadFailed: false
  };

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ESC[char]);
  const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
  const plural = (number, word) => number + ' ' + word + (number === 1 ? '' : 's');

  function schoolById(id) {
    return schools.find((school) => school.id === id) || null;
  }

  function distanceInMetres(a, b) {
    if (!isNumber(a.lat) || !isNumber(a.lng) || !isNumber(b.lat) || !isNumber(b.lng)) return null;
    const earthRadius = 6371000;
    const rad = (degrees) => degrees * Math.PI / 180;
    const lat = rad(b.lat - a.lat);
    const lng = rad(b.lng - a.lng);
    const value = Math.sin(lat / 2) ** 2 +
      Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(lng / 2) ** 2;
    return 2 * earthRadius * Math.asin(Math.sqrt(value));
  }

  function formatDistance(metres) {
    if (metres == null) return '';
    return metres < 1000
      ? Math.max(10, Math.round(metres / 10) * 10) + ' m away'
      : (metres / 1000).toFixed(1) + ' km away';
  }

  function formatRadius(metres) {
    return metres < 1000 ? metres + ' m' : (metres / 1000).toFixed(0) + ' km';
  }

  function formatRent(price) {
    return isNumber(price) ? '₱' + price.toLocaleString('en-PH') + ' / month' : 'Rent not listed';
  }

  function withTimeout(promise, milliseconds) {
    return Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('Request timed out')), milliseconds))
    ]);
  }

  async function loadHouses() {
    const config = ((window.TAGBH_CONFIG || {}).firebase) || {};
    if (!config.apiKey || !config.projectId) return fallbackHouses;

    try {
      const { db, fs, HOUSES } = await withTimeout(import('./firebase.js'), 8000);
      const snapshot = await withTimeout(
        fs.getDocs(fs.query(fs.collection(db, HOUSES), fs.where('status', '==', 'approved'))),
        8000
      );
      const live = snapshot.docs
        .map((doc) => Object.assign({}, doc.data(), { id: doc.id }))
        .filter((house) => house.name && isNumber(house.lat) && isNumber(house.lng));
      return live.length ? live : fallbackHouses;
    } catch (error) {
      state.loadFailed = true;
      console.warn('TAGBH: live boarding houses could not be loaded.', error);
      return fallbackHouses;
    }
  }

  function visibleHouses() {
    const school = schoolById(state.schoolId);
    const query = state.query.trim().toLowerCase();

    return state.houses
      .map((house) => Object.assign({}, house, {
        distance: school ? distanceInMetres(school, house) : null
      }))
      .filter((house) => {
        if (school && state.radius !== 'all' && house.distance == null) return false;
        if (school && state.radius !== 'all' && house.distance > state.radius) return false;
        if (!query) return true;
        const text = [house.name, house.address, house.barangay].filter(Boolean).join(' ').toLowerCase();
        return query.split(/\s+/).every((word) => text.includes(word));
      })
      .sort((a, b) => {
        if (school && a.distance != null && b.distance != null) return a.distance - b.distance;
        return String(a.name || '').localeCompare(String(b.name || ''), 'en', { sensitivity: 'base' });
      });
  }

  function listingCard(house) {
    const distance = formatDistance(house.distance);
    const address = [house.address, house.barangay].filter(Boolean).join(' · ');
    const map = window.TAGBH && window.TAGBH.mapThumb
      ? window.TAGBH.mapThumb(house.lat, house.lng, { w: 420, h: 220 })
      : '';

    return '<article class="listing-card">' +
      '<div class="listing-card__media" aria-hidden="true">' + map + '</div>' +
      '<h3>' + esc(house.name) + '</h3>' +
      '<p>' + esc(address || 'Address not listed') + '</p>' +
      (distance ? '<p class="listing-card__distance">' + esc(distance) + '</p>' : '') +
      '<p class="price">' + esc(formatRent(house.price)) + '</p>' +
      '<a href="index.html?house=' + encodeURIComponent(house.id) + '">View on map &rarr;</a>' +
    '</article>';
  }

  function render() {
    const school = schoolById(state.schoolId);
    const houses = visibleHouses();

    cards.forEach((card) => {
      const active = card.dataset.school === state.schoolId;
      card.classList.toggle('active', active);
      card.setAttribute('aria-pressed', String(active));
    });

    radiusButtons.forEach((button) => {
      const radius = button.dataset.radius === 'all' ? 'all' : Number(button.dataset.radius);
      const active = radius === state.radius;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });

    title.textContent = school ? 'Boarding Houses Near ' + school.short : 'All Boarding Houses';
    if (state.loading) {
      count.textContent = 'Loading boarding houses…';
    } else if (state.loadFailed && state.houses.length) {
      count.textContent = 'Showing ' + plural(houses.length, 'saved boarding house') + '; live listings are unavailable.';
    } else {
      count.textContent = plural(houses.length, 'boarding house') +
        (school ? ' within ' + (state.radius === 'all' ? 'any distance' : formatRadius(state.radius)) : '');
    }
    clearButton.classList.toggle('hidden', !school);

    if (state.loading) {
      grid.innerHTML = '<div class="empty-state" role="status">Loading boarding houses…</div>';
      return;
    }

    if (state.loadFailed && !state.houses.length) {
      grid.innerHTML = '<div class="empty-state" role="alert">Live listings could not be loaded. Check your connection and try again.</div>';
      return;
    }

    grid.innerHTML = houses.length
      ? houses.map(listingCard).join('')
      : '<div class="empty-state">No boarding houses match these filters.</div>';
  }

  function selectSchool(id) {
    state.schoolId = schoolById(id) ? id : null;
    render();
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  cards.forEach((card) => {
    card.addEventListener('click', () => selectSchool(card.dataset.school));
  });

  radiusButtons.forEach((button) => {
    button.addEventListener('click', () => {
      state.radius = button.dataset.radius === 'all' ? 'all' : Number(button.dataset.radius);
      render();
    });
  });

  search.addEventListener('input', () => {
    state.query = search.value;
    render();
  });

  clearButton.addEventListener('click', () => {
    state.schoolId = null;
    render();
  });

  const initialSchool = new URLSearchParams(window.location.search).get('school');
  if (schoolById(initialSchool)) state.schoolId = initialSchool;

  render();
  loadHouses().then((houses) => {
    state.houses = houses;
    state.loading = false;
    render();
  });
})();
