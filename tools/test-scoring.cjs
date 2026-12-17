// Unit tests for docs/scoring.js.  Run:  node tools/test-scoring.cjs
const assert = require("node:assert/strict");
const S = require("../docs/scoring.js");

const ams = { lat: 52.3702, lng: 4.884, startDate: "2027-04-23", endDate: "2027-04-26" };
const at = (lat, lng, date) => ({ lat, lng, date });
const cities = {
  Amsterdam: at(52.3702, 4.884), Utrecht: at(52.0907, 5.1214), Brussels: at(50.8503, 4.3517),
  Paris: at(48.8566, 2.3522), Berlin: at(52.52, 13.405), Lisbon: at(38.7223, -9.1393), Oslo: at(59.9139, 10.7522),
};
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok  " + name); };

t("in the trip window = full date points", () => {
  for (const d of ["2027-04-23", "2027-04-24", "2027-04-26"]) assert.equal(S.dateScore(S.daysOff(d, ams.startDate, ams.endDate)), 5000);
});
t("daysOff is signed", () => {
  assert.equal(S.daysOff("2027-04-14", ams.startDate, ams.endDate), -9);
  assert.equal(S.daysOff("2027-05-05", ams.startDate, ams.endDate), 9);
});
t("9 days off is no longer harsh (>= 4400)", () => assert.ok(S.dateScore(9) >= 4400, S.dateScore(9)));
t("1 week off keeps > 90 %", () => assert.ok(S.dateScore(7) > 4500));
t("2 months off is low (< 1000)", () => assert.ok(S.dateScore(60) < 1000));
t("date score falls as days grow, same both sides", () => {
  for (let d = 1; d < 200; d++) { assert.ok(S.dateScore(d) <= S.dateScore(d - 1)); assert.equal(S.dateScore(-d), S.dateScore(d)); }
});
t("distance score falls as km grow", () => { for (let k = 0; k < 3000; k += 10) assert.ok(S.distScore(k + 10) <= S.distScore(k)); });
t("compass points the right way", () => {
  assert.equal(S.compass(cities.Paris, ams), "NE");
  assert.equal(S.compass(cities.Oslo, ams), "SW");
  assert.equal(S.compass(cities.Berlin, ams), "W");
});
t("right city, 9 days off = pass", () => assert.ok(S.score({ ...cities.Amsterdam, date: "2027-05-05" }, ams).pass));
t("neighbour city, right weekend = pass", () => assert.ok(S.score({ ...cities.Utrecht, date: "2027-04-24" }, ams).pass));
t("Brussels, right weekend = fail (8368 < 9000)", () => assert.ok(!S.score({ ...cities.Brussels, date: "2027-04-24" }, ams).pass));
t("Rotterdam, right weekend = pass", () => assert.ok(S.score({ lat: 51.92, lng: 4.48, date: "2027-04-24" }, ams).pass));
t("Brussels, 1 week off = fail", () => assert.ok(!S.score({ ...cities.Brussels, date: "2027-04-16" }, ams).pass));
t("Paris, right date = fail (close, not enough)", () => assert.ok(!S.score({ ...cities.Paris, date: "2027-04-24" }, ams).pass));
t("right city, 12 days off = pass", () => assert.ok(S.score({ ...cities.Amsterdam, date: "2027-05-08" }, ams).pass));
t("right city, 2 weeks off = fail (8998, just under)", () => assert.ok(!S.score({ ...cities.Amsterdam, date: "2027-05-10" }, ams).pass));
t("right city, 1 month off = fail", () => assert.ok(!S.score({ ...cities.Amsterdam, date: "2027-05-26" }, ams).pass));
t("right city, 6 weeks off = fail", () => assert.ok(!S.score({ ...cities.Amsterdam, date: "2027-06-07" }, ams).pass));
t("Lisbon, summer = fail", () => assert.ok(!S.score({ ...cities.Lisbon, date: "2027-07-10" }, ams).pass));

console.log(`\n${n} tests passed\n`);
console.log("City        date        km    loc   date  total  pass");
for (const [name, c] of Object.entries(cities)) for (const date of ["2027-04-24", "2027-05-05", "2027-06-01"]) {
  const r = S.score({ ...c, date }, ams);
  console.log(`${name.padEnd(10)}  ${date}  ${String(Math.round(r.km)).padStart(4)}  ${String(r.loc).padStart(5)}  ${String(r.date).padStart(5)}  ${String(r.total).padStart(5)}  ${r.pass ? "yes" : "-"}`);
}
