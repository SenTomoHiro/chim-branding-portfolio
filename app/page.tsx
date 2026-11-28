import { RuntimeCaseIndex } from "@/components/runtime-case-index";
import type { Metadata } from "next";

export const metadata: Metadata = { title: { absolute: "CHIM 晴和｜品牌设计" }, description: "CHIM 晴和 品牌设计案例作品集。" };

export default function Home() { return <RuntimeCaseIndex />; }
