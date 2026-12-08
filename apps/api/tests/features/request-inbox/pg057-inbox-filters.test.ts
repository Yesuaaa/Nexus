import assert from "node:assert/strict"
import { test } from "node:test"
import { parseInboxFilters } from "../../../src/features/request-inbox/request-inbox.schema.js"

test("PG-057-T002 inbox query parser", async (t) => {
  await t.test("V004 A003 defaults", () => {
    assert.deepEqual(parseInboxFilters({}), {
      page: 1,
      search: "",
      view: "pending",
      sortBy: "createdAt",
      sortDir: "asc",
    })
  })
  const views = [
    "pending",
    "under-review",
    "activated",
    "concluded",
    "all",
    "awaiting-information",
    "ready-for-quotation",
    "closed",
    "cancelled",
  ]
  for (const view of views) {
    await t.test(`V005 A004 ${view}`, () => {
      assert.equal(parseInboxFilters({ view })?.view, view)
    })
  }
  for (const sortBy of [
    "createdAt",
    "reference",
    "service",
    "client",
    "status",
  ]) {
    for (const sortDir of ["asc", "desc"]) {
      await t.test(`V006 A004 ${sortBy} ${sortDir}`, () => {
        assert.deepEqual(
          parseInboxFilters({ sortBy, sortDir, search: "  Qa %_  " }),
          {
            page: 1,
            search: "Qa %_",
            view: "pending",
            sortBy,
            sortDir,
          },
        )
      })
    }
  }
  for (const page of ["1", "100000"]) {
    await t.test(`V007 A004 page ${page}`, () => {
      assert.equal(parseInboxFilters({ page })?.page, Number(page))
    })
  }
  for (const [index, page] of [
    "0",
    "100001",
    "1.5",
    "-1",
    "1e2",
    " 1 ",
    1,
  ].entries()) {
    await t.test(`V008 A005 invalid page ${index + 1}`, () => {
      assert.equal(parseInboxFilters({ page }), null)
    })
  }
  for (const key of ["page", "search", "view", "sortBy", "sortDir"]) {
    await t.test(`V009 A005 array for ${key}`, () => {
      assert.equal(parseInboxFilters({ [key]: ["pending"] }), null)
    })
  }
  await t.test("V010 A004 A005 UTF-16 length bound", () => {
    const search = "a".repeat(100)
    assert.equal(parseInboxFilters({ search: `  ${search}  ` })?.search, search)
    assert.equal(parseInboxFilters({ search: search + "a" }), null)
  })
})
