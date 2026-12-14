import {
  CURRENCIES,
  ME,
  currencyByCode,
  formatKrw,
  formatLocal,
  parseAmountInput,
  rateFromParts,
  splitEqual,
  toKrw,
} from "./money.js"
import {
  activeTrip,
  dayKey,
  dayRoute,
  expensesOnDay,
  myShareKrw,
  rateLabel,
  shiftDay,
} from "./model.js"

const PIN_SLOTS = [
  [22, 72],
  [48, 78],
  [74, 66],
  [82, 44],
  [58, 34],
  [30, 28],
  [52, 14],
  [76, 16],
]

const dayFormat = new Intl.DateTimeFormat("ko-KR", {
  month: "long",
  day: "numeric",
  weekday: "short",
})

function formatDay(day) {
  const [year, month, date] = day.split("-").map(Number)
  return dayFormat.format(new Date(year, month - 1, date))
}

function pinPosition(index) {
  if (index < PIN_SLOTS.length) {
    return { x: PIN_SLOTS[index][0], y: PIN_SLOTS[index][1] }
  }
  return {
    x: 18 + ((index * 17) % 64),
    y: 18 + ((index * 13) % 64),
  }
}

function otterPose(session) {
  if (session.screen === "entry") {
    return `${session.draftPlace} ${session.draftMemo}`.includes("커피")
      ? "coffee"
      : "write"
  }
  if (session.screen === "detail" && session.detail) {
    return `${session.detail.place} ${session.detail.memo}`.includes("커피")
      ? "coffee"
      : "write"
  }
  if (session.screen === "map") {
    return "map"
  }
  if (session.screen === "welcome" || session.screen === "create") {
    return "float"
  }
  return "walk"
}

const LEVEL_XP = 100

function campStats(trip, now) {
  const today = dayKey(now)
  const recorded = new Set(trip.expenses.map((expense) => dayKey(new Date(expense.at))))
  const todayHas = recorded.has(today)
  let cursor = todayHas ? today : shiftDay(today, -1)
  let streak = 0
  while (recorded.has(cursor)) {
    streak += 1
    cursor = shiftDay(cursor, -1)
  }
  const ember = !todayHas && streak > 0
  const todays = expensesOnDay(trip, today)
  const pebbles = trip.expenses.filter((expense) => expense.place).length
  const xp = trip.expenses.length * 20 + pebbles * 10
  const level = Math.floor(xp / LEVEL_XP) + 1
  const titles = ["캠프 지킴이", "모닥불 지킴이", "숲속 안내자"]
  const items = []
  if (pebbles >= 1) {
    items.push("랜턴")
  }
  if (pebbles >= 3) {
    items.push("텐트")
  }
  if (pebbles >= 6) {
    items.push("담요")
  }
  return {
    streak,
    ember,
    flame: todayHas && streak > 0,
    todayCount: todays.length,
    questDone: todays.length >= 3,
    sharedCount: todays.filter((expense) => expense.kind === "shared").length,
    pebbles,
    level,
    levelTitle: titles[Math.min(titles.length - 1, Math.floor((level - 1) / 3))],
    xpIn: xp % LEVEL_XP,
    xpGoal: LEVEL_XP,
    items,
  }
}

function companionName(trip, id) {
  if (id === ME) {
    return "나"
  }
  return trip.companions.find((companion) => companion.id === id)?.name ?? "동행"
}

function sharePreview(total, participantIds, trip) {
  const parts = splitEqual(BigInt(total), participantIds.length)
  return participantIds.map((id, index) => ({
    id,
    name: companionName(trip, id),
    krwText: formatKrw(parts[index]),
    krw: parts[index].toString(),
  }))
}

export function present(session, now) {
  const trip = activeTrip(session.data)
  const cheering = now.getTime() < session.cheerUntil && session.screen === "home"
  const pose = cheering ? "stamp" : otterPose(session)
  const screen =
    !trip && session.screen !== "welcome" && session.screen !== "create"
      ? "welcome"
      : session.screen
  const view = {
    screen,
    title: trip ? `도트립 · ${trip.name}` : "도트립",
    error: session.error,
    notice: session.notice,
    loadLocked: session.loadLocked,
    canAddExpense: Boolean(trip) && !session.loadLocked,
    otter: {
      pose,
      mood: cheering ? "cheer" : "idle",
      compact: screen === "entry" || screen === "detail" || screen === "map",
    },
    tripDraft: session.tripDraft,
    exampleBadge: !session.tripDraft.rateTouched,
    currencies: CURRENCIES.map((currency) => ({
      code: currency.code,
      name: currency.name,
      selected: currency.code === session.tripDraft.currency,
    })),
    hasTrips: session.data.trips.length > 0,
  }
  if (!trip || screen === "welcome" || screen === "create") {
    return view
  }

  view.camp = campStats(trip, now)

  const currency = currencyByCode(trip.currency)
  const todays = expensesOnDay(trip, session.day)
  const mine = todays.reduce((sum, expense) => sum + myShareKrw(expense), 0n)
  const gross = todays.reduce((sum, expense) => sum + BigInt(expense.krwTotal), 0n)
  const local = todays.reduce((sum, expense) => sum + BigInt(expense.localMinor), 0n)
  const isToday = session.day === dayKey(now)

  view.home = {
    tripName: trip.name,
    dayLabel: formatDay(session.day),
    isToday,
    canGoNext: session.day < dayKey(now),
    todayMineText: formatKrw(mine),
    todayLocalText: todays.length ? formatLocal(local, trip.currency) : "",
    todayGrossText: formatKrw(gross),
    showGross: todays.some((expense) => expense.kind === "shared"),
    rateLabel: rateLabel(trip),
    rateIsExample: trip.rateIsExample,
    empty: todays.length === 0,
    log: todays.map((expense) => ({
      id: expense.id,
      title: expense.place || expense.memo || "지출",
      memo: expense.place && expense.memo ? expense.memo : "",
      localText: formatLocal(expense.localMinor, expense.currency),
      krwText: formatKrw(myShareKrw(expense)),
      kindLabel: expense.kind === "shared" ? "나누기" : "개인",
      shareNote: expense.kind === "shared" ? "내 몫" : "",
    })),
  }

  const minor = parseAmountInput(session.amountText, currency.scale)
  const previewKrw =
    minor == null ? null : toKrw(minor, currency.scale, rateFromParts(trip.rate))
  const selectedIds = trip.companions
    .filter((companion) => session.selectedCompanionIds.includes(companion.id))
    .map((companion) => companion.id)
  let shareText = ""
  if (session.kind === "shared" && selectedIds.length === 0) {
    shareText = "나눌 동행을 선택해주세요."
  } else if (session.kind === "shared" && previewKrw != null) {
    const mineShare = splitEqual(previewKrw, selectedIds.length + 1)[0]
    shareText = `내 몫 ${formatKrw(mineShare)}`
  }
  view.entry = {
    amountText: session.amountText,
    unit: currency.unit,
    krwText: previewKrw == null ? "금액을 입력하면 원화가 나와요." : formatKrw(previewKrw),
    rateLabel: rateLabel(trip),
    kind: session.kind,
    canSave:
      previewKrw != null &&
      (session.kind === "personal" || selectedIds.length > 0),
    companions: trip.companions.map((companion) => ({
      id: companion.id,
      name: companion.name,
      selected: session.selectedCompanionIds.includes(companion.id),
    })),
    companionName: session.companionName,
    showExtra: session.showExtra,
    place: session.draftPlace,
    memo: session.draftMemo,
    shareText,
    keypad:
      currency.scale === 0
        ? ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "⌫"]
        : ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"],
  }

  view.detail = null
  if (session.detail) {
    const expense = trip.expenses.find((item) => item.id === session.detail.expenseId)
    if (expense) {
      const detailIds =
        session.detail.kind === "personal"
          ? [ME]
          : [
              ME,
              ...trip.companions
                .filter((companion) =>
                  session.detail.companionIds.includes(companion.id),
                )
                .map((companion) => companion.id),
            ]
      const needsCompanion =
        session.detail.kind === "shared" && detailIds.length < 2
      view.detail = {
        localText: formatLocal(expense.localMinor, expense.currency),
        krwText: formatKrw(expense.krwTotal),
        savedRateLabel: rateLabel({
          currency: expense.currency,
          rate: expense.rate,
        }),
        kind: session.detail.kind,
        place: session.detail.place,
        memo: session.detail.memo,
        companionName: session.companionName,
        companions: trip.companions.map((companion) => ({
          id: companion.id,
          name: companion.name,
          selected: session.detail.companionIds.includes(companion.id),
        })),
        shares: needsCompanion ? [] : sharePreview(expense.krwTotal, detailIds, trip),
        shareHint: needsCompanion ? "나눌 동행을 한 명 이상 선택해주세요." : "",
        canSave: !needsCompanion,
        confirmDelete: session.detail.confirmDelete,
      }
    }
  }

  const pins = dayRoute(trip, session.day).map((pin, index) => {
    const position = pinPosition(index)
    return {
      place: pin.place,
      x: position.x,
      y: position.y,
      pebbleCount: pin.pebbleCount,
      krwText: formatKrw(pin.krwTotal),
      localText: formatLocal(pin.localMinor, pin.currency),
      selected: session.selectedPlace === pin.place,
    }
  })
  view.map = {
    dayLabel: formatDay(session.day),
    canGoNext: session.day < dayKey(now),
    intro: session.mapIntro,
    empty: pins.length === 0,
    pins,
  }

  const tripMine = trip.expenses.reduce(
    (sum, expense) => sum + myShareKrw(expense),
    0n,
  )
  view.trip = {
    name: session.renameText,
    currencyName: currency.name,
    rateText: session.rateText,
    rateIsExample: trip.rateIsExample,
    rateLabel: rateLabel(trip),
    companionName: session.companionName,
    companions: trip.companions.map((companion) => companion.name),
    totalText: formatKrw(tripMine),
    trips: session.data.trips.map((item) => ({
      id: item.id,
      name: item.name,
      active: item.id === trip.id,
    })),
  }
  return view
}
