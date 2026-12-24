import { ChimWordmark } from "@/components/chim-wordmark";
import Link from "next/link";
import styles from "./editorial.module.css";

export function BrandMark() {
  return (
    <header className={`feedMasthead ${styles.masthead}`}>
      <Link href="/legacy/" className={`brandMark ${styles.mark}`} aria-label="CHIM 晴和 首页">
        <ChimWordmark />
      </Link>
      <span className={styles.label}>Selected work</span>
    </header>
  );
}
