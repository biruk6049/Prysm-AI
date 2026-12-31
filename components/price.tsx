"use client";
import { useEffect, useRef } from "react";
import { cash } from "../lib/market";
import { isForex, fxPrice } from "../lib/forex/pairs";
import type { Quote } from "../lib/quotes";
export function Fresh({ q }: { q?: Quote }) {
  const age = q ? (Date.now() - (q.asOf ?? q.checked)) / 1000 : Infinity;
  const state = !q
    ? "Pending"
    : q.status === "Market closed"
      ? "Closed"
      : /delayed|halted/i.test(q.status)
        ? "Delayed"
        : age < 5
          ? "Fresh"
          : age < 60
            ? "Recent"
            : "Stale";
  return (
    <i
      role="img"
      className={"r3dot " + state}
      title={
        state +
        (q ? " · " + q.provider + " · " + q.time + " · " + q.status : "")
      }
      aria-label={state}
    />
  );
}
export function Price({ q }: { q: Quote }) {
  const prev = useRef(q.price),
    up = q.price >= prev.current;
  useEffect(() => {
    prev.current = q.price;
  }, [q.price]);
  return (
    <span key={q.price} className={"r3price " + (up ? "rise" : "fall")}>
      {isForex(q.s) ? fxPrice(q.s, q.price) : cash(q.price)}
    </span>
  );
}
