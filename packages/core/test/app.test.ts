import { expect, test } from "bun:test"
import { App } from "@opencode/core/app"
import { upstreamVersion } from "@opencode/core/stackon-upstream"

test("formats app metadata as a user agent with the upstream base version", () => {
  expect(App.useragent(App.make({ name: "sdk", version: "1.2.3", channel: "beta" }))).toBe(
    `opencode/beta/${upstreamVersion}/sdk stackon/1.2.3`,
  )
})
