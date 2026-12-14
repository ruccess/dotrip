// 원화는 지출을 저장하는 순간의 환율로 계산한다.
// 원 단위 반올림은 0.5 이상을 올리는 half up이다.
// 분담은 원화 총액을 균등 분할하고, 나머지는 앞선 참여자부터 1원씩 준다.

export const ME = "me"

export const CURRENCIES = Object.freeze([
  Object.freeze({
    code: "JPY",
    name: "일본 엔",
    unit: "엔",
    scale: 0,
    exampleRate: "9",
  }),
  Object.freeze({
    code: "USD",
    name: "미국 달러",
    unit: "달러",
    scale: 2,
    exampleRate: "1400",
  }),
  Object.freeze({
    code: "EUR",
    name: "유로",
    unit: "유로",
    scale: 2,
    exampleRate: "1500",
  }),
  Object.freeze({
    code: "CNY",
    name: "중국 위안",
    unit: "위안",
    scale: 2,
    exampleRate: "190",
  }),
  Object.freeze({
    code: "TWD",
    name: "대만 달러",
    unit: "대만 달러",
    scale: 0,
    exampleRate: "43",
  }),
  Object.freeze({
    code: "THB",
    name: "태국 바트",
    unit: "바트",
    scale: 0,
    exampleRate: "40",
  }),
  Object.freeze({
    code: "VND",
    name: "베트남 동",
    unit: "동",
    scale: 0,
    exampleRate: "0.055",
  }),
  Object.freeze({
    code: "GBP",
    name: "영국 파운드",
    unit: "파운드",
    scale: 2,
    exampleRate: "1800",
  }),
  Object.freeze({
    code: "AUD",
    name: "호주 달러",
    unit: "호주 달러",
    scale: 2,
    exampleRate: "900",
  }),
  Object.freeze({
    code: "SGD",
    name: "싱가포르 달러",
    unit: "싱가포르 달러",
    scale: 2,
    exampleRate: "1050",
  }),
  Object.freeze({
    code: "HKD",
    name: "홍콩 달러",
    unit: "홍콩 달러",
    scale: 2,
    exampleRate: "180",
  }),
  Object.freeze({
    code: "KRW",
    name: "대한민국 원",
    unit: "원",
    scale: 0,
    exampleRate: "1",
  }),
])

const MAX_AMOUNT_DIGITS = 9

export function currencyByCode(code) {
  return CURRENCIES.find((item) => item.code === code) ?? null
}

function gcd(left, right) {
  let x = left < 0n ? -left : left
  let y = right < 0n ? -right : right
  while (y !== 0n) {
    const next = x % y
    x = y
    y = next
  }
  return x
}

export function parseRate(text) {
  const cleaned = String(text).trim().replaceAll(",", "")
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    throw new Error("환율은 0보다 큰 숫자로 적어주세요.")
  }
  const [whole, fraction = ""] = cleaned.split(".")
  if (fraction.length > 6) {
    throw new Error("환율은 소수점 여섯 자리까지 적을 수 있어요.")
  }
  const denominator = 10n ** BigInt(fraction.length)
  const numerator = BigInt(whole + fraction)
  if (numerator === 0n) {
    throw new Error("환율은 0보다 커야 해요.")
  }
  const divisor = gcd(numerator, denominator)
  return {
    numerator: numerator / divisor,
    denominator: denominator / divisor,
  }
}

export function rateFromParts(rate) {
  return {
    numerator: BigInt(rate.numerator),
    denominator: BigInt(rate.denominator),
  }
}

export function divRoundHalfUp(numerator, denominator) {
  if (denominator <= 0n) {
    throw new Error("나눌 수 없는 환율이에요.")
  }
  if (numerator < 0n) {
    throw new Error("금액은 0보다 커야 해요.")
  }
  const quotient = numerator / denominator
  const remainder = numerator % denominator
  if (remainder * 2n >= denominator) {
    return quotient + 1n
  }
  return quotient
}

export function toKrw(localMinor, scale, rate) {
  const minor = typeof localMinor === "bigint" ? localMinor : BigInt(localMinor)
  if (minor < 0n) {
    throw new Error("금액은 0보다 커야 해요.")
  }
  const denominator = rate.denominator * 10n ** BigInt(scale)
  return divRoundHalfUp(minor * rate.numerator, denominator)
}

export function splitEqual(total, count) {
  if (!Number.isInteger(count) || count < 1) {
    throw new Error("나눌 사람이 필요해요.")
  }
  const amount = typeof total === "bigint" ? total : BigInt(total)
  if (amount < 0n) {
    throw new Error("금액은 0보다 커야 해요.")
  }
  const people = BigInt(count)
  const base = amount / people
  const remainder = amount % people
  const shares = []
  for (let index = 0; index < count; index += 1) {
    shares.push(base + (BigInt(index) < remainder ? 1n : 0n))
  }
  return shares
}

export function formatGrouped(amount) {
  const value = typeof amount === "bigint" ? amount : BigInt(amount)
  const negative = value < 0n
  const digits = (negative ? -value : value).toString()
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  return negative ? `-${grouped}` : grouped
}

export function formatKrw(amount) {
  return `${formatGrouped(amount)}원`
}

export function formatMinor(minor, scale) {
  const value = typeof minor === "bigint" ? minor : BigInt(minor)
  if (scale === 0) {
    return formatGrouped(value)
  }
  const factor = 10n ** BigInt(scale)
  const whole = value / factor
  const fraction = (value % factor).toString().padStart(scale, "0")
  return `${formatGrouped(whole)}.${fraction}`
}

export function formatLocal(minor, currencyCode) {
  const currency = currencyByCode(currencyCode)
  if (!currency) {
    throw new Error("통화를 찾지 못했어요.")
  }
  return `${formatMinor(minor, currency.scale)}${currency.unit}`
}

export function formatRate(rate) {
  const numerator =
    typeof rate.numerator === "bigint" ? rate.numerator : BigInt(rate.numerator)
  const denominator =
    typeof rate.denominator === "bigint"
      ? rate.denominator
      : BigInt(rate.denominator)
  const whole = numerator / denominator
  let rest = numerator % denominator
  if (rest === 0n) {
    return whole.toString()
  }
  let digits = ""
  for (let index = 0; index < 6 && rest !== 0n; index += 1) {
    rest *= 10n
    digits += (rest / denominator).toString()
    rest %= denominator
  }
  return `${whole.toString()}.${digits}`
}

export function parseAmountInput(text, scale) {
  const cleaned = String(text).trim()
  if (cleaned === "" || cleaned === ".") {
    return null
  }
  if (scale === 0) {
    if (!/^\d+$/.test(cleaned)) {
      return null
    }
    const value = BigInt(cleaned)
    return value === 0n ? null : value
  }
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned) && !/^\.\d{1,2}$/.test(cleaned)) {
    return null
  }
  const [wholeRaw, fractionRaw = ""] = cleaned.split(".")
  const whole = wholeRaw === "" ? "0" : wholeRaw
  const fraction = fractionRaw.padEnd(scale, "0")
  const value = BigInt(whole + fraction)
  return value === 0n ? null : value
}

function appendOne(current, digit, scale) {
  if (scale === 0) {
    if (!/^\d$/.test(digit)) {
      return current
    }
    if (current === "0") {
      return digit === "0" ? "0" : digit
    }
    if (current.length >= MAX_AMOUNT_DIGITS) {
      return current
    }
    return current + digit
  }
  if (digit === ".") {
    if (current.includes(".")) {
      return current
    }
    return current === "" ? "0." : `${current}.`
  }
  if (!/^\d$/.test(digit)) {
    return current
  }
  const dot = current.indexOf(".")
  if (dot >= 0) {
    if (current.length - dot - 1 >= scale) {
      return current
    }
    return current + digit
  }
  if (current === "0") {
    return digit
  }
  if (current.length >= MAX_AMOUNT_DIGITS) {
    return current
  }
  return current + digit
}

export function nextAmountText(current, digit, scale) {
  if (digit === "⌫") {
    return current.slice(0, -1)
  }
  if (digit === "00") {
    return appendOne(appendOne(current, "0", scale), "0", scale)
  }
  return appendOne(current, digit, scale)
}
