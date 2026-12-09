// the "Times today" panel on the Daf Yomi page: pick a place (or give coordinates), see the day's halachic times from zmanim.js
// the place is kept in this browser only (iyun.zmanim.place), cloud.js leaves that key out of the sync
(function () {
  'use strict';
  var Z = window.IYUN_ZMANIM;
  if (!Z || !document.getElementById('dyZmanim')) return;
  var $ = function (id) {
    return document.getElementById(id);
  };
  var KEY = 'iyun.zmanim.place',
    OTHER = '__other';
  function load() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY));
      if (v && isFinite(v.lat) && isFinite(v.lon) && Z.validZone(v.tz)) return v;
    } catch (e) {}
    return null;
  }
  function save(p) {
    try {
      localStorage.setItem(KEY, JSON.stringify(p));
    } catch (e) {}
  }
  function forget() {
    try {
      localStorage.removeItem(KEY);
    } catch (e) {}
  }
  function row(time, label) {
    var li = document.createElement('li'),
      t = document.createElement('span'),
      l = document.createElement('span');
    t.className = 'dy-date';
    t.textContent = time;
    l.textContent = label;
    li.appendChild(t);
    li.appendChild(l);
    return li;
  }
  function show(place) {
    var list = $('dyZmanimList');
    list.replaceChildren();
    $('dyZmanimMsg').textContent = '';
    $('dyZmanimNote').hidden = !place;
    $('dyPlaceForget').hidden = !place;
    if (!place) return;
    var d = Z.today(place.tz),
      times = Z.zmanim(d[0], d[1], d[2], place.lat, place.lon),
      friday = new Date(Date.UTC(d[0], d[1], d[2])).getUTCDay() === 5,
      shown = 0;
    Z.LIST.forEach(function (item) {
      if (item.onlyFriday && !friday) return;
      var when = times[item.key];
      if (!when) return;
      list.appendChild(row(Z.clock(when, place.tz, item.round), item.label));
      shown++;
    });
    $('dyZmanimMsg').textContent = shown
      ? (place.name ? place.name + ': ' : '') +
        'times for today, in the ' +
        place.tz +
        ' time zone.'
      : 'The sun does not rise or set at this place today, so there are no times to show.';
  }
  function fillMenu(current) {
    var sel = $('dyPlace'),
      none = document.createElement('option');
    none.value = '';
    none.textContent = 'Choose a place…';
    sel.appendChild(none);
    Z.PLACES.forEach(function (p, i) {
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = p.name;
      sel.appendChild(o);
    });
    var other = document.createElement('option');
    other.value = OTHER;
    other.textContent = 'Another place (enter coordinates)';
    sel.appendChild(other);
    if (current) {
      var idx = Z.PLACES.findIndex(function (p) {
        return p.name === current.name && p.lat === current.lat && p.lon === current.lon;
      });
      sel.value = idx >= 0 ? String(idx) : OTHER;
    }
    $('dyPlaceOther').hidden = sel.value !== OTHER;
    if (sel.value === OTHER && current) {
      $('dyLat').value = current.lat;
      $('dyLon').value = current.lon;
      $('dyTz').value = current.tz;
    }
  }
  var current = load();
  fillMenu(current);
  show(current);
  $('dyPlace').addEventListener('change', function () {
    var v = this.value;
    $('dyPlaceOther').hidden = v !== OTHER;
    if (v === OTHER) {
      $('dyTz').value = $('dyTz').value || Intl.DateTimeFormat().resolvedOptions().timeZone;
      $('dyZmanimMsg').textContent = '';
      return;
    }
    if (v === '') return;
    var p = Z.PLACES[Number(v)];
    save(p);
    show(p);
  });
  $('dyPlaceSave').addEventListener('click', function () {
    var lat = Number(String($('dyLat').value).replace(',', '.')),
      lon = Number(String($('dyLon').value).replace(',', '.')),
      tz = String($('dyTz').value).trim();
    if (!String($('dyLat').value).trim() || !isFinite(lat) || lat < -90 || lat > 90) {
      $('dyZmanimMsg').textContent =
        'Latitude is a number from -90 (south) to 90 (north), for example 31.77.';
      return;
    }
    if (!String($('dyLon').value).trim() || !isFinite(lon) || lon < -180 || lon > 180) {
      $('dyZmanimMsg').textContent =
        'Longitude is a number from -180 (west) to 180 (east), for example 35.21.';
      return;
    }
    if (!Z.validZone(tz)) {
      $('dyZmanimMsg').textContent =
        'This browser does not know that time zone. Use a name such as Asia/Jerusalem or America/New_York.';
      return;
    }
    var p = {
      name: '',
      lat: Math.round(lat * 100) / 100,
      lon: Math.round(lon * 100) / 100,
      tz: tz,
    };
    save(p);
    show(p);
  });
  $('dyPlaceForget').addEventListener('click', function () {
    forget();
    $('dyPlace').value = '';
    $('dyPlaceOther').hidden = true;
    show(null);
    $('dyZmanimMsg').textContent = 'The place was removed from this device.';
  });
})();
