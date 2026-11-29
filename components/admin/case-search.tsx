"use client";

import { useId, useRef } from "react";
import type { PortfolioCase } from "@/lib/types";

export function matchesCaseSearch({ brandName, projectName, id }: PortfolioCase, query: string) {
  const needle = query.trim().toLowerCase();
  return [brandName, projectName, id].some(value => value.toLowerCase().includes(needle));
}

export function CaseSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return <div className="adminCaseSearch">
    <label htmlFor={id}>搜索</label>
    <span>
      <input type="search" id={id} ref={input} value={value} onChange={event => onChange(event.target.value)}
        placeholder="搜索品牌名、项目名或案例编号" />
      {value && <button type="button" aria-label="清空搜索" onClick={() => {
        onChange("");
        input.current?.focus();
      }}>×</button>}
    </span>
  </div>;
}
