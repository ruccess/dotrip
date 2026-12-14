import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import { formatKrw } from "../js/money.js"
import { activeTrip, myShareKrw } from "../js/model.js"
import { present } from "../js/present.js"
import { CHEER_MS, actionForKey, boot, dispatch, persist } from "../js/session.js"
import { STORAGE_KEY, memoryStorage } from "../js/storage.js"
import { renderApp } from "../js/view.js"

const NOW = new Date(2026, 11, 14, 15, 30, 0)

function startTokyo(now = NOW, storage = memoryStorage()) {
  let session = boot(storage, now)
  session = dispatch(session, { type: "set-field", field: "tripName", value: "도쿄" }, now)
  session = dispatch(session, { type: "create-trip" }, now)
  return { storage, session }
}

function typeAmount(session, text, now) {
  let next = dispatch(session, { type: "open-entry" }, now)
  for (const digit of text) {
    next = dispatch(next, { type: "digit", digit }, now)
  }
  return next
}

function actionInsideOtterStage(html) {
  const marker = html.indexOf("data-otter-stage")
  if (marker < 0) {
    return true
  }
  const start = html.lastIndexOf("<div", marker)
  const slice = html.slice(start)
  let depth = 0
  const pattern = /<\/?div\b[^>]*>|data-action="open-entry"/g
  for (const match of slice.matchAll(pattern)) {
    if (match[0].startsWith("</div")) {
      depth -= 1
      if (depth === 0) {
        return false
      }
    } else if (match[0].startsWith("<div")) {
      depth += 1
    } else if (depth > 0) {
      return true
    }
  }
  return true
}

test("동행과 장소 없이 480엔을 저장하면 오늘 기록과 다시 열었을 때 4,320원이다", () => {
  const { storage, session: created } = startTokyo()
  assert.equal(created.data.trips[0].rateIsExample, true)
  const typed = typeAmount(created, "480", NOW)
  const preview = present(typed, NOW)
  assert.equal(preview.entry.krwText, "4,320원")
  assert.match(renderApp(preview), /write-expense\.png/)
  assert.match(renderApp(preview), /4,320원/)

  let session = dispatch(typed, { type: "save-expense" }, NOW)
  const expense = activeTrip(session.data).expenses[0]
  assert.equal(expense.krwTotal, "4320")
  assert.equal(expense.kind, "personal")
  assert.equal(expense.place, null)
  assert.equal(expense.shares.length, 1)
  assert.equal(myShareKrw(expense), 4320n)
  assert.equal(formatKrw(expense.krwTotal), preview.entry.krwText)

  const home = present(session, NOW)
  assert.equal(home.home.todayMineText, "4,320원")
  assert.equal(home.home.log[0].krwText, "4,320원")
  assert.equal(home.home.log[0].localText, "480엔")
  assert.equal(home.canAddExpense, true)
  const html = renderApp(home)
  assert.match(html, /4,320원/)
  assert.match(html, /480엔/)
  assert.match(html, /stamp-receipt\.png/)
  assert.match(html, /topbar spread/)
  assert.match(html, /불꽃 1일/)
  assert.match(html, /오늘 기록 1\/3/)
  assert.match(html, /캠프 지킴이/)
  assert.equal(actionInsideOtterStage(html), false)
  assert.doesNotMatch(html, /data-action="open-entry"[^>]*disabled/)

  assert.equal(persist(storage, session), true)
  const restored = boot(storage, NOW)
  assert.equal(present(restored, NOW).home.todayMineText, "4,320원")
  assert.equal(activeTrip(restored.data).expenses[0].krwTotal, "4320")
})

test("수달이 반응하는 동안에도 다음 지출이 저장된다", () => {
  let { session } = startTokyo()
  session = dispatch(typeAmount(session, "480", NOW), { type: "save-expense" }, NOW)
  const during = new Date(NOW.getTime() + 200)
  assert.ok(during.getTime() < session.cheerUntil)
  assert.equal(session.cheerUntil - NOW.getTime(), CHEER_MS)
  const entry = dispatch(session, { type: "open-entry" }, during)
  assert.equal(actionForKey("Enter", entry).type, "save-expense")
  assert.equal(activeTrip(entry.data).expenses.length, 1)
  const second = dispatch(typeAmount(entry, "120", during), { type: "save-expense" }, during)
  const expenses = activeTrip(second.data).expenses
  assert.equal(expenses.length, 2)
  assert.equal(expenses[1].krwTotal, "1080")
  assert.equal(present(second, during).home.todayMineText, "5,400원")
  const html = renderApp(present(second, during))
  assert.equal(actionInsideOtterStage(html), false)
  assert.match(html, /is-cheer/)
})

test("함께 쓴 돈의 원화 몫을 합치면 총액과 같다", () => {
  let { session } = startTokyo()
  session = dispatch(session, { type: "open-trip" }, NOW)
  session = dispatch(session, { type: "set-field", field: "savedRate", value: "10" }, NOW)
  session = dispatch(session, { type: "save-rate" }, NOW)
  session = typeAmount(session, "100", NOW)
  session = dispatch(session, { type: "set-kind", kind: "shared" }, NOW)
  const blocked = dispatch(session, { type: "save-expense" }, NOW)
  assert.match(blocked.error ?? "", /동행/)
  for (const name of ["민아", "준"]) {
    session = dispatch(session, { type: "set-field", field: "companionName", value: name }, NOW)
    session = dispatch(session, { type: "add-companion" }, NOW)
  }
  session = dispatch(session, { type: "save-expense" }, NOW)
  const expense = activeTrip(session.data).expenses[0]
  assert.equal(expense.krwTotal, "1000")
  const shares = expense.shares.map((share) => BigInt(share.krw))
  assert.deepEqual(shares, [334n, 333n, 333n])
  assert.equal(
    shares.reduce((sum, share) => sum + share, 0n),
    1000n,
  )
  assert.equal(present(session, NOW).home.log[0].krwText, "334원")
  assert.equal(present(session, NOW).home.todayGrossText, "1,000원")
  assert.equal(present(session, NOW).home.showGross, true)
})

test("같은 시각에 저장한 장소는 적은 순서대로 핀이 된다", () => {
  let { session } = startTokyo()
  session = dispatch(typeAmount(session, "100", NOW), { type: "save-expense" }, NOW)
  const firstId = activeTrip(session.data).expenses[0].id
  session = dispatch(session, { type: "open-detail", id: firstId }, NOW)
  session = dispatch(session, { type: "set-field", field: "detailPlace", value: "먼저" }, NOW)
  session = dispatch(session, { type: "save-detail" }, NOW)
  session = dispatch(typeAmount(session, "200", NOW), { type: "save-expense" }, NOW)
  const secondId = activeTrip(session.data).expenses[1].id
  session = dispatch(session, { type: "open-detail", id: secondId }, NOW)
  session = dispatch(session, { type: "set-field", field: "detailPlace", value: "나중" }, NOW)
  session = dispatch(session, { type: "save-detail" }, NOW)
  const expenses = activeTrip(session.data).expenses
  expenses[0].id = "z-later-lexically"
  expenses[1].id = "a-earlier-lexically"

  const pins = present(dispatch(session, { type: "open-map" }, NOW), NOW).map.pins

  assert.deepEqual(
    pins.map((pin) => pin.place),
    ["먼저", "나중"],
  )
})

test("장소를 나중에 붙이면 지도에 핀과 조약돌이 생기고 원화는 그대로다", () => {
  let { session } = startTokyo()
  session = dispatch(typeAmount(session, "480", NOW), { type: "save-expense" }, NOW)
  const saved = activeTrip(session.data).expenses[0]
  assert.equal(present(dispatch(session, { type: "open-map" }, NOW), NOW).map.empty, true)

  session = dispatch(session, { type: "open-detail", id: saved.id }, NOW)
  session = dispatch(session, { type: "set-field", field: "detailPlace", value: "시부야 카페" }, NOW)
  session = dispatch(session, { type: "set-field", field: "detailMemo", value: "커피" }, NOW)
  assert.match(renderApp(present(session, NOW)), /coffee\.png/)
  session = dispatch(session, { type: "save-detail" }, NOW)
  const expense = activeTrip(session.data).expenses[0]
  assert.equal(expense.krwTotal, "4320")
  assert.equal(expense.place, "시부야 카페")

  session = dispatch(typeAmount(session, "200", NOW), { type: "save-expense" }, NOW)
  const second = activeTrip(session.data).expenses[1]
  session = dispatch(session, { type: "open-detail", id: second.id }, NOW)
  session = dispatch(session, { type: "set-field", field: "detailPlace", value: "시부야 카페" }, NOW)
  session = dispatch(session, { type: "save-detail" }, NOW)
  session = dispatch(typeAmount(session, "300", NOW), { type: "save-expense" }, NOW)
  const third = activeTrip(session.data).expenses[2]
  session = dispatch(session, { type: "open-detail", id: third.id }, NOW)
  session = dispatch(session, { type: "set-field", field: "detailPlace", value: "신주쿠 역" }, NOW)
  session = dispatch(session, { type: "save-detail" }, NOW)

  const map = present(dispatch(session, { type: "open-map" }, NOW), NOW).map
  assert.deepEqual(
    map.pins.map((pin) => [pin.place, pin.pebbleCount]),
    [
      ["시부야 카페", 2],
      ["신주쿠 역", 1],
    ],
  )
  const html = renderApp(present(dispatch(session, { type: "open-map" }, NOW), NOW))
  assert.match(html, /read-map\.png/)
  assert.match(html, /place-pin\.png/)
  assert.match(html, /조약돌 2/)
  assert.equal(actionInsideOtterStage(html), false)
  assert.equal(activeTrip(session.data).expenses[0].krwTotal, "4320")
})

test("여행 환율을 바꿔도 이미 저장한 원화는 유지된다", () => {
  let { session } = startTokyo()
  session = dispatch(typeAmount(session, "480", NOW), { type: "save-expense" }, NOW)
  session = dispatch(session, { type: "open-trip" }, NOW)
  session = dispatch(session, { type: "set-field", field: "savedRate", value: "10" }, NOW)
  session = dispatch(session, { type: "save-rate" }, NOW)
  assert.equal(activeTrip(session.data).expenses[0].krwTotal, "4320")
  assert.equal(present(session, NOW).home.todayMineText, "4,320원")
  const typed = typeAmount(session, "480", NOW)
  assert.equal(present(typed, NOW).entry.krwText, "4,800원")
  session = dispatch(typed, { type: "save-expense" }, NOW)
  assert.equal(activeTrip(session.data).expenses[0].krwTotal, "4320")
  assert.equal(activeTrip(session.data).expenses[1].krwTotal, "4800")
})

test("어제 화면에서도 새 지출은 오늘 기록에 남는다", () => {
  let { session } = startTokyo()
  session = dispatch(session, { type: "shift-day", delta: -1 }, NOW)
  assert.equal(present(session, NOW).home.empty, true)
  assert.match(renderApp(present(session, NOW)), /오늘 기록에 들어가요/)
  session = dispatch(typeAmount(session, "480", NOW), { type: "save-expense" }, NOW)
  assert.equal(session.day, "2026-12-14")
  assert.equal(present(session, NOW).home.log.length, 1)
  session = dispatch(session, { type: "shift-day", delta: 1 }, NOW)
  assert.equal(session.day, "2026-12-14")
})

test("다른 여행의 기록과 원화가 섞이지 않는다", () => {
  let { session } = startTokyo()
  session = dispatch(typeAmount(session, "480", NOW), { type: "save-expense" }, NOW)
  const tokyoId = activeTrip(session.data).id
  session = dispatch(session, { type: "open-create" }, NOW)
  session = dispatch(session, { type: "set-field", field: "tripName", value: "오사카" }, NOW)
  session = dispatch(session, { type: "create-trip" }, NOW)
  assert.equal(activeTrip(session.data).name, "오사카")
  assert.equal(present(session, NOW).home.empty, true)
  session = dispatch(session, { type: "open-trip" }, NOW)
  session = dispatch(session, { type: "select-trip", id: tokyoId }, NOW)
  assert.equal(present(session, NOW).home.todayMineText, "4,320원")
})

test("기록을 지우면 오늘 합계에서도 빠진다", () => {
  let { session } = startTokyo()
  session = dispatch(typeAmount(session, "480", NOW), { type: "save-expense" }, NOW)
  const id = activeTrip(session.data).expenses[0].id
  session = dispatch(session, { type: "open-detail", id }, NOW)
  session = dispatch(session, { type: "ask-delete" }, NOW)
  session = dispatch(session, { type: "delete-expense" }, NOW)
  assert.equal(activeTrip(session.data).expenses.length, 0)
  assert.equal(present(session, NOW).home.todayMineText, "0원")
})

test("장소 이름에 태그를 넣어도 화면 문자로만 보인다", () => {
  let { session } = startTokyo()
  session = typeAmount(session, "480", NOW)
  session = dispatch(session, { type: "toggle-extra" }, NOW)
  session = dispatch(
    session,
    { type: "set-field", field: "place", value: '<img src=x onerror="alert(1)">' },
    NOW,
  )
  session = dispatch(session, { type: "save-expense" }, NOW)
  const html = renderApp(present(session, NOW))
  assert.equal(html.includes("<img src=x"), false)
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/)
})

test("깨진 저장은 덮어쓰지 않는다", () => {
  const storage = memoryStorage("{")
  let session = boot(storage, NOW)
  assert.equal(session.loadLocked, true)
  session = dispatch(session, { type: "set-field", field: "tripName", value: "도쿄" }, NOW)
  session = dispatch(session, { type: "create-trip" }, NOW)
  assert.equal(persist(storage, session), false)
  assert.equal(storage.getItem(STORAGE_KEY), "{")
  session = dispatch(session, { type: "reset-storage" }, NOW)
  assert.equal(persist(storage, session), true)
  assert.equal(boot(storage, NOW).loadLocked, false)
  assert.equal(boot(storage, NOW).data.trips.length, 0)
})

test("수달 영역은 다음 지출 버튼을 가리지 않도록 스타일이 잡혀 있다", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8")
  assert.match(css, /\.otter-stage\s*\{[^}]*pointer-events:\s*none/)
  assert.match(css, /image-rendering:\s*pixelated/)
  assert.match(css, /prefers-reduced-motion:\s*reduce/)
})
