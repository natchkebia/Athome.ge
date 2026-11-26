"use client";

import { useState } from "react";
import { normalizeMediaUrl } from "@/lib/storefront/products";
import { img } from "@/lib/media/img";
import { localCategoryIcon } from "@/components/navbar/NavbarCategory";
import type { MobileCategoryNode } from "./navigation";
import styles from "./MobileMenuDrawer.module.scss";

function asset(value?: string) {
  const url = normalizeMediaUrl(value, "");
  return /^(https?:\/\/|\/(?!\/))/i.test(url) ? url : undefined;
}

export default function CategoryMenuImage({ node, root }: { node: MobileCategoryNode; root: boolean }) {
  const [attempt, setAttempt] = useState(0);
  const sources = (root
    ? [asset(node.iconUrl), localCategoryIcon(node.slug)]
    : [asset(node.imageUrl)])
    .filter((source): source is string => Boolean(source));
  const source = sources[attempt];
  if (!source) return root ? null : <span className={styles.missingPicture}>{node.name}</span>;
  return <span className={root ? styles.categoryIcon : styles.categoryPicture}>
    <img src={img(source, root ? 100 : 300)} alt="" onError={() => setAttempt(value => value + 1)} />
  </span>;
}
