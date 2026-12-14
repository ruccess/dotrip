// 저장된 지출의 원화와 분담액은 다시 계산하지 않는다.
// 함께 쓴 돈의 몫은 원화 총액을 나누고, 나머지는 나부터 동행을 추가한 순서로 1원씩 준다.
// 지도 경로는 위치 정보 없이, 같은 날 장소 이름이 처음 나온 순서다.

import {
  ME,
  currencyByCode,
  formatRate,
  parseAmountInput,
  parseRate,
  rateFromParts,
  splitEqual,
  toKrw,
} from "./money.js"

export { ME }

export function emptyData() {
  return { version: 1, trips: [], activeTripId: null }
}

export function dayKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

export function shiftDay(day, delta) {
  const [year, month, date] = day.split("-").map(Number)
  const value = new Date(year, month - 1, date)
  value.setDate(value.getDate() + delta)
  return dayKey(value)
}

export function activeTrip(data) {
  return data.trips.find((trip) => trip.id === data.activeTripId) ?? null
}

export function expensesOnDay(trip, day) {
  return trip.expenses
    .map((expense, index) => ({ expense, index }))
    .filter(({ expense }) => dayKey(new Date(expense.at)) === day)
    .sort(
      (left, right) =>
        left.expense.at.localeCompare(right.expense.at) || left.index - right.index,
    )
    .map(({ expense }) => expense)
}

export function myShareKrw(expense) {
  const mine = expense.shares.find((share) => share.id === ME)
  return mine ? BigInt(mine.krw) : 0n
}

export function dayRoute(trip, day) {
  const pins = []
  for (const expense of expensesOnDay(trip, day)) {
    if (!expense.place) {
      continue
    }
    let pin = pins.find((item) => item.place === expense.place)
    if (!pin) {
      pin = {
        place: expense.place,
        pebbleCount: 0,
        krwTotal: 0n,
        localMinor: 0n,
        currency: expense.currency,
      }
      pins.push(pin)
    }
    pin.pebbleCount += 1
    pin.krwTotal += BigInt(expense.krwTotal)
    pin.localMinor += BigInt(expense.localMinor)
  }
  return pins
}

function cleanText(value, max) {
  const trimmed = String(value ?? "").trim()
  if (!trimmed) {
    return null
  }
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed
}

function orderedCompanionIds(trip, ids) {
  const selected = new Set(ids ?? [])
  return trip.companions
    .filter((companion) => selected.has(companion.id))
    .map((companion) => companion.id)
}

function buildShares(total, participantIds) {
  const amount = BigInt(total)
  const parts = splitEqual(amount, participantIds.length)
  const shares = participantIds.map((id, index) => ({
    id,
    krw: parts[index].toString(),
  }))
  const sum = parts.reduce((acc, part) => acc + part, 0n)
  if (sum !== amount) {
    throw new Error("분담 합계가 총액과 같지 않습니다.")
  }
  return shares
}

function mapTrip(data, tripId, update) {
  let found = false
  let error = null
  const trips = data.trips.map((trip) => {
    if (trip.id !== tripId) {
      return trip
    }
    found = true
    const result = update(trip)
    if (result.error) {
      error = result.error
      return trip
    }
    return result.trip
  })
  if (!found) {
    return { ok: false, error: "여행을 찾지 못했어요." }
  }
  if (error) {
    return { ok: false, error }
  }
  return { ok: true, data: { ...data, trips } }
}

export function createTrip(data, input) {
  const name = String(input.name ?? "").trim()
  if (!name) {
    return { ok: false, error: "여행 이름이 필요해요." }
  }
  if (name.length > 40) {
    return { ok: false, error: "여행 이름은 40자까지 적을 수 있어요." }
  }
  const currency = currencyByCode(input.currency)
  if (!currency) {
    return { ok: false, error: "통화를 선택해주세요." }
  }
  let rate
  try {
    rate = parseRate(input.rateText)
  } catch (error) {
    return { ok: false, error: error.message }
  }
  const trip = {
    id: crypto.randomUUID(),
    name,
    currency: currency.code,
    rate: {
      numerator: rate.numerator.toString(),
      denominator: rate.denominator.toString(),
    },
    rateIsExample: Boolean(input.rateIsExample),
    companions: [],
    expenses: [],
  }
  return {
    ok: true,
    tripId: trip.id,
    data: {
      ...data,
      trips: [...data.trips, trip],
      activeTripId: trip.id,
    },
  }
}

export function addExpense(data, input) {
  return mapTrip(data, input.tripId, (trip) => {
    const currency = currencyByCode(trip.currency)
    const minor = parseAmountInput(input.amountText, currency.scale)
    if (minor == null) {
      return { error: "금액을 입력해주세요." }
    }
    const kind = input.kind === "shared" ? "shared" : "personal"
    const companionIds = orderedCompanionIds(trip, input.companionIds)
    if (kind === "shared" && companionIds.length === 0) {
      return { error: "나눌 동행을 한 명 이상 선택해주세요." }
    }
    const rate = rateFromParts(trip.rate)
    const krw = toKrw(minor, currency.scale, rate)
    const participantIds = kind === "personal" ? [ME] : [ME, ...companionIds]
    const expense = {
      id: crypto.randomUUID(),
      at: input.now.toISOString(),
      localMinor: minor.toString(),
      currency: trip.currency,
      rate: {
        numerator: rate.numerator.toString(),
        denominator: rate.denominator.toString(),
      },
      krwTotal: krw.toString(),
      kind,
      shares: buildShares(krw, participantIds),
      place: cleanText(input.place, 80),
      memo: cleanText(input.memo, 140),
    }
    return { trip: { ...trip, expenses: [...trip.expenses, expense] } }
  })
}

export function updateExpense(data, input) {
  return mapTrip(data, input.tripId, (trip) => {
    const expense = trip.expenses.find((item) => item.id === input.expenseId)
    if (!expense) {
      return { error: "기록을 찾지 못했어요." }
    }
    const kind = input.kind === "shared" ? "shared" : "personal"
    const companionIds = orderedCompanionIds(trip, input.companionIds)
    if (kind === "shared" && companionIds.length === 0) {
      return { error: "나눌 동행을 한 명 이상 선택해주세요." }
    }
    const participantIds = kind === "personal" ? [ME] : [ME, ...companionIds]
    const updated = {
      ...expense,
      kind,
      shares: buildShares(expense.krwTotal, participantIds),
      place: cleanText(input.place, 80),
      memo: cleanText(input.memo, 140),
    }
    return {
      trip: {
        ...trip,
        expenses: trip.expenses.map((item) => (item.id === expense.id ? updated : item)),
      },
    }
  })
}

export function deleteExpense(data, input) {
  return mapTrip(data, input.tripId, (trip) => {
    if (!trip.expenses.some((expense) => expense.id === input.expenseId)) {
      return { error: "기록을 찾지 못했어요." }
    }
    return {
      trip: {
        ...trip,
        expenses: trip.expenses.filter((expense) => expense.id !== input.expenseId),
      },
    }
  })
}

export function addCompanion(data, input) {
  const name = String(input.name ?? "").trim()
  if (!name) {
    return { ok: false, error: "동행 이름을 입력해주세요." }
  }
  if (name.length > 20) {
    return { ok: false, error: "동행 이름은 20자까지 적을 수 있어요." }
  }
  return mapTrip(data, input.tripId, (trip) => {
    if (trip.companions.length >= 12) {
      return { error: "동행은 12명까지 등록할 수 있어요." }
    }
    if (trip.companions.some((companion) => companion.name === name)) {
      return { error: "이미 있는 이름이에요." }
    }
    return {
      trip: {
        ...trip,
        companions: [...trip.companions, { id: crypto.randomUUID(), name }],
      },
    }
  })
}

export function updateTripRate(data, input) {
  let rate
  try {
    rate = parseRate(input.rateText)
  } catch (error) {
    return { ok: false, error: error.message }
  }
  return mapTrip(data, input.tripId, (trip) => {
    const nextRate = {
      numerator: rate.numerator.toString(),
      denominator: rate.denominator.toString(),
    }
    const changed =
      nextRate.numerator !== trip.rate.numerator ||
      nextRate.denominator !== trip.rate.denominator
    return {
      trip: {
        ...trip,
        rate: nextRate,
        rateIsExample: changed ? false : trip.rateIsExample,
      },
    }
  })
}

export function renameTrip(data, input) {
  const name = String(input.name ?? "").trim()
  if (!name) {
    return { ok: false, error: "여행 이름이 필요해요." }
  }
  if (name.length > 40) {
    return { ok: false, error: "여행 이름은 40자까지 적을 수 있어요." }
  }
  return mapTrip(data, input.tripId, (trip) => ({ trip: { ...trip, name } }))
}

export function setActiveTrip(data, tripId) {
  if (!data.trips.some((trip) => trip.id === tripId)) {
    return { ok: false, error: "여행을 찾지 못했어요." }
  }
  return { ok: true, data: { ...data, activeTripId: tripId } }
}

export function rateLabel(trip) {
  const currency = currencyByCode(trip.currency)
  return `1${currency.unit} = ${formatRate(trip.rate)}원`
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.length > 0
}

function isDigits(value) {
  return typeof value === "string" && /^\d+$/.test(value)
}

export function validateState(data) {
  if (!data || data.version !== 1 || !Array.isArray(data.trips)) {
    throw new Error("invalid state")
  }
  const tripIds = new Set()
  for (const trip of data.trips) {
    if (!isNonEmptyString(trip.id) || tripIds.has(trip.id)) {
      throw new Error("invalid trip id")
    }
    tripIds.add(trip.id)
    if (!isNonEmptyString(trip.name) || !currencyByCode(trip.currency)) {
      throw new Error("invalid trip")
    }
    if (!isDigits(trip.rate?.numerator) || !isDigits(trip.rate?.denominator)) {
      throw new Error("invalid rate")
    }
    if (trip.rate.numerator === "0" || trip.rate.denominator === "0") {
      throw new Error("invalid rate")
    }
    if (typeof trip.rateIsExample !== "boolean" || !Array.isArray(trip.companions)) {
      throw new Error("invalid trip fields")
    }
    if (!Array.isArray(trip.expenses)) {
      throw new Error("invalid expenses")
    }
    const companionIds = new Set()
    for (const companion of trip.companions) {
      if (!isNonEmptyString(companion.id) || !isNonEmptyString(companion.name)) {
        throw new Error("invalid companion")
      }
      if (companionIds.has(companion.id) || companion.id === ME) {
        throw new Error("invalid companion id")
      }
      companionIds.add(companion.id)
    }
    for (const expense of trip.expenses) {
      if (!isNonEmptyString(expense.id) || Number.isNaN(Date.parse(expense.at))) {
        throw new Error("invalid expense")
      }
      if (!isDigits(expense.localMinor) || expense.localMinor === "0") {
        throw new Error("invalid amount")
      }
      if (expense.currency !== trip.currency || !isDigits(expense.krwTotal)) {
        throw new Error("invalid expense money")
      }
      if (
        !isDigits(expense.rate?.numerator) ||
        !isDigits(expense.rate?.denominator) ||
        expense.rate.numerator === "0" ||
        expense.rate.denominator === "0"
      ) {
        throw new Error("invalid expense rate")
      }
      if (expense.kind !== "personal" && expense.kind !== "shared") {
        throw new Error("invalid kind")
      }
      if (!expense.shares?.length || expense.shares[0].id !== ME) {
        throw new Error("invalid shares")
      }
      const seen = new Set()
      let sum = 0n
      for (const share of expense.shares) {
        if (!isNonEmptyString(share.id) || !isDigits(share.krw) || seen.has(share.id)) {
          throw new Error("invalid share")
        }
        if (share.id !== ME && !companionIds.has(share.id)) {
          throw new Error("unknown companion share")
        }
        seen.add(share.id)
        sum += BigInt(share.krw)
      }
      if (sum !== BigInt(expense.krwTotal)) {
        throw new Error("shares do not add up")
      }
      if (expense.kind === "personal" && expense.shares.length !== 1) {
        throw new Error("personal share")
      }
      if (expense.kind === "shared" && expense.shares.length < 2) {
        throw new Error("shared share")
      }
      if (expense.place != null && typeof expense.place !== "string") {
        throw new Error("invalid place")
      }
      if (expense.memo != null && typeof expense.memo !== "string") {
        throw new Error("invalid memo")
      }
    }
  }
  if (data.activeTripId == null) {
    if (data.trips.length > 0) {
      throw new Error("missing active trip")
    }
    return
  }
  if (!tripIds.has(data.activeTripId)) {
    throw new Error("missing active trip")
  }
}
