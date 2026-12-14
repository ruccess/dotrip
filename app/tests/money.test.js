import assert from "node:assert/strict"
import test from "node:test"

import {
  currencyByCode,
  formatKrw,
  formatLocal,
  formatRate,
  nextAmountText,
  parseAmountInput,
  parseRate,
  splitEqual,
  toKrw,
} from "../js/money.js"

test("예시 환율 1엔 = 9원이면 480엔은 4,320원", () => {
  assert.equal(currencyByCode("JPY").exampleRate, "9")
  const rate = parseRate("9")
  assert.equal(toKrw(480n, 0, rate), 4320n)
  assert.equal(formatKrw(4320n), "4,320원")
  assert.equal(formatLocal(480n, "JPY"), "480엔")
  assert.equal(formatRate(rate), "9")
})

test("원 단위 반올림은 0.5 이상을 올린다", () => {
  assert.equal(toKrw(1n, 0, parseRate("0.5")), 1n)
  assert.equal(toKrw(1n, 0, parseRate("0.4")), 0n)
  assert.equal(toKrw(2n, 0, { numerator: 1n, denominator: 3n }), 1n)
  assert.equal(toKrw(1n, 0, { numerator: 1n, denominator: 3n }), 0n)
})

test("달러와 동 환율도 같은 함수로 원화가 된다", () => {
  assert.equal(parseAmountInput("4.80", 2), 480n)
  assert.equal(toKrw(480n, 2, parseRate("1400")), 6720n)
  assert.equal(formatLocal(480n, "USD"), "4.80달러")
  assert.equal(toKrw(20000n, 0, parseRate("0.055")), 1100n)
  assert.equal(formatRate(parseRate("0.055")), "0.055")
  assert.equal(formatRate(parseRate("9.12")), "9.12")
})

test("키패드는 정수 통화에서 소수점을 받지 않는다", () => {
  assert.equal(nextAmountText("4", "8", 0), "48")
  assert.equal(nextAmountText("4", "00", 0), "400")
  assert.equal(nextAmountText("4", ".", 0), "4")
  assert.equal(nextAmountText("4", ".", 2), "4.")
  assert.equal(nextAmountText("4.", "8", 2), "4.8")
  assert.equal(nextAmountText("48", "⌫", 0), "4")
  assert.equal(nextAmountText("0", "5", 0), "5")
})

test("0이거나 숫자가 아닌 금액과 환율은 거절한다", () => {
  assert.equal(parseAmountInput("", 0), null)
  assert.equal(parseAmountInput("0", 0), null)
  assert.equal(parseAmountInput("0.00", 2), null)
  assert.equal(parseAmountInput("12.5", 2), 1250n)
  assert.throws(() => parseRate("0"), /0보다 커야/)
  assert.throws(() => parseRate("abc"), /숫자/)
  assert.throws(() => parseRate("-3"), /숫자/)
})

test("분담 몫의 합은 총액과 같고 나머지는 앞 사람부터 1원이다", () => {
  const shares = splitEqual(1000n, 3)
  assert.deepEqual(shares, [334n, 333n, 333n])
  assert.equal(
    shares.reduce((sum, share) => sum + share, 0n),
    1000n,
  )
  for (const total of [0n, 1n, 2n, 10n, 999n, 4320n]) {
    for (const count of [1, 2, 3, 7]) {
      const parts = splitEqual(total, count)
      assert.equal(parts.length, count)
      assert.equal(
        parts.reduce((sum, part) => sum + part, 0n),
        total,
      )
      const largest = parts.reduce((max, part) => (part > max ? part : max), 0n)
      const smallest = parts.reduce((min, part) => (part < min ? part : min), parts[0])
      assert.ok(largest - smallest <= 1n)
    }
  }
})
