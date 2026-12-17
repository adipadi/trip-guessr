# Trip Guessr

A GeoGuessr-style surprise page. She logs in with a password. Then she guesses the place on a map and the day in 2027. She gets up to 10 000 points.

## How the "login" works
The page is static (GitHub Pages). The password is not stored anywhere. `tools/build.mjs` encrypts the answer and the photo with the password (AES-256-GCM, PBKDF2 600k). Only `docs/secret.json` (encrypted) goes public. A wrong password cannot decrypt it. Somebody who reads the source code cannot see the place.

Use a password that is hard to guess. A short word can be brute-forced offline.

## Change the place, date or photo
1. Put the new photo in `private/` (jpg/png/webp, about 1600 px wide).
2. Edit `private/config.json`:
   - `placeName`, `lat`, `lng` (right-click the place in Google Maps to copy the coordinates)
   - `startDate`, `endDate` (YYYY-MM-DD, 2027). Any day in this range gives full date points.
   - `photo` (file name), `photoCredit`, `revealMessage`, `welcomeMessage` (shown after login)
3. Build and publish:
   ```sh
   TRIP_PASSWORD='your-password' node tools/build.mjs
   git add docs && git commit -m "New trip" && git push
   ```
`private/` is in `.gitignore`. It never goes to GitHub.

Login title and hint: `docs/settings.json` (public, so no names or secrets there).

## Scoring (docs/scoring.js)
- Location: 5000 × e^(−(km−15)/400). Inside 15 km = 5000.
- Date: 5000 × e^(−(days off/38)^1.5). Inside the trip window = 5000. 9 days off = 4456.
- Below 9000 points the answer stays hidden. Location clue is only warm/lukewarm/cold (<300 km / <900 km / further). Date clue: close/far + earlier/later (try 1), then exact days early/late (try 2+), and can try again without limit.
- Unit tests: `node tools/test-scoring.cjs`

## Test locally
```sh
python3 -m http.server 8765 -d docs   # open http://localhost:8765
```
