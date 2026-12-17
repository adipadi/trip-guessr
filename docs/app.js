(() => {
  const $ = (id) => document.getElementById(id);
  const S = window.Scoring;
  const b64ToBytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const DAYS_IN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // 2027 is not a leap year
  const fmtDate = (iso) => `${+iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1]}`;
  const fmtRange = (a, b) => `${fmtDate(a)} – ${fmtDate(b)} 2027`;

  // ---- Settings (public, not secret) ----
  fetch("settings.json").then((r) => r.json()).then((s) => {
    if (s.title) { $("title").textContent = s.title; document.title = s.title; }
    if (s.loginHint) { $("hint").textContent = s.loginHint; $("hint").hidden = false; }
  }).catch(() => {});

  // ---- Login = decrypt ----
  const secretFile = fetch("secret.json").then((r) => { if (!r.ok) throw new Error("secret.json missing"); return r.json(); });

  async function decrypt(password) {
    const f = await secretFile;
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: b64ToBytes(f.salt), iterations: f.iter, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64ToBytes(f.iv) }, key, b64ToBytes(f.data));
    return JSON.parse(new TextDecoder().decode(plain));
  }

  $("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("login-btn").disabled = true; $("login-btn").textContent = "Checking…"; $("login-error").hidden = true;
    try {
      startGame(await decrypt($("password").value));
    } catch (err) {
      console.warn(err);
      $("login-error").hidden = false;
      $("login-btn").disabled = false; $("login-btn").textContent = "Slepp mæ inn";
    }
  });

  // ---- Date picker: day + month, year fixed ----
  function setupDatePicker(onChange) {
    const day = $("day"), month = $("month");
    month.innerHTML = '<option value="">Month</option>' + MONTHS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join("");
    const fillDays = () => {
      const keep = day.value, max = month.value ? DAYS_IN[month.value - 1] : 31;
      day.innerHTML = '<option value="">Day</option>' + Array.from({ length: max }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join("");
      if (keep && +keep <= max) day.value = keep;
    };
    fillDays();
    month.addEventListener("change", () => { fillDays(); onChange(); });
    day.addEventListener("change", onChange);
    return {
      value: () => (day.value && month.value) ? `2027-${String(month.value).padStart(2, "0")}-${String(day.value).padStart(2, "0")}` : "",
      disable: () => { day.disabled = month.disabled = true; },
    };
  }

  // ---- Hints: each failed try unlocks a more exact clue ----
  function cluesFor(r, guess, answer, attempt) {
    const out = [];
    // Location
    const km = Math.round(r.km);
    if (r.loc >= 4500) out.push("📍 Location: super close! 🔥");
    else if (attempt === 1) out.push(`📍 Location: ${km < 300 ? "warm 🌡️" : km < 900 ? "lukewarm 😐" : "cold 🥶"}`);
    else out.push(`📍 Location: ${km.toLocaleString()} km off – go ${S.compass(guess, answer)} 🧭`);
    // Date
    const d = r.days, early = d < 0, ad = Math.abs(d);
    if (d === 0) out.push("📅 Date: spot on! 🎯");
    else if (attempt === 1) out.push(`📅 Date: ${ad <= 14 ? "close" : ad <= 45 ? "a bit off" : "far off"} – try ${early ? "later" : "earlier"} ${early ? "⏩" : "⏪"}`);
    else out.push(`📅 Date: ${ad} day${ad === 1 ? "" : "s"} too ${early ? "early ⏩" : "late ⏪"}`);
    return out;
  }

  // ---- Game ----
  function startGame(secret) {
    $("login").hidden = true; $("game").hidden = false;
    $("photo").src = secret.photoData;
    $("credit").textContent = secret.photoCredit || "";
    if (secret.welcomeMessage) {
      $("welcome-text").textContent = secret.welcomeMessage;
      $("welcome").hidden = false;
      $("welcome-btn").addEventListener("click", () => { $("welcome").hidden = true; });
    }

    const map = L.map("map", { worldCopyJump: true }).setView([50, 10], 4);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const answer = secret;
    let guessMarker = null, done = false, attempt = 0, best = 0, lastPass = false;
    const ready = () => { $("guess-btn").disabled = done || !(guessMarker && date.value()); };
    const date = setupDatePicker(ready);

    map.on("click", (e) => {
      if (done) return;
      if (guessMarker) guessMarker.setLatLng(e.latlng);
      else guessMarker = L.marker(e.latlng).addTo(map);
      ready();
    });

    $("guess-btn").addEventListener("click", () => {
      attempt++;
      const g = guessMarker.getLatLng();
      const guess = { lat: g.lat, lng: g.lng, date: date.value() };
      const r = S.score(guess, answer);
      best = Math.max(best, r.total);
      lastPass = r.pass;
      showResult(r, guess);
      if (r.pass) win(r, g); else miss(r, guess, g);
    });

    function showResult(r, guess) {
      $("dist-text").textContent = r.pass ? (r.km < 1 ? "spot on!" : `${Math.round(r.km).toLocaleString()} km away`) : "?";
      $("date-text").textContent = r.pass
        ? (r.days === 0 ? `spot on! (${fmtRange(answer.startDate, answer.endDate)})` : `${Math.abs(r.days)} day${Math.abs(r.days) === 1 ? "" : "s"} off (${fmtRange(answer.startDate, answer.endDate)})`)
        : fmtDate(guess.date);
      $("dist-score").textContent = r.loc.toLocaleString();
      $("date-score").textContent = r.date.toLocaleString();
      $("result").hidden = false;
      $("bar-fill").style.transition = "none"; $("bar-fill").style.width = "0";
      const t0 = performance.now();
      const tick = (t) => {
        const p = Math.min(1, (t - t0) / 1200);
        $("total").textContent = Math.round(r.total * p).toLocaleString();
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        $("bar-fill").style.transition = ""; $("bar-fill").style.width = `${(r.total / 10000) * 100}%`;
      }));
    }

    function win(r, g) {
      done = true; date.disable(); ready();
      const heart = L.divIcon({ className: "", html: '<div style="font-size:34px;line-height:34px">❤️</div>', iconSize: [34, 34], iconAnchor: [17, 17] });
      L.marker([answer.lat, answer.lng], { icon: heart }).addTo(map).bindPopup(`<b>${answer.placeName}</b><br>${fmtRange(answer.startDate, answer.endDate)}`);
      L.polyline([g, [answer.lat, answer.lng]], { color: "#e8456b", dashArray: "6 8", weight: 3 }).addTo(map);
      map.fitBounds(L.latLngBounds([g, [answer.lat, answer.lng]]).pad(0.3), { maxZoom: 11 });
      $("result-title").textContent = answer.revealMessage || answer.placeName;
      $("new-clues").hidden = true;
      $("result-btn").textContent = "See the map";
      $("instructions").textContent = `${answer.placeName} · ${r.total.toLocaleString()} points · ${attempt} ${attempt === 1 ? "try" : "tries"} 🎉`;
      $("clue-box").hidden = true;
    }

    function miss(r, guess, g) {
      const clues = cluesFor(r, guess, answer, attempt);
      $("result-title").textContent = r.total >= 6000 ? "Soooo close! 😱" : r.total >= 4000 ? "Getting there… 🤔" : "Not quite! 🙈";
      $("new-clues").innerHTML = `<p><b>Get 8 000 to unlock the answer.</b></p>` + clues.map((c) => `<p>${c}</p>`).join("");
      $("new-clues").hidden = false;
      $("result-btn").textContent = "Try again";

      // Keep the old guess on the map as a grey numbered pin
      const pin = L.divIcon({ className: "", html: `<div class="old-guess">${attempt}: ${r.total.toLocaleString()}</div>`, iconSize: null, iconAnchor: [20, 12] });
      L.marker(g, { icon: pin, interactive: false }).addTo(map);
      guessMarker.remove(); guessMarker = null;

      // Clue log in the panel
      // Panel shows only the latest clues; older tries fold away (keeps the map free on phones)
      if ($("clues").innerHTML) {
        $("older-clues").insertAdjacentHTML("afterbegin", $("clues").innerHTML);
        $("older-n").textContent = attempt - 1; $("older").hidden = false;
      }
      $("clues").innerHTML = `<li class="try">Try ${attempt} · ${fmtDate(guess.date)} · ${r.total.toLocaleString()} pts</li>` + clues.map((c) => `<li>${c}</li>`).join("");
      $("clue-box").hidden = false;
      $("instructions").textContent = `Try ${attempt + 1} – best so far ${best.toLocaleString()}. Click the map again.`;
      ready();
    }

    $("result-btn").addEventListener("click", () => { $("result").hidden = true; });
  }
})();
