// Scoring rules. Shared by the page (window.Scoring) and the tests (require).
(function (root) {
  const S = {
    PASS_SCORE: 8000,      // below this, the answer stays hidden
    MAX_PART: 5000,        // max points for location and for date
    DIST_PERFECT_KM: 15,   // inside this radius = full location points
    DIST_SCALE_KM: 400,    // bigger = kinder location scoring
    DATE_SCALE_DAYS: 38,   // bigger = kinder date scoring
    DATE_SHAPE: 1.5,       // >1 = flat near the right date, steeper far away
  };

  const rad = Math.PI / 180;

  S.haversineKm = (a, b) => {
    const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  };

  // Compass direction from a to b, e.g. "NE".
  S.compass = (a, b) => {
    const y = Math.sin((b.lng - a.lng) * rad) * Math.cos(b.lat * rad);
    const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lng - a.lng) * rad);
    const deg = (Math.atan2(y, x) / rad + 360) % 360;
    return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8];
  };

  S.dayNum = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;

  // Signed days outside the trip window: negative = too early, positive = too late, 0 = inside.
  S.daysOff = (guess, start, end) => {
    const g = S.dayNum(guess), s = S.dayNum(start), e = S.dayNum(end);
    return g < s ? g - s : g > e ? g - e : 0;
  };

  S.distScore = (km) => km <= S.DIST_PERFECT_KM
    ? S.MAX_PART
    : Math.round(S.MAX_PART * Math.exp(-(km - S.DIST_PERFECT_KM) / S.DIST_SCALE_KM));

  S.dateScore = (days) => Math.round(S.MAX_PART * Math.exp(-((Math.abs(days) / S.DATE_SCALE_DAYS) ** S.DATE_SHAPE)));

  S.score = (guess, answer) => {
    const km = S.haversineKm(guess, answer);
    const days = S.daysOff(guess.date, answer.startDate, answer.endDate);
    const loc = S.distScore(km), date = S.dateScore(days);
    return { km, days, loc, date, total: loc + date, pass: loc + date >= S.PASS_SCORE };
  };

  if (typeof module === "object" && module.exports) module.exports = S;
  else root.Scoring = S;
})(this);
